import assert from "node:assert/strict"
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import vm from "node:vm"
import {
  buildStrmTarget,
  classifyTransferVideos,
  cleanMediaTitle,
  dedupDuplicateVideoCopies,
  parseSeasonEpisode,
  parseShareLink,
  sanitizePathSegment,
} from "../src/core.mjs"
import {
  getGuangyaDownloadUrl,
  listGuangyaVideosRecursive,
  transferGuangyaShare,
} from "../src/providers/guangya.mjs"
import { listQuarkVideosRecursive, transferQuarkShare } from "../src/providers/quark.mjs"
import {
  PAN115_UA,
  extract115UIDFromCookie,
  getPan115DownloadUrl,
  listPan115FilesRecursive,
  p115RSADecrypt,
  p115RSADecryptWithKey,
  p115RSAEncrypt,
  p115RSAGenKey,
  p115ReverseBytes,
  p115XOR,
  pollPan115QRLogin,
  startPan115QRLogin,
  transferPan115Share,
  verifyPan115Cookie,
} from "../src/providers/pan115.mjs"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

function modPowBigInt(baseHex, expHex, modHex) {
  let base = BigInt("0x" + (String(baseHex || "0").replace(/^0x/i, "") || "0"))
  let exp = BigInt("0x" + (String(expHex || "0").replace(/^0x/i, "") || "0"))
  const mod = BigInt("0x" + (String(modHex || "1").replace(/^0x/i, "") || "1"))
  let res = 1n % mod
  base %= mod
  while (exp > 0n) {
    if (exp & 1n) res = (res * base) % mod
    base = (base * base) % mod
    exp >>= 1n
  }
  return res.toString(16)
}

function makeMockServer115Cipher(privKey, plainObj) {
  const plainBytes = new TextEncoder().encode(JSON.stringify(plainObj))
  const randKey = Buffer.from("0123456789abcdef")
  const p115RSAKey = Buffer.from([0x8d, 0xa5, 0xa5, 0x8d])
  const keyL = p115RSAGenKey(randKey, 12)
  const tmp = p115ReverseBytes(p115XOR(plainBytes, p115RSAKey))
  const payload = Buffer.concat([randKey, Buffer.from(p115XOR(tmp, keyL))])

  const jwk = privKey.export({ format: "jwk" })
  const dHex = Buffer.from(jwk.d, "base64url").toString("hex")
  const nHex = Buffer.from(jwk.n, "base64url").toString("hex")
  const eHex = Buffer.from(jwk.e, "base64url").toString("hex")

  const blockSize = 128
  const chunks = []
  for (let l = 0; l < payload.length; l += 117) {
    const slice = payload.subarray(l, Math.min(l + 117, payload.length))
    const buf = Buffer.alloc(blockSize)
    buf[0] = 0x00
    const padLen = blockSize - 2 - slice.length
    buf.fill(0x02, 1, 1 + padLen)
    buf[1 + padLen] = 0x00
    slice.copy(buf, 2 + padLen)
    const cHex = modPowBigInt(buf.toString("hex"), dHex, nHex).padStart(blockSize * 2, "0")
    chunks.push(Buffer.from(cHex, "hex"))
  }

  return {
    cipherB64: Buffer.concat(chunks).toString("base64"),
    eHex,
    nHex,
  }
}

function makeFetchResponse(jsonBody, { ok = true, status = 200, url = "", setCookies = [] } = {}) {
  const rawBody = typeof jsonBody === "string" ? jsonBody : JSON.stringify(jsonBody)
  return {
    ok,
    status,
    url,
    headers: {
      get: () => null,
      raw: () => ({}),
      setCookies: () => setCookies,
    },
    setCookies,
    async text() {
      return rawBody
    },
    async json() {
      return JSON.parse(rawBody)
    },
  }
}

test("cleanMediaTitle & parseSeasonEpisode normalize noisy titles", () => {
  const { title, year } = cleanMediaTitle("【4K杜比视界】沙丘2 (2024) REMUX 中字")
  assert.equal(title, "沙丘2")
  assert.equal(year, 2024)

  assert.equal(cleanMediaTitle("狄仁杰之通天帝国 简介：武则天登基前，洛阳发生离奇自焚案").title, "狄仁杰之通天帝国")
  assert.equal(cleanMediaTitle("狄仁杰之通天帝国 简介 武则天登基前").title, "狄仁杰之通天帝国")
  assert.equal(cleanMediaTitle("狄仁杰之通天帝国 (2010) 介绍：徐克执导，2024年重映").title, "狄仁杰之通天帝国")
  assert.equal(cleanMediaTitle("狄仁杰之通天帝国 (2010) 介绍：徐克执导，2024年重映").year, 2010)

  assert.deepEqual(parseSeasonEpisode("Severance.S02E05.2160p.WEB-DL.mkv"), { season: 2, episode: 5 })
  assert.deepEqual(parseSeasonEpisode("第2季第12集.mp4"), { season: 2, episode: 12 })
})

test("sanitizePathSegment & buildStrmTarget cap UTF-8 byte length below filesystem limit", () => {
  const longZh = "狄仁杰之通天帝国".repeat(20) // 160 chars = 480 UTF-8 bytes
  const seg = sanitizePathSegment(longZh)
  const segBytes = Buffer.byteLength(seg, "utf8")
  assert.ok(segBytes > 0 && segBytes <= 100, `expected <= 100 bytes, got ${segBytes}`)
  assert.equal(seg.includes("\uFFFD"), false)

  const target = buildStrmTarget({
    baseDir: "云盘影视",
    mediaType: "movie",
    title: longZh,
    year: 2010,
    tmdbId: 49013,
    originalFilename: "movie.mkv",
  })
  for (const part of target.path.split("/")) {
    assert.ok(Buffer.byteLength(part, "utf8") <= 255, `segment exceeds 255 bytes: ${part}`)
  }
})

test("buildStrmTarget produces movie and tv paths", () => {
  const movie = buildStrmTarget({
    baseDir: "云盘影视",
    provider: "quark",
    mediaType: "movie",
    title: "沙丘2",
    year: 2024,
    tmdbId: 693134,
    originalFilename: "Dune.Part.Two.2024.2160p.mkv",
  })
  assert.equal(movie.path, "云盘影视/夸克网盘/沙丘2 (2024)/沙丘2 (2024).strm")
  assert.equal(movie.streamSuffix, "沙丘2 (2024).mkv")

  const tv = buildStrmTarget({
    baseDir: "云盘影视",
    provider: "115",
    mediaType: "tv",
    title: "人生切割术",
    year: 2022,
    tmdbId: 95396,
    season: 2,
    episode: 5,
    originalFilename: "ep05.mp4",
  })
  assert.equal(tv.path, "云盘影视/115网盘/人生切割术 (2022)/Season 02/人生切割术 S02E05.strm")
})

test("parseShareLink supports quark, 115 domains, and guangya", () => {
  assert.deepEqual(parseShareLink("https://pan.quark.cn/s/abc12345 提取码：9xYz"), {
    provider: "quark",
    shareId: "abc12345",
    password: "9xYz",
    rawUrl: "https://pan.quark.cn/s/abc12345",
  })
  assert.deepEqual(parseShareLink("https://115.com/s/sw123456?password=abcd"), {
    provider: "115",
    shareId: "sw123456",
    password: "abcd",
    rawUrl: "https://115.com/s/sw123456?password=abcd",
  })
  assert.deepEqual(parseShareLink("https://115cdn.com/s/sw987654 访问码: wxyz"), {
    provider: "115",
    shareId: "sw987654",
    password: "wxyz",
    rawUrl: "https://115cdn.com/s/sw987654",
  })
  assert.deepEqual(parseShareLink("https://anxia.com/s/swanxia?receive_code=1122"), {
    provider: "115",
    shareId: "swanxia",
    password: "1122",
    rawUrl: "https://anxia.com/s/swanxia?receive_code=1122",
  })
  assert.deepEqual(parseShareLink("https://www.guangyapan.com/share/gy_9988?pwd=4321"), {
    provider: "guangya",
    shareId: "gy_9988",
    password: "4321",
    rawUrl: "https://www.guangyapan.com/share/gy_9988?pwd=4321",
  })
})

test("p115 RSA cipher matches Python/Go reference vector and decrypts roundtrip", () => {
  const plain = '{"pickcode":"abc123def456","user_id":12345678}'
  const expectedFromPython =
    "UrwIuvKyPs6A1lBtQ7wKutx9JXriFVaIlKhPjPDC8PMB6RTB2sKagRHSQQnlFYlJCRGI9MjcvROBn9wpqizaoMNTEyVLTfnjo23xPrqYiijFlDkMXT6ChRc7njdObgqo4bubMVu8oK3XXWASVH5Bxz207Lg9CEjAEiKwyTWDfKQ="

  // 1. JS BigInt fallback without host.crypto
  const prevHost = globalThis.host
  delete globalThis.host
  try {
    assert.equal(p115RSAEncrypt(plain), expectedFromPython)
  } finally {
    if (prevHost !== undefined) globalThis.host = prevHost
  }

  // 2. Delegating modular exponentiation via host.crypto.modPow
  let modPowCalls = 0
  globalThis.host = {
    crypto: {
      modPow(baseHex, expHex, modHex) {
        modPowCalls += 1
        return modPowBigInt(baseHex, expHex, modHex)
      },
    },
  }
  try {
    assert.equal(p115RSAEncrypt(plain), expectedFromPython)
    assert.ok(modPowCalls >= 1)

    const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 1024 })
    const respObj = {
      12345: {
        file_name: "Dune.Part.Two.2024.2160p.DV.HDR.mkv",
        url: { url: "https://cdn.115.com/download/direct" },
      },
    }
    const { cipherB64, eHex, nHex } = makeMockServer115Cipher(privateKey, respObj)
    const decryptedBytes = p115RSADecryptWithKey(cipherB64, eHex, nHex)
    assert.deepEqual(JSON.parse(new TextDecoder().decode(decryptedBytes)), respObj)
  } finally {
    if (prevHost === undefined) delete globalThis.host
    else globalThis.host = prevHost
  }
})

test("pan115 QR login, cookie verify, share pre-check, transfer, list, and downurl", async () => {
  const prevHost = globalThis.host
  try {
    let qrStage = 0
    let receiveCalls = 0
    let lastDownUrlUA = ""
    let lastDownUrlData = ""
    const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 1024 })
    const downRespObj = {
      999: {
        file_name: "Severance.S02E05.mkv",
        file_size: 4294967296,
        url: { url: "https://cdnfhnfile.115cdn.net/video/direct.mkv?t=1" },
      },
    }
    const { cipherB64, eHex, nHex } = makeMockServer115Cipher(privateKey, downRespObj)
    const cipherHex = Buffer.from(cipherB64, "base64").toString("hex")

    globalThis.host = {
      sleep() {},
      qrcode: {
        toDataURI(text) {
          return `data:image/png;base64,${Buffer.from(text).toString("base64")}`
        },
      },
      crypto: {
        modPow(baseHex, expHex, modHex) {
          if (expHex === "10001" && cipherHex.includes(baseHex.padStart(256, "0"))) {
            return modPowBigInt(baseHex, eHex, nHex)
          }
          return modPowBigInt(baseHex, expHex, modHex)
        },
      },
      async fetch(rawUrl, init = {}) {
        const u = new URL(rawUrl)
        if (u.hostname === "qrcodeapi.115.com" && u.pathname === "/api/1.0/android/1.0/token/") {
          return makeFetchResponse({
            state: 1,
            data: { uid: "qr_uid_1", time: 1700000100, sign: "sig123", qrcode: "https://115.com/scan/dg-qr_uid_1" },
          })
        }
        if (u.hostname === "qrcodeapi.115.com" && u.pathname === "/get/status/") {
          qrStage += 1
          if (qrStage === 1) return makeFetchResponse({ state: 1, data: { status: 0 } })
          if (qrStage === 2) return makeFetchResponse({ state: 1, data: { status: 1 } })
          return makeFetchResponse({ state: 1, data: { status: 2 } })
        }
        if (u.hostname === "qrcodeapi.115.com" && u.pathname === "/app/1.0/android/1.0/login/qrcode/") {
          return makeFetchResponse({
            state: 1,
            data: {
              user_name: "115影迷",
              cookie: { UID: "887766_A1_1", CID: "cid1", SEID: "seid1", KID: "kid1" },
            },
          })
        }
        if (u.hostname === "my.115.com") {
          assert.match(init.headers.Cookie, /UID=887766_A1_1/)
          return makeFetchResponse({
            state: true,
            data: { uid: 0, uname: "115影迷", vip: { is_vip: true } },
          })
        }
        if (u.hostname === "webapi.115.com" && u.pathname === "/share/snap") {
          const shareCode = u.searchParams.get("share_code")
          const cid = u.searchParams.get("cid")
          if (shareCode === "swiso") {
            if (cid === "0") {
              return makeFetchResponse({
                state: true,
                data: {
                  shareinfo: { share_title: "某电影原盘", share_state: 1 },
                  list: [{ fc: "0", cid: "dir_iso", n: "BDMV目录" }],
                },
              })
            }
            return makeFetchResponse({
              state: true,
              data: {
                shareinfo: { share_title: "某电影原盘", share_state: 1 },
                list: [{ fc: "1", fid: "f_iso", n: "Movie.2024.iso", ico: "iso" }],
              },
            })
          }
          return makeFetchResponse({
            state: true,
            data: {
              shareinfo: { share_title: "人生切割术 S02", share_state: 1 },
              list: [{ fc: "0", cid: "share_dir_1", n: "Severance.S02" }],
            },
          })
        }
        if (u.hostname === "proapi.115.com" && u.pathname === "/android/2.0/ufile/files") {
          const cid = u.searchParams.get("cid")
          if (cid === "0") {
            return makeFetchResponse({ state: true, data: [] })
          }
          if (cid === "root_cid") {
            return makeFetchResponse({ state: true, data: [] })
          }
          if (cid === "target_cid") {
            return makeFetchResponse({
              state: true,
              data: [
                { fc: "0", fid: "sub_folder_1", n: "Season 02" },
                { fc: "1", fid: "f_ad", n: "关注公众号.txt", pc: "pc_txt", s: 128 },
              ],
            })
          }
          if (cid === "sub_folder_1") {
            // Simulate proapi failure so webapi fallback is exercised too!
            return makeFetchResponse({ state: false, error: "fallback to webapi" })
          }
          return makeFetchResponse({ state: true, data: [] })
        }
        if (u.hostname === "webapi.115.com" && u.pathname === "/files") {
          const cid = u.searchParams.get("cid")
          if (cid === "sub_folder_1") {
            return makeFetchResponse({
              state: true,
              data: [{ cid: "sub_folder_1", fid: "f_ep5", fn: "Severance.S02E05.mkv", pc: "pc_ep5", fs: 4294967296 }],
            })
          }
          return makeFetchResponse({ state: true, data: [] })
        }
        if (u.hostname === "webapi.115.com" && u.pathname === "/files/add") {
          const params = new URLSearchParams(init.body)
          const pid = params.get("pid")
          return makeFetchResponse({ state: true, cid: pid === "0" ? "root_cid" : "target_cid" })
        }
        if (u.hostname === "webapi.115.com" && u.pathname === "/share/receive") {
          receiveCalls += 1
          const params = new URLSearchParams(init.body)
          if (params.get("share_code") === "swdup") {
            return makeFetchResponse({ state: false, errno: 20004, error: "文件已接收" })
          }
          return makeFetchResponse({ state: true })
        }
        if (u.hostname === "proapi.115.com" && u.pathname === "/app/chrome/downurl") {
          lastDownUrlUA = init.headers["User-Agent"]
          lastDownUrlData = new URLSearchParams(init.body).get("data")
          return makeFetchResponse({ state: true, data: cipherB64 })
        }
        throw new Error(`unexpected fetch ${rawUrl}`)
      },
    }

    assert.equal(extract115UIDFromCookie("UID=887766_A1_1; CID=1"), "887766")

    const qr = await startPan115QRLogin()
    assert.equal(qr.provider, "115")
    assert.equal(qr.token, "qr_uid_1")

    assert.equal((await pollPan115QRLogin(qr)).status, "pending")
    assert.equal((await pollPan115QRLogin(qr)).status, "scanned")
    const confirmed = await pollPan115QRLogin(qr)
    assert.equal(confirmed.status, "confirmed")
    assert.equal(confirmed.account.userId, "887766")
    assert.equal(confirmed.account.nickname, "115影迷")
    assert.equal(confirmed.account.vipFlag, 1)

    const verified = await verifyPan115Cookie("UID=887766_A1_1; CID=cid1; SEID=seid1")
    assert.equal(verified.userId, "887766")

    // Folder-wrapped ISO pre-check must reject before calling /share/receive
    await assert.rejects(
      transferPan115Share(confirmed.account, { shareId: "swiso", password: "", rootDirName: "懒猫影视转存" }),
      /ISO 镜像/
    )
    assert.equal(receiveCalls, 0)

    const tr = await transferPan115Share(confirmed.account, {
      shareId: "swsev02",
      password: "abcd",
      rootDirName: "懒猫影视转存",
    })
    assert.equal(tr.rootCid, "root_cid")
    assert.equal(tr.targetDirId, "target_cid")
    assert.equal(receiveCalls, 1)

    // Duplicate receive (errno 20004) succeeds idempotently
    await transferPan115Share(confirmed.account, {
      shareId: "swdup",
      password: "",
      rootDirName: "懒猫影视转存",
    })
    assert.equal(receiveCalls, 2)

    const files = await listPan115FilesRecursive(confirmed.account, "target_cid")
    assert.equal(files.length, 2)
    assert.equal(files[1].fid, "pc_ep5")
    assert.equal(files[1].filename, "Severance.S02E05.mkv")
    assert.equal(files[1].relDir, "Season 02")

    // Test real-key RSA encryption vs 115 reference vector (restore standard modPow temporarily)
    const origModPow = globalThis.host.crypto.modPow
    globalThis.host.crypto.modPow = modPowBigInt
    const expectedEnc = p115RSAEncrypt(JSON.stringify({ pickcode: "pc_ep5", user_id: 887766 }))
    globalThis.host.crypto.modPow = origModPow

    const dl = await getPan115DownloadUrl(confirmed.account, "pc_ep5", "lzc-player/1.0")
    assert.equal(lastDownUrlUA, "lzc-player/1.0")
    assert.equal(lastDownUrlData, expectedEnc)
    assert.equal(dl.url, "https://cdnfhnfile.115cdn.net/video/direct.mkv?t=1")
    assert.equal(dl.headers["User-Agent"], "lzc-player/1.0")
    assert.equal(dl.size, 4294967296)

    // Default UA fallback when clientUA is empty
    await getPan115DownloadUrl(confirmed.account, "pc_ep5", "")
    assert.equal(lastDownUrlUA, PAN115_UA)
  } finally {
    if (prevHost === undefined) delete globalThis.host
    else globalThis.host = prevHost
  }
})

test("built dist/backend.js runs end-to-end 115 workflow in QuickJS-like sandbox and dist/ui.mjs exports register", async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "plugin.json"), "utf8"))
  assert.ok(Array.isArray(manifest.permissions))
  assert.ok(manifest.permissions.includes("home:write"))
  assert.ok(manifest.permissions.includes("network"))
  assert.equal(manifest.permissions.includes("network:private"), false)
  assert.ok(manifest.permissions.includes("background"))
  assert.ok(manifest.permissions.includes("media:read"))
  assert.ok(manifest.permissions.includes("library:manage"))
  assert.equal(manifest.contributes?.["ui.page"], undefined)
  assert.equal(manifest.contributes?.["ui.slot"], undefined)
  assert.ok(manifest.permissions.includes("storage"))

  const backendBundle = fs.readFileSync(path.join(ROOT, "dist/backend.js"), "utf8")
  assert.doesNotMatch(backendBundle, /host\.ext\.userHome/)
  assert.doesNotMatch(backendBundle, /host\.qrcode\b/)
  assert.doesNotMatch(backendBundle, /host\.fetch\.all\b/)
  assert.doesNotMatch(backendBundle, /host\.serve\.revoke\b/)
  const uiBundle = fs.readFileSync(path.join(ROOT, "dist/ui.mjs"), "utf8")

  // Validate dist/ui.mjs structure and execute register(ctx) with Vue stubs
  assert.ok(/\bexport\s*\{[^}]*\bregister\b/.test(uiBundle) || /^export\s+function\s+register\b/m.test(uiBundle))
  assert.doesNotMatch(uiBundle, /from\s+["']\./m)
  const uiNoImport = uiBundle
    .replace(/^import\s+\{[\s\S]*?\}\s+from\s+["']vue["'];?\s*/m, "")
    .replace(/\bexport\s*\{[^}]*\};?\s*$/m, "")
    .replace(/^export\s+default\s+register;?\s*$/m, "")
    .replace(/^export\s+function\s+register\b/m, "function register")
  const uiSandbox = {
    DOMException: globalThis.DOMException,
    Set,
    Map,
    clearInterval,
    setInterval,
    Teleport: "Teleport",
    computed: (fn) => ({
      get value() {
        return fn()
      },
    }),
    defineComponent: (def) => def,
    h: (type, props, children) => ({ type, props, children }),
    nextTick: async (cb) => {
      if (typeof cb === "function") cb()
    },
    onBeforeUnmount: () => {},
    onMounted: () => {},
    reactive: (obj) => obj,
    ref: (v) => ({ value: v }),
    watch: (_src, cb, opts) => {
      if (opts?.immediate) cb()
    },
  }
  vm.createContext(uiSandbox)
  const regFn = new vm.Script(`${uiNoImport}\nregister;`, { filename: "dist/ui.mjs" }).runInContext(uiSandbox)
  const HostPosterCardStub = { name: "HostPosterCardStub" }
  const HostButtonStub = { name: "HostButtonStub" }
  const HostTabsStub = { name: "HostTabsStub" }
  const HostTextareaStub = { name: "HostTextareaStub" }
  const HostLoadingStub = { name: "HostLoadingStub" }
  const searchInvocations = []
  const openedDialogs = []
  const uiReg = regFn({
    ui: {
      components: {
        PosterCard: HostPosterCardStub,
        Button: HostButtonStub,
        Tabs: HostTabsStub,
        Textarea: HostTextareaStub,
        Loading: HostLoadingStub,
      },
      openDialog: (opts) => {
        const handle = { ...opts, closed: false, close() { this.closed = true } }
        openedDialogs.push(handle)
        return handle
      },
      toast: { info() {}, success() {}, error() {}, warning() {} },
    },
    plugin: {
      invoke: async (actionName, payload) => {
        if (actionName === "search") {
          searchInvocations.push(payload)
          return {
            items: [
              {
                shareKey: `quark:s_${payload.page}`,
                title: `沙丘2 #${payload.page}`,
                displayTitle: `沙丘2`,
                poster: "https://image.tmdb.org/t/p/w500/dune2.jpg",
                year: 2024,
                driveType: "quark",
                driveLabel: "夸克网盘",
                link: `https://pan.quark.cn/s/share_${payload.page}`,
                size: "24.5 GB",
                tags: ["4K", "杜比视界", "内封简繁"],
                password: "abcd",
                channel: "Melost",
              },
            ],
            hasMore: payload.page === 1,
            nextCursor: payload.page === 1 ? { melost: true, tgBefore: { Lsp115: 99 } } : null,
            resolvedKeyword: payload.keyword.startsWith("tmdb:") ? "沙丘2" : "",
            driveCounts: { all: 5, quark: 3, "115": 2, guangya: 0 },
            accounts: [
              { provider: "quark", loggedIn: false, nickname: "" },
              { provider: "115", loggedIn: true, nickname: "115用户" },
              { provider: "guangya", loggedIn: false, nickname: "" },
            ],
            activeJobs: [],
          }
        }
        if (actionName === "startTransfer") {
          throw new Error("请先登录 夸克网盘")
        }
        if (actionName === "startQRLogin") {
          return {
            sessionId: "sess_1",
            provider: payload.provider,
            qrImageDataUri: "data:image/svg+xml;charset=utf-8,stub",
            status: "pending",
            message: "请扫码",
          }
        }
        return {}
      },
    },
    navigation: {
      openMediaDetail: async () => {},
      openPluginSettings: async () => {},
    },
  })
  assert.equal(uiReg.sidebarPages, undefined)
  assert.equal(uiReg.pages, undefined)

  const searchSec = uiReg.searchSections[0]
  assert.equal(searchSec.id, "cloud-search")
  assert.equal(searchSec.label, "云盘片源")
  assert.equal(searchSec.layout, "list")
  assert.equal(searchSec.previewLayout, "poster-grid")
  assert.ok(searchSec.previewItemComponent)
  assert.equal(typeof searchSec.previewTransform, "function")
  assert.equal(searchSec.showInAll, true)
  assert.equal(searchSec.filters[0].key, "driveType")
  assert.ok(Array.isArray(searchSec.sorts) && searchSec.sorts.length === 2)
  assert.ok(Array.isArray(searchSec.toolbarActions) && searchSec.toolbarActions.length === 1)
  assert.equal(typeof searchSec.search, "function")
  assert.ok(searchSec.itemComponent)
  assert.equal(typeof uiReg.dispose, "function")

  // Verify host-managed search loader pagination cursor, live drive filterOptions counts, toolbarActions, and TMDB notice
  const page1Res = await searchSec.search({
    keyword: "tmdb:693134",
    page: 1,
    pageSize: 24,
    filters: { driveType: "all" },
    sort: "quality",
    signal: new AbortController().signal,
  })
  assert.equal(page1Res.items.length, 1)
  assert.equal(page1Res.total, 5)
  assert.equal(page1Res.hasMore, false)
  assert.match(page1Res.notice, /沙丘2/)
  assert.equal(page1Res.filterOptions.driveType.find((o) => o.value === "quark").count, 3)
  assert.equal(page1Res.toolbarActions[0].label, "账号 1/3")
  assert.equal(page1Res.toolbarActions[0].dot, "success")

  const page2Res = await searchSec.search({
    keyword: "tmdb:693134",
    page: 2,
    pageSize: 24,
    filters: { driveType: "all" },
    sort: "quality",
    signal: new AbortController().signal,
  })
  assert.equal(page2Res.items.length, 1)
  assert.equal(searchInvocations[1].cursor.melost, true)
  assert.equal(searchInvocations[1].cursor.tgBefore.Lsp115, 99)

  // Verify preview PosterCard rendering & click triggers QR login dialog for unauthenticated drive
  const groupedPreview = searchSec.previewTransform(page1Res.items)
  const previewCard = searchSec.previewItemComponent.setup({
    item: groupedPreview[0],
    mode: "preview",
    isMobile: false,
  })()
  assert.equal(previewCard.type, HostPosterCardStub)
  assert.ok(previewCard.props.poster.startsWith("/api/media/image?url="))
  assert.ok(decodeURIComponent(previewCard.props.poster).endsWith("/t/p/w342/dune2.jpg"))
  assert.equal(previewCard.props.badge, "夸克")
  assert.equal(previewCard.props.meta, "4K")
  assert.equal(previewCard.props.loading, false)
  const listRow = searchSec.itemComponent.setup({
    item: page1Res.items[0],
    isMobile: false,
  })()
  assert.equal(listRow.type, "div")
  assert.equal(listRow.children[1].children[0].children(), "转存")
  const transferredListRow = searchSec.itemComponent.setup({
    item: { ...page1Res.items[0], transferred: true, mediaId: 101 },
    isMobile: false,
  })()
  assert.equal(transferredListRow.children[1].children[0].children(), "播放")
  await previewCard.props.onClick()
  assert.equal(openedDialogs.length, 1)
  assert.match(openedDialogs[0].title, /夸克网盘登录/)

  uiReg.dispose()
  assert.equal(openedDialogs[0].closed, true)

  // Validate dist/backend.js in QuickJS-like sandbox (no Node Buffer/process/require)
  const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 1024 })
  const downRespObj = {
    1: {
      file_name: "Dune.Part.Two.2024.2160p.mkv",
      file_size: 8589934592,
      url: { url: "https://cdnfhnfile.115cdn.net/dune2.mkv?token=abc" },
    },
  }
  const { cipherB64, eHex, nHex } = makeMockServer115Cipher(privateKey, downRespObj)
  const cipherHex = Buffer.from(cipherB64, "base64").toString("hex")

  const kvUser = new Map()
  const userHomeFiles = new Map()
  const progressUpdates = []
  const scanCalls = []
  const metadataQueries = []
  const jobs = new Map()
  let jobSeq = 0
  let preferProxyStream = false
  let dirListPollCount = 0
  let lastDownUA = ""

  const mockFetchSingle = async (rawUrl, init = {}) => {
    const u = new URL(rawUrl)
    if (u.hostname === "qrcodeapi.115.com" && u.pathname === "/api/1.0/android/1.0/token/") {
      return makeFetchResponse({ state: 1, data: { uid: "e2e_uid", time: 1700000200, sign: "e2e_sig" } })
    }
    if (u.hostname === "qrcodeapi.115.com" && u.pathname === "/get/status/") {
      return makeFetchResponse({ state: 1, data: { status: 2 } })
    }
    if (u.hostname === "qrcodeapi.115.com" && u.pathname === "/app/1.0/android/1.0/login/qrcode/") {
      return makeFetchResponse({
        state: 1,
        data: { user_name: "沙丘影迷", cookie: { UID: "556677_A1_1", CID: "c", SEID: "s" } },
      })
    }
    if (u.hostname === "my.115.com") {
      return makeFetchResponse({ state: true, data: { uid: 556677, uname: "沙丘影迷", vip: 1 } })
    }
    if (u.hostname === "webapi.115.com" && u.pathname === "/share/snap") {
      return makeFetchResponse({
        state: true,
        data: {
          shareinfo: { share_title: "沙丘2 (2024) 4K REMUX", share_state: 1 },
          list: [{ fc: "1", fid: "f_dune2", n: "Dune.Part.Two.2024.2160p.mkv" }],
        },
      })
    }
    if (u.hostname === "proapi.115.com" && u.pathname === "/android/2.0/ufile/files") {
      const cid = u.searchParams.get("cid")
      if (cid === "target_dune2") {
        dirListPollCount += 1
        // Simulate 115 async receive settling on 2nd poll
        if (dirListPollCount === 1) {
          return makeFetchResponse({ state: true, data: [] })
        }
        return makeFetchResponse({
          state: true,
          data: [{ fc: "1", fid: "f_dune2", n: "Dune.Part.Two.2024.2160p.mkv", pc: "pc_dune2", s: 8589934592 }],
        })
      }
      return makeFetchResponse({ state: true, data: [] })
    }
    if (u.hostname === "webapi.115.com" && u.pathname === "/files/add") {
      const pid = new URLSearchParams(init.body).get("pid")
      return makeFetchResponse({ state: true, cid: pid === "0" ? "root_115" : "target_dune2" })
    }
    if (u.hostname === "webapi.115.com" && u.pathname === "/share/receive") {
      return makeFetchResponse({ state: true })
    }
    if (u.hostname === "proapi.115.com" && u.pathname === "/app/chrome/downurl") {
      lastDownUA = init.headers["User-Agent"]
      return makeFetchResponse({ state: true, data: cipherB64 })
    }
    if (u.hostname === "t.me") {
      return makeFetchResponse(
        `<div class="tgme_widget_message_text">沙丘2 (2024) 4K https://115cdn.com/s/sw115movie?password=abcd</div>`
      )
    }
    throw new Error(`unexpected sandbox fetch: ${rawUrl}`)
  }

  const mockFetch = async (urlOrBatch, init = {}) => {
    if (Array.isArray(urlOrBatch)) {
      return Promise.all(
        urlOrBatch.map((r) => mockFetchSingle(typeof r === "string" ? r : r.url, typeof r === "string" ? {} : r))
      )
    }
    return mockFetchSingle(urlOrBatch, init)
  }

  const signOpts = []
  const sandbox = {
    TextEncoder,
    TextDecoder,
    URL,
    URLSearchParams,
    atob,
    btoa,
    Date,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    RegExp,
    Error,
    TypeError,
    Promise,
    BigInt,
    Uint8Array,
    encodeURIComponent,
    decodeURIComponent,
    console: { log() {}, info() {}, warn() {}, error() {} },
    fetch: mockFetch,
    host: {
      context: {
        userId: "u1",
        canManage: true,
        settingsRevision: 1,
        deadlineMs: Date.now() + 60000,
        isCancelled: () => false,
      },
      fetch: mockFetch,
      sleep() {},
      settings: {
        get: (k) => (k === "preferProxyStream" ? preferProxyStream : undefined),
        all: () => ({ preferProxyStream, enableMelost: false }),
      },
      kv: {
        get: (k) => (kvUser.has(k) ? { found: true, value: kvUser.get(k) } : { found: false, value: null }),
        set: (k, v) => kvUser.set(k, JSON.parse(JSON.stringify(v))),
        delete: (k) => kvUser.delete(k),
      },
      crypto: {
        randomHex: (n = 12) => "ab".repeat(n),
        modPow: (baseHex, expHex, modHex) => {
          if (expHex === "10001" && cipherHex.includes(baseHex.padStart(256, "0"))) {
            return modPowBigInt(baseHex, eHex, nHex)
          }
          return modPowBigInt(baseHex, expHex, modHex)
        },
      },
      log: { info() {}, warn() {}, error() {}, debug() {} },
      ext: {
        media: {
          resolveMetadata(q) {
            metadataQueries.push(q)
            return [{ ID: "693134", Kind: "movie", Title: "沙丘2", ProductionYear: 2024 }]
          },
        },
        library: {
          ensureAndScan(params) {
            scanCalls.push(params)
            return { id: 77, ...params }
          },
        },
      },
      userHome: {
        mkdir() {},
        write(p, content) {
          userHomeFiles.set(p, content)
        },
        delete(p) {
          userHomeFiles.delete(p)
        },
      },
      serve: {
        signUrl(route, query, opts) {
          signOpts.push(opts)
          const q = new URLSearchParams(query).toString()
          return `https://movie.local/s/plugins/cloud/serve/${route}/${encodeURIComponent(opts.pathSuffix)}?${q}`
        },
      },
      jobs: {
        start({ jobId, input, dedupeKey }) {
          jobSeq += 1
          const job = { id: `job-${jobSeq}`, jobId, status: "queued", progress: 0, input, dedupeKey }
          jobs.set(job.id, job)
          return { job, existing: false }
        },
        list: () => [...jobs.values()],
        cancel: (id) => (jobs.delete(id) ? "cancelled" : "deleted"),
        reportProgress(id, params) {
          progressUpdates.push({ id, ...params })
          const job = jobs.get(id)
          if (job) {
            if (params.progress !== undefined) job.progress = params.progress
            if (params.message !== undefined) job.message = params.message
          }
          return job
        },
      },
    },
  }

  // Mirror lzc-movie runtime.go wrapPluginSource + exportsRootJS
  const wrapped = `(function() {\n  const module = { exports: {} };\n  const exports = module.exports;\n${backendBundle}\n  const ex = module.exports || {};\n  globalThis.__pluginExports = (ex.default && typeof ex.default === 'object') ? ex.default : ex;\n})();`
  vm.createContext(sandbox)
  new vm.Script(wrapped, { filename: "dist/backend.js" }).runInContext(sandbox)

  const plugin = sandbox.__pluginExports
  assert.ok(plugin.actions.startQRLogin)
  assert.ok(plugin.jobs.transfer)
  assert.ok(plugin.serve.stream)

  // 1. 115 QR login via bundled actions (pure-JS SVG QR, no host.qrcode)
  const qrRes = await plugin.actions.startQRLogin({ provider: "115" })
  assert.equal(qrRes.provider, "115")
  assert.match(qrRes.qrImageDataUri, /^data:image\/svg\+xml;charset=utf-8,/)
  const pollRes = await plugin.actions.pollQRLogin({ sessionId: qrRes.sessionId })
  assert.equal(pollRes.status, "confirmed")
  assert.equal(pollRes.account.nickname, "沙丘影迷")

  const accState = await plugin.actions.getAccounts({})
  assert.equal(JSON.stringify(accState).includes("556677_A1_1"), false)

  // 1b. Batch search via await host.fetch([...]) with res.text()
  const searchRes = await plugin.actions.search({ keyword: "沙丘2", driveType: "115" })
  assert.equal(searchRes.items.length, 1)
  assert.equal(searchRes.items[0].driveType, "115")

  // 2. Start transfer job & run single async job to completion
  const started = await plugin.actions.startTransfer({
    link: "https://115cdn.com/s/sw115movie?password=abcd",
    title: "沙丘2",
  })
  const job = started.job
  const record = await plugin.jobs.transfer.run({
    jobRunId: job.id,
    jobId: "transfer",
    input: job.input,
  })
  assert.equal(record.id, job.id)
  assert.equal(record.fileCount, 1)
  assert.ok(progressUpdates.some((u) => u.progress === 100))
  assert.equal(dirListPollCount, 2)
  assert.ok(metadataQueries.some((q) => q.kind === "movie"))
  assert.equal(scanCalls.length, 1)

  const expectedStrmPath = "云盘影视/115网盘/沙丘2 (2024)/沙丘2 (2024).strm"
  assert.ok(userHomeFiles.has(expectedStrmPath))
  assert.match(userHomeFiles.get(expectedStrmPath), /^https:\/\/movie\.local\/s\/plugins\/cloud\/serve\/stream\//)
  assert.match(userHomeFiles.get(expectedStrmPath), /provider=115&fid=pc_dune2/)
  assert.equal(signOpts[0]?.permanent, true)
  assert.equal(signOpts[0]?.resourceId, undefined)

  // 3. Stream resolution: 302 redirect by default, proxyStream when enabled
  const redirectRes = await plugin.serve.stream({
    query: { provider: "115", fid: "pc_dune2" },
    headers: { "user-agent": "mpv/0.38.0" },
  })
  assert.equal(redirectRes.kind, "redirect")
  assert.equal(redirectRes.url, "https://cdnfhnfile.115cdn.net/dune2.mkv?token=abc")
  assert.equal(lastDownUA, "mpv/0.38.0")

  preferProxyStream = true
  const proxyRes = await plugin.serve.stream({
    query: { provider: "115", fid: "pc_dune2" },
    headers: { "user-agent": "lzc-player/2.0" },
  })
  assert.equal(proxyRes.kind, "proxyStream")
  assert.equal(proxyRes.headers["User-Agent"], "lzc-player/2.0")
  assert.equal(proxyRes.cacheTtlSec, 300)

  // 4. getTransferJob returns job status cleanly
  const jobRes = await plugin.actions.getTransferJob({ runId: job.id })
  assert.equal(jobRes.job?.id, job.id)
})

test("classifyTransferVideos & dedupDuplicateVideoCopies handle collections, mixed packs, and duplicate copies", () => {
  const deduped = dedupDuplicateVideoCopies([
    { fid: "1", name: "沙丘2 (2024).mkv", size: 4_000_000_000, relDir: "" },
    { fid: "2", name: "沙丘2 (2024) (1).mkv", size: 4_000_000_000, relDir: "" },
    { fid: "3", name: "沙丘2 (2024) (2).mkv", size: 3_900_000_000, relDir: "" },
  ])
  assert.equal(deduped.length, 2)
  assert.equal(deduped[0].fid, "1")
  assert.equal(deduped[1].fid, "3")

  const collection = classifyTransferVideos("沙丘系列合集", [
    { fid: "m1", filename: "沙丘 (2021).mkv", size: 8e9, relDir: "" },
    { fid: "m2", filename: "沙丘2 (2024).mkv", size: 9e9, relDir: "" },
  ])
  assert.equal(collection.mode, "movie_collection")
  assert.equal(collection.videos.length, 2)

  const mixed = classifyTransferVideos("权游与衍生电影", [
    { fid: "t1", filename: "权力的游戏 S01E01.mkv", size: 2e9, relDir: "S01" },
    { fid: "t2", filename: "权力的游戏 S01E02.mkv", size: 2e9, relDir: "S01" },
    { fid: "m3", filename: "黑客帝国 (1999).mkv", size: 6e9, relDir: "" },
  ])
  assert.equal(mixed.mode, "mixed")
  assert.equal(mixed.tvVideos.length, 2)
  assert.equal(mixed.movieVideos.length, 1)

  const tvOnly = classifyTransferVideos("三体 第一季", [
    { fid: "e1", filename: "E01.mkv", size: 1e9, relDir: "Season 1" },
    { fid: "e2", filename: "E02.mkv", size: 1e9, relDir: "Season 1" },
  ])
  assert.equal(tvOnly.mode, "tv")
  assert.equal(tvOnly.videos.length, 2)

  // Compact "<Show>-<Ep><EpisodeTitle>" naming (e.g. 案发现场2-19狂犬之灾 .. 案发现场2-35烈性杀手)
  const cnCompactVideos = [
    { fid: "af35", filename: "案发现场2-35烈性杀手 (2007).mp4", size: 8e8, relDir: "" },
    { fid: "af19", filename: "案发现场2-19狂犬之灾 (2007).mp4", size: 8e8, relDir: "" },
    { fid: "af20", filename: "案发现场2-20电话玄机 (2007).mp4", size: 8e8, relDir: "" },
    { fid: "af21", filename: "案发现场2-21四合院麻将 (2007).mp4", size: 8e8, relDir: "" },
    { fid: "af22", filename: "案发现场2-22名车之殇 (2007).mp4", size: 8e8, relDir: "" },
  ]
  const cnCompactTv = classifyTransferVideos("案发现场2 (2007)", cnCompactVideos)
  assert.equal(cnCompactTv.mode, "tv")
  assert.equal(cnCompactTv.cleanedHint, "案发现场2")
  assert.equal(cnCompactTv.preferredYear, 2007)
  assert.equal(cnCompactTv.episodeOverrides?.get(cnCompactVideos[0])?.episode, 35)
  assert.equal(cnCompactTv.episodeOverrides?.get(cnCompactVideos[1])?.episode, 19)

  // Generic folder name falls back to common show prefix
  const cnGenericHint = classifyTransferVideos("电视剧", cnCompactVideos)
  assert.equal(cnGenericHint.mode, "tv")
  assert.equal(cnGenericHint.cleanedHint, "案发现场2")

  // Zero-padded attached numbers & constant numeric tokens in show title
  const attachedVideos = [
    { fid: "lj1", filename: "亮剑01.mp4", size: 9e8, relDir: "" },
    { fid: "lj2", filename: "亮剑02.mp4", size: 9e8, relDir: "" },
    { fid: "lj3", filename: "亮剑03.mp4", size: 9e8, relDir: "" },
  ]
  const attachedTv = classifyTransferVideos("亮剑", attachedVideos)
  assert.equal(attachedTv.mode, "tv")
  assert.equal(attachedTv.episodeOverrides?.get(attachedVideos[2])?.episode, 3)

  const constantNumVideos = [
    { fid: "dm1", filename: "大明王朝-1566-01.mp4", size: 1e9, relDir: "" },
    { fid: "dm2", filename: "大明王朝-1566-02.mp4", size: 1e9, relDir: "" },
  ]
  const constantNumTv = classifyTransferVideos("大明王朝1566", constantNumVideos)
  assert.equal(constantNumTv.mode, "tv")
  assert.equal(constantNumTv.episodeOverrides?.get(constantNumVideos[0])?.episode, 1)
  assert.equal(constantNumTv.episodeOverrides?.get(constantNumVideos[1])?.episode, 2)

  // Negative guards: movie trilogies, multi-disc movies, and quality variants must NOT become TV
  const lotrCollection = classifyTransferVideos("指环王三部曲", [
    { fid: "l1", filename: "指环王-1护戒使者 (2001).mkv", size: 1e10, relDir: "" },
    { fid: "l2", filename: "指环王-2双塔奇兵 (2002).mkv", size: 1e10, relDir: "" },
    { fid: "l3", filename: "指环王-3王者无敌 (2003).mkv", size: 1e10, relDir: "" },
  ])
  assert.equal(lotrCollection.mode, "movie_collection")

  const matrixNoYear = classifyTransferVideos("黑客帝国合集", [
    { fid: "mx1", filename: "黑客帝国-1黑客帝国.mkv", size: 8e9, relDir: "" },
    { fid: "mx2", filename: "黑客帝国-2重装上阵.mkv", size: 8e9, relDir: "" },
    { fid: "mx3", filename: "黑客帝国-3矩阵革命.mkv", size: 8e9, relDir: "" },
  ])
  assert.equal(matrixNoYear.mode, "movie_collection")

  const spidermanNoYear = classifyTransferVideos("蜘蛛侠系列", [
    { fid: "sp1", filename: "蜘蛛侠1.mkv", size: 8e9, relDir: "" },
    { fid: "sp2", filename: "蜘蛛侠2.mkv", size: 8e9, relDir: "" },
    { fid: "sp3", filename: "蜘蛛侠3.mkv", size: 8e9, relDir: "" },
  ])
  assert.equal(spidermanNoYear.mode, "movie_collection")

  // Safe fallback: unrecognized multi-episode TV titles (no numbers / Chinese numerals / bracketed eps)
  // MUST stay in ONE show folder (tv) instead of exploding into one folder per episode!
  const unnumberedTv = classifyTransferVideos("西游记", [
    { fid: "xy1", filename: "大闹天宫.mp4", size: 9e8, relDir: "" },
    { fid: "xy2", filename: "三打白骨精.mp4", size: 9e8, relDir: "" },
    { fid: "xy3", filename: "女儿国奇遇.mp4", size: 9e8, relDir: "" },
  ])
  assert.equal(unnumberedTv.mode, "tv")
  assert.equal(unnumberedTv.cleanedHint, "西游记")

  const cnNumeralTv = classifyTransferVideos("红楼梦", [
    { fid: "hl1", filename: "红楼梦 第一集.mp4", size: 9e8, relDir: "" },
    { fid: "hl2", filename: "红楼梦 第十五集.mp4", size: 9e8, relDir: "" },
  ])
  assert.equal(cnNumeralTv.mode, "tv")

  const bracketTv = classifyTransferVideos("进击的巨人", [
    { fid: "jj1", filename: "[VCB-Studio] 进击的巨人 [01][1080p].mkv", size: 1e9, relDir: "" },
    { fid: "jj2", filename: "[VCB-Studio] 进击的巨人 [02][1080p].mkv", size: 1e9, relDir: "" },
  ])
  assert.equal(bracketTv.mode, "tv")

  const multiDiscMovie = classifyTransferVideos("泰坦尼克号 (1997)", [
    { fid: "cd1", filename: "泰坦尼克号.CD01.mkv", size: 5e9, relDir: "" },
    { fid: "cd2", filename: "泰坦尼克号.CD02.mkv", size: 5e9, relDir: "" },
  ])
  assert.equal(multiDiscMovie.mode, "movie")

  const multiQualityMovie = classifyTransferVideos("流浪地球2 (2023)", [
    { fid: "q1", filename: "流浪地球2 (2023) - 4K.mkv", size: 15e9, relDir: "" },
    { fid: "q2", filename: "流浪地球2 (2023) - 1080P.mkv", size: 6e9, relDir: "" },
  ])
  assert.equal(multiQualityMovie.mode, "movie")
})

test("Quark transfer uses isolated subfolder, reuses existing videos, handles single-file shares, and blocks ISO-only shares", async () => {
  const savedHost = globalThis.host
  const createdDirs = []
  let saveCalled = 0
  let shareDetailMode = "single_video"
  let subDirHasVideos = false

  globalThis.host = {
    sleep() {},
    async fetch(url, init = {}) {
    const u = new URL(String(url))
    const p = u.pathname
    if (p.endsWith("/share/sharepage/token")) {
      return new Response(JSON.stringify({ status: 200, code: 0, data: { stoken: "stk_1", title: "狄仁杰之通天帝国 简介：武则天登基前" } }))
    }
    if (p.endsWith("/share/sharepage/detail")) {
      if (shareDetailMode === "iso_only") {
        return new Response(
          JSON.stringify({
            status: 200,
            code: 0,
            data: { list: [{ fid: "iso1", file_name: "disc.iso", dir: false, share_fid_token: "t_iso" }] },
          }),
        )
      }
      return new Response(
        JSON.stringify({
          status: 200,
          code: 0,
          data: {
            list: [{ fid: "vid1", file_name: "狄仁杰之通天帝国.2010.mkv", dir: false, share_fid_token: "t_vid1", size: 5e9 }],
          },
        }),
      )
    }
    if (p.endsWith("/file/sort")) {
      const pdir = u.searchParams.get("pdir_fid")
      if (pdir === "0") {
        return new Response(JSON.stringify({ status: 200, code: 0, data: { list: [{ fid: "root_fid", file_name: "云盘影视", dir: true }] } }))
      }
      if (pdir === "root_fid") {
        const list = createdDirs.length > 0 ? [{ fid: "sub_fid", file_name: createdDirs[0], dir: true }] : []
        return new Response(JSON.stringify({ status: 200, code: 0, data: { list } }))
      }
      if (pdir === "sub_fid") {
        const list = subDirHasVideos
          ? [{ fid: "saved_vid1", file_name: "狄仁杰之通天帝国.2010.mkv", dir: false, size: 5e9 }]
          : []
        return new Response(JSON.stringify({ status: 200, code: 0, data: { list } }))
      }
    }
    if (p.endsWith("/file") && init.method === "POST") {
      const body = typeof init.body === "string" ? JSON.parse(init.body) : init.body || {}
      createdDirs.push(body.file_name)
      return new Response(JSON.stringify({ status: 200, code: 0, data: { fid: "sub_fid" } }))
    }
    if (p.endsWith("/share/sharepage/save")) {
      saveCalled += 1
      subDirHasVideos = true
      return new Response(JSON.stringify({ status: 200, code: 0, data: { task_id: "task_1" } }))
    }
    if (p.endsWith("/task")) {
      return new Response(JSON.stringify({ status: 200, code: 0, data: { status: 2 } }))
    }
    throw new Error(`Unexpected Quark URL: ${url}`)
    },
  }

  try {
    const account = { cookie: "k=v" }
    // 1. ISO-only share is rejected before transfer
    shareDetailMode = "iso_only"
    await assert.rejects(
      () => transferQuarkShare(account, { shareId: "abc123456", password: "", rootDirName: "云盘影视", title: "蓝光原盘" }),
      /ISO/i,
    )

    // 2. Single-file share transfers into isolated subfolder and scans cleanly
    shareDetailMode = "single_video"
    const res1 = await transferQuarkShare(account, { shareId: "abc123456", password: "", rootDirName: "云盘影视", title: "" })
    assert.equal(res1.rootFid, "root_fid")
    assert.equal(res1.targetDirFid, "sub_fid")
    assert.equal(res1.existingVideos, undefined)
    assert.equal(saveCalled, 1)
    assert.equal(createdDirs[0], "狄仁杰之通天帝国_abc123")
    const videos = await listQuarkVideosRecursive(account, res1.targetDirFid)
    assert.equal(videos.length, 1)
    assert.equal(videos[0].fid, "saved_vid1")

    // 3. Re-transferring the same share reuses existing subfolder videos without calling /save again
    const res2 = await transferQuarkShare(account, { shareId: "abc123456", password: "", rootDirName: "云盘影视", title: "" })
    assert.equal(res2.existingVideos.length, 1)
    assert.equal(saveCalled, 1)
  } finally {
    globalThis.host = savedHost
  }
})

test("Guangya uses real /userres/v1 endpoints, isolated subfolder, and refreshes access_token on 401", async () => {
  const savedHost = globalThis.host
  let downloadAttempts = 0
  let refreshed = false
  let restored = false

  globalThis.host = {
    sleep() {},
    async fetch(url, init = {}) {
    const u = new URL(String(url))
    const p = u.pathname
    const auth = (init.headers || {}).Authorization || ""

    if (p === "/v1/auth/token") {
      refreshed = true
      return new Response(JSON.stringify({ access_token: "new_access", refresh_token: "new_refresh", expires_in: 7200 }))
    }
    if (p === "/userres/v1/get_share_access_token") {
      return new Response(JSON.stringify({ code: 0, data: { accessToken: "sat_1", shareName: "沙丘2" } }))
    }
    if (p === "/userres/v1/get_share_page_files_list") {
      return new Response(
        JSON.stringify({
          code: 0,
          data: { list: [{ fileId: "sf1", fileName: "沙丘2.2024.mkv", isDir: false, size: 4e9 }] },
        }),
      )
    }
    if (p === "/userres/v1/file/get_file_list") {
      const body = typeof init.body === "string" ? JSON.parse(init.body) : init.body || {}
      const pid = body.parent_id ?? body.parentId ?? ""
      if (pid === "" || pid === "0") {
        return new Response(JSON.stringify({ code: 0, data: { list: [{ fileId: "gy_root", fileName: "云盘影视", isDir: true }] } }))
      }
      if (pid === "gy_root") {
        return new Response(JSON.stringify({ code: 0, data: { list: [] } }))
      }
      if (pid === "gy_sub") {
        const list = restored ? [{ fileId: "gy_vid1", fileName: "沙丘2.2024.mkv", isDir: false, size: 4e9 }] : []
        return new Response(JSON.stringify({ code: 0, data: { list } }))
      }
    }
    if (p === "/userres/v1/file/create_dir") {
      return new Response(JSON.stringify({ code: 0, data: { fileId: "gy_sub" } }))
    }
    if (p === "/userres/v1/restore_share") {
      restored = true
      return new Response(JSON.stringify({ code: 0, msg: "success", data: {} }))
    }
    if (p === "/userres/v1/get_res_download_url") {
      downloadAttempts += 1
      if (auth === "Bearer old_access") {
        return new Response(JSON.stringify({ code: 401, message: "unauthorized" }), { status: 401 })
      }
      return new Response(JSON.stringify({ code: 0, data: { signedURL: "https://movie.local/dune.mkv" } }))
    }
    throw new Error(`Unexpected Guangya URL: ${url}`)
    },
  }

  try {
    const account = { accessToken: "old_access", refreshToken: "old_refresh" }
    const res = await transferGuangyaShare(account, { shareId: "gy123456", rootDirName: "云盘影视", title: "沙丘2" })
    assert.equal(res.rootId, "gy_root")
    assert.equal(res.targetDirId, "gy_sub")
    assert.equal(res.existingVideos, undefined)
    const videos = await listGuangyaVideosRecursive(account, res.targetDirId)
    assert.equal(videos.length, 1)
    assert.equal(videos[0].fid, "gy_vid1")

    const dl = await getGuangyaDownloadUrl(account, "gy_vid1")
    assert.equal(refreshed, true)
    assert.equal(downloadAttempts, 2)
    assert.equal(dl.url, "https://movie.local/dune.mkv")
    assert.equal(account.accessToken, "new_access")
    assert.equal(account.refreshToken, "new_refresh")
  } finally {
    globalThis.host = savedHost
  }
})
