import {
  checkDriveSpaceEnough,
  cleanMediaTitle,
  fileExt,
  filterVideoFiles,
  formatCapacitySummary,
  formatSpaceFailureError,
  isSpaceErrorText,
  isVideoFilename,
  naturalCompare,
  parseShareLink,
  sanitizePathSegment,
} from "../core.mjs"
import { qrCodeToSvgDataUri } from "../qrcode.mjs"

export const PAN115_UA =
  "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 115Browser/27.0.5"
const PAN115_QRCODE_BASE = "https://qrcodeapi.115.com"
const PAN115_WEBAPI_BASE = "https://webapi.115.com"
const PAN115_PROAPI_BASE = "https://proapi.115.com"
const PAN115_MY_BASE = "https://my.115.com"

const P115_G_KTS = new Uint8Array([
  0xf0, 0xe5, 0x69, 0xae, 0xbf, 0xdc, 0xbf, 0x8a, 0x1a, 0x45, 0xe8, 0xbe, 0x7d, 0xa6, 0x73, 0xb8,
  0xde, 0x8f, 0xe7, 0xc4, 0x45, 0xda, 0x86, 0xc4, 0x9b, 0x64, 0x8b, 0x14, 0x6a, 0xb4, 0xf1, 0xaa,
  0x38, 0x01, 0x35, 0x9e, 0x26, 0x69, 0x2c, 0x86, 0x00, 0x6b, 0x4f, 0xa5, 0x36, 0x34, 0x62, 0xa6,
  0x2a, 0x96, 0x68, 0x18, 0xf2, 0x4a, 0xfd, 0xbd, 0x6b, 0x97, 0x8f, 0x4d, 0x8f, 0x89, 0x13, 0xb7,
  0x6c, 0x8e, 0x93, 0xed, 0x0e, 0x0d, 0x48, 0x3e, 0xd7, 0x2f, 0x88, 0xd8, 0xfe, 0xfe, 0x7e, 0x86,
  0x50, 0x95, 0x4f, 0xd1, 0xeb, 0x83, 0x26, 0x34, 0xdb, 0x66, 0x7b, 0x9c, 0x7e, 0x9d, 0x7a, 0x81,
  0x32, 0xea, 0xb6, 0x33, 0xde, 0x3a, 0xa9, 0x59, 0x34, 0x66, 0x3b, 0xaa, 0xba, 0x81, 0x60, 0x48,
  0xb9, 0xd5, 0x81, 0x9c, 0xf8, 0x6c, 0x84, 0x77, 0xff, 0x54, 0x78, 0x26, 0x5f, 0xbe, 0xe8, 0x1e,
  0x36, 0x9f, 0x34, 0x80, 0x5c, 0x45, 0x2c, 0x9b, 0x76, 0xd5, 0x1b, 0x8f, 0xcc, 0xc3, 0xb8, 0xf5,
])
const P115_G_KEY_L = new Uint8Array([0x78, 0x06, 0xad, 0x4c, 0x33, 0x86, 0x5d, 0x18, 0x4c, 0x01, 0x3f, 0x46])
const P115_RSA_RAND_KEY = new Uint8Array(16)
const P115_RSA_KEY = new Uint8Array([0x8d, 0xa5, 0xa5, 0x8d])
const P115_RSA_MODULUS_HEX =
  "8686980c0f5a24c4b9d43020cd2c22703ff3f450756529058b1cf88f09b8602136477198a6e2683149659bd122c33592fdb5ad47944ad1ea4d36c6b172aad6338c3bb6ac6227502d010993ac967d1aef00f0c8e038de2e4d3bc2ec368af2e9f10a6f1eda4f7262f136420c07c331b871bf139f74f3010e3c4fe57df3afb71683"
const P115_RSA_EXP_HEX = "10001"
const P115_RSA_BLOCK_SIZE = 128
const P115_RSA_CHUNK_SIZE = P115_RSA_BLOCK_SIZE - 11

function pan115Headers(cookie = "", extra = {}) {
  const headers = {
    "User-Agent": PAN115_UA,
    Accept: "application/json, text/plain, */*",
    ...extra,
  }
  if (cookie) headers.Cookie = cookie
  return headers
}

function p115JsonTruthy(v) {
  if (typeof v === "boolean") return v
  if (typeof v === "number") return v !== 0
  if (typeof v === "string") {
    const s = v.trim().toLowerCase()
    return s === "true" || s === "1"
  }
  return false
}

function p115JsonStr(v) {
  if (v === null || v === undefined) return ""
  const s = String(v).trim()
  return s === "<nil>" ? "" : s
}

function parse115VipFlag(v) {
  if (typeof v === "number") return Math.trunc(v)
  if (typeof v === "boolean") return v ? 1 : 0
  if (v && typeof v === "object") {
    if (p115JsonTruthy(v.is_vip) || p115JsonTruthy(v.vip) || Number(v.mark || 0) > 0) {
      return 1
    }
    return 0
  }
  const n = Number(v || 0)
  return Number.isFinite(n) ? Math.trunc(n) : 0
}

export function extract115UIDFromCookie(cookie) {
  for (const part of String(cookie || "").split(";")) {
    const trimmed = part.trim()
    const eq = trimmed.indexOf("=")
    if (eq <= 0) continue
    const k = trimmed.slice(0, eq).trim()
    const v = trimmed.slice(eq + 1).trim()
    if (k.toLowerCase() === "uid") {
      const underscore = v.indexOf("_")
      return underscore >= 0 ? v.slice(0, underscore) : v
    }
  }
  return ""
}

function pan115Sleep(ms) {
  const dur = Math.min(Math.max(0, Number(ms) || 0), 5000)
  if (dur > 0 && typeof host !== "undefined" && typeof host.sleep === "function") {
    host.sleep(dur)
  }
}

async function pan115ReadJson(resp, label) {
  try {
    return await resp.json()
  } catch (err) {
    throw new Error(`${label}: ${String(err?.message || err)}`)
  }
}

function p115SanitizeFolderName(name, maxLen = 60) {
  return sanitizePathSegment(name).slice(0, maxLen).trim()
}

function p115BytesToBase64(bytes) {
  let bin = ""
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i])
  }
  return btoa(bin)
}

function p115Base64ToBytes(b64) {
  const bin = atob(String(b64 || "").trim())
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i)
  }
  return out
}

function p115BytesToHex(bytes) {
  if (!bytes || bytes.length === 0) return "0"
  let hex = ""
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0")
  }
  return hex
}

function p115HexToBytes(hexStr, fixedLen = 0) {
  let clean = String(hexStr || "").trim().replace(/^0x/i, "").toLowerCase()
  if (fixedLen > 0) {
    clean = clean.padStart(fixedLen * 2, "0")
    if (clean.length > fixedLen * 2) {
      clean = clean.slice(clean.length - fixedLen * 2)
    }
    const out = new Uint8Array(fixedLen)
    for (let i = 0; i < fixedLen; i++) {
      out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0
    }
    return out
  }
  if (!clean || /^0+$/.test(clean)) return new Uint8Array(0)
  if (clean.length % 2 === 1) clean = "0" + clean
  const raw = new Uint8Array(clean.length / 2)
  for (let i = 0; i < raw.length; i++) {
    raw[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0
  }
  let start = 0
  while (start < raw.length && raw[start] === 0) start++
  return start === 0 ? raw : raw.subarray(start)
}

function p115NormalizeHexParam(v) {
  if (typeof v === "bigint") return v.toString(16)
  return String(v || "").trim().replace(/^0x/i, "")
}

function p115ModPowBigInt(baseHex, expHex, modHex) {
  let base = BigInt("0x" + (p115NormalizeHexParam(baseHex) || "0"))
  let exp = BigInt("0x" + (p115NormalizeHexParam(expHex) || "0"))
  const mod = BigInt("0x" + (p115NormalizeHexParam(modHex) || "1"))
  if (mod <= 0n) throw new Error("invalid modulus")
  let res = 1n % mod
  base %= mod
  while (exp > 0n) {
    if (exp & 1n) res = (res * base) % mod
    base = (base * base) % mod
    exp >>= 1n
  }
  return res.toString(16)
}

function p115ModPowHex(baseHex, expHex, modHex) {
  const b = p115NormalizeHexParam(baseHex) || "0"
  const e = p115NormalizeHexParam(expHex) || "0"
  const m = p115NormalizeHexParam(modHex)
  if (typeof host !== "undefined" && host?.crypto && typeof host.crypto.modPow === "function") {
    return host.crypto.modPow(b, e, m)
  }
  return p115ModPowBigInt(b, e, m)
}

export function p115RSAGenKey(randKey, skLen) {
  const xorKey = new Uint8Array(skLen)
  let length = skLen * (skLen - 1)
  let index = 0
  for (let i = 0; i < skLen; i++) {
    const x = (randKey[i] + P115_G_KTS[index]) & 0xff
    xorKey[i] = P115_G_KTS[length] ^ x
    length -= skLen
    index += skLen
  }
  return xorKey
}

export function p115XOR(src, key) {
  const out = new Uint8Array(src.length)
  const mod = src.length & 0x03
  for (let i = 0; i < mod; i++) {
    out[i] = src[i] ^ key[i % key.length]
  }
  for (let i = mod; i < src.length; i++) {
    out[i] = src[i] ^ key[(i - mod) % key.length]
  }
  return out
}

export function p115ReverseBytes(bytes) {
  const out = new Uint8Array(bytes.length)
  for (let i = 0; i < bytes.length; i++) {
    out[bytes.length - 1 - i] = bytes[i]
  }
  return out
}

export function p115PadPKCS1v15Deterministic(msg, blockSize = P115_RSA_BLOCK_SIZE) {
  const buf = new Uint8Array(blockSize)
  buf[0] = 0x00
  const padLen = blockSize - 2 - msg.length
  for (let i = 0; i < padLen; i++) {
    buf[1 + i] = 0x02
  }
  buf[1 + padLen] = 0x00
  buf.set(msg, 2 + padLen)
  return buf
}

export function p115RSAEncrypt(plainInput) {
  const plain =
    plainInput instanceof Uint8Array ? plainInput : new TextEncoder().encode(String(plainInput ?? ""))
  const tmp = p115ReverseBytes(p115XOR(plain, P115_RSA_KEY))
  const masked = p115XOR(tmp, P115_G_KEY_L)
  const xorData = new Uint8Array(P115_RSA_RAND_KEY.length + masked.length)
  xorData.set(P115_RSA_RAND_KEY, 0)
  xorData.set(masked, P115_RSA_RAND_KEY.length)

  const blocks = []
  let totalLen = 0
  for (let l = 0; l < xorData.length; l += P115_RSA_CHUNK_SIZE) {
    const r = Math.min(l + P115_RSA_CHUNK_SIZE, xorData.length)
    const padded = p115PadPKCS1v15Deterministic(xorData.subarray(l, r), P115_RSA_BLOCK_SIZE)
    const cHex = p115ModPowHex(p115BytesToHex(padded), P115_RSA_EXP_HEX, P115_RSA_MODULUS_HEX)
    const blk = p115HexToBytes(cHex, P115_RSA_BLOCK_SIZE)
    blocks.push(blk)
    totalLen += blk.length
  }

  const out = new Uint8Array(totalLen)
  let offset = 0
  for (const blk of blocks) {
    out.set(blk, offset)
    offset += blk.length
  }
  return p115BytesToBase64(out)
}

export function p115RSADecryptWithKey(cipherB64, expHex = P115_RSA_EXP_HEX, modHex = P115_RSA_MODULUS_HEX) {
  let raw
  try {
    raw = p115Base64ToBytes(cipherB64)
  } catch (err) {
    throw new Error(`base64 decode 115 data: ${String(err?.message || err)}`)
  }
  if (raw.length === 0 || raw.length % P115_RSA_BLOCK_SIZE !== 0) {
    throw new Error(`invalid 115 rsa ciphertext length: ${raw.length}`)
  }

  const eHex = p115NormalizeHexParam(expHex)
  const mHex = p115NormalizeHexParam(modHex)
  const parts = []
  let totalLen = 0
  for (let l = 0; l < raw.length; l += P115_RSA_BLOCK_SIZE) {
    const cHex = p115BytesToHex(raw.subarray(l, l + P115_RSA_BLOCK_SIZE))
    const pHex = p115ModPowHex(cHex, eHex, mHex)
    const b = p115HexToBytes(pHex, 0)
    const idx = b.indexOf(0x00)
    if (idx < 0) {
      throw new Error("invalid 115 rsa padding")
    }
    const chunk = b.subarray(idx + 1)
    parts.push(chunk)
    totalLen += chunk.length
  }

  const dec = new Uint8Array(totalLen)
  let offset = 0
  for (const chunk of parts) {
    dec.set(chunk, offset)
    offset += chunk.length
  }
  if (dec.length < 16) {
    throw new Error(`115 decrypted payload too short: ${dec.length}`)
  }

  const randKey = dec.subarray(0, 16)
  const keyL = p115RSAGenKey(randKey, 12)
  const tmp = p115ReverseBytes(p115XOR(dec.subarray(16), keyL))
  return p115XOR(tmp, P115_RSA_KEY)
}

export function p115RSADecrypt(cipherB64) {
  return p115RSADecryptWithKey(cipherB64, P115_RSA_EXP_HEX, P115_RSA_MODULUS_HEX)
}

export async function startPan115QRLogin() {
  const resp = await host.fetch(`${PAN115_QRCODE_BASE}/api/1.0/android/1.0/token/`, {
    headers: pan115Headers(),
  })
  const body = await pan115ReadJson(resp, "解析 115 二维码响应失败")
  const uid = p115JsonStr(body?.data?.uid)
  if (!resp.ok || !p115JsonTruthy(body?.state) || !uid) {
    throw new Error(`获取 115 二维码失败: ${body?.message || "未知错误"}`)
  }
  const qrContent = p115JsonStr(body?.data?.qrcode) || `https://115.com/scan/dg-${uid}`
  return {
    provider: "115",
    token: uid,
    extraTime: Number(body?.data?.time || 0),
    extraSign: p115JsonStr(body?.data?.sign),
    qrContent,
    qrImageDataUri: qrCodeToSvgDataUri(qrContent, 240),
    message: "请使用 115 App 扫码登录",
  }
}

async function completePan115QRLogin(uid) {
  const form = new URLSearchParams({ account: String(uid) }).toString()
  const resp = await host.fetch(`${PAN115_QRCODE_BASE}/app/1.0/android/1.0/login/qrcode/`, {
    method: "POST",
    headers: pan115Headers("", { "Content-Type": "application/x-www-form-urlencoded" }),
    body: form,
  })
  const body = await pan115ReadJson(resp, "解析 115 登录结果失败")
  const cookieMap = body?.data?.cookie
  if (!resp.ok || !p115JsonTruthy(body?.state) || !cookieMap || typeof cookieMap !== "object") {
    throw new Error(`115 登录确认失败: ${body?.message || "未知错误"}`)
  }

  const preferredKeys = ["UID", "CID", "SEID", "KID"]
  const parts = []
  const seen = new Set()
  for (const k of preferredKeys) {
    const val = p115JsonStr(cookieMap[k])
    if (val) {
      parts.push(`${k}=${val}`)
      seen.add(k)
    }
  }
  for (const [k, rawVal] of Object.entries(cookieMap)) {
    if (seen.has(k)) continue
    const val = p115JsonStr(rawVal)
    if (val) {
      parts.push(`${k}=${val}`)
    }
  }
  if (parts.length === 0) {
    throw new Error("115 登录确认失败: 未返回 Cookie")
  }
  const cookie = parts.join("; ")
  return verifyPan115Cookie(cookie, p115JsonStr(body?.data?.user_name))
}

export async function pollPan115QRLogin(session) {
  const statusURL =
    `${PAN115_QRCODE_BASE}/get/status/?uid=${encodeURIComponent(session.token || "")}` +
    `&time=${encodeURIComponent(String(session.extraTime || 0))}` +
    `&sign=${encodeURIComponent(session.extraSign || "")}`
  const resp = await host.fetch(statusURL, { headers: pan115Headers() })
  const body = await pan115ReadJson(resp, "解析 115 扫码状态失败")

  if (!resp.ok || !p115JsonTruthy(body?.state)) {
    return { status: "expired", message: "二维码已过期" }
  }

  const code = Number(body?.data?.status ?? -1)
  if (code === 0) {
    return { status: "pending", message: "请使用 115 App 扫码登录" }
  }
  if (code === 1) {
    return { status: "scanned", message: "已扫码，请在 115 App 上点击确认登录" }
  }
  if (code === 2) {
    try {
      const account = await completePan115QRLogin(session.token)
      return { status: "confirmed", message: "115 网盘登录成功", account }
    } catch (err) {
      return { status: "error", message: String(err?.message || err) }
    }
  }
  return {
    status: "expired",
    message: p115JsonStr(body?.data?.msg) || "二维码已取消或过期",
  }
}

export async function verifyPan115Cookie(cookie, hintName = "") {
  const cleanCookie = String(cookie || "").trim()
  if (!cleanCookie) {
    throw new Error("115 Cookie 不能为空")
  }
  const resp = await host.fetch(`${PAN115_MY_BASE}/?ct=ajax&ac=get_user_aq`, {
    headers: pan115Headers(cleanCookie),
  })
  const info = await pan115ReadJson(resp, "解析 115 用户信息失败")
  if (!resp.ok || !p115JsonTruthy(info?.state)) {
    throw new Error("115 登录状态已失效，请重新扫码登录")
  }

  const data = info?.data || {}
  let userId = p115JsonStr(data.uid)
  if (!userId || userId === "0") {
    userId = extract115UIDFromCookie(cleanCookie)
  }
  const nickname =
    p115JsonStr(data.uname) ||
    p115JsonStr(data.user_name) ||
    p115JsonStr(hintName) ||
    "115用户"
  const vipFlag = parse115VipFlag(data.vip)
  let usedBytes = 0
  let totalBytes = 0
  let capText = ""
  try {
    const spaceResp = await host.fetch(`${PAN115_WEBAPI_BASE}/files/index_info`, {
      headers: pan115Headers(cleanCookie),
      timeoutMs: 4000,
    })
    if (spaceResp.ok) {
      const spaceData = await spaceResp.json()
      const si = spaceData?.data?.space_info || {}
      const total = Number(si?.all_total?.size || 0)
      const used = Number(si?.all_use?.size || 0)
      if (total > 0) {
        totalBytes = total
        usedBytes = Math.max(0, used)
        capText = formatCapacitySummary(usedBytes, totalBytes)
      }
    }
  } catch {
    // optional capacity info
  }

  return {
    cookie: cleanCookie,
    userId,
    nickname,
    vipFlag,
    detail: [vipFlag > 0 ? "VIP 用户" : "普通用户", capText].filter(Boolean).join(" · "),
    usedBytes,
    totalBytes,
    updatedAt: Date.now(),
  }
}

export async function pan115ListDir(cookie, cid = "0") {
  const templates = [
    (c, offset) =>
      `${PAN115_PROAPI_BASE}/android/2.0/ufile/files?cid=${encodeURIComponent(c)}&limit=200&offset=${offset}&show_dir=1&aid=1`,
    (c, offset) =>
      `${PAN115_WEBAPI_BASE}/files?cid=${encodeURIComponent(c)}&limit=200&offset=${offset}&show_dir=1&aid=1`,
  ]
  let lastErr = new Error("115 目录读取失败")

  for (const buildUrl of templates) {
    const allEntries = []
    let okEndpoint = false
    for (let offset = 0; offset < 2000; offset += 200) {
      let body
      try {
        const resp = await host.fetch(buildUrl(cid, offset), {
          headers: pan115Headers(cookie),
        })
        body = await pan115ReadJson(resp, "解析 115 目录响应失败")
        if (!resp.ok || !p115JsonTruthy(body?.state)) {
          lastErr = new Error(`115 list dir failed: ${body?.error || resp.status}`)
          okEndpoint = false
          break
        }
      } catch (err) {
        lastErr = err
        okEndpoint = false
        break
      }

      okEndpoint = true
      const dataItems = Array.isArray(body?.data) ? body.data : []
      for (const m of dataItems) {
        if (!m || typeof m !== "object") continue
        const fid = p115JsonStr(m.fid)
        let cidVal = p115JsonStr(m.cid)
        const fcStr = p115JsonStr(m.fc)
        const name = p115JsonStr(m.n) || p115JsonStr(m.fn)
        const pc = p115JsonStr(m.pc)
        const size = Number(m.s || m.fs || 0)
        if (cidVal === "0") cidVal = ""
        const isDir = fcStr === "0" || (fcStr === "" && fid === "" && cidVal !== "")
        const dirCid = cidVal || fid
        allEntries.push({
          fid,
          cid: dirCid,
          name,
          size: Number.isFinite(size) ? size : 0,
          pc,
          dir: isDir,
        })
      }
      if (dataItems.length < 200) break
    }
    if (okEndpoint) return allEntries
  }

  throw lastErr
}

export async function listPan115Folders(account, parentCid = "0", preferredName = "") {
  const effectiveParent = String(parentCid || "0") || "0"
  const entries = await pan115ListDir(account.cookie, effectiveParent)
  const folders = entries
    .filter((e) => e.dir && e.cid && e.cid !== effectiveParent && e.cid !== "0" && e.name)
    .map((e) => ({ id: e.cid, name: e.name }))
  folders.sort(
    (a, b) =>
      Number(b.name === preferredName) - Number(a.name === preferredName) ||
      naturalCompare(a.name, b.name)
  )
  return folders
}

async function pan115EnsureDir(cookie, parentCid = "0", dirName) {
  const effectiveParent = String(parentCid || "0") || "0"
  const cleanName = p115SanitizeFolderName(dirName, 60)
  if (!cleanName) throw new Error("115 目录名不能为空")

  let listErr = null
  try {
    const entries = await pan115ListDir(cookie, effectiveParent)
    const found = entries.find((e) => e.dir && e.name === cleanName && e.cid)
    if (found) return found.cid
  } catch (err) {
    listErr = err
  }

  const resp = await host.fetch(`${PAN115_WEBAPI_BASE}/files/add`, {
    method: "POST",
    headers: pan115Headers(cookie, { "Content-Type": "application/x-www-form-urlencoded" }),
    body: new URLSearchParams({ pid: effectiveParent, cname: cleanName }).toString(),
  })
  const body = await pan115ReadJson(resp, "解析 115 创建目录响应失败")
  const createdCid = p115JsonStr(body?.cid)
  if (createdCid && createdCid !== "0") {
    return createdCid
  }

  try {
    const entries = await pan115ListDir(cookie, effectiveParent)
    const found = entries.find((e) => e.dir && e.name === cleanName && e.cid)
    if (found) return found.cid
  } catch {
    // ignore fallback error
  }

  if (listErr) throw listErr
  if (!p115JsonTruthy(body?.state) && body?.error) {
    throw new Error(`创建 115 目录失败: ${body.error}`)
  }
  throw new Error("无法获取 115 目录 ID")
}

async function pan115SnapShareDir(cookie, shareCode, receiveCode = "", cid = "0") {
  const allItems = []
  let shareTitle = ""

  for (let offset = 0; offset < 1000; offset += 100) {
    const snapUrl =
      `${PAN115_WEBAPI_BASE}/share/snap?share_code=${encodeURIComponent(shareCode)}` +
      `&receive_code=${encodeURIComponent(receiveCode)}` +
      `&cid=${encodeURIComponent(cid)}&limit=100&offset=${offset}`

    let lastErr = null
    let pageItems = null
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) pan115Sleep(attempt * 450)
      try {
        const resp = await host.fetch(snapUrl, { headers: pan115Headers(cookie) })
        const snapBody = await pan115ReadJson(resp, "解析 115 分享信息失败")
        if (!p115JsonTruthy(snapBody?.state)) {
          const errStr = p115JsonStr(snapBody?.error)
          const errno = Number(snapBody?.errno || 0)
          if (errno === 4100012 || errStr.includes("访问码")) {
            throw Object.assign(new Error(`115 分享需要正确的提取码/访问码: ${errStr}`), { fatal: true })
          }
          lastErr = new Error(`115 分享不可用: ${errStr || "分享已失效"}`)
          if (errStr.includes("频繁") || errno === 99) {
            continue
          }
          throw Object.assign(lastErr, { fatal: true })
        }

        if (offset === 0) {
          const si = snapBody?.data?.shareinfo || {}
          const shareState = Number(si.share_state ?? 0)
          const forbidReason = String(si.forbid_reason || "").trim()
          const haveVioFile = Number(si.have_vio_file ?? 0)
          const expireTime = Number(si.expire_time ?? 0)
          const nowSec = Math.floor(Date.now() / 1000)
          if (
            (shareState !== 0 && shareState !== 1) ||
            forbidReason !== "" ||
            haveVioFile !== 0 ||
            (expireTime > 0 && expireTime < nowSec)
          ) {
            throw Object.assign(
              new Error(`115 分享不可用: ${forbidReason || "分享链接已过期或已取消"}`),
              { fatal: true }
            )
          }
        }

        if (!shareTitle) {
          shareTitle = p115JsonStr(snapBody?.data?.shareinfo?.share_title)
        }
        pageItems = Array.isArray(snapBody?.data?.list) ? snapBody.data.list : []
        lastErr = null
        break
      } catch (err) {
        if (err?.fatal) throw err
        lastErr = err instanceof Error ? err : new Error(`请求 115 分享信息失败: ${String(err)}`)
      }
    }

    if (lastErr) {
      if (offset === 0) throw lastErr
      break
    }
    if (pageItems) {
      allItems.push(...pageItems)
      if (pageItems.length < 100) break
    }
  }

  return { shareTitle, items: allItems }
}

function pan115InspectSnapWarning(list) {
  if (!Array.isArray(list) || list.length === 0) return ""
  let hasDir = false
  let hasPlayable = false
  let hasISO = false
  let hasArchive = false

  for (const it of list) {
    if (!it || typeof it !== "object") continue
    const fc = p115JsonStr(it.fc)
    const fid = p115JsonStr(it.fid)
    const cid = p115JsonStr(it.cid)
    const isDir = fc === "0" || (fid === "" && cid !== "" && cid !== "0") || p115JsonStr(it.isfolder) === "1"
    if (isDir) {
      hasDir = true
      continue
    }
    const name = (p115JsonStr(it.n) || p115JsonStr(it.fn)).toLowerCase()
    const ico = p115JsonStr(it.ico).toLowerCase()
    const ext = fileExt(name)
    if (isVideoFilename(name)) {
      hasPlayable = true
    } else if (ext === ".iso" || ico === "iso") {
      hasISO = true
    } else if (ext === ".zip" || ext === ".rar" || ext === ".7z" || ico === "zip" || ico === "rar") {
      hasArchive = true
    }
  }

  if (!hasDir && !hasPlayable) {
    if (hasISO) return "ISO原盘镜像（不支持直连播放）"
    if (hasArchive) return "压缩包资源（不支持直连播放）"
  }
  return ""
}

function pan115ThrowSnapWarningError(warn) {
  if (!warn) return
  if (warn.includes("ISO")) {
    throw new Error("该 115 分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源")
  }
  throw new Error("该 115 分享为压缩包（.zip/.rar），不支持直接播放，请选择非压缩包片源")
}

export async function fetchPan115Quota(cookie) {
  const cleanCookie = String(cookie || "").trim()
  if (!cleanCookie) return null
  try {
    const spaceResp = await host.fetch(`${PAN115_WEBAPI_BASE}/files/index_info?count_space_nums=0`, {
      headers: pan115Headers(cleanCookie),
      timeoutMs: 4000,
    })
    if (!spaceResp?.ok) return null
    const spaceData = await spaceResp.json()
    const si = spaceData?.data?.space_info || {}
    const total = Number(si?.all_total?.size || 0)
    const used = Math.max(0, Number(si?.all_use?.size || 0))
    const freeRaw = Number(si?.all_remain?.size)
    if (!(total > 0)) return null
    return {
      totalBytes: total,
      usedBytes: used,
      freeBytes: Number.isFinite(freeRaw) && freeRaw >= 0 ? freeRaw : Math.max(0, total - used),
    }
  } catch {
    return null
  }
}

export function parsePan115SnapCheckPayload(rawBody) {
  if (!rawBody) return { alive: null, warning: "" }
  let body
  try {
    body = typeof rawBody === "string" ? JSON.parse(rawBody) : rawBody
  } catch {
    return { alive: null, warning: "" }
  }
  if (p115JsonTruthy(body?.state)) {
    const si = body?.data?.shareinfo || {}
    const shareState = Number(si.share_state ?? 0)
    const forbidReason = String(si.forbid_reason || "").trim()
    const haveVio = Number(si.have_vio_file ?? 0)
    const expireTime = Number(si.expire_time ?? 0)
    const nowSec = Math.floor(Date.now() / 1000)
    if (
      (shareState !== 0 && shareState !== 1) ||
      forbidReason !== "" ||
      haveVio !== 0 ||
      (expireTime > 0 && expireTime < nowSec)
    ) {
      return { alive: false, warning: "" }
    }
    let warning = pan115InspectSnapWarning(body?.data?.list)
    if (!warning) {
      const shareTitle = p115JsonStr(si.share_title)
      if (/(?:\.iso\b|\bBDISO\b|原盘\s*ISO)/i.test(shareTitle)) warning = "ISO原盘镜像（不支持直连播放）"
      else if (/\.(?:zip|rar|7z)\b/i.test(shareTitle)) warning = "压缩包资源（不支持直连播放）"
    }
    return { alive: true, warning }
  }
  const errno = Number(body?.errno || 0)
  const errStr = p115JsonStr(body?.error)
  if (
    errno === 4100008 ||
    errno === 4100010 ||
    errno === 4100012 ||
    errno === 4100018 ||
    errno === 4100026 ||
    /失效|取消|过期|不存在|违规|访问码|提取码|关闭/.test(errStr)
  ) {
    return { alive: false, warning: "" }
  }
  return { alive: null, warning: "" }
}

export async function pan115BatchCheckSharesAlive(entries, cookie = "") {
  if (!Array.isArray(entries) || entries.length === 0) return []
  const results = entries.map(() => ({ alive: null, warning: "" }))
  const pending = []
  for (let i = 0; i < entries.length; i++) {
    const parsed = parseShareLink(entries[i]?.link || "", entries[i]?.password || "")
    if (!parsed || parsed.provider !== "115" || !parsed.shareId) {
      results[i] = { alive: false, warning: "" }
      continue
    }
    const url =
      `${PAN115_WEBAPI_BASE}/share/snap?share_code=${encodeURIComponent(parsed.shareId)}` +
      `&receive_code=${encodeURIComponent(parsed.password || "")}&cid=0&limit=20&offset=0`
    pending.push({ idx: i, url })
  }
  const headers = pan115Headers(cookie)
  for (let start = 0; start < pending.length; start += 8) {
    const slice = pending.slice(start, start + 8)
    let slots = []
    try {
      slots = await host.fetch(
        slice.map((x) => ({
          url: x.url,
          method: "GET",
          headers,
          timeoutMs: 2500,
        }))
      )
    } catch {
      continue
    }
    if (!Array.isArray(slots)) continue
    for (let j = 0; j < slice.length; j++) {
      const slot = slots[j]
      if (!slot || slot.error) continue
      try {
        const raw = typeof slot.text === "function" ? await slot.text() : slot.body || ""
        if (raw) {
          results[slice[j].idx] = parsePan115SnapCheckPayload(raw)
        }
      } catch {
        // leave unknown
      }
    }
  }
  return results
}

export async function transferPan115Share(account, { shareId, password = "", rootDirName = "", title = "" }) {
  const cookie = account?.cookie
  if (!cookie) throw new Error("115 未登录")

  const snapRoot = await pan115SnapShareDir(cookie, shareId, password || "", "0")
  const snapList = snapRoot.items
  if (snapList.length === 0) {
    throw new Error("该分享已失效，文件已被分享者删除")
  }

  pan115ThrowSnapWarningError(pan115InspectSnapWarning(snapList))

  let estimatedBytes = 0
  for (const it of snapList) {
    const sz = Number(it?.s || it?.size || 0)
    if (sz > 0) estimatedBytes += sz
  }

  // Peek 1 level inside single-folder share to catch ISO/archive wrapped shares before receiving
  if (snapList.length === 1) {
    const only = snapList[0]
    const fc = p115JsonStr(only?.fc)
    const fid = p115JsonStr(only?.fid)
    let cid = p115JsonStr(only?.cid)
    if (cid === "0") cid = ""
    const isOnlyDir = fc === "0" || (fid === "" && cid !== "") || p115JsonStr(only?.isfolder) === "1"
    const subCid = cid || fid
    if (isOnlyDir && subCid && subCid !== "0") {
      try {
        const subSnap = await pan115SnapShareDir(cookie, shareId, password || "", subCid)
        for (const sit of subSnap.items || []) {
          const sz = Number(sit?.s || sit?.size || 0)
          if (sz > 0) estimatedBytes += sz
        }
        pan115ThrowSnapWarningError(pan115InspectSnapWarning(subSnap.items))
      } catch (err) {
        if (String(err?.message || "").includes("ISO") || String(err?.message || "").includes("压缩包")) {
          throw err
        }
      }
    }
  }

  const preQuota = await fetchPan115Quota(cookie)
  checkDriveSpaceEnough("115 网盘", preQuota, estimatedBytes)

  const fileIds = []
  for (const it of snapList) {
    const id = p115JsonStr(it?.fid) || p115JsonStr(it?.cid)
    if (id && id !== "0") fileIds.push(id)
  }
  if (fileIds.length === 0) {
    throw new Error("该分享已失效，文件已被分享者删除")
  }

  const shareTitle = snapRoot.shareTitle || title || shareId
  const effectiveRootName = p115SanitizeFolderName(rootDirName || "懒猫影视转存", 60) || "懒猫影视转存"
  let rootCid = account.transferRootName === effectiveRootName ? String(account.transferRootCid || "") : ""
  if (rootCid) {
    try {
      await pan115ListDir(cookie, rootCid)
    } catch {
      rootCid = ""
    }
  }
  if (!rootCid) {
    rootCid = await pan115EnsureDir(cookie, "0", effectiveRootName)
  }

  const shortCode = shareId.length > 6 ? shareId.slice(0, 6) : shareId
  const cleaned = cleanMediaTitle(title || shareTitle)
  const subBase = p115SanitizeFolderName(cleaned.title || title || shareTitle || shareId, 45) || shareId
  const subName = `${subBase}_${shortCode}`

  let targetCid = ""
  try {
    targetCid = await pan115EnsureDir(cookie, rootCid, subName)
  } catch {
    rootCid = await pan115EnsureDir(cookie, "0", effectiveRootName)
    targetCid = await pan115EnsureDir(cookie, rootCid, subName)
  }

  let existingFiles = []
  try {
    existingFiles = await listPan115FilesRecursive(account, targetCid)
  } catch {
    existingFiles = []
  }
  const existingVideos = filterVideoFiles(existingFiles)
  if (existingVideos.length > 0) {
    const isSnapDir = (it) => {
      const fc = p115JsonStr(it?.fc)
      const fid = p115JsonStr(it?.fid)
      const cid = p115JsonStr(it?.cid)
      return fc === "0" || (fid === "" && cid !== "" && cid !== "0") || p115JsonStr(it?.isfolder) === "1"
    }
    const snapName = (it) => p115JsonStr(it?.n) || p115JsonStr(it?.fn)
    const hasShareSubdirs = snapList.some(isSnapDir)
    const expectedRootVideos = snapList.filter((it) => !isSnapDir(it) && isVideoFilename(snapName(it))).length
    let reusable = !hasShareSubdirs && (existingFiles.length >= fileIds.length || existingVideos.length >= Math.max(1, expectedRootVideos))
    if (!reusable && hasShareSubdirs) {
      try {
        const topEntries = await pan115ListDir(cookie, targetCid)
        const topNames = new Set(topEntries.map((e) => e.name))
        reusable = snapList
          .filter((it) => isSnapDir(it) || isVideoFilename(snapName(it)))
          .every((it) => topNames.has(snapName(it)))
      } catch {
        reusable = false
      }
    }
    if (reusable) {
      return {
        rootCid,
        rootDirName: effectiveRootName,
        targetDirId: targetCid,
        shareTitle,
        existingVideos,
      }
    }
  }

  for (let start = 0; start < fileIds.length; start += 100) {
    const batch = fileIds.slice(start, start + 100)
    const form = new URLSearchParams({
      share_code: shareId,
      receive_code: password || "",
      file_id: batch.join(","),
      cid: targetCid,
    }).toString()

    let recvErr = null
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) pan115Sleep(attempt * 500)
      try {
        const resp = await host.fetch(`${PAN115_WEBAPI_BASE}/share/receive`, {
          method: "POST",
          headers: pan115Headers(cookie, { "Content-Type": "application/x-www-form-urlencoded" }),
          body: form,
        })
        const recvBody = await pan115ReadJson(resp, "解析 115 转存响应失败")
        if (p115JsonTruthy(recvBody?.state)) {
          recvErr = null
          break
        }
        const errno = Number(recvBody?.errno || 0)
        const errText = p115JsonStr(recvBody?.error)
        if (
          errno === 20004 ||
          errno === 4100024 ||
          errText.includes("已接收") ||
          errText.includes("重复") ||
          errText.includes("已存在") ||
          errText.includes("同名")
        ) {
          recvErr = null
          break
        }
        if (isSpaceErrorText(errText) || errno === 20019 || errno === 20013) {
          const freshQuota = await fetchPan115Quota(cookie)
          throw Object.assign(
            new Error(formatSpaceFailureError("115 网盘", freshQuota, errText)),
            { fatal: true }
          )
        }
        recvErr = new Error(`115 转存失败: ${errText || `errno=${errno}`}`)
        if (errText.includes("频繁") || errno === 99) {
          continue
        }
        break
      } catch (err) {
        if (err?.fatal) throw err
        recvErr = err instanceof Error ? err : new Error(`115 转存请求失败: ${String(err)}`)
      }
    }

    if (recvErr && !existingFiles.some((f) => isVideoFilename(f.filename))) {
      throw recvErr
    }
  }

  return {
    rootCid,
    rootDirName: effectiveRootName,
    targetDirId: targetCid,
    shareTitle,
  }
}

export async function listPan115FilesRecursive(account, startCid = "0", maxDepth = 6, maxFiles = 2000) {
  const cookie = account?.cookie
  if (!cookie) throw new Error("115 未登录")

  const files = []
  const queue = [{ cid: String(startCid || "0"), relDir: "", depth: 0 }]

  while (queue.length > 0 && files.length < maxFiles) {
    const current = queue.shift()
    let entries = []
    try {
      entries = await pan115ListDir(cookie, current.cid)
    } catch (err) {
      if (current.depth === 0) throw err
      continue
    }
    for (const e of entries) {
      if (e.dir && e.cid) {
        if (current.depth < maxDepth) {
          queue.push({
            cid: e.cid,
            relDir: current.relDir ? `${current.relDir}/${e.name}` : e.name,
            depth: current.depth + 1,
          })
        }
      } else if (!e.dir && e.pc) {
        files.push({
          fid: e.pc,
          pickcode: e.pc,
          filename: e.name,
          size: e.size,
          relDir: current.relDir,
        })
        if (files.length >= maxFiles) break
      }
    }
  }

  return files
}

export async function listPan115VideosRecursive(account, startCid = "0", maxDepth = 6) {
  const allFiles = await listPan115FilesRecursive(account, startCid, maxDepth)
  return allFiles.filter((f) => isVideoFilename(f.filename))
}

export function classifyPan115NonVideoError(allFiles) {
  const list = Array.isArray(allFiles) ? allFiles : []
  if (list.some((f) => fileExt(f.filename) === ".iso")) {
    return "该 115 分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源"
  }
  if (list.some((f) => [".zip", ".rar", ".7z"].includes(fileExt(f.filename)))) {
    return "该 115 分享为压缩包（.zip/.rar），无法直接播放，请切换其他片源"
  }
  return "115 转存成功，但目录内未找到可播放的视频文件（可能为纯字幕或刮削附件）"
}

export async function getPan115DownloadUrl(account, pickcode, clientUA = "") {
  const cookie = account?.cookie
  if (!cookie) throw new Error("115 未登录")
  const pc = String(pickcode || "").trim()
  if (!pc) throw new Error("缺少 115 pickcode")

  const effectiveUA = String(clientUA || "").trim() || PAN115_UA
  const uidStr = p115JsonStr(account.userId) || extract115UIDFromCookie(cookie)
  const payloadObj = { pickcode: pc }
  if (/^\d+$/.test(uidStr) && Number(uidStr) > 0) {
    payloadObj.user_id = Number(uidStr)
  }

  const encrypted = p115RSAEncrypt(JSON.stringify(payloadObj))
  const form = new URLSearchParams({ data: encrypted }).toString()

  let lastErr = new Error("115 获取直链失败")
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) pan115Sleep(attempt * 450)
    try {
      const resp = await host.fetch(`${PAN115_PROAPI_BASE}/app/chrome/downurl`, {
        method: "POST",
        headers: {
          Cookie: cookie,
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": effectiveUA,
          Accept: "application/json, text/plain, */*",
        },
        body: form,
      })
      const body = await pan115ReadJson(resp, "解析 115 直链响应失败")
      if (!resp.ok || !p115JsonTruthy(body?.state) || !body?.data) {
        lastErr = new Error(`115 获取直链失败: ${body?.error || body?.msg || resp.status}`)
        continue
      }

      const decryptedBytes = p115RSADecrypt(body.data)
      const decoded = JSON.parse(new TextDecoder().decode(decryptedBytes))
      let dlUrl = ""
      let fileName = ""
      let fileSize = 0

      if (decoded && typeof decoded === "object") {
        for (const entry of Object.values(decoded)) {
          if (!entry || typeof entry !== "object") continue
          if (entry.url && typeof entry.url === "object") {
            dlUrl = p115JsonStr(entry.url.url)
          } else if (typeof entry.url === "string") {
            dlUrl = entry.url.trim()
          }
          if (dlUrl) {
            fileName = p115JsonStr(entry.file_name)
            fileSize = Number(entry.file_size || entry.size || 0)
            break
          }
        }
      }

      if (!dlUrl) {
        lastErr = new Error("115 未返回有效下载地址")
        continue
      }

      return {
        url: dlUrl,
        headers: { "User-Agent": effectiveUA },
        size: Number.isFinite(fileSize) ? fileSize : 0,
        filename: fileName,
      }
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err))
    }
  }

  throw lastErr
}
