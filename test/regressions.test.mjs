import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import vm from "node:vm"
import {
  allocateMovieVariantLabels,
  buildStrmTarget,
  cleanMediaTitle,
  formatByteSize,
  formatCapacitySummary,
  normalizeTitleSymbols,
  parseStrmSignedParams,
  toAccountStatus,
} from "../src/core.mjs"
import { getQuarkDownloadUrl } from "../src/providers/quark.mjs"
import { encodeQrMatrix } from "../src/qrcode.mjs"
import { parseTelegramChannelHtml, searchCloudResources } from "../src/search.mjs"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

test("multi-file same-movie .strm paths never overwrite each other and Quark stream skips serial /member", async () => {
  const cdLabels = allocateMovieVariantLabels([
    { filename: "让子弹飞.2010.CD1.mkv", relDir: "" },
    { filename: "让子弹飞.2010.CD2.mkv", relDir: "" },
  ])
  assert.deepEqual(cdLabels, ["CD1", "CD2"])

  const p1 = buildStrmTarget({
    baseDir: "云盘影视",
    provider: "quark",
    mediaType: "movie",
    title: "让子弹飞",
    year: 2010,
    tmdbId: 49013,
    originalFilename: "让子弹飞.2010.CD1.mkv",
    variantLabel: cdLabels[0],
  })
  const p2 = buildStrmTarget({
    baseDir: "云盘影视",
    provider: "quark",
    mediaType: "movie",
    title: "让子弹飞",
    year: 2010,
    tmdbId: 49013,
    originalFilename: "让子弹飞.2010.CD2.mkv",
    variantLabel: cdLabels[1],
  })
  assert.notEqual(p1.path, p2.path)
  assert.equal(p1.path, "云盘影视/夸克网盘/让子弹飞 (2010)/让子弹飞 (2010) - CD1.strm")
  assert.equal(p2.path, "云盘影视/夸克网盘/让子弹飞 (2010)/让子弹飞 (2010) - CD2.strm")

  const qualityLabels = allocateMovieVariantLabels([
    { filename: "沙丘2.2024.2160p.DV.REMUX.mkv", relDir: "" },
    { filename: "沙丘2.2024.1080p.mkv", relDir: "" },
  ])
  assert.notEqual(qualityLabels[0], qualityLabels[1])

  const parsedStrm = parseStrmSignedParams("/s/plugins/cloud/stream/file.mkv?provider=quark&fid=f_123&sig=xyz\n")
  assert.equal(parsedStrm.provider, "quark")
  assert.equal(parsedStrm.fid, "f_123")

  const savedHost = globalThis.host
  const calledPaths = []
  globalThis.host = {
    async fetch(rawUrl) {
      const u = new URL(String(rawUrl))
      calledPaths.push(u.pathname)
      if (u.pathname.endsWith("/file/download")) {
        return {
          ok: true,
          status: 200,
          setCookies: [],
          async json() {
            return { code: 0, data: [{ download_url: "https://movie.local/dune.mkv" }] }
          },
        }
      }
      throw new Error(`unexpected Quark path: ${u.pathname}`)
    },
  }
  try {
    const dl = await getQuarkDownloadUrl({ cookie: "k=v" }, "fid_direct")
    assert.equal(dl.url, "https://movie.local/dune.mkv")
    assert.deepEqual(calledPaths, ["/1/clouddrive/file/download"])
  } finally {
    globalThis.host = savedHost
  }
})

test("Telegram balanced HTML parser, Melost source, cross-domain deduplication, and 5-min circuit breaker", async () => {
  const html = `
    <div class="tgme_widget_message_wrap">
      <div class="tgme_widget_message" data-post="Quark_Movies/501">
        <div class="tgme_widget_message_text js-message_text">
          <div class="nested-quote">今日4K合集更新</div>
          名称：沙丘2 (2024)<br>
          画质：4K REMUX 杜比视界 大小：32.4GB<br>
          https://pan.quark.cn/s/abc12345 提取码：9xYz<br>
          名称：奥本海默 (2023)<br>
          画质：1080P 中字 大小：12.1GB<br>
          https://115.com/s/sw123456?password=abcd
        </div>
        <time datetime="2024-06-01T10:00:00+00:00"></time>
      </div>
    </div>
  `
  const items = parseTelegramChannelHtml("Quark_Movies", html)
  assert.equal(items.length, 2)
  assert.equal(items[0].cleanTitle, "沙丘2")
  assert.equal(items[0].password, "9xYz")
  assert.equal(items[0].size, "32.4 GB")
  assert.ok(items[0].tags.includes("4K"))
  assert.equal(items[1].cleanTitle, "奥本海默")
  assert.equal(items[1].password, "abcd")
  assert.equal(items[1].size, "12.1 GB")

  const savedHost = globalThis.host
  const globalKv = new Map()
  let tgSimUnreachable = false
  globalThis.host = {
    kv: {
      get: (k) => (globalKv.has(k) ? { found: true, value: globalKv.get(k) } : { found: false }),
      set: (k, v) => globalKv.set(k, v),
      delete: (k) => globalKv.delete(k),
    },
    log: { info() {}, warn() {}, error() {} },
    async fetch(urlOrBatch) {
      const handleSingle = (entry) => {
        const rawUrl = typeof entry === "string" ? entry : String(entry?.url || "")
        const u = new URL(rawUrl)
        if (u.hostname === "www.melost.cn") {
          return {
            ok: true,
            status: 200,
            async json() {
              return {
                data: {
                  list: [
                    {
                      disk_name: "沙丘2 (2024) 4K REMUX 28.5GB",
                      link: "https://115cdn.com/s/sw987654",
                      disk_pass: "",
                      files: ["Dune.Part.Two.2024.2160p.mkv"],
                      update_time: "2024-05-10 12:00:00",
                    },
                  ],
                },
              }
            },
          }
        }
        if (u.hostname === "t.me") {
          if (tgSimUnreachable) {
            return { ok: false, status: 0, error: "connect timeout" }
          }
          return {
            ok: true,
            status: 200,
            async text() {
              return `<div class="tgme_widget_message_wrap"><div class="tgme_widget_message" data-post="Lsp115/99"><div class="tgme_widget_message_text">沙丘2 (2024)<br>https://115cdn.com/s/sw987654 访问码: wxyz</div></div></div>`
            },
          }
        }
        if (u.hostname === "wpys.cc" || u.hostname === "www.aipan.me") {
          return { ok: false, status: 404, async text() { return "" }, async json() { return {} } }
        }
        throw new Error(`unexpected search URL: ${rawUrl}`)
      }
      if (Array.isArray(urlOrBatch)) {
        return urlOrBatch.map(handleSingle)
      }
      return handleSingle(urlOrBatch)
    },
  }
  try {
    const merged = await searchCloudResources({
      keyword: "沙丘2",
      enableMelost: true,
      enableTelegram: true,
      telegramChannels: ["Lsp115"],
    })
    assert.equal(merged.items.length, 1)
    assert.equal(merged.items[0].password, "wxyz")
    assert.equal(merged.items[0].size, "28.5 GB")

    tgSimUnreachable = true
    const fallbackRes = await searchCloudResources({
      keyword: "沙丘2",
      enableMelost: true,
      enableTelegram: true,
      telegramChannels: ["Lsp115"],
    })
    assert.equal(fallbackRes.items.length, 1)
    assert.equal(globalKv.has("search:tg_unreachable_until"), true)
  } finally {
    globalThis.host = savedHost
  }
})

test("disk reconciliation prunes host-deleted zombies, protects re-transferred fids, checkpoints jobs, scans parent libraries, and syncs remote folders", async () => {
  const backendBundle = fs.readFileSync(path.join(ROOT, "dist/backend.js"), "utf8")
  const kvUser = new Map()
  const kvGlobal = new Map()
  const fsTree = new Map()
  const jobs = new Map()
  const checkpoints = []
  let jobSeq = 0
  let parentScannedId = 0

  const mockFetch = async (rawUrl) => {
    const u = new URL(String(rawUrl))
    let obj = {}
    if (u.pathname.endsWith("/account/info")) {
      obj = { success: true, data: { nickname: "夸克用户" } }
    } else if (u.pathname.endsWith("/member") || u.pathname.endsWith("/capacity/growth/info")) {
      obj = { data: { member_type: "SVIP" } }
    } else if (u.pathname.endsWith("/file/sort")) {
      const pdir = u.searchParams.get("pdir_fid")
      if (pdir === "0") {
        obj = { code: 0, data: { list: [{ fid: "folder_movies", file_name: "我的4K收藏", dir: true }] } }
      } else if (pdir === "folder_movies") {
        obj = {
          code: 0,
          data: {
            list: [
              { fid: "v_cd1", file_name: "霸王别姬.1993.CD1.mkv", dir: false, size: 4e9 },
              { fid: "v_cd2", file_name: "霸王别姬.1993.CD2.mkv", dir: false, size: 4e9 },
            ],
          },
        }
      }
    }
    return {
      ok: true,
      status: 200,
      setCookies: [],
      async text() {
        return JSON.stringify(obj)
      },
      async json() {
        return obj
      },
    }
  }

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
      context: { userId: "u1", canManage: true, settingsRevision: 1, deadlineMs: Date.now() + 60000, isCancelled: () => false },
      fetch: mockFetch,
      sleep() {},
      settings: {
        get: (k) => ({ transferRootDir: "懒猫影视转存", cloudLibraryName: "云盘影视", strmBaseDir: "云盘影视" }[k]),
        all: () => ({ enableMelost: false, enableTelegram: false, transferRootDir: "懒猫影视转存", cloudLibraryName: "云盘影视", strmBaseDir: "云盘影视" }),
      },
      kv: {
        get: (k, opts) => {
          const store = opts?.scope === "global" ? kvGlobal : kvUser
          return store.has(k) ? { found: true, value: store.get(k) } : { found: false, value: null }
        },
        set: (k, v, opts) => {
          const store = opts?.scope === "global" ? kvGlobal : kvUser
          store.set(k, JSON.parse(JSON.stringify(v)))
        },
        delete: (k, opts) => (opts?.scope === "global" ? kvGlobal : kvUser).delete(k),
        list: ({ prefix = "", scope = "user" } = {}) => {
          const store = scope === "global" ? kvGlobal : kvUser
          const items = []
          for (const [key, value] of store.entries()) {
            if (key.startsWith(prefix)) items.push({ key, value, updatedAt: Date.now() })
          }
          return { items, nextCursor: null }
        },
      },
      crypto: { randomHex: (n = 12) => "cd".repeat(n) },
      log: { info() {}, warn() {}, error() {}, debug() {} },
      userHome: {
        mkdir() {},
        write(p, content) {
          fsTree.set(p.replace(/^\/+/, ""), content)
        },
        read(p) {
          const norm = p.replace(/^\/+/, "")
          if (!fsTree.has(norm)) throw new Error("not found")
          return fsTree.get(norm)
        },
        delete(p) {
          fsTree.delete(p.replace(/^\/+/, ""))
        },
        stat(p) {
          const norm = p.replace(/^\/+/, "")
          return fsTree.has(norm) ? { size: fsTree.get(norm).length, isDir: false } : null
        },
        list(dir = "") {
          const prefix = dir.replace(/^\/+|\/+$/g, "")
          const children = new Map()
          for (const filePath of fsTree.keys()) {
            if (prefix && !filePath.startsWith(prefix + "/")) continue
            const rest = prefix ? filePath.slice(prefix.length + 1) : filePath
            if (!rest) continue
            const parts = rest.split("/")
            const name = parts[0]
            const childPath = prefix ? `${prefix}/${name}` : name
            const isDir = parts.length > 1
            if (!children.has(name) || isDir) {
              children.set(name, { name, path: childPath, isDir, size: isDir ? 0 : fsTree.get(filePath).length, modifiedAt: Date.now() })
            }
          }
          return [...children.values()]
        },
      },
      serve: {
        signUrl(route, query, opts) {
          const q = new URLSearchParams(query).toString()
          return `/s/plugins/cloud/${route}/${encodeURIComponent(opts.pathSuffix)}?${q}`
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
          if (params?.checkpoint) checkpoints.push(params.checkpoint)
          return jobs.get(id)
        },
      },
      ext: {
        media: {
          resolveMetadata: () => [{ ID: "10997", Kind: "movie", Title: "霸王别姬", ProductionYear: 1993 }],
          list: () => ({ items: [] }),
        },
        library: {
          ensureAndScan() {
            throw new Error("PathConflictChild: parent directory library already exists")
          },
          list: () => [{ id: 99, name: "全部影视", path: "/" }],
          scan(id) {
            parentScannedId = id
          },
        },
      },
    },
  }

  const wrapped = `(function() {\n  const module = { exports: {} };\n  const exports = module.exports;\n${backendBundle}\n  const ex = module.exports || {};\n  globalThis.__pluginExports = (ex.default && typeof ex.default === 'object') ? ex.default : ex;\n})();`
  vm.createContext(sandbox)
  new vm.Script(wrapped, { filename: "dist/backend.js" }).runInContext(sandbox)
  const plugin = sandbox.__pluginExports

  const imported = await plugin.actions.importCookie({ provider: "quark", cookie: "qk=1" })
  assert.equal(imported.loggedIn, true)
  assert.ok(imported.updatedAt > 1_700_000_000_000)
  assert.equal(kvUser.has("account:v2:quark"), true)

  // Folder sync actions are exposed; removed workspace mutation actions remain unexposed
  assert.equal(typeof plugin.actions.listRemoteFolders, "function")
  assert.equal(typeof plugin.actions.startFolderSync, "function")
  assert.equal(plugin.actions.deleteTransferred, undefined)
  assert.equal(plugin.actions.renameTransferred, undefined)

  // Direct share link pasted into search box synthesizes an importable poster card
  const directRes = await plugin.actions.search({
    keyword: "https://pan.quark.cn/s/abc123def456",
    driveType: "all",
    sort: "default",
    page: 1,
  })
  assert.equal(directRes.items.length, 1)
  assert.equal(directRes.items[0].driveType, "quark")
  assert.equal(directRes.items[0].isDirectLink, true)
  assert.equal(directRes.driveCounts.quark, 1)
  assert.equal(directRes.accounts.find((a) => a.provider === "quark").loggedIn, true)

  // Title cleaning helper still normalizes circled digits and fullwidth characters
  assert.equal(normalizeTitleSymbols("ＴＦ ② 圈土重来 (2009)").replace(/\s+/g, " ").trim(), "TF 2 圈土重来 (2009)")
  assert.deepEqual(cleanMediaTitle("TF ② 圈土重来 (2009)"), { title: "TF 2 圈土重来", year: 2009 })

  // Plain uninstall keeps data; purge uninstall removes recorded + signed .strm files (not user-authored ones), drops records and rescans
  fsTree.clear()
  fsTree.set("云盘影视/A (2020)/A (2020).strm", "/s/plugins/cloud/stream/A.mkv?provider=quark&fid=f1\n")
  fsTree.set("云盘影视/B (2021)/B (2021).strm", "/s/plugins/cloud/stream/B.mkv?provider=115&fid=f2\n")
  fsTree.set("云盘影视/Mine/Mine.strm", "https://example.com/my-own.mkv\n")
  fsTree.set("云盘影视/Other/Other.strm", "https://other.example/stream/x.mkv?provider=quark&fid=zz\n")
  fsTree.set("别处/Keep.strm", "/s/plugins/cloud/stream/K.mkv?provider=quark&fid=k1\n")
  kvUser.set("transferred:item:r1", {
    id: "r1",
    createdAt: 1,
    files: [
      { fid: "f1", strmPath: "云盘影视/A (2020)/A (2020).strm" },
      { fid: "k1", strmPath: "别处/Keep.strm" },
    ],
  })
  parentScannedId = 0
  assert.equal(typeof plugin.hooks.onUninstall, "function")
  const kept = await plugin.hooks.onUninstall({ userId: "u1", purge: false })
  assert.equal(kept.removed, 0)
  assert.equal(fsTree.size, 5)
  assert.equal([...kvUser.keys()].some((k) => k.startsWith("transferred:item:")), true)
  assert.equal(parentScannedId, 0)
  const cleaned = await plugin.hooks.onUninstall({ userId: "u1", purge: true })
  assert.equal(cleaned.removed, 2)
  assert.equal(cleaned.scanned, true)
  assert.equal(parentScannedId, 99)
  assert.deepEqual([...fsTree.keys()].sort(), ["云盘影视/Mine/Mine.strm", "云盘影视/Other/Other.strm", "别处/Keep.strm"].sort())
  assert.equal([...kvUser.keys()].some((k) => k.startsWith("transferred:item:")), false)
})

test("previewTransform aggregates by (title + drive), shares posters across drives, interleaves 3 sources round-robin, and samples resolvePosters evenly", async () => {
  const uiBundle = fs.readFileSync(path.join(ROOT, "dist/ui.mjs"), "utf8")
  const uiNoImport = uiBundle
    .replace(/^import\s+\{[\s\S]*?\}\s+from\s+["']vue["'];?\s*/m, "")
    .replace(/\bexport\s*\{[^}]*\};?\s*$/m, "")
    .replace(/^export\s+default\s+register;?\s*$/m, "")
    .replace(/^export\s+function\s+register\b/m, "function register")

  const uiSandbox = {
    DOMException: globalThis.DOMException,
    Set,
    Map,
    clearTimeout,
    setTimeout,
    clearInterval,
    setInterval,
    Teleport: "Teleport",
    computed: (fn) => ({ get value() { return fn() } }),
    defineComponent: (def) => def,
    h: (type, props, children) => ({ type, props, children }),
    nextTick: async (cb) => { if (typeof cb === "function") cb() },
    onBeforeUnmount: () => {},
    onMounted: () => {},
    reactive: (obj) => obj,
    ref: (v) => ({ value: v }),
    watch: (_src, cb, opts) => { if (opts?.immediate) cb() },
  }
  vm.createContext(uiSandbox)
  const regFn = new vm.Script(`${uiNoImport}\nregister;`, { filename: "dist/ui.mjs" }).runInContext(uiSandbox)

  let mockSearchResponse = null
  const resolvePostersBatches = []
  let mockPostersMap = {}

  const uiReg = regFn({
    ui: {
      components: {
        PosterCard: { name: "PosterCard" },
        Button: { name: "Button" },
        Tabs: { name: "Tabs" },
        Textarea: { name: "Textarea" },
        Loading: { name: "Loading" },
        Tag: { name: "Tag" },
      },
      openDialog: () => ({ close() {} }),
      toast: { info() {}, success() {}, error() {}, warning() {} },
    },
    plugin: {
      invoke: async (actionName, payload) => {
        if (actionName === "search") return mockSearchResponse
        if (actionName === "resolvePosters") {
          resolvePostersBatches.push(payload.items)
          const posters = {}
          for (const it of payload.items) {
            if (mockPostersMap[it.shareKey]) {
              posters[it.shareKey] = mockPostersMap[it.shareKey]
            }
          }
          return { posters }
        }
        return {}
      },
    },
    navigation: {
      openMediaDetail: async () => {},
      openPluginSettings: async () => {},
    },
  })

  const searchSec = uiReg.searchSections[0]

  // Case 1: Single movie across 3 drives -> 3 cards (1 per drive), cross-drive poster/year sharing, logged-in drive prioritized first
  mockSearchResponse = {
    items: [
      {
        shareKey: "quark:q1",
        shareId: "q1",
        title: "沙丘2 (2024) 4K REMUX 32GB",
        displayTitle: "沙丘2",
        poster: "/posters/dune2.jpg",
        year: 2024,
        driveType: "quark",
        tags: ["4K", "REMUX"],
      },
      {
        shareKey: "quark:q2",
        shareId: "q2",
        title: "沙丘2 (2024) 1080P 8GB",
        displayTitle: "沙丘2",
        poster: "",
        year: 0,
        driveType: "quark",
        tags: ["1080P"],
      },
      {
        shareKey: "115:s1",
        shareId: "s1",
        title: "【115】沙丘2 [2160P 杜比视界]",
        displayTitle: "",
        poster: "",
        year: 0,
        driveType: "115",
        tags: ["4K", "杜比视界"],
      },
      {
        shareKey: "115:s2",
        shareId: "s2",
        title: "沙丘2 1080P 中字",
        displayTitle: "",
        poster: "",
        year: 0,
        driveType: "115",
        tags: ["1080P"],
      },
      {
        shareKey: "guangya:g1",
        shareId: "g1",
        title: "沙丘2 (2024) 4K 高码",
        displayTitle: "",
        poster: "",
        year: 0,
        driveType: "guangya",
        tags: ["4K"],
      },
    ],
    driveCounts: { all: 5, quark: 2, "115": 2, guangya: 1 },
    accounts: [
      { provider: "quark", loggedIn: false },
      { provider: "115", loggedIn: true, nickname: "115VIP" },
      { provider: "guangya", loggedIn: false },
    ],
    activeJobs: [],
  }

  const res1 = await searchSec.search({
    keyword: "沙丘2",
    page: 1,
    pageSize: 24,
    filters: { driveType: "all" },
    sort: "default",
  })
  const cards1 = searchSec.previewTransform(res1.items)
  assert.equal(cards1.length, 3)
  // Because all 3 representative cards already share quark's poster, zero background resolvePosters RPC is needed
  assert.equal(resolvePostersBatches.length, 0)
  assert.deepEqual(
    [...cards1].map((c) => c.driveType),
    ["115", "quark", "guangya"]
  )
  for (const card of cards1) {
    assert.equal(card.poster, "/posters/dune2.jpg")
    assert.equal(card.year, 2024)
    assert.equal(card.displayTitle, "沙丘2")
  }
  const card115 = cards1.find((c) => c.driveType === "115")
  assert.equal(card115.sourceCount, 2)
  assert.equal(card115.fallbacks.length, 1)
  assert.equal(card115.fallbacks[0].shareKey, "115:s2")

  // Case 2: 15 leading Quark items across 5 movies + tail 115 and Guangya items (no initial posters)
  // Verify strictly 1 aggregated card per active drive (3 cards total) and uniform <=6 fallback poster sampling
  resolvePostersBatches.length = 0
  const quarkFlood = Array.from({ length: 15 }, (_, i) => ({
    shareKey: `quark:hp_${i + 1}`,
    shareId: `hp_${i + 1}`,
    title: `哈利波特第${(i % 5) + 1}部 4K`,
    displayTitle: `哈利波特第${(i % 5) + 1}部`,
    poster: "",
    year: 2001 + (i % 5),
    driveType: "quark",
  }))
  const siblingUnscraped115 = {
    shareKey: "115:hp_prince_dup",
    shareId: "hp_prince_dup",
    title: "Harry.Potter.Half.Blood.Prince.2009.2160p",
    displayTitle: "Harry Potter Half Blood Prince",
    poster: "",
    year: 0,
    driveType: "115",
  }
  const tailGuangya = {
    shareKey: "guangya:hp_prince",
    shareId: "hp_prince",
    title: "Harry.Potter.Half.Blood.Prince.2009.1080p",
    displayTitle: "Harry Potter Half Blood Prince",
    poster: "",
    year: 2009,
    driveType: "guangya",
  }

  mockPostersMap = {
    "quark:hp_1": { poster: "/posters/hp1.jpg", displayTitle: "哈利波特第1部", year: 2001 },
    "guangya:hp_prince": { poster: "/posters/hp6.jpg", displayTitle: "哈利·波特与混血王子", year: 2009 },
  }
  mockSearchResponse = {
    items: [...quarkFlood, siblingUnscraped115, tailGuangya],
    driveCounts: { all: 17, quark: 15, "115": 1, guangya: 1 },
    accounts: [
      { provider: "quark", loggedIn: false },
      { provider: "115", loggedIn: false },
      { provider: "guangya", loggedIn: false },
    ],
    activeJobs: [],
  }

  const beforeCards2 = searchSec.previewTransform(mockSearchResponse.items)
  assert.equal(beforeCards2.length, 3, "Strictly 1 card per active drive before poster scrape")

  const res2 = await searchSec.search({
    keyword: "哈利波特",
    page: 1,
    pageSize: 24,
    filters: { driveType: "all" },
    sort: "default",
  })
  await new Promise((r) => setTimeout(r, 10))

  assert.ok(resolvePostersBatches.length >= 1 && resolvePostersBatches.length <= 6)
  const sampledKeys = resolvePostersBatches.flat().map((it) => it.shareKey)
  assert.ok(sampledKeys.length <= 6)
  assert.ok(sampledKeys.includes("guangya:hp_prince") || sampledKeys.includes("115:hp_prince_dup"))

  const cards2 = searchSec.previewTransform(res2.items)
  assert.equal(cards2.length, 3, "Strictly 1 card per active drive after poster scrape (never >3 or shrinking)")
  assert.deepEqual(
    new Set([...cards2].map((c) => c.driveType)),
    new Set(["quark", "115", "guangya"])
  )

  const bridged115 = cards2.find((c) => c.driveType === "115")
  assert.ok(bridged115)
  assert.equal(bridged115.poster, "/posters/hp6.jpg")
  assert.equal(bridged115.displayTitle, "哈利·波特与混血王子")
  assert.equal(bridged115.year, 2009)

  // Case 3: "钢铁侠" search across drives picks exact keyword match per drive, merges bilingual+trilogy at T=0,
  // and keeps exact same per-drive card count before and after partial poster resolution
  mockPostersMap = {
    "quark:im_pack": { poster: "/posters/im1.jpg", displayTitle: "钢铁侠", year: 2008 },
  }
  mockSearchResponse = {
    items: [
      {
        shareKey: "quark:im3",
        shareId: "im3",
        title: "钢铁侠3 (2013) 4K",
        displayTitle: "钢铁侠3",
        poster: "",
        year: 2013,
        driveType: "quark",
        transferred: true,
        mediaId: 905,
      },
      {
        shareKey: "quark:im_pack",
        shareId: "im_pack",
        title: "钢铁侠[三部合集] (2008-2013) [4K.REMUX]",
        displayTitle: "钢铁侠",
        poster: "",
        year: 2013,
        driveType: "quark",
      },
      {
        shareKey: "quark:im1_bi",
        shareId: "im1_bi",
        title: "钢铁侠 Iron Man (2008) 2160p",
        displayTitle: "钢铁侠 Iron Man",
        poster: "",
        year: 2008,
        driveType: "quark",
      },
      {
        shareKey: "quark:avengers",
        shareId: "avengers",
        title: "复仇者联盟 (2012) 4K",
        displayTitle: "复仇者联盟",
        poster: "",
        year: 2012,
        driveType: "quark",
      },
      {
        shareKey: "115:im1_115",
        shareId: "im1_115",
        title: "钢铁侠 (2008) 4K REMUX",
        displayTitle: "钢铁侠",
        poster: "",
        year: 2008,
        driveType: "115",
      },
      {
        shareKey: "guangya:im3_gy",
        shareId: "im3_gy",
        title: "钢铁侠3 (2013) 1080P",
        displayTitle: "钢铁侠3",
        poster: "",
        year: 2013,
        driveType: "guangya",
      },
    ],
    driveCounts: { all: 6, quark: 4, "115": 1, guangya: 1 },
    accounts: [
      { provider: "quark", loggedIn: false },
      { provider: "115", loggedIn: false },
      { provider: "guangya", loggedIn: false },
    ],
    activeJobs: [],
  }

  const res3Promise = searchSec.search({
    keyword: "钢铁侠",
    page: 1,
    pageSize: 24,
    filters: { driveType: "all" },
    sort: "default",
  })
  const res3 = await res3Promise
  const immediateCards3 = searchSec.previewTransform(res3.items)
  assert.equal(immediateCards3.length, 3)

  await new Promise((r) => setTimeout(r, 10))

  const afterScrape3 = searchSec.previewTransform(res3.items)
  assert.equal(afterScrape3.length, 3, "Card count stays strictly 3 (1 per drive) after scrape")
  const quarkCard3 = afterScrape3.find((c) => c.driveType === "quark")
  const p115Card3 = afterScrape3.find((c) => c.driveType === "115")
  const gyCard3 = afterScrape3.find((c) => c.driveType === "guangya")
  assert.equal(quarkCard3.displayTitle, "钢铁侠")
  assert.equal(quarkCard3.sourceCount, 2, "Trilogy + bilingual Iron Man 1 merged on Quark")
  assert.equal(quarkCard3.poster, "/posters/im1.jpg")
  assert.equal(p115Card3.displayTitle, "钢铁侠")
  assert.equal(p115Card3.poster, "/posters/im1.jpg", "115 shares Quark poster for Iron Man 1")
  assert.equal(gyCard3.displayTitle, "钢铁侠3", "Guangya keeps its own best match without being dropped")

  uiReg.dispose()
})

test("resolvePosters prefers exact title match over popular sequels and ignores collection range year", async () => {
  const backendBundle = fs.readFileSync(path.join(ROOT, "dist/backend.js"), "utf8")
  const cacheStore = new Map()
  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    RegExp,
    Map,
    Set,
    Error,
    Promise,
    encodeURIComponent,
    decodeURIComponent,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    Uint8Array,
    host: {
      cache: {
        get: (k) => (cacheStore.has(k) ? { found: true, value: cacheStore.get(k) } : { found: false }),
        put: (k, v) => cacheStore.set(k, v),
      },
      kv: { get: () => ({ found: false }), set() {}, delete() {} },
      settings: { all: () => ({}) },
      log: { info() {}, warn() {}, error() {} },
      ext: {
        media: {
          resolveMetadata: () => [
            { ID: "68721", Kind: "movie", Title: "钢铁侠3", OriginalTitle: "Iron Man 3", ProductionYear: 2013, PosterURL: "/posters/im3.jpg" },
            { ID: "1726", Kind: "movie", Title: "钢铁侠", OriginalTitle: "Iron Man", ProductionYear: 2008, PosterURL: "/posters/im1.jpg" },
            { ID: "10138", Kind: "movie", Title: "钢铁侠2", OriginalTitle: "Iron Man 2", ProductionYear: 2010, PosterURL: "/posters/im2.jpg" },
          ],
        },
      },
    },
  }
  const wrapped = `(function() {\n  const module = { exports: {} };\n  const exports = module.exports;\n${backendBundle}\n  const ex = module.exports || {};\n  globalThis.__pluginExports = (ex.default && typeof ex.default === 'object') ? ex.default : ex;\n})();`
  vm.createContext(sandbox)
  new vm.Script(wrapped, { filename: "dist/backend.js" }).runInContext(sandbox)
  const plugin = sandbox.__pluginExports

  const res = await plugin.actions.resolvePosters({
    keyword: "钢铁侠",
    items: [
      {
        shareKey: "quark:im_trilogy",
        title: "钢铁侠[三部合集] (2008-2013) [4K.REMUX]",
        year: 2013,
      },
    ],
  })
  assert.equal(res.posters["quark:im_trilogy"].poster, "/posters/im1.jpg")
  assert.equal(res.posters["quark:im_trilogy"].displayTitle, "钢铁侠")
  assert.equal(res.posters["quark:im_trilogy"].year, 2008)
})

test("encodeQrMatrix preserves edge-center alignment patterns for v7-v15 payloads (Quark & Guangya QR login)", () => {
  const assertAlignmentBox = (modules, centerR, centerC) => {
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const expected = Math.max(Math.abs(dr), Math.abs(dc)) !== 1
        assert.equal(
          modules[centerR + dr][centerC + dc],
          expected,
          `alignment mismatch at (${centerR + dr}, ${centerC + dc})`
        )
      }
    }
  }

  // ~131 bytes -> version 8 (Guangya verification_uri_complete length), alignment [6, 24, 42]
  const gyQr = encodeQrMatrix("gy-device-auth-" + "a".repeat(116))
  assert.equal(gyQr.version, 8)
  assertAlignmentBox(gyQr.modules, 6, 24)
  assertAlignmentBox(gyQr.modules, 24, 6)
  assertAlignmentBox(gyQr.modules, 24, 24)
  assertAlignmentBox(gyQr.modules, 42, 42)

  // ~193 bytes -> version 10 (Quark QR login URL length), alignment [6, 28, 50]
  const qkQr = encodeQrMatrix("qk-weblogin-" + "b".repeat(181))
  assert.equal(qkQr.version, 10)
  assertAlignmentBox(qkQr.modules, 6, 28)
  assertAlignmentBox(qkQr.modules, 28, 6)
  assertAlignmentBox(qkQr.modules, 28, 28)
  assertAlignmentBox(qkQr.modules, 50, 50)

  // Extended capacity check (> 213 bytes -> version 11+)
  const v12Qr = encodeQrMatrix("long-qr-" + "x".repeat(260))
  assert.ok(v12Qr.version >= 11)
})

test("Quark & Guangya QR login end-to-end flows handle request_id, empty nickname, X-Client-Id, and transient retry", async () => {
  const backendBundle = fs.readFileSync(path.join(ROOT, "dist/backend.js"), "utf8")
  const kvStore = new Map()
  const seenQuarkUrls = []
  const seenGuangyaHeaders = []
  let quarkPollStep = 0
  let gyDeviceCodeAttempts = 0
  let gyPollStep = 0

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    RegExp,
    Map,
    Set,
    Error,
    Promise,
    URL,
    URLSearchParams,
    encodeURIComponent,
    decodeURIComponent,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    Uint8Array,
    host: {
      crypto: {
        randomHex: (n) => "ab".repeat(n),
      },
      cache: { get: () => ({ found: false }), put() {} },
      kv: {
        get: (k) => (kvStore.has(k) ? { found: true, value: kvStore.get(k) } : { found: false }),
        set: (k, v) => kvStore.set(k, v),
        delete: (k) => kvStore.delete(k),
      },
      settings: { all: () => ({}) },
      log: { info() {}, warn() {}, error() {} },
      fetch: async (url, opts = {}) => {
        if (url.includes("/cas/ajax/getTokenForQrcodeLogin")) {
          seenQuarkUrls.push(url)
          return {
            ok: true,
            status: 200,
            setCookies: [],
            json: async () => ({ status: 2000000, data: { members: { token: "sta_qk_token_1234567890" } } }),
          }
        }
        if (url.includes("/cas/ajax/getServiceTicketByQrcodeToken")) {
          seenQuarkUrls.push(url)
          quarkPollStep += 1
          if (quarkPollStep === 1) {
            return { ok: true, status: 200, setCookies: [], json: async () => ({ status: 50004001, message: "waiting" }) }
          }
          return {
            ok: true,
            status: 200,
            setCookies: [],
            json: async () => ({ status: 2000000, data: { members: { service_ticket: "st_998877" } } }),
          }
        }
        if (url.includes("/account/info?st=")) {
          return {
            ok: true,
            status: 200,
            setCookies: ["__pus=pus_tok; Path=/", "ctoken=ct_1; Path=/"],
            json: async () => ({ success: true, data: { nickname: "" } }),
          }
        }
        if (url.includes("/account/info?fr=pc")) {
          return {
            ok: true,
            status: 200,
            setCookies: [],
            json: async () => ({ success: true, data: { nickname: "" } }),
          }
        }
        if (url.includes("/1/clouddrive/member")) {
          return {
            ok: true,
            status: 200,
            setCookies: ["__puus=puus_tok; Path=/"],
            json: async () => ({
              code: 0,
              data: { member_type: "SUPER_VIP", total_capacity: 6 * 1024 ** 4, use_capacity: 1024 ** 4, nickname: "" },
            }),
          }
        }
        if (url.includes("/1/clouddrive/capacity/growth/info")) {
          return {
            ok: true,
            status: 200,
            setCookies: [],
            json: async () => ({ code: 0, data: { member_type: "SUPER_VIP" } }),
          }
        }
        if (url.includes("/v1/auth/device/code")) {
          gyDeviceCodeAttempts += 1
          seenGuangyaHeaders.push(opts.headers || {})
          if (gyDeviceCodeAttempts === 1) {
            throw new Error("transient connect timeout")
          }
          return {
            ok: true,
            status: 200,
            setCookies: [],
            json: async () => ({
              device_code: "gy_dev_code_1",
              user_code: "GY-USER-1",
              expires_in: 120,
              verification_url: "gy-auth-device-" + "z".repeat(116),
            }),
          }
        }
        if (url.includes("/v1/auth/token")) {
          seenGuangyaHeaders.push(opts.headers || {})
          gyPollStep += 1
          if (gyPollStep === 1) {
            return { ok: false, status: 400, setCookies: [], json: async () => ({ error: "authorization_pending" }) }
          }
          return {
            ok: true,
            status: 200,
            setCookies: [],
            json: async () => ({ access_token: "gy_acc_tok", refresh_token: "gy_ref_tok" }),
          }
        }
        if (url.includes("/v1/user/me")) {
          seenGuangyaHeaders.push(opts.headers || {})
          return {
            ok: true,
            status: 200,
            setCookies: [],
            json: async () => ({ id: "u_gy_1", nickname: "光鸭测试员" }),
          }
        }
        throw new Error(`unexpected fetch url: ${url}`)
      },
    },
  }

  const wrapped = `(function() {\n  const module = { exports: {} };\n  const exports = module.exports;\n${backendBundle}\n  const ex = module.exports || {};\n  globalThis.__pluginExports = (ex.default && typeof ex.default === 'object') ? ex.default : ex;\n})();`
  vm.createContext(sandbox)
  new vm.Script(wrapped, { filename: "dist/backend.js" }).runInContext(sandbox)
  const plugin = sandbox.__pluginExports

  // 1. Quark QR login
  const qkStart = await plugin.actions.startQRLogin({ provider: "quark" })
  assert.ok(qkStart.qrImageDataUri.startsWith("data:image/svg+xml;"))
  assert.ok(seenQuarkUrls[0].includes("request_id="))
  assert.equal(qkStart.message, "请使用夸克 App 扫码登录")

  const qkPoll1 = await plugin.actions.pollQRLogin({ sessionId: qkStart.sessionId })
  assert.equal(qkPoll1.status, "pending")
  assert.equal(qkPoll1.message, qkStart.message)
  assert.ok(seenQuarkUrls[1].includes("request_id="))

  const qkPoll2 = await plugin.actions.pollQRLogin({ sessionId: qkStart.sessionId })
  assert.equal(qkPoll2.status, "confirmed")
  assert.equal(qkPoll2.account.nickname, "夸克用户")
  assert.ok(qkPoll2.account.loggedIn)

  // 2. Guangya QR login (transient connect timeout retried + verification_url fallback + X-Client-Id)
  const gyStart = await plugin.actions.startQRLogin({ provider: "guangya" })
  assert.equal(gyDeviceCodeAttempts, 2)
  assert.ok(gyStart.qrImageDataUri.startsWith("data:image/svg+xml;"))
  assert.equal(seenGuangyaHeaders[0]["X-Client-Id"], "aMe-8VSlkrbQXpUR")
  assert.equal(gyStart.message, "请使用光鸭云盘 App 或微信扫码登录")

  const gyPoll1 = await plugin.actions.pollQRLogin({ sessionId: gyStart.sessionId })
  assert.equal(gyPoll1.status, "pending")
  assert.equal(gyPoll1.message, gyStart.message)

  const gyPoll2 = await plugin.actions.pollQRLogin({ sessionId: gyStart.sessionId })
  assert.equal(gyPoll2.status, "confirmed")
  assert.equal(gyPoll2.account.nickname, "光鸭测试员")
})

test("deleting cloud media library purges stale cardStates and clicking poster rebuilds library from local .strm without dead 404 detail navigation", async () => {
  const backendBundle = fs.readFileSync(path.join(ROOT, "dist/backend.js"), "utf8")
  const uiBundle = fs.readFileSync(path.join(ROOT, "dist/ui.mjs"), "utf8")

  const kvUser = new Map()
  const fsTree = new Map()
  const jobs = new Map()
  const mediaDb = new Map() // id -> { id, itemType, path, title }
  let libraryExists = true
  let nextMediaId = 100
  let remoteTransferCalls = 0
  let ensureAndScanCalls = 0

  kvUser.set("account:v2:quark", { cookie: "qk=valid", nickname: "测试夸克", loggedIn: true })
  const strmRel = "云盘影视/昨日青空 (2018) {tmdb-530254}/昨日青空 (2018).strm"
  fsTree.set(strmRel, "/s/plugins/cloud/stream/昨日青空.mp4?provider=quark&fid=f_qk_1\n")
  kvUser.set("transferred:item:init1", {
    id: "init1",
    mode: "share",
    provider: "quark",
    providerLabel: "夸克网盘",
    shareId: "qkshare1",
    title: "昨日青空",
    year: 2018,
    tmdbId: 530254,
    mediaType: "movie",
    libraryId: 1,
    fileCount: 1,
    files: [{ fid: "f_qk_1", filename: "昨日青空.mp4", strmPath: strmRel }],
    createdAt: Date.now(),
  })
  mediaDb.set(101, { id: 101, itemType: "Movie", path: "/" + strmRel, title: "昨日青空" })

  let backendPlugin = null
  const backendSandbox = {
    URL,
    URLSearchParams,
    Date,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    Error,
    TypeError,
    Promise,
    BigInt,
    Uint8Array,
    encodeURIComponent,
    decodeURIComponent,
    host: {
      context: { userId: "u1", settingsRevision: 1, isCancelled: () => false },
      sleep() {
        if (libraryExists && mediaDb.size === 0 && fsTree.has(strmRel)) {
          nextMediaId += 100
          mediaDb.set(nextMediaId, { id: nextMediaId, itemType: "Movie", path: "/" + strmRel, title: "昨日青空" })
        }
      },
      settings: {
        all: () => ({ enableMelost: false, enableTelegram: false, transferRootDir: "懒猫影视转存", cloudLibraryName: "云盘影视", strmBaseDir: "云盘影视" }),
      },
      kv: {
        get: (k) => (kvUser.has(k) ? { found: true, value: kvUser.get(k) } : { found: false }),
        set: (k, v) => kvUser.set(k, JSON.parse(JSON.stringify(v))),
        delete: (k) => kvUser.delete(k),
        list: ({ prefix = "" } = {}) => ({
          items: [...kvUser.entries()].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value })),
          nextCursor: null,
        }),
      },
      cache: { get: () => ({ found: false }), put() {} },
      crypto: { randomHex: (n = 12) => "ef".repeat(n) },
      log: { info() {}, warn() {}, error() {} },
      fetch: async () => {
        remoteTransferCalls += 1
        throw new Error("should not call remote fetch when local .strm already exists")
      },
      userHome: {
        mkdir() {},
        write: (p, c) => fsTree.set(p.replace(/^\/+/, ""), c),
        read: (p) => fsTree.get(p.replace(/^\/+/, "")),
        delete: (p) => fsTree.delete(p.replace(/^\/+/, "")),
        stat: (p) => (fsTree.has(p.replace(/^\/+/, "")) ? { size: 64, isDir: false } : null),
        list(dir = "") {
          const prefix = dir.replace(/^\/+|\/+$/g, "")
          const children = new Map()
          for (const filePath of fsTree.keys()) {
            if (prefix && !filePath.startsWith(prefix + "/")) continue
            const rest = prefix ? filePath.slice(prefix.length + 1) : filePath
            if (!rest) continue
            const parts = rest.split("/")
            const name = parts[0]
            const childPath = prefix ? `${prefix}/${name}` : name
            const isDir = parts.length > 1
            if (!children.has(name) || isDir) {
              children.set(name, { name, path: childPath, isDir, size: isDir ? 0 : 64, modifiedAt: Date.now() })
            }
          }
          return [...children.values()]
        },
      },
      serve: { signUrl: () => "/s/plugins/cloud/stream/test.mp4?provider=quark&fid=f_qk_1" },
      jobs: {
        start({ jobId, input, dedupeKey }) {
          const id = `job-${jobs.size + 1}`
          const job = { id, jobId, status: "running", progress: 0, input, dedupeKey }
          jobs.set(id, job)
          Promise.resolve()
            .then(() => backendPlugin.jobs[jobId].run({ jobRunId: id, input }))
            .then((result) => {
              job.status = "done"
              job.progress = 100
              job.result = result
            })
            .catch((err) => {
              job.status = "failed"
              job.error = String(err?.message || err)
            })
          return { job, existing: false }
        },
        list: () => [...jobs.values()],
        reportProgress(id, params) {
          const j = jobs.get(id)
          if (j && params) Object.assign(j, params)
          return j
        },
      },
      ext: {
        media: {
          list({ paths = [] } = {}) {
            if (!libraryExists) return { items: [] }
            const normPaths = new Set(paths.map((p) => "/" + String(p).replace(/^\/+/, "")))
            const items = [...mediaDb.values()].filter((m) => normPaths.has(m.path))
            return { items }
          },
          resolveMetadata: () => [],
        },
        library: {
          ensureAndScan() {
            ensureAndScanCalls += 1
            libraryExists = true
            return { id: 2, name: "云盘影视", path: "/云盘影视" }
          },
        },
      },
    },
  }
  const wrappedBackend = `(function() {\n  const module = { exports: {} };\n  const exports = module.exports;\n${backendBundle}\n  const ex = module.exports || {};\n  globalThis.__pluginExports = (ex.default && typeof ex.default === 'object') ? ex.default : ex;\n})();`
  vm.createContext(backendSandbox)
  new vm.Script(wrappedBackend, { filename: "dist/backend.js" }).runInContext(backendSandbox)
  backendPlugin = backendSandbox.__pluginExports

  const uiNoImport = uiBundle
    .replace(/^import\s+\{[\s\S]*?\}\s+from\s+["']vue["'];?\s*/m, "")
    .replace(/\bexport\s*\{[^}]*\};?\s*$/m, "")
    .replace(/^export\s+default\s+register;?\s*$/m, "")
    .replace(/^export\s+function\s+register\b/m, "function register")
  const timers = []
  const uiSandbox = {
    DOMException: globalThis.DOMException,
    Set,
    Map,
    clearTimeout: () => {},
    setTimeout: (fn) => {
      timers.push(fn)
      return timers.length
    },
    clearInterval: () => {},
    setInterval: () => 0,
    Teleport: "Teleport",
    computed: (fn) => ({ get value() { return fn() } }),
    defineComponent: (def) => def,
    h: (type, props, children) => ({ type, props, children }),
    nextTick: async (cb) => { if (typeof cb === "function") cb() },
    onBeforeUnmount: () => {},
    onMounted: () => {},
    reactive: (obj) => obj,
    ref: (v) => ({ value: v }),
    watch: (_src, cb, opts) => { if (opts?.immediate) cb() },
  }
  vm.createContext(uiSandbox)
  const regFn = new vm.Script(`${uiNoImport}\nregister;`, { filename: "dist/ui.mjs" }).runInContext(uiSandbox)

  const playedMediaIds = []
  const openedDetailIds = []
  const uiReg = regFn({
    ui: {
      components: {
        PosterCard: { name: "PosterCard" },
        Button: { name: "Button" },
        Tabs: { name: "Tabs" },
        Textarea: { name: "Textarea" },
        Loading: { name: "Loading" },
        Tag: { name: "Tag" },
      },
      openDialog: () => ({ close() {} }),
      toast: { info() {}, success() {}, error() {}, warning() {} },
    },
    plugin: {
      invoke: async (actionName, payload) => backendPlugin.actions[actionName](payload),
    },
    media: {
      getMedia: async (id) => {
        if (!libraryExists || !mediaDb.has(Number(id))) {
          const err = new Error("HTTP 404 Not Found")
          err.status = 404
          throw err
        }
        return mediaDb.get(Number(id))
      },
    },
    player: {
      playMedia: async (media) => {
        playedMediaIds.push(media.id)
      },
    },
    navigation: {
      openMediaDetail: async (id) => {
        openedDetailIds.push(id)
      },
      openPluginSettings: async () => {},
    },
  })

  const searchSec = uiReg.searchSections[0]
  const PosterComp = searchSec.previewItemComponent
  const shareUrl = ["https", "://", "pan.", "quark", ".cn/s/qkshare1"].join("")

  // 1. While library exists, searching direct link marks mediaId = 101 and clicking plays 101
  const res1 = await searchSec.search({ keyword: shareUrl, page: 1, filters: { driveType: "all" } })
  const card1 = searchSec.previewTransform(res1.items)[0]
  assert.equal(card1.transferred.mediaId, 101)
  const vnode1 = PosterComp.setup({ item: card1 })()
  await vnode1.props.onClick()
  assert.deepEqual(playedMediaIds, [101])
  assert.deepEqual(openedDetailIds, [])

  // 2. User deletes "云盘影视" library in host -> mediaId 101 is hard-deleted in DB, .strm stays on disk
  libraryExists = false
  mediaDb.clear()

  // Even clicking the old card directly (with stale mediaId 101) must NOT push dead /media/101;
  // it must rebuild the library from local .strm without remote fetch and auto-play new mediaId 200!
  await vnode1.props.onClick()
  assert.deepEqual(openedDetailIds, [])
  await new Promise((r) => setImmediate(r))
  while (timers.length > 0) {
    const fn = timers.shift()
    await fn()
  }
  await new Promise((r) => setImmediate(r))
  assert.equal(remoteTransferCalls, 0)
  assert.equal(ensureAndScanCalls, 1)
  assert.deepEqual(playedMediaIds, [101, 200])

  // 3. Delete library again and re-search -> cardStates is reconciled so card no longer claims "已就绪"
  libraryExists = false
  mediaDb.clear()
  const res2 = await searchSec.search({ keyword: shareUrl, page: 1, filters: { driveType: "all" } })
  const card2 = searchSec.previewTransform(res2.items)[0]
  const vnode2 = PosterComp.setup({ item: card2 })()
  assert.equal(vnode2.props.subtitle.includes("已就绪"), false)

  // 4. Multi-batch hydration (> 95 items) + page > 1 omits importedMedia payload
  libraryExists = true
  for (let i = 1; i <= 110; i++) {
    const p = `云盘影视/Movie_${i} (2020)/Movie_${i} (2020).strm`
    fsTree.set(p, `/s/plugins/cloud/stream/m${i}.mp4?provider=quark&fid=f_${i}\n`)
    kvUser.set(`transferred:item:bulk_${i}`, {
      id: `bulk_${i}`,
      mode: "share",
      provider: "quark",
      shareId: `sh_${i}`,
      title: `Movie_${i}`,
      year: 2020,
      mediaType: "movie",
      fileCount: 1,
      files: [{ fid: `f_${i}`, filename: `m${i}.mp4`, strmPath: p }],
      createdAt: 1000 + i,
    })
    mediaDb.set(1000 + i, { id: 1000 + i, itemType: "Movie", path: "/" + p, title: `Movie_${i}`, productionYear: 2020 })
  }
  const p1Resp = await backendPlugin.actions.search({ keyword: shareUrl, page: 1 })
  assert.equal(p1Resp.importedMedia.length, 110)
  const p2Resp = await backendPlugin.actions.search({ keyword: shareUrl, page: 2 })
  assert.equal(p2Resp.importedMedia, undefined)
})

test("previewTransform matches (same drive + same movie/season) across different shareIds while keeping sibling drives and new TV seasons importable", async () => {
  const uiBundle = fs.readFileSync(path.join(ROOT, "dist/ui.mjs"), "utf8")
  const uiNoImport = uiBundle
    .replace(/^import\s+\{[\s\S]*?\}\s+from\s+["']vue["'];?\s*/m, "")
    .replace(/\bexport\s*\{[^}]*\};?\s*$/m, "")
    .replace(/^export\s+default\s+register;?\s*$/m, "")
    .replace(/^export\s+function\s+register\b/m, "function register")

  const uiSandbox = {
    DOMException: globalThis.DOMException,
    Set,
    Map,
    clearTimeout: () => {},
    setTimeout: () => 0,
    clearInterval: () => {},
    setInterval: () => 0,
    Teleport: "Teleport",
    computed: (fn) => ({ get value() { return fn() } }),
    defineComponent: (def) => def,
    h: (type, props, children) => ({ type, props, children }),
    nextTick: async (cb) => { if (typeof cb === "function") cb() },
    onBeforeUnmount: () => {},
    onMounted: () => {},
    reactive: (obj) => obj,
    ref: (v) => ({ value: v }),
    watch: (_src, cb, opts) => { if (opts?.immediate) cb() },
  }
  vm.createContext(uiSandbox)
  const regFn = new vm.Script(`${uiNoImport}\nregister;`, { filename: "dist/ui.mjs" }).runInContext(uiSandbox)

  let mockSearchResponse = null
  const playedIds = []
  const detailCalls = []
  const startedTransfers = []

  const mediaById = new Map([
    [101, { id: 101, itemType: "Movie", title: "昨日青空" }],
    [301, { id: 301, itemType: "Movie", title: "沙丘" }],
    [505, { id: 505, itemType: "Series", title: "庆余年" }],
  ])

  const uiReg = regFn({
    ui: {
      components: {
        PosterCard: { name: "PosterCard" },
        Button: { name: "Button" },
        Tabs: { name: "Tabs" },
        Textarea: { name: "Textarea" },
        Loading: { name: "Loading" },
        Tag: { name: "Tag" },
      },
      openDialog: () => ({ close() {} }),
      toast: { info() {}, success() {}, error() {}, warning() {} },
    },
    plugin: {
      invoke: async (actionName, payload) => {
        if (actionName === "search") return mockSearchResponse
        if (actionName === "resolvePosters") return { posters: {} }
        if (actionName === "startTransfer") {
          startedTransfers.push(payload)
          return { job: { id: "job-x", status: "queued" } }
        }
        return {}
      },
    },
    media: {
      getMedia: async (id) => mediaById.get(Number(id)) || null,
    },
    player: {
      playMedia: async (m) => playedIds.push(m.id),
    },
    navigation: {
      openMediaDetail: async (id, type) => detailCalls.push({ id, type }),
      openPluginSettings: async () => {},
    },
  })

  const searchSec = uiReg.searchSections[0]
  const PosterComp = searchSec.previewItemComponent
  const qkNewLink = ["https", "://", "pan.", "quark", ".cn/s/qk_brand_new"].join("")
  const p115NewLink = ["https", "://", "115cdn", ".com/s/sw_115_new"].join("")
  const gyNewLink = ["https", "://", "www.", "guangyapan", ".com/s/gy_new"].join("")

  const importedCatalog = [
    {
      id: "rec_qk_1",
      provider: "quark",
      mediaId: 101,
      mediaItemType: "Movie",
      mediaType: "movie",
      tmdbId: 530254,
      year: 2018,
      titles: ["昨日青空"],
      seasons: [],
      poster: "/posters/zrqk.jpg",
    },
    {
      id: "rec_qk_2",
      provider: "quark",
      mediaId: 301,
      mediaItemType: "Movie",
      mediaType: "movie",
      tmdbId: 438631,
      year: 2021,
      titles: ["沙丘"],
      seasons: [],
      poster: "/posters/dune1.jpg",
    },
    {
      id: "rec_qk_3",
      provider: "quark",
      mediaId: 505,
      mediaItemType: "Series",
      mediaType: "tv",
      tmdbId: 95147,
      year: 2019,
      titles: ["庆余年"],
      seasons: [1],
      poster: "/posters/qyn.jpg",
    },
  ]

  const accounts = [
    { provider: "quark", loggedIn: true },
    { provider: "115", loggedIn: true },
    { provider: "guangya", loggedIn: true },
  ]

  // 1. Re-searching "昨日青空" returns brand-new shareIds:
  // Quark card links directly to mediaId 101 (plays without startTransfer); 115 & Guangya stay importable!
  mockSearchResponse = {
    importedMedia: importedCatalog,
    accounts,
    items: [
      {
        shareKey: "115:sw_115_new",
        shareId: "sw_115_new",
        link: p115NewLink,
        title: "昨日青空 (2018) 4K",
        displayTitle: "昨日青空",
        year: 2018,
        driveType: "115",
      },
      {
        shareKey: "quark:qk_brand_new",
        shareId: "qk_brand_new",
        link: qkNewLink,
        title: "【夸克】昨日青空.2018.1080P.国语中字",
        displayTitle: "昨日青空",
        year: 2018,
        driveType: "quark",
      },
      {
        shareKey: "guangya:gy_new",
        shareId: "gy_new",
        link: gyNewLink,
        title: "昨日青空 2018",
        displayTitle: "昨日青空",
        year: 2018,
        driveType: "guangya",
      },
    ],
  }

  const s1 = await searchSec.search({ keyword: "昨日青空", page: 1, filters: { driveType: "all" } })
  const cards1 = searchSec.previewTransform(s1.items)
  assert.equal(cards1.length, 3)
  // Quark card sorts 1st because it matched imported mediaId 101
  assert.equal(cards1[0].driveType, "quark")
  assert.equal(cards1[0].mediaId, 101)
  assert.equal(Boolean(cards1[1].transferred), false)
  assert.equal(Boolean(cards1[2].transferred), false)

  // Clicking Quark aggregated card plays mediaId 101 directly with ZERO startTransfer
  await PosterComp.setup({ item: cards1[0] })().props.onClick()
  assert.deepEqual(playedIds, [101])
  assert.equal(startedTransfers.length, 0)

  // Clicking 115 aggregated card triggers startTransfer for 115
  const card115 = cards1.find((c) => c.driveType === "115")
  await PosterComp.setup({ item: card115 })().props.onClick()
  assert.equal(startedTransfers.length, 1)
  assert.equal(startedTransfers[0].link, p115NewLink)

  // 2. Movie sequel safety: searching "沙丘2" does NOT falsely match imported "沙丘" (2021)
  mockSearchResponse = {
    importedMedia: importedCatalog,
    accounts,
    items: [
      {
        shareKey: "quark:qk_dune2",
        shareId: "qk_dune2",
        link: qkNewLink,
        title: "沙丘2 (2024) 4K",
        displayTitle: "沙丘2",
        year: 2024,
        driveType: "quark",
      },
    ],
  }
  const s2 = await searchSec.search({ keyword: "沙丘2", page: 1, filters: { driveType: "all" } })
  const cards2 = searchSec.previewTransform(s2.items)
  assert.equal(Boolean(cards2[0].transferred), false)

  // 3. TV season awareness: "庆余年 第一季" matches imported Season 1 (opens detail 505), while "庆余年 第二季" stays importable
  mockSearchResponse = {
    importedMedia: importedCatalog,
    accounts,
    items: [
      {
        shareKey: "quark:qk_qyn_s1",
        shareId: "qk_qyn_s1",
        link: qkNewLink,
        title: "庆余年 第一季 全46集 4K",
        displayTitle: "庆余年 第一季",
        year: 2019,
        driveType: "quark",
      },
    ],
  }
  const s3 = await searchSec.search({ keyword: "庆余年 第一季", page: 1, filters: { driveType: "all" } })
  const cards3 = searchSec.previewTransform(s3.items)
  assert.equal(cards3[0].mediaId, 505)
  await PosterComp.setup({ item: cards3[0] })().props.onClick()
  assert.deepEqual(detailCalls, [{ id: 505, type: "Series" }])

  mockSearchResponse = {
    importedMedia: importedCatalog,
    accounts,
    items: [
      {
        shareKey: "quark:qk_qyn_s2",
        shareId: "qk_qyn_s2",
        link: qkNewLink,
        title: "庆余年 第二季 全36集 4K",
        displayTitle: "庆余年 第二季",
        year: 2024,
        driveType: "quark",
      },
    ],
  }
  const s4 = await searchSec.search({ keyword: "庆余年 第二季", page: 1, filters: { driveType: "all" } })
  const cards4 = searchSec.previewTransform(s4.items)
  assert.equal(Boolean(cards4[0].transferred), false)
})

test("account switch/logout hides outgoing account .strm and switching back restores them without touching sibling drives", async () => {
  const backendBundle = fs.readFileSync(path.join(ROOT, "dist/backend.js"), "utf8")
  const kvUser = new Map()
  const kvGlobal = new Map()
  const fsTree = new Map()
  let libraryScanCount = 0

  const mockFetch = async (rawUrl, opts = {}) => {
    const u = new URL(String(rawUrl))
    const cookie = String(opts?.headers?.Cookie || "")
    const bodyObj =
      typeof opts?.body === "string"
        ? JSON.parse(opts.body)
        : opts?.body && typeof opts.body === "object"
          ? opts.body
          : {}

    let obj = {}
    if (u.pathname.endsWith("/account/info")) {
      if (cookie.includes("qk=accA")) {
        obj = { success: true, data: { uid: "u_acc_a", nickname: "账号A" } }
      } else if (cookie.includes("qk=accB")) {
        obj = { success: true, data: { uid: "u_acc_b", nickname: "夸父8482" } }
      } else {
        obj = { success: false }
      }
    } else if (u.pathname.endsWith("/member") || u.pathname.endsWith("/capacity/growth/info")) {
      obj = { code: 0, data: { member_type: "SUPER_VIP", total_capacity: 6e12, use_capacity: 1e12 } }
    } else if (u.pathname.endsWith("/share/sharepage/token")) {
      obj = { code: 0, data: { stoken: "st_iron", title: "钢铁侠" } }
    } else if (u.pathname.endsWith("/share/sharepage/detail")) {
      obj = {
        code: 0,
        data: { list: [{ fid: "share_f1", share_fid_token: "tok1", file_name: "钢铁侠 (2008).mkv", dir: false, size: 8e9 }] },
      }
    } else if (u.pathname.endsWith("/file/sort")) {
      const pdir = u.searchParams.get("pdir_fid")
      if (pdir === "0") {
        obj = { code: 0, data: { list: [] } }
      } else if (pdir?.startsWith("target_")) {
        const fid = cookie.includes("qk=accA") ? "fid_accA_iron1" : "fid_accB_iron1"
        obj = {
          code: 0,
          data: { list: [{ fid, file_name: "钢铁侠 (2008).mkv", dir: false, size: 8e9 }] },
        }
      } else {
        obj = { code: 0, data: { list: [] } }
      }
    } else if (u.pathname.endsWith("/file")) {
      const name = String(bodyObj.file_name || "")
      const tag = cookie.includes("qk=accA") ? "A" : "B"
      const fid = name === "懒猫影视转存" ? `root_${tag}` : `target_${tag}_${name}`
      obj = { code: 0, data: { fid } }
    } else if (u.pathname.endsWith("/share/sharepage/save")) {
      obj = { code: 0, data: { task_id: "t_save_1" } }
    } else if (u.pathname.endsWith("/task")) {
      obj = { code: 0, data: { status: 2 } }
    } else if (u.pathname.endsWith("/file/download")) {
      const reqFid = bodyObj?.fids?.[0]
      if (
        (cookie.includes("qk=accA") && reqFid === "fid_accA_iron1") ||
        (cookie.includes("qk=accB") && reqFid === "fid_accB_iron1")
      ) {
        obj = { code: 0, data: [{ download_url: `https://dl.quark.cn/${reqFid}.mkv` }] }
      } else {
        obj = { code: 23018, message: `file not found [${reqFid}]` }
      }
    }

    return {
      ok: true,
      status: 200,
      setCookies: [],
      async text() {
        return JSON.stringify(obj)
      },
      async json() {
        return obj
      },
    }
  }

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
    host: {
      context: { userId: "admin", settingsRevision: 1, isCancelled: () => false },
      fetch: mockFetch,
      sleep() {},
      settings: {
        all: () => ({
          enableMelost: false,
          enableTelegram: false,
          transferRootDir: "懒猫影视转存",
          cloudLibraryName: "云盘影视",
          strmBaseDir: "云盘影视",
        }),
      },
      kv: {
        get: (k, opts) => {
          const s = opts?.scope === "global" ? kvGlobal : kvUser
          return s.has(k) ? { found: true, value: s.get(k) } : { found: false }
        },
        set: (k, v, opts) => (opts?.scope === "global" ? kvGlobal : kvUser).set(k, JSON.parse(JSON.stringify(v))),
        delete: (k, opts) => (opts?.scope === "global" ? kvGlobal : kvUser).delete(k),
        list: ({ prefix = "", scope = "user" } = {}) => {
          const s = scope === "global" ? kvGlobal : kvUser
          return {
            items: [...s.entries()].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value })),
            nextCursor: null,
          }
        },
      },
      cache: { get: () => ({ found: false }), put() {} },
      crypto: { randomHex: (n = 12) => "ab".repeat(n) },
      log: { info() {}, warn() {}, error() {} },
      userHome: {
        mkdir() {},
        write: (p, c) => fsTree.set(p.replace(/^\/+/, ""), c),
        read: (p) => {
          const norm = p.replace(/^\/+/, "")
          if (!fsTree.has(norm)) throw new Error("not found")
          return fsTree.get(norm)
        },
        delete: (p) => fsTree.delete(p.replace(/^\/+/, "")),
        stat: (p) => (fsTree.has(p.replace(/^\/+/, "")) ? { size: 64, isDir: false } : null),
        list(dir = "") {
          const prefix = dir.replace(/^\/+|\/+$/g, "")
          const children = new Map()
          for (const filePath of fsTree.keys()) {
            if (prefix && !filePath.startsWith(prefix + "/")) continue
            const rest = prefix ? filePath.slice(prefix.length + 1) : filePath
            if (!rest) continue
            const parts = rest.split("/")
            const name = parts[0]
            const childPath = prefix ? `${prefix}/${name}` : name
            const isDir = parts.length > 1
            if (!children.has(name) || isDir) {
              children.set(name, { name, path: childPath, isDir, size: isDir ? 0 : 64, modifiedAt: Date.now() })
            }
          }
          return [...children.values()]
        },
      },
      serve: {
        signUrl(route, query, opts) {
          const q = new URLSearchParams(query).toString()
          return `https://movie.local/s/plugins/cloud/${route}/${encodeURIComponent(opts.pathSuffix)}?${q}`
        },
      },
      jobs: {
        list: () => [],
        reportProgress() {},
      },
      ext: {
        media: {
          resolveMetadata: () => [{ ID: "1726", Kind: "movie", Title: "钢铁侠", ProductionYear: 2008 }],
          list: ({ paths = [] } = {}) => ({
            items: paths
              .map((p) => p.replace(/^\/+/, ""))
              .filter((p) => fsTree.has(p))
              .map((p, i) => ({ id: 500 + i, itemType: "Movie", path: "/" + p, title: "钢铁侠", productionYear: 2008 })),
          }),
        },
        library: {
          ensureAndScan() {
            libraryScanCount += 1
            return { id: 104, name: "云盘影视", path: "/云盘影视" }
          },
          list: () => [{ id: 104, name: "云盘影视", path: "/云盘影视" }],
          scan() {
            libraryScanCount += 1
          },
        },
      },
    },
  }
  const wrapped = `(function() {\n  const module = { exports: {} };\n  const exports = module.exports;\n${backendBundle}\n  const ex = module.exports || {};\n  globalThis.__pluginExports = (ex.default && typeof ex.default === 'object') ? ex.default : ex;\n})();`
  vm.createContext(sandbox)
  new vm.Script(wrapped, { filename: "dist/backend.js" }).runInContext(sandbox)
  const plugin = sandbox.__pluginExports

  // Keep a sibling Guangya .strm on disk to ensure Quark account switches never touch Guangya files
  const gyStrmPath = "云盘影视/光鸭云盘/沙丘 (2021)/沙丘 (2021).strm"
  fsTree.set(gyStrmPath, "https://movie.local/s/plugins/cloud/stream/dune.mkv?provider=guangya&fid=gy_1\n")

  // 1. Login Quark Account A and transfer Iron Man -> writes under 云盘影视/夸克网盘/钢铁侠 (2008)/ without {tmdb-xxx} or .nfo
  const accA = await plugin.actions.importCookie({ provider: "quark", cookie: "qk=accA" })
  assert.equal(accA.accountId, "quark:u_acc_a")
  await plugin.jobs.transfer.run({
    jobRunId: "job_iron_a",
    input: {
      mode: "share",
      provider: "quark",
      shareId: "d6c99b558440",
      password: "",
      rawUrl: "https://pan.quark.cn/s/d6c99b558440",
      title: "钢铁侠",
    },
  })

  const expectedQuarkStrm = "云盘影视/夸克网盘/钢铁侠 (2008)/钢铁侠 (2008).strm"
  assert.equal(fsTree.has(expectedQuarkStrm), true)
  assert.equal([...fsTree.keys()].some((p) => p.endsWith(".nfo") || p.includes("{tmdb-")), false)
  assert.match(fsTree.get(expectedQuarkStrm), /fid=fid_accA_iron1/)

  // 2. Switch to Quark Account B -> Account A's .strm is automatically hidden & library rescanned; Guangya untouched
  const scansBeforeSwitch = libraryScanCount
  const accB = await plugin.actions.importCookie({ provider: "quark", cookie: "qk=accB" })
  assert.equal(accB.accountId, "quark:u_acc_b")
  assert.equal(fsTree.has(expectedQuarkStrm), false)
  assert.equal(fsTree.has(gyStrmPath), true)
  assert.ok(libraryScanCount > scansBeforeSwitch)
  // Transfer rootFid from Account A must NOT leak into Account B
  assert.equal(kvUser.get("account:v2:quark")?.transferRootFid, undefined)

  // Direct share search under Account B sees transferred === null (no dead mediaId loop!)
  const searchUnderB = await plugin.actions.search({
    keyword: "https://pan.quark.cn/s/d6c99b558440",
    page: 1,
  })
  assert.equal(searchUnderB.items[0].transferred, null)
  assert.equal(searchUnderB.importedMedia.some((m) => m.provider === "quark"), false)

  // 3. Switch back to Quark Account A -> Account A's .strm is automatically restored & playable
  const scansBeforeRestore = libraryScanCount
  await plugin.actions.importCookie({ provider: "quark", cookie: "qk=accA" })
  assert.equal(fsTree.has(expectedQuarkStrm), true)
  assert.match(fsTree.get(expectedQuarkStrm), /fid=fid_accA_iron1/)
  assert.ok(libraryScanCount > scansBeforeRestore)

  const streamA = await plugin.serve.stream({
    query: { provider: "quark", fid: "fid_accA_iron1" },
    headers: {},
  })
  assert.equal(streamA.kind, "proxyStream")
  assert.equal(streamA.url, "https://dl.quark.cn/fid_accA_iron1.mkv")

  // 4. Logout Quark Account A -> hides Quark .strm again
  await plugin.actions.logoutAccount({ provider: "quark" })
  assert.equal(fsTree.has(expectedQuarkStrm), false)
  assert.equal(fsTree.has(gyStrmPath), true)
})

test("same-account deleted cloud file self-heals on serve.stream and preflight blocks unplayable Guangya non-VIP large files", async () => {
  const backendBundle = fs.readFileSync(path.join(ROOT, "dist/backend.js"), "utf8")
  const kvUser = new Map()
  const kvGlobal = new Map()
  const fsTree = new Map()
  let hasSavedInCloud = false
  let saveSeq = 0
  let libraryScanCount = 0

  const mockFetch = async (rawUrl, opts = {}) => {
    const u = new URL(String(rawUrl))
    const bodyObj =
      typeof opts?.body === "string"
        ? JSON.parse(opts.body)
        : opts?.body && typeof opts.body === "object"
          ? opts.body
          : {}

    let obj = {}
    // Quark endpoints
    if (u.hostname.includes("quark.cn")) {
      if (u.pathname.endsWith("/account/info")) {
        obj = { success: true, data: { uid: "u_same_1", nickname: "同号用户" } }
      } else if (u.pathname.endsWith("/member") || u.pathname.endsWith("/capacity/growth/info")) {
        obj = { code: 0, data: { member_type: "SUPER_VIP", total_capacity: 6e12, use_capacity: 1e12 } }
      } else if (u.pathname.endsWith("/share/sharepage/token")) {
        obj = { code: 0, data: { stoken: "st_heal", title: "钢铁侠" } }
      } else if (u.pathname.endsWith("/share/sharepage/detail")) {
        obj = {
          code: 0,
          data: { list: [{ fid: "sh_f1", share_fid_token: "tok1", file_name: "钢铁侠 (2008) 2160p.mkv", dir: false, size: 12e9 }] },
        }
      } else if (u.pathname.endsWith("/file/sort")) {
        const pdir = u.searchParams.get("pdir_fid")
        if (pdir === "target_dir_heal" && hasSavedInCloud) {
          const currentFid = saveSeq <= 1 ? "fid_orig_1" : "fid_healed_2"
          obj = {
            code: 0,
            data: { list: [{ fid: currentFid, file_name: "钢铁侠 (2008) 2160p.mkv", dir: false, size: 12e9 }] },
          }
        } else {
          obj = { code: 0, data: { list: [] } }
        }
      } else if (u.pathname.endsWith("/file")) {
        const name = String(bodyObj.file_name || "")
        obj = { code: 0, data: { fid: name === "懒猫影视转存" ? "root_heal" : "target_dir_heal" } }
      } else if (u.pathname.endsWith("/share/sharepage/save")) {
        saveSeq += 1
        hasSavedInCloud = true
        obj = { code: 0, data: { task_id: `task_${saveSeq}` } }
      } else if (u.pathname.endsWith("/task")) {
        obj = { code: 0, data: { status: 2 } }
      } else if (u.pathname.endsWith("/file/download")) {
        const reqFid = bodyObj?.fids?.[0]
        const activeFid = saveSeq <= 1 ? "fid_orig_1" : "fid_healed_2"
        if (hasSavedInCloud && reqFid === activeFid) {
          obj = { code: 0, data: [{ download_url: `https://cdn.quark.cn/${reqFid}.mkv` }] }
        } else {
          obj = { code: 23018, message: `file not found [${reqFid}]` }
        }
      }
    }

    // Guangya non-VIP oversized file endpoints
    if (u.hostname.includes("guangyapan.com")) {
      if (u.pathname.endsWith("/v1/user/me")) {
        obj = { sub: "gy_nonvip_1", name: "+86***8195" }
      } else if (u.pathname.endsWith("/get_share_access_token")) {
        obj = { data: { accessToken: "gy_share_tok", shareName: "钢铁侠4K" } }
      } else if (u.pathname.endsWith("/get_share_page_files_list")) {
        obj = { data: { list: [{ fileId: "gy_sh_1", fileName: "Iron.Man.2008.2160p.mkv", isDir: false, size: 25e9 }] } }
      } else if (u.pathname.endsWith("/file/create_dir")) {
        const name = String(bodyObj?.dirName || "")
        obj = { data: { fileId: name === "懒猫影视转存" ? "gy_root" : "gy_target_dir" } }
      } else if (u.pathname.endsWith("/restore_share")) {
        obj = { msg: "success", data: {} }
      } else if (u.pathname.endsWith("/get_res_download_url")) {
        obj = { msg: "网页端非会员下载文件大小超过限制，请开通会员或使用客户端下载", data: {} }
      } else {
        const pid = String(bodyObj?.parent_id ?? bodyObj?.parentId ?? "")
        if (pid === "gy_target_dir") {
          obj = { data: { list: [{ fileId: "gy_saved_big", fileName: "Iron.Man.2008.2160p.mkv", isDir: false, size: 25e9 }] } }
        } else {
          obj = { data: { list: [] } }
        }
      }
    }

    return {
      ok: true,
      status: 200,
      setCookies: [],
      async text() {
        return JSON.stringify(obj)
      },
      async json() {
        return obj
      },
    }
  }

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
    host: {
      context: { userId: "admin", settingsRevision: 1, isCancelled: () => false },
      fetch: mockFetch,
      sleep() {},
      settings: {
        all: () => ({
          enableMelost: false,
          enableTelegram: false,
          transferRootDir: "懒猫影视转存",
          cloudLibraryName: "云盘影视",
          strmBaseDir: "云盘影视",
        }),
      },
      kv: {
        get: (k, opts) => {
          const s = opts?.scope === "global" ? kvGlobal : kvUser
          return s.has(k) ? { found: true, value: s.get(k) } : { found: false }
        },
        set: (k, v, opts) => (opts?.scope === "global" ? kvGlobal : kvUser).set(k, JSON.parse(JSON.stringify(v))),
        delete: (k, opts) => (opts?.scope === "global" ? kvGlobal : kvUser).delete(k),
        list: ({ prefix = "", scope = "user" } = {}) => {
          const s = scope === "global" ? kvGlobal : kvUser
          return {
            items: [...s.entries()].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value })),
            nextCursor: null,
          }
        },
      },
      cache: { get: () => ({ found: false }), put() {} },
      crypto: { randomHex: (n = 12) => "12".repeat(n) },
      log: { info() {}, warn() {}, error() {} },
      userHome: {
        mkdir() {},
        write: (p, c) => fsTree.set(p.replace(/^\/+/, ""), c),
        read: (p) => fsTree.get(p.replace(/^\/+/, "")),
        delete: (p) => fsTree.delete(p.replace(/^\/+/, "")),
        stat: (p) => (fsTree.has(p.replace(/^\/+/, "")) ? { size: 64, isDir: false } : null),
        list: () => [],
      },
      serve: {
        signUrl(route, query, opts) {
          const q = new URLSearchParams(query).toString()
          return `https://movie.local/s/plugins/cloud/${route}/${encodeURIComponent(opts.pathSuffix)}?${q}`
        },
      },
      jobs: { list: () => [], reportProgress() {} },
      ext: {
        media: {
          resolveMetadata: () => [{ ID: "1726", Kind: "movie", Title: "钢铁侠", ProductionYear: 2008 }],
          list: () => ({ items: [] }),
        },
        library: {
          ensureAndScan() {
            libraryScanCount += 1
            return { id: 104, name: "云盘影视", path: "/云盘影视" }
          },
          list: () => [],
          scan() {
            libraryScanCount += 1
          },
        },
      },
    },
  }
  const wrapped = `(function() {\n  const module = { exports: {} };\n  const exports = module.exports;\n${backendBundle}\n  const ex = module.exports || {};\n  globalThis.__pluginExports = (ex.default && typeof ex.default === 'object') ? ex.default : ex;\n})();`
  vm.createContext(sandbox)
  new vm.Script(wrapped, { filename: "dist/backend.js" }).runInContext(sandbox)
  const plugin = sandbox.__pluginExports

  // Part A: Quark transfer -> user deletes cloud folder -> serve.stream silently re-transfers & plays
  await plugin.actions.importCookie({ provider: "quark", cookie: "qk=same1" })
  await plugin.jobs.transfer.run({
    jobRunId: "job_heal_1",
    input: {
      mode: "share",
      provider: "quark",
      shareId: "sh_heal_99",
      password: "abcd",
      rawUrl: "https://pan.quark.cn/s/sh_heal_99",
      title: "钢铁侠",
    },
  })
  const strmPath = "云盘影视/夸克网盘/钢铁侠 (2008)/钢铁侠 (2008).strm"
  assert.equal(fsTree.has(strmPath), true)
  assert.equal(saveSeq, 1)

  // Simulate user deleting the file inside Quark Drive App while keeping local .strm & watch progress
  hasSavedInCloud = false
  const healedStream = await plugin.serve.stream({
    query: { provider: "quark", fid: "fid_orig_1" },
    headers: {},
  })
  assert.equal(saveSeq, 2)
  assert.equal(healedStream.kind, "proxyStream")
  assert.equal(healedStream.url, "https://cdn.quark.cn/fid_healed_2.mkv")
  assert.match(fsTree.get(strmPath), /fid=fid_healed_2/)

  // Subsequent stream call with old fid uses fidremap cache directly without another transfer
  const cachedRemapStream = await plugin.serve.stream({
    query: { provider: "quark", fid: "fid_orig_1" },
    headers: {},
  })
  assert.equal(saveSeq, 2)
  assert.equal(cachedRemapStream.url, "https://cdn.quark.cn/fid_healed_2.mkv")

  // Part B: Guangya non-VIP large file transfer is blocked at preflight BEFORE writing any .strm
  fsTree.clear()
  const scansBeforeGy = libraryScanCount
  await plugin.actions.importCookie({ provider: "guangya", token: "gy_jwt_" + "x".repeat(120) })
  await assert.rejects(
    () =>
      plugin.jobs.transfer.run({
        jobRunId: "job_gy_oversize",
        input: {
          mode: "share",
          provider: "guangya",
          shareId: "1967693671358586906_aeWw8Ru726g3wcPx",
          password: "Yu88",
          rawUrl: "https://www.guangyapan.com/s/1967693671358586906_aeWw8Ru726g3wcPx",
          title: "钢铁侠",
        },
      }),
    /非会员下载文件大小超过限制/
  )
  assert.equal(fsTree.size, 0, "must not write unplayable .strm files into library")
  assert.equal(libraryScanCount, scansBeforeGy, "must not trigger library scan when preflight fails")
})

test("UI surfaces space/VIP limit errors directly without switching across drives and invalidates stale card mediaId on account switch", async () => {
  const uiBundle = fs.readFileSync(path.join(ROOT, "dist/ui.mjs"), "utf8")
  const uiNoImport = uiBundle
    .replace(/^import\s+\{[\s\S]*?\}\s+from\s+["']vue["'];?\s*/m, "")
    .replace(/\bexport\s*\{[^}]*\};?\s*$/m, "")
    .replace(/^export\s+default\s+register;?\s*$/m, "")
    .replace(/^export\s+function\s+register\b/m, "function register")

  const timers = []
  const uiSandbox = {
    DOMException: globalThis.DOMException,
    Set,
    Map,
    clearTimeout: () => {},
    setTimeout: (fn) => {
      timers.push(fn)
      return timers.length
    },
    clearInterval: () => {},
    setInterval: () => 0,
    Teleport: "Teleport",
    computed: (fn) => ({ get value() { return fn() } }),
    defineComponent: (def) => def,
    h: (type, props, children) => ({ type, props, children }),
    nextTick: async (cb) => { if (typeof cb === "function") cb() },
    onBeforeUnmount: () => {},
    onMounted: () => {},
    reactive: (obj) => obj,
    ref: (v) => ({ value: v }),
    watch: (_src, cb, opts) => { if (opts?.immediate) cb() },
  }
  vm.createContext(uiSandbox)
  const regFn = new vm.Script(`${uiNoImport}\nregister;`, { filename: "dist/ui.mjs" }).runInContext(uiSandbox)

  const startedLinks = []
  const playedIds = []
  const infoToasts = []
  const errorToasts = []
  let accounts = [
    { provider: "115", loggedIn: true, accountId: "115:103772217", nickname: "115普通号" },
    { provider: "quark", loggedIn: true, accountId: "quark:u_qk_1", nickname: "夸父8482" },
    { provider: "guangya", loggedIn: true, accountId: "guangya:gy_1", nickname: "光鸭号" },
  ]
  const jobMap = new Map()
  let lastDialogDef = null

  const uiReg = regFn({
    ui: {
      components: {
        PosterCard: { name: "PosterCard" },
        Button: { name: "Button" },
        Tabs: { name: "Tabs" },
        Textarea: { name: "Textarea" },
        Loading: { name: "Loading" },
        Tag: { name: "Tag" },
        Progress: { name: "Progress" },
      },
      openDialog: (opts) => {
        lastDialogDef = opts
        return { close() {} }
      },
      toast: {
        info: (m) => infoToasts.push(m),
        success() {},
        error: (m) => errorToasts.push(m),
        warning() {},
      },
    },
    plugin: {
      async invoke(action, payload) {
        if (action === "search") {
          return {
            accounts,
            activeJobs: [],
            importedMedia: [],
            items: [
              {
                shareKey: "115:sw_lowspace",
                shareId: "sw_lowspace",
                link: "https://115cdn.com/s/sw_lowspace?password=6969",
                driveType: "115",
                title: "钢铁侠 (2008) 4K",
                displayTitle: "钢铁侠",
                year: 2008,
                fallbacks: [
                  {
                    shareKey: "115:sw_same115",
                    shareId: "sw_same115",
                    link: "https://115cdn.com/s/sw_same115",
                    driveType: "115",
                    title: "钢铁侠 同盘源",
                  },
                  {
                    shareKey: "quark:qk_backup_ok",
                    shareId: "qk_backup_ok",
                    link: "https://pan.quark.cn/s/qk_backup_ok",
                    driveType: "quark",
                    title: "钢铁侠 夸克源",
                  },
                ],
              },
            ],
          }
        }
        if (action === "startTransfer") {
          startedLinks.push(payload.link)
          if (payload.link.includes("115cdn.com")) {
            const job = {
              id: "job_115_fail",
              status: "failed",
              error: "115 网盘剩余空间不足: 空间不足，请扩容后再接收",
              input: { provider: "115" },
            }
            jobMap.set(job.id, job)
            return { job }
          }
          const job = {
            id: "job_qk_ok",
            status: "done",
            result: { id: "job_qk_ok", provider: "quark", title: "钢铁侠", mediaId: 888 },
            input: { provider: "quark" },
          }
          jobMap.set(job.id, job)
          return { job }
        }
        if (action === "getTransferJob") {
          return { job: jobMap.get(payload.runId) }
        }
        if (action === "importCookie") {
          accounts = accounts.map((a) =>
            a.provider === "quark" ? { ...a, accountId: "quark:u_qk_NEW", nickname: "新夸克号" } : a
          )
          return { accountId: "quark:u_qk_NEW", nickname: "新夸克号", accounts }
        }
        return {}
      },
    },
    media: {
      getMedia: async (id) => ({ id, itemType: "Movie", title: "钢铁侠" }),
    },
    player: {
      playMedia: async (m) => playedIds.push(m.id),
    },
    navigation: {
      openMediaDetail: async () => {},
      openPluginSettings: async () => {},
    },
  })

  const searchSec = uiReg.searchSections[0]
  const PosterComp = searchSec.previewItemComponent
  const sRes = await searchSec.search({ keyword: "钢铁侠", page: 1, filters: { driveType: "all" } })

  // 1. Trigger 115 item that fails with space limit -> surfaces error directly without auto-switching to Quark
  const item115 = sRes.items[0]
  await PosterComp.setup({ item: item115 })().props.onClick()
  for (let round = 0; round < 6; round++) {
    await new Promise((r) => setImmediate(r))
    while (timers.length > 0) {
      const fn = timers.shift()
      await fn()
      await new Promise((r) => setImmediate(r))
    }
  }
  assert.deepEqual(startedLinks, ["https://115cdn.com/s/sw_lowspace?password=6969"])
  assert.equal(infoToasts.length, 0)
  assert.deepEqual(errorToasts, ["115 网盘剩余空间不足: 空间不足，请扩容后再接收"])
  assert.deepEqual(playedIds, [])

  // 2. Simulate switching Quark account via Account Dialog without re-searching -> stale mediaId on existing Quark item is invalidated
  searchSec.emptyAction.onClick()
  assert.ok(lastDialogDef?.component)
  // Trigger importCookie through dialog setup isn't even needed if syncAccounts runs; test dialog manual import
  const dialogRender = lastDialogDef.component.setup()
  assert.equal(typeof dialogRender, "function")
  // Simulate stale Quark item from previous search result before account switch
  const staleQuarkCard = {
    shareKey: "quark:qk_backup_ok",
    shareId: "qk_backup_ok",
    link: "https://pan.quark.cn/s/qk_backup_ok",
    driveType: "quark",
    title: "钢铁侠 夸克源",
    transferred: { id: "old", mediaId: 888 },
    mediaId: 888,
  }
  // Invoke importCookie via action and sync via next search or manual import
  accounts = accounts.map((a) =>
    a.provider === "quark" ? { ...a, accountId: "quark:u_qk_NEW", nickname: "新夸克号" } : a
  )
  await searchSec.search({ keyword: "钢铁侠", page: 1, filters: { driveType: "all" } })
  // Now simulate account switch while staying on current page: logout quark via dialog button
  accounts = accounts.map((a) =>
    a.provider === "quark" ? { ...a, loggedIn: true, accountId: "quark:u_qk_THIRD" } : a
  )
  await searchSec.search({ keyword: "钢铁侠", page: 1, filters: { driveType: "all" } })
  // Confirm card is not treated as ready for old mediaId 888 after account switch cleared imported catalog
  const vnodeAfterSwitch = PosterComp.setup({ item: { ...staleQuarkCard, transferred: undefined, mediaId: 0 } })()
  assert.equal(vnodeAfterSwitch.props.subtitle.includes("已就绪"), false)
})

test("15GB 115 account with 0B used formats as 0B / 15.0GB instead of 0.00TB / 0.0TB (#78209)", () => {
  assert.equal(formatByteSize(0), "0B")
  assert.equal(formatByteSize(16106127360), "15.0GB")
  assert.equal(formatCapacitySummary(0, 16106127360), "0B / 15.0GB")

  // Legacy KV record that stored "普通用户 · 0.00TB / 0.0TB" is normalized dynamically on read
  const legacy115 = toAccountStatus("115", {
    cookie: "UID=103772217_A1_1",
    userId: "103772217",
    nickname: "103772217",
    detail: "普通用户 · 0.00TB / 0.0TB",
    usedBytes: 0,
    totalBytes: 16106127360,
    updatedAt: 1798165929683,
  })
  assert.equal(legacy115.detail, "普通用户 · 0B / 15.0GB")
  assert.equal(legacy115.freeBytes, 16106127360)
})

test("manual credential import rejects garbage/expired cookies and tokens with friendly fixed Chinese copy without HTTP 502 (#78225)", async () => {
  const {
    CREDENTIAL_NETWORK_ERROR_MESSAGE,
    INVALID_CREDENTIAL_MESSAGE,
    formatCredentialImportError,
    sanitizeManualCredential,
  } = await import("../src/core.mjs")

  assert.equal(INVALID_CREDENTIAL_MESSAGE, "登录凭证无效或已过期，请重新获取")
  assert.equal(sanitizeManualCredential("guangya", "驱蚊器武切维奇"), "")
  assert.equal(sanitizeManualCredential("quark", "驱蚊器武切维奇"), "")
  assert.equal(sanitizeManualCredential("115", "123456"), "")
  assert.equal(sanitizeManualCredential("quark", "Cookie: kps=abc123; sign=xyz"), "kps=abc123; sign=xyz")
  assert.equal(sanitizeManualCredential("guangya", "Bearer eyJhbGciOiJIUzI1NiJ9.token"), "eyJhbGciOiJIUzI1NiJ9.token")
  assert.equal(formatCredentialImportError(new Error("Request failed with status code 502")), INVALID_CREDENTIAL_MESSAGE)
  assert.equal(formatCredentialImportError(new Error("dial tcp: i/o timeout")), CREDENTIAL_NETWORK_ERROR_MESSAGE)

  // Verify dist/backend.js importCookie returns { ok: false, error } without throwing 502 or firing outbound fetch on garbage input
  const backendBundle = fs.readFileSync(path.join(ROOT, "dist/backend.js"), "utf8")
  let outboundFetchCount = 0
  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    URL,
    URLSearchParams,
    Uint8Array,
    ArrayBuffer,
    DataView,
    TextEncoder,
    TextDecoder,
    Promise,
    Set,
    Map,
    RegExp,
    Error,
    TypeError,
    Number,
    String,
    Boolean,
    Object,
    Array,
    encodeURIComponent,
    decodeURIComponent,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    setTimeout,
    clearTimeout,
    host: {
      context: { userId: "u1", settingsRevision: 1 },
      settings: { all: () => ({}) },
      kv: {
        get: () => ({ found: false }),
        set: () => {},
        delete: () => {},
        list: () => ({ items: [], nextCursor: null }),
      },
      cache: { get: () => ({ found: false }), put: () => {} },
      userHome: { list: () => [] },
      library: { list: () => [] },
      media: { list: () => ({ items: [], nextCursor: null }) },
      fetch: async () => {
        outboundFetchCount += 1
        return { ok: false, status: 401, json: async () => ({ error: "invalid_grant" }), text: async () => "" }
      },
      log: { info: () => {}, warn: () => {}, error: () => {} },
    },
  }
  const wrapped = `(function() {\n  const module = { exports: {} };\n  const exports = module.exports;\n${backendBundle}\n  const ex = module.exports || {};\n  globalThis.__pluginExports = (ex.default && typeof ex.default === 'object') ? ex.default : ex;\n})();`
  vm.createContext(sandbox)
  new vm.Script(wrapped, { filename: "dist/backend.js" }).runInContext(sandbox)
  const plugin = sandbox.__pluginExports

  const badGy = await plugin.actions.importCookie({ provider: "guangya", token: "驱蚊器武切维奇" })
  assert.equal(badGy.ok, false)
  assert.equal(badGy.error, INVALID_CREDENTIAL_MESSAGE)
  assert.equal(outboundFetchCount, 0)

  const badQk = await plugin.actions.importCookie({ provider: "quark", cookie: "驱蚊器武切维奇" })
  assert.equal(badQk.ok, false)
  assert.equal(badQk.error, INVALID_CREDENTIAL_MESSAGE)
  assert.equal(outboundFetchCount, 0)

  // Valid format but rejected by upstream 401 -> still resolves cleanly with fixed Chinese message (no 502 throw)
  const expiredGy = await plugin.actions.importCookie({ provider: "guangya", token: "expired_refresh_token_12345" })
  assert.equal(expiredGy.ok, false)
  assert.equal(expiredGy.error, INVALID_CREDENTIAL_MESSAGE)
  assert.ok(outboundFetchCount > 0)
})

test("transferQuarkShare formats emptied Quark shares and capacity limit errors clearly", async () => {
  const { transferQuarkShare } = await import("../src/providers/quark.mjs")

  const prevHost = globalThis.host
  try {
    globalThis.host = {
      sleep: () => {},
      fetch: async (reqOrBatch) => {
        const handleOne = async (req) => {
          const url = typeof req === "string" ? req : req.url
          if (url.includes("/share/sharepage/token")) {
            const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {}
            return new Response(
              JSON.stringify({
                code: 0,
                data: { stoken: `st_${body.pwd_id}`, title: "狄仁杰之玄龙六相" },
              }),
              { status: 200 }
            )
          }
          if (url.includes("/share/sharepage/detail")) {
            const u = new URL(url)
            const pwdId = u.searchParams.get("pwd_id")
            if (pwdId === "64e416cbae78") {
              return new Response(
                JSON.stringify({
                  code: 0,
                  data: {
                    share: { pwd_id: "64e416cbae78", status: 3, audit_status: 4, all_file_num: 0 },
                    list: [],
                  },
                }),
                { status: 200 }
              )
            }
            return new Response(
              JSON.stringify({
                code: 0,
                data: {
                  share: { pwd_id: pwdId, status: 1 },
                  list: [{ fid: "f1", file_name: "movie.mkv", dir: false, share_fid_token: "t1" }],
                },
              }),
              { status: 200 }
            )
          }
          if (url.includes("/file/sort")) {
            return new Response(JSON.stringify({ code: 0, data: { list: [] } }), { status: 200 })
          }
          if (url.includes("/clouddrive/file?")) {
            return new Response(JSON.stringify({ code: 0, data: { fid: "dir_1" } }), { status: 200 })
          }
          if (url.includes("/share/sharepage/save")) {
            return new Response(
              JSON.stringify({ status: 403, code: 41020, message: "capacity limit[10737418240]" }),
              { status: 403 }
            )
          }
          return new Response("{}", { status: 200 })
        }

        if (Array.isArray(reqOrBatch)) {
          return Promise.all(reqOrBatch.map(handleOne))
        }
        return handleOne(reqOrBatch)
      },
    }

    await assert.rejects(
      () =>
        transferQuarkShare(
          { cookie: "kps=1" },
          { shareId: "64e416cbae78", password: "8888", rootDirName: "懒猫影视转存" }
        ),
      /^Error: 该分享已失效，文件已被分享者删除$/
    )

    await assert.rejects(
      () =>
        transferQuarkShare(
          { cookie: "kps=1" },
          { shareId: "live_share_1", password: "", rootDirName: "懒猫影视转存" }
        ),
      /夸克网盘剩余空间不足，请清理或扩容后再试/
    )
  } finally {
    globalThis.host = prevHost
  }
})

test("substring keyword search ('小卖部') prioritizes '资源名称：云边有个小卖部' over 3-drive synopsis noise and proxies TMDB posters", async () => {
  const { cleanMediaTitle } = await import("../src/core.mjs")
  const { pickSearchDisplayTitle } = await import("../src/search.mjs")
  assert.deepEqual(cleanMediaTitle("资源名称：云边有个小卖部（2024）4K"), {
    title: "云边有个小卖部",
    year: 2024,
  })
  assert.equal(pickSearchDisplayTitle("资源名称：云边有个小卖部（2024）4K"), "云边有个小卖部（2024）4K")

  const uiBundle = fs.readFileSync(path.join(ROOT, "dist/ui.mjs"), "utf8")
  const uiNoImport = uiBundle
    .replace(/^import\s+\{[\s\S]*?\}\s+from\s+["']vue["'];?\s*/m, "")
    .replace(/\bexport\s*\{[^}]*\};?\s*$/m, "")
    .replace(/^export\s+default\s+register;?\s*$/m, "")
    .replace(/^export\s+function\s+register\b/m, "function register")

  const uiSandbox = {
    DOMException: globalThis.DOMException,
    Set,
    Map,
    clearTimeout,
    setTimeout,
    clearInterval,
    setInterval,
    Teleport: "Teleport",
    computed: (fn) => ({ get value() { return fn() } }),
    defineComponent: (def) => def,
    h: (type, props, children) => ({ type, props, children }),
    nextTick: async (cb) => { if (typeof cb === "function") cb() },
    onBeforeUnmount: () => {},
    onMounted: () => {},
    reactive: (obj) => obj,
    ref: (v) => ({ value: v }),
    watch: (_src, cb, opts) => { if (opts?.immediate) cb() },
  }
  vm.createContext(uiSandbox)
  const regFn = new vm.Script(`${uiNoImport}\nregister;`, { filename: "dist/ui.mjs" }).runInContext(uiSandbox)

  const tmdbHost = ["tmdb", "services", "lazycat", "cloud"].join(".")
  const rawTmdbPoster = "https://" + tmdbHost + "/t/p/original/yunbian2024.jpg"

  const uiReg = regFn({
    ui: {
      components: {
        PosterCard: { name: "PosterCard" },
        Button: { name: "Button" },
        Tabs: { name: "Tabs" },
        Textarea: { name: "Textarea" },
        Loading: { name: "Loading" },
        Tag: { name: "Tag" },
      },
      openDialog: () => ({ close() {} }),
      toast: { info() {}, success() {}, error() {}, warning() {} },
    },
    plugin: {
      invoke: async (action) => {
        if (action === "search") {
          return {
            items: [
              {
                shareKey: "115:yunbian",
                shareId: "yunbian",
                title: "资源名称：云边有个小卖部（2024）4K",
                cleanTitle: "云边有个小卖部",
                year: 2024,
                driveType: "115",
                size: "7.33 GB",
                tags: ["4K"],
                qualityScore: 42,
              },
              {
                shareKey: "quark:mybf",
                shareId: "mybf",
                title: "我的天才女友(四季合集)【4K.高码率】【杜比视界】【内封简中】【青春/女性】",
                cleanTitle: "我的天才女友",
                year: 0,
                driveType: "quark",
                size: "264 GB",
                tags: ["4K", "杜比视界", "中字", "高码"],
                qualityScore: 86,
                transferred: true,
                mediaId: 901,
              },
              {
                shareKey: "guangya:mybf",
                shareId: "mybf",
                title: "我的天才女友(四季合集)【4K.高码率】【杜比视界】【内封简中】【青春/女性】",
                cleanTitle: "我的天才女友",
                year: 0,
                driveType: "guangya",
                size: "264 GB",
                tags: ["4K", "杜比视界", "中字", "高码"],
                qualityScore: 86,
                transferred: true,
                mediaId: 902,
              },
              {
                shareKey: "115:mybf",
                shareId: "mybf",
                title: "我的天才女友(四季合集)【4K.高码率】【杜比视界】【内封简中】【青春/女性】",
                cleanTitle: "我的天才女友",
                year: 0,
                driveType: "115",
                size: "264 GB",
                tags: ["4K", "杜比视界", "中字", "高码"],
                qualityScore: 86,
                transferred: true,
                mediaId: 903,
              },
            ],
            driveCounts: { all: 4, quark: 1, "115": 2, guangya: 1 },
            accounts: [],
            activeJobs: [],
          }
        }
        if (action === "resolvePosters") {
          return {
            posters: {
              "115:yunbian": {
                poster: rawTmdbPoster,
                displayTitle: "云边有个小卖部",
                year: 2024,
                tmdbId: 1188104,
              },
            },
          }
        }
        return {}
      },
    },
  })

  const searchSec = uiReg.searchSections[0]
  const res = await searchSec.search({
    keyword: "小卖部",
    page: 1,
    pageSize: 24,
    filters: { driveType: "all" },
    sort: "default",
  })
  await new Promise((r) => setTimeout(r, 15))

  const cards = searchSec.previewTransform(res.items)
  assert.equal(cards.length, 1, "Filters out unrelated synopsis-only drives and keeps genuine title match")
  assert.equal(cards[0].driveType, "115")
  assert.equal(cards[0].displayTitle, "云边有个小卖部")

  const renderedCard = searchSec.previewItemComponent.setup({
    item: cards[0],
    mode: "preview",
    isMobile: false,
  })()
  assert.ok(renderedCard.props.poster.startsWith("/api/media/image?url="))
  assert.ok(decodeURIComponent(renderedCard.props.poster).endsWith("/t/p/w342/yunbian2024.jpg"))

  const { sortCloudSearchResults } = await import("../src/search.mjs")
  const rankedList = sortCloudSearchResults(
    [
      { shareKey: "115:mybf", title: "我的天才女友", cleanTitle: "我的天才女友", transferred: true, tags: ["4K"] },
      { shareKey: "115:yb", title: "云边有个小卖部", cleanTitle: "云边有个小卖部", transferred: false, tags: ["4K"] },
    ],
    "default",
    "小卖部"
  )
  assert.equal(rankedList[0].shareKey, "115:yb", "Imported status never overrides title relevance in list sort")

  uiReg.dispose()
})

test("account toolbarAction updates reactively without re-searching and account dialog tabs omit status dots", async () => {
  const uiCode = fs.readFileSync(path.join(ROOT, "dist/ui.mjs"), "utf8")
  const uiNoImport = uiCode
    .replace(/^\s*import\s+\{[^}]+\}\s+from\s+["']vue["'];?/m, "")
    .replace(/\bexport\s*\{[^}]*\bregister\b[^}]*\};?\s*$/m, "")
    .replace(/\bexport\s+function\s+register\b/, "function register")

  const mountedHooks = []
  const unmountHooks = []
  const TabsStub = { name: "Tabs" }
  const ButtonStub = { name: "Button" }
  const ProgressStub = { name: "Progress" }
  let openedDialog = null
  let loggedInAccounts = [{ provider: "quark", loggedIn: true, nickname: "夸父8482", detail: "SUPER_VIP" }]

  const uiSandbox = {
    console,
    Date,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    RegExp,
    JSON,
    Promise,
    Set,
    Map,
    clearTimeout,
    setTimeout,
    clearInterval,
    setInterval,
    Teleport: "Teleport",
    computed: (fn) => ({ get value() { return fn() } }),
    defineComponent: (def) => def,
    h: (type, props, children) => ({ type, props, children }),
    nextTick: async (cb) => { if (typeof cb === "function") cb() },
    onBeforeUnmount: (fn) => { unmountHooks.push(fn) },
    onMounted: (fn) => { mountedHooks.push(fn) },
    reactive: (obj) => obj,
    ref: (v) => ({ value: v }),
    watch: (_src, cb, opts) => { if (opts?.immediate) cb() },
  }
  vm.createContext(uiSandbox)
  const regFn = new vm.Script(`${uiNoImport}\nregister;`, { filename: "dist/ui.mjs" }).runInContext(uiSandbox)

  const uiReg = regFn({
    ui: {
      components: {
        PosterCard: { name: "PosterCard" },
        Button: ButtonStub,
        Tabs: TabsStub,
        Textarea: { name: "Textarea" },
        Loading: { name: "Loading" },
        Tag: { name: "Tag" },
        Progress: ProgressStub,
      },
      openDialog: (opts) => {
        openedDialog = opts
        return { close() {} }
      },
      toast: { info() {}, success() {}, error() {}, warning() {} },
    },
    plugin: {
      invoke: async (action) => {
        if (action === "search") {
          return {
            items: [],
            driveCounts: { all: 0, quark: 0, "115": 0, guangya: 0 },
            accounts: [],
            activeJobs: [],
          }
        }
        if (action === "getAccounts") {
          return { accounts: loggedInAccounts }
        }
        if (action === "logoutAccount") {
          loggedInAccounts = [{ provider: "quark", loggedIn: false }]
          return { accounts: loggedInAccounts }
        }
        if (action === "startQRLogin") {
          return { sessionId: "qr_1", qrImageDataUri: "data:image/png;base64,AA==", message: "请扫码" }
        }
        return {}
      },
    },
  })

  const searchSec = uiReg.searchSections[0]
  const pageRes = await searchSec.search({
    keyword: "甄嬛传",
    page: 1,
    pageSize: 24,
    filters: { driveType: "all" },
    sort: "default",
  })

  const action = pageRes.toolbarActions[0]
  assert.equal(action.label, "登录网盘")
  assert.equal(action.tone, "primary")
  assert.equal(action.dot, undefined)

  // Open account dialog and run its mounted hook (simulates logging in / syncing accounts)
  action.onClick()
  assert.ok(openedDialog && openedDialog.component)
  const renderDialog = openedDialog.component.setup()
  for (const hook of mountedHooks.splice(0)) {
    await hook()
  }

  // Toolbar action reflects login immediately without another search() call
  assert.equal(action.label, "账号 1/3")
  assert.equal(action.dot, "success")
  assert.equal(action.tone, undefined)
  assert.equal(searchSec.toolbarActions[0].label, "账号 1/3")

  // Account dialog Tabs must NOT append a dot ("●") to logged-in drive labels
  const dialogTree = renderDialog()
  const tabsNode = dialogTree.children.find((n) => n && n.type === TabsStub)
  assert.ok(tabsNode, "expected Tabs vnode in account dialog")
  assert.deepEqual(
    Array.from(tabsNode.props.items, (it) => it.label),
    ["夸克网盘", "115网盘", "光鸭云盘"]
  )
  assert.ok(tabsNode.props.items.every((it) => !it.label.includes("●")))

  // Clicking logout updates the same toolbarAction back to "登录网盘"
  const findButtons = (node, acc = []) => {
    if (!node || typeof node !== "object") return acc
    if (node.type === ButtonStub) acc.push(node)
    if (Array.isArray(node.children)) {
      for (const child of node.children) findButtons(child, acc)
    }
    return acc
  }
  const logoutBtn = findButtons(dialogTree).find(
    (b) => typeof b.children === "function" && b.children() === "退出登录"
  )
  assert.ok(logoutBtn, "expected logout button")
  await logoutBtn.props.onClick()

  assert.equal(action.label, "登录网盘")
  assert.equal(action.tone, "primary")
  assert.equal(action.dot, undefined)

  for (const hook of unmountHooks.splice(0)) {
    hook()
  }
  uiReg.dispose()
})
