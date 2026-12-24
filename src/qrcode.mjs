// Pure-JS ISO/IEC 18004 QR Code SVG encoder (Byte mode, EC level M, versions 1-15).
// Generates self-contained SVG Data URIs inside the QuickJS sandbox.

const QR_VERSION_M = [
  null,
  // [ecPerBlock, [[blockCount, dataCodewords], ...]]
  [10, [[1, 16]]],
  [16, [[1, 28]]],
  [26, [[1, 44]]],
  [18, [[2, 32]]],
  [24, [[2, 43]]],
  [16, [[4, 27]]],
  [18, [[4, 31]]],
  [22, [[2, 38], [2, 39]]],
  [22, [[3, 36], [2, 37]]],
  [26, [[4, 43], [1, 44]]],
  [30, [[1, 50], [4, 51]]],
  [22, [[6, 36], [2, 37]]],
  [22, [[8, 37], [1, 38]]],
  [24, [[4, 40], [5, 41]]],
  [24, [[5, 41], [5, 42]]],
]

const QR_ALIGNMENT = [
  null,
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66],
  [6, 26, 48, 70],
]

function encodeUtf8Bytes(str) {
  const s = String(str || "")
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(s)
  }
  const out = []
  for (const ch of s) {
    const cp = ch.codePointAt(0)
    if (cp <= 0x7f) {
      out.push(cp)
    } else if (cp <= 0x7ff) {
      out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f))
    } else if (cp <= 0xffff) {
      out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f))
    } else {
      out.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      )
    }
  }
  return new Uint8Array(out)
}

function qrGfMul(a, b) {
  let x = a
  let y = b
  let res = 0
  while (y > 0) {
    if (y & 1) res ^= x
    x <<= 1
    if (x & 0x100) x ^= 0x11d
    y >>= 1
  }
  return res
}

function qrRsGenerator(degree) {
  let poly = [1]
  let root = 1
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0)
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]
      next[j + 1] ^= qrGfMul(poly[j], root)
    }
    poly = next
    root = qrGfMul(root, 2)
  }
  return poly
}

function qrRsRemainder(data, ecCount) {
  const gen = qrRsGenerator(ecCount)
  const rem = new Uint8Array(ecCount)
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0]
    rem.copyWithin(0, 1)
    rem[ecCount - 1] = 0
    for (let j = 0; j < ecCount; j++) {
      rem[j] ^= qrGfMul(gen[j + 1], factor)
    }
  }
  return rem
}

function qrFormatBitsM(mask) {
  // Error correction level M indicator is 0b00
  const data = (0b00 << 3) | (mask & 7)
  let rem = data << 10
  for (let i = 4; i >= 0; i--) {
    if ((rem >> (i + 10)) & 1) {
      rem ^= 0x537 << i
    }
  }
  return ((data << 10) | rem) ^ 0x5412
}

function qrVersionBits(version) {
  let rem = version << 12
  for (let i = 5; i >= 0; i--) {
    if ((rem >> (i + 12)) & 1) {
      rem ^= 0x1f25 << i
    }
  }
  return (version << 12) | rem
}

function qrSelectVersion(byteLen) {
  for (let v = 1; v < QR_VERSION_M.length; v++) {
    const [, groups] = QR_VERSION_M[v]
    const totalData = groups.reduce((acc, [count, cw]) => acc + count * cw, 0)
    const headerBits = 4 + (v < 10 ? 8 : 16)
    const maxBytes = Math.floor((totalData * 8 - headerBits) / 8)
    if (byteLen <= maxBytes) return { version: v, totalData }
  }
  throw new Error(`QR content too long (${byteLen} bytes, max 412)`)
}

function qrBuildCodewords(bytes, version, totalData) {
  const bits = []
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1)
    }
  }

  // Byte mode (0100) + length + payload
  pushBits(0b0100, 4)
  pushBits(bytes.length, version < 10 ? 8 : 16)
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8)
  }

  const maxBits = totalData * 8
  const term = Math.min(4, maxBits - bits.length)
  pushBits(0, term)
  while (bits.length % 8 !== 0) bits.push(0)

  const dataBytes = []
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j]
    dataBytes.push(b)
  }
  let padToggle = 0
  while (dataBytes.length < totalData) {
    dataBytes.push(padToggle === 0 ? 0xec : 0x11)
    padToggle ^= 1
  }

  const [ecPerBlock, groups] = QR_VERSION_M[version]
  const dataBlocks = []
  const ecBlocks = []
  let offset = 0
  for (const [count, cw] of groups) {
    for (let i = 0; i < count; i++) {
      const slice = dataBytes.slice(offset, offset + cw)
      offset += cw
      dataBlocks.push(slice)
      ecBlocks.push(qrRsRemainder(slice, ecPerBlock))
    }
  }

  const interleaved = []
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length))
  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) interleaved.push(block[i])
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const block of ecBlocks) {
      interleaved.push(block[i])
    }
  }
  return interleaved
}

function qrMaskBit(mask, r, c) {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0
    case 1:
      return r % 2 === 0
    case 2:
      return c % 3 === 0
    case 3:
      return (r + c) % 3 === 0
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
    default:
      return false
  }
}

function qrFinderLikeLinePenalty(getBit, size) {
  let penalty = 0
  for (let i = 0; i <= size - 11; i++) {
    // 10111010000
    if (
      getBit(i) &&
      !getBit(i + 1) &&
      getBit(i + 2) &&
      getBit(i + 3) &&
      getBit(i + 4) &&
      !getBit(i + 5) &&
      getBit(i + 6) &&
      !getBit(i + 7) &&
      !getBit(i + 8) &&
      !getBit(i + 9) &&
      !getBit(i + 10)
    ) {
      penalty += 40
    }
    // 00001011101
    if (
      !getBit(i) &&
      !getBit(i + 1) &&
      !getBit(i + 2) &&
      !getBit(i + 3) &&
      getBit(i + 4) &&
      !getBit(i + 5) &&
      getBit(i + 6) &&
      getBit(i + 7) &&
      getBit(i + 8) &&
      !getBit(i + 9) &&
      getBit(i + 10)
    ) {
      penalty += 40
    }
  }
  return penalty
}

function qrPenaltyScore(modules, size) {
  let score = 0
  // Rule 1: 5+ consecutive same-colored modules in row/col
  for (let r = 0; r < size; r++) {
    let runVal = modules[r][0]
    let runLen = 1
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runVal) {
        runLen += 1
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5)
        runVal = modules[r][c]
        runLen = 1
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5)
  }
  for (let c = 0; c < size; c++) {
    let runVal = modules[0][c]
    let runLen = 1
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runVal) {
        runLen += 1
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5)
        runVal = modules[r][c]
        runLen = 1
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5)
  }
  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c]
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        score += 3
      }
    }
  }
  // Rule 3: 1:1:3:1:1 finder-like pattern preceded or followed by 4 light modules
  for (let r = 0; r < size; r++) {
    score += qrFinderLikeLinePenalty((c) => modules[r][c], size)
  }
  for (let c = 0; c < size; c++) {
    score += qrFinderLikeLinePenalty((r) => modules[r][c], size)
  }
  // Rule 4: dark/light balance
  let dark = 0
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) dark += 1
    }
  }
  const pct = (dark * 100) / (size * size)
  score += Math.floor(Math.abs(pct - 50) / 5) * 10
  return score
}

function qrPlaceFormat(modules, size, mask) {
  const bits = qrFormatBitsM(mask)
  for (let i = 0; i < 15; i++) {
    const bit = ((bits >> i) & 1) === 1
    // Vertical left & top-right
    if (i < 6) modules[i][8] = bit
    else if (i < 8) modules[i + 1][8] = bit
    else modules[size - 15 + i][8] = bit

    // Horizontal top & bottom-left
    if (i < 8) modules[8][size - 1 - i] = bit
    else if (i < 9) modules[8][15 - i] = bit
    else modules[8][14 - i] = bit
  }
}

export function encodeQrMatrix(text) {
  const bytes = encodeUtf8Bytes(text)
  const { version, totalData } = qrSelectVersion(bytes.length)
  const size = version * 4 + 17
  const codewords = qrBuildCodewords(bytes, version, totalData)

  const modules = Array.from({ length: size }, () => new Array(size).fill(false))
  const isFunc = Array.from({ length: size }, () => new Array(size).fill(false))

  const setFunc = (r, c, val) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return
    modules[r][c] = Boolean(val)
    isFunc[r][c] = true
  }

  // Finder patterns + 1-module white separator
  const placeFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr
        const c = left + dc
        if (r < 0 || r >= size || c < 0 || c >= size) continue
        const inBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6
        setFunc(r, c, inBox && (inBorder || inCore))
      }
    }
  }
  placeFinder(0, 0)
  placeFinder(0, size - 7)
  placeFinder(size - 7, 0)

  // Alignment patterns (skip only when overlapping the 3 corner finder patterns;
  // in versions >= 7, edge-center alignment patterns straddle row 6 / col 6 timing lines)
  const alignPos = QR_ALIGNMENT[version]
  for (const ar of alignPos) {
    for (const ac of alignPos) {
      const overlapsFinder =
        (ar <= 8 && ac <= 8) ||
        (ar <= 8 && ac >= size - 8) ||
        (ar >= size - 8 && ac <= 8)
      if (overlapsFinder) continue
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc))
          setFunc(ar + dr, ac + dc, dist !== 1)
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0)
    if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0)
  }

  // Reserve format info areas + dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false)
      setFunc(i, 8, false)
    }
  }
  for (let i = size - 8; i < size; i++) {
    setFunc(8, i, false)
    setFunc(i, 8, false)
  }
  setFunc(4 * version + 9, 8, true)

  // Version info for v7+
  if (version >= 7) {
    const vbits = qrVersionBits(version)
    for (let i = 0; i < 18; i++) {
      const bit = ((vbits >> i) & 1) === 1
      const a = Math.floor(i / 3)
      const b = size - 11 + (i % 3)
      setFunc(a, b, bit)
      setFunc(b, a, bit)
    }
  }

  // Place data bits
  let bitIdx = 0
  const totalBits = codewords.length * 8
  let upward = true
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert
      for (let j = 0; j < 2; j++) {
        const c = right - j
        if (isFunc[r][c]) continue
        let dark = false
        if (bitIdx < totalBits) {
          dark = ((codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1
        }
        modules[r][c] = dark
        bitIdx += 1
      }
    }
    upward = !upward
  }

  // Choose lowest-penalty mask
  let bestMask = 0
  let bestScore = Infinity
  for (let mask = 0; mask < 8; mask++) {
    const candidate = modules.map((row, r) =>
      row.map((val, c) => (isFunc[r][c] ? val : val !== qrMaskBit(mask, r, c)))
    )
    qrPlaceFormat(candidate, size, mask)
    const score = qrPenaltyScore(candidate, size)
    if (score < bestScore) {
      bestScore = score
      bestMask = mask
    }
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!isFunc[r][c] && qrMaskBit(bestMask, r, c)) {
        modules[r][c] = !modules[r][c]
      }
    }
  }
  qrPlaceFormat(modules, size, bestMask)
  return { version, size, modules }
}

export function qrCodeToSvgDataUri(text, pixelSize = 240) {
  const { size, modules } = encodeQrMatrix(text)
  const quiet = 4
  const total = size + quiet * 2
  const paths = []
  for (let r = 0; r < size; r++) {
    let c = 0
    while (c < size) {
      if (!modules[r][c]) {
        c += 1
        continue
      }
      let run = 1
      while (c + run < size && modules[r][c + run]) run += 1
      paths.push(`M${c + quiet} ${r + quiet}h${run}v1h-${run}z`)
      c += run
    }
  }
  const px = Math.max(64, Number(pixelSize) || 240)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#fff"/><path d="${paths.join("")}" fill="#000"/></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
