import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import vm from "node:vm"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

function makeJsonResp(data, { ok = true, status = 200, setCookies = [] } = {}) {
  const raw = JSON.stringify(data)
  return {
    ok,
    status,
    setCookies,
    headers: {
      get: () => null,
      raw: () => ({}),
      setCookies: () => setCookies,
    },
    async text() {
      return raw
    },
    async json() {
      return JSON.parse(raw)
    },
  }
}

function createBackendHarness({ fetchImpl, fetch: fetchFn, resolveMetadataImpl }) {
  const effectiveFetch = fetchImpl || fetchFn
  const backendBundle = fs.readFileSync(path.join(ROOT, "dist/backend.js"), "utf8")
  const kvUser = new Map()
  const kvGlobal = new Map()
  const fsTree = new Map()
  const jobs = new Map()
  const progressEvents = []
  const cancelledJobIds = []
  let cancelledFlag = false
  let scanCount = 0
  let ensureCalls = 0
  let libraryExists = true
  let jobSeq = 0

  const sandbox = {
    console,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    atob,
    btoa,
    BigInt,
    Date,
    Math,
    JSON,
    RegExp,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Map,
    Set,
    Promise,
    Error,
    host: {
      context: {
        userId: "u1",
        settingsRevision: 1,
        isCancelled: () => cancelledFlag,
      },
      settings: {
        all: () => ({
          transferRootDir: "懒猫影视转存",
          cloudLibraryName: "云盘影视",
          strmBaseDir: "云盘影视",
        }),
        get: () => undefined,
      },
      log: { info() {}, warn() {}, error() {}, debug() {} },
      crypto: {
        randomHex: (n = 8) => "a".repeat(n * 2),
      },
      sleep() {},
      fetch: effectiveFetch,
      kv: {
        get(k, opts) {
          const m = opts?.scope === "global" ? kvGlobal : kvUser
          return m.has(k) ? { found: true, value: structuredClone(m.get(k)) } : { found: false }
        },
        set(k, v, opts) {
          const m = opts?.scope === "global" ? kvGlobal : kvUser
          m.set(k, structuredClone(v))
        },
        delete(k, opts) {
          const m = opts?.scope === "global" ? kvGlobal : kvUser
          m.delete(k)
        },
        list(opts) {
          const m = opts?.scope === "global" ? kvGlobal : kvUser
          const prefix = String(opts?.prefix || "")
          const items = []
          for (const [key, value] of m.entries()) {
            if (!prefix || key.startsWith(prefix)) {
              items.push({ key, value: structuredClone(value), updatedAt: Date.now() })
            }
          }
          return { items, nextCursor: null }
        },
      },
      cache: {
        get: () => ({ found: false }),
        put() {},
      },
      serve: {
        signUrl(route, query, opts) {
          const qs = new URLSearchParams(
            Object.entries(query || {}).map(([k, v]) => [k, String(v)])
          ).toString()
          return `/s/plugins/cloud/${route}/${encodeURIComponent(opts?.pathSuffix || "v.mkv")}?${qs}&sig=ok`
        },
      },
      userHome: {
        mkdir() {},
        write(p, content) {
          fsTree.set(String(p).replace(/^\/+/, ""), String(content))
        },
        read(p) {
          const key = String(p).replace(/^\/+/, "")
          if (!fsTree.has(key)) throw new Error("ENOENT")
          return fsTree.get(key)
        },
        stat(p) {
          const key = String(p).replace(/^\/+/, "")
          return fsTree.has(key) ? { size: fsTree.get(key).length, isDir: false } : null
        },
        delete(p) {
          fsTree.delete(String(p).replace(/^\/+/, ""))
        },
        list(dir = "") {
          const prefix = String(dir || "").replace(/^\/+|\/+$/g, "")
          const entries = new Map()
          for (const key of fsTree.keys()) {
            const rel = prefix ? (key.startsWith(`${prefix}/`) ? key.slice(prefix.length + 1) : "") : key
            if (!rel) continue
            const slash = rel.indexOf("/")
            if (slash >= 0) {
              const name = rel.slice(0, slash)
              const full = prefix ? `${prefix}/${name}` : name
              if (!entries.has(full)) entries.set(full, { name, path: full, isDir: true, size: 0, modifiedAt: 1000 })
            } else {
              entries.set(key, { name: rel, path: key, isDir: false, size: fsTree.get(key).length, modifiedAt: 1000 })
            }
          }
          return [...entries.values()]
        },
      },
      jobs: {
        start({ jobId, input, dedupeKey }) {
          for (const existing of jobs.values()) {
            if (
              existing.jobId === jobId &&
              dedupeKey &&
              existing.dedupeKey === dedupeKey &&
              (existing.status === "queued" || existing.status === "running")
            ) {
              return { job: structuredClone(existing), existing: true }
            }
          }
          const id = `job-${++jobSeq}`
          const rec = {
            id,
            jobId,
            dedupeKey: dedupeKey || "",
            status: "queued",
            progress: 0,
            message: "",
            input: structuredClone(input),
          }
          jobs.set(id, rec)
          return { job: structuredClone(rec), existing: false }
        },
        list({ jobId } = {}) {
          const out = []
          for (const j of jobs.values()) {
            if (!jobId || j.jobId === jobId) out.push(structuredClone(j))
          }
          return out
        },
        cancel(id) {
          const j = jobs.get(id)
          if (j) {
            j.status = "cancelled"
            cancelledJobIds.push(id)
          }
          return "cancelled"
        },
        reportProgress(id, patch) {
          const j = jobs.get(id) || { id, status: "running" }
          j.status = "running"
          if (typeof patch?.progress === "number") j.progress = patch.progress
          if (typeof patch?.message === "string") j.message = patch.message
          if (patch?.checkpoint) j.checkpoint = structuredClone(patch.checkpoint)
          jobs.set(id, j)
          progressEvents.push({ id, ...patch })
          return structuredClone(j)
        },
      },
      ext: {
        media: {
          resolveMetadata: resolveMetadataImpl || (() => []),
          list: () => ({ items: [] }),
        },
        library: {
          ensureAndScan() {
            ensureCalls += 1
            scanCount += 1
            libraryExists = true
            return { id: 42, name: "云盘影视", path: "/云盘影视", canManage: true }
          },
          list: () => (libraryExists ? [{ id: 42, name: "云盘影视", path: "/云盘影视", canManage: true }] : []),
          scan() {
            scanCount += 1
          },
        },
      },
    },
  }

  const wrapped = `(function() {\n  const module = { exports: {} };\n  const exports = module.exports;\n${backendBundle}\n  const ex = module.exports || {};\n  globalThis.__pluginExports = (ex.default && typeof ex.default === 'object') ? ex.default : ex;\n})();`
  vm.createContext(sandbox)
  new vm.Script(wrapped, { filename: "dist/backend.js" }).runInContext(sandbox)

  return {
    plugin: sandbox.__pluginExports,
    kvUser,
    fsTree,
    jobs,
    progressEvents,
    cancelledJobIds,
    getScanCount: () => scanCount,
    getEnsureCount: () => ensureCalls,
    resetScanCount: () => {
      scanCount = 0
      ensureCalls = 0
    },
    setLibraryExists: (v) => {
      libraryExists = Boolean(v)
    },
    isLibraryExists: () => libraryExists,
    setCancelled: (v) => {
      cancelledFlag = Boolean(v)
    },
  }
}

test("listRemoteFolders supports Quark/115/Guangya with transferRootDir prioritized and startFolderSync blocks root", async () => {
  const guangyaCalls = []
  const h = createBackendHarness({
    async fetch(rawUrl, init) {
      const u = new URL(String(rawUrl))
      if (u.hostname === "drive-pc.quark.cn" && u.pathname.endsWith("/file/sort")) {
        return makeJsonResp({
          code: 0,
          data: {
            list: [
              { dir: true, fid: "q_mov", file_name: "电影" },
              { dir: true, fid: "q_tr", file_name: "懒猫影视转存" },
              { dir: false, fid: "q_f1", file_name: "readme.txt" },
            ],
          },
        })
      }
      if (u.hostname === "proapi.115.com" && u.pathname.endsWith("/ufile/files")) {
        return makeJsonResp({
          state: true,
          data: [
            { fc: "0", cid: "115_tv", n: "剧集" },
            { fc: "0", cid: "115_tr", n: "懒猫影视转存" },
            { fc: "1", fid: "f1", pc: "pc1", n: "test.mkv", s: 100000000 },
          ],
        })
      }
      if (u.hostname === "api.guangyapan.com" && u.pathname.endsWith("/file/get_file_list")) {
        guangyaCalls.push(init?.body)
        return makeJsonResp({
          data: {
            list: [
              { isDir: true, fileId: "gy_ani", fileName: "动画" },
              { isDir: true, fileId: "gy_tr", fileName: "懒猫影视转存" },
            ],
          },
        })
      }
      throw new Error(`unexpected fetch: ${rawUrl}`)
    },
  })

  h.kvUser.set("account:v2:quark", { cookie: "k=v", userId: "qu1", nickname: "Q" })
  h.kvUser.set("account:v2:115", { cookie: "UID=1_A1_1; CID=2; SEID=3", userId: "1", nickname: "P115" })
  h.kvUser.set("account:v2:guangya", { accessToken: "tok", refreshToken: "rtok", userId: "gy1", nickname: "GY" })

  const qFolders = await h.plugin.actions.listRemoteFolders({ provider: "quark", parentId: "" })
  assert.deepEqual(structuredClone(qFolders.folders), [
    { id: "q_tr", name: "懒猫影视转存" },
    { id: "q_mov", name: "电影" },
  ])

  const p115Folders = await h.plugin.actions.listRemoteFolders({ provider: "115", parentId: "" })
  assert.deepEqual(structuredClone(p115Folders.folders), [
    { id: "115_tr", name: "懒猫影视转存" },
    { id: "115_tv", name: "剧集" },
  ])

  const gyFolders = await h.plugin.actions.listRemoteFolders({ provider: "guangya", parentId: "" })
  assert.deepEqual(structuredClone(gyFolders.folders), [
    { id: "gy_tr", name: "懒猫影视转存" },
    { id: "gy_ani", name: "动画" },
  ])
  assert.equal(guangyaCalls.length, 1)

  // Root folder selection must be rejected for all three providers
  await assert.rejects(
    () => h.plugin.actions.startFolderSync({ provider: "quark", folderId: "0", folderName: "根目录" }),
    /请选择要同步的文件夹/
  )
  await assert.rejects(
    () => h.plugin.actions.startFolderSync({ provider: "115", folderId: "", folderName: "" }),
    /请选择要同步的文件夹/
  )
  await assert.rejects(
    () => h.plugin.actions.startFolderSync({ provider: "guangya", folderId: "", folderName: "" }),
    /请选择要同步的文件夹/
  )

  // Dedupe active sync jobs per provider
  const started1 = await h.plugin.actions.startFolderSync({
    provider: "quark",
    folderId: "q_mov",
    folderName: "电影",
  })
  assert.equal(started1.existing, false)
  const started2 = await h.plugin.actions.startFolderSync({
    provider: "quark",
    folderId: "q_tr",
    folderName: "懒猫影视转存",
  })
  assert.equal(started2.existing, true)
  assert.equal(started2.job.id, started1.job.id)

  const accRes = await h.plugin.actions.getAccounts({})
  assert.equal(accRes.activeSyncJobs.length, 1)
  assert.equal(accRes.activeSyncJobs[0].id, started1.job.id)
})

test("syncFolder generates .strm read-only, deduplicates repeats, appends new TV episodes, and integrates with switch/uninstall/stream", async () => {
  let tvEpisodeFiles = [
    { dir: false, fid: "fid_ep1", file_name: "Dune.Prophecy.S01E01.mkv", size: 800_000_000 },
    { dir: false, fid: "fid_ep2", file_name: "Dune.Prophecy.S01E02.mkv", size: 810_000_000 },
  ]
  const calledPaths = []
  let metadataCalls = 0

  const h = createBackendHarness({
    resolveMetadataImpl({ title, kind }) {
      metadataCalls += 1
      if (title.includes("霸王别姬")) {
        return [{ ID: "10997", Kind: "movie", Title: "霸王别姬", ProductionYear: 1993 }]
      }
      if (title.includes("沙丘预言") || kind === "tv") {
        return [{ ID: "90228", Kind: "tv", Title: "沙丘：预言", ProductionYear: 2024 }]
      }
      if (title.includes("让子弹飞")) {
        return [{ ID: "49013", Kind: "movie", Title: "让子弹飞", ProductionYear: 2010 }]
      }
      return []
    },
    async fetch(rawUrl) {
      const u = new URL(String(rawUrl))
      calledPaths.push(u.pathname)
      if (u.pathname.endsWith("/file/sort")) {
        const pdir = u.searchParams.get("pdir_fid")
        if (pdir === "dir_media") {
          return makeJsonResp({
            code: 0,
            data: {
              list: [
                { dir: true, fid: "dir_movie1", file_name: "霸王别姬_8ac66fdd" },
                { dir: true, fid: "dir_tv1", file_name: "沙丘预言" },
                { dir: false, fid: "fid_direct1", file_name: "让子弹飞.2010.mkv", size: 1_500_000_000 },
              ],
            },
          })
        }
        if (pdir === "dir_movie1") {
          return makeJsonResp({
            code: 0,
            data: {
              list: [
                { dir: false, fid: "fid_m1", file_name: "霸王别姬.1993.2160p.mkv", size: 2_000_000_000 },
                { dir: false, fid: "fid_ad", file_name: "更多高清剧集宣传片.mp4", size: 3_000_000 },
              ],
            },
          })
        }
        if (pdir === "dir_tv1") {
          return makeJsonResp({ code: 0, data: { list: tvEpisodeFiles } })
        }
        return makeJsonResp({ code: 0, data: { list: [] } })
      }
      if (u.pathname.endsWith("/file/download")) {
        return makeJsonResp({ code: 41002, message: "file not found" })
      }
      throw new Error(`unexpected fetch: ${rawUrl}`)
    },
  })

  h.kvUser.set("account:v2:quark", { cookie: "k=acctA", userId: "acctA", nickname: "用户A" })

  // 1. Initial sync of /媒体 when cloud library does not yet exist creates it immediately on the first written group
  h.setLibraryExists(false)
  const res1 = await h.plugin.jobs.syncFolder.run({
    jobRunId: "sync-run-1",
    input: { provider: "quark", folderId: "dir_media", folderName: "媒体" },
  })
  assert.equal(res1.syncedGroups, 3)
  assert.equal(res1.syncedFiles, 4)
  assert.equal(res1.skippedGroups, 0)
  assert.equal(res1.failedGroups, 0)
  assert.equal(res1.libraryEnsured, true)
  assert.equal(metadataCalls, 0, "bulk folder sync must skip slow serial TMDB lookups and let host scanner scrape")
  assert.equal(h.isLibraryExists(), true, "must create cloud media library")
  assert.equal(h.getEnsureCount(), 2, "must create library on first written group and rescan once after remaining files")
  assert.ok(
    h.progressEvents.some((ev) => ev?.checkpoint?.libraryEnsured === true),
    "must report libraryEnsured checkpoint immediately so host UI refreshes library list mid-sync"
  )
  assert.equal(
    calledPaths.some((p) => p.includes("/share/sharepage/save") || p.includes("/file/download")),
    false,
    "folder sync must be read-only and skip download URL preflight"
  )

  const strmPaths = [...h.fsTree.keys()].sort()
  assert.equal(strmPaths.length, 4)
  assert.ok(strmPaths.some((p) => p.includes("霸王别姬 (1993)") && !p.includes("8ac66fdd")))
  assert.ok(strmPaths.some((p) => p.includes("S01E01.strm")))
  assert.ok(strmPaths.some((p) => p.includes("S01E02.strm")))
  assert.ok(strmPaths.some((p) => p.includes("让子弹飞 (2010)")))

  // 2. Second sync with no changes skips everything without TMDB lookups or rescans when library exists
  const prevMetadataCalls = metadataCalls
  h.resetScanCount()
  const res2 = await h.plugin.jobs.syncFolder.run({
    jobRunId: "sync-run-2",
    input: { provider: "quark", folderId: "dir_media", folderName: "媒体" },
  })
  assert.equal(res2.syncedGroups, 0)
  assert.equal(res2.syncedFiles, 0)
  assert.equal(res2.skippedGroups, 3)
  assert.equal(res2.libraryEnsured, false)
  assert.equal(metadataCalls, prevMetadataCalls, "fully synced groups must skip TMDB lookup")
  assert.equal(h.getScanCount(), 0, "no new files means no extra scan")

  // 2b. If user manually deleted the cloud media library, re-syncing the same folder must recreate & scan it even when all .strm already exist
  h.setLibraryExists(false)
  h.resetScanCount()
  const res2b = await h.plugin.jobs.syncFolder.run({
    jobRunId: "sync-run-2b",
    input: { provider: "quark", folderId: "dir_media", folderName: "媒体" },
  })
  assert.equal(res2b.syncedFiles, 0)
  assert.equal(res2b.skippedGroups, 3)
  assert.equal(res2b.libraryEnsured, true)
  assert.equal(h.getEnsureCount(), 1, "syncFolder must recreate missing cloud media library for existing synced .strm")
  assert.equal(h.isLibraryExists(), true)

  // 3. Incremental episode addition appends only S01E03 without overwriting S01E01/S01E02
  h.resetScanCount()
  tvEpisodeFiles = [
    ...tvEpisodeFiles,
    { dir: false, fid: "fid_ep3", file_name: "Dune.Prophecy.S01E03.mkv", size: 820_000_000 },
  ]
  const res3 = await h.plugin.jobs.syncFolder.run({
    jobRunId: "sync-run-3",
    input: { provider: "quark", folderId: "dir_media", folderName: "媒体" },
  })
  assert.equal(res3.syncedGroups, 1)
  assert.equal(res3.syncedFiles, 1)
  assert.equal(res3.skippedGroups, 2)
  assert.equal(h.getScanCount(), 1)
  assert.equal(h.fsTree.size, 5)
  assert.ok([...h.fsTree.keys()].some((p) => p.includes("S01E03.strm")))

  // 4. Deleted cloud file for synced item surfaces clear sync-specific message
  await assert.rejects(
    () => h.plugin.serve.stream({ query: { provider: "quark", fid: "fid_m1" }, headers: {} }),
    /夸克网盘中的同步文件已被删除，请重新同步目录后再播放/
  )

  // 5. Deleting library -> logout hides .strm without recreating library -> re-login restores .strm AND recreates deleted library
  const activeSync = await h.plugin.actions.startFolderSync({
    provider: "quark",
    folderId: "dir_media",
    folderName: "媒体",
  })
  h.setLibraryExists(false)
  h.resetScanCount()
  await h.plugin.actions.logoutAccount({ provider: "quark" })
  assert.ok(h.cancelledJobIds.includes(activeSync.job.id))
  assert.equal(h.fsTree.size, 0, "logout must hide synced .strm files")
  assert.equal(h.getEnsureCount(), 0, "logout must not recreate a deleted media library")
  assert.equal(h.isLibraryExists(), false)

  // Re-login same account restores synced .strm files AND recreates the deleted media library
  const restoreHarness = h
  const origFetch = restoreHarness.plugin
  assert.ok(origFetch)
  const h2 = createBackendHarness({
    async fetch(rawUrl) {
      const u = new URL(String(rawUrl))
      if (u.hostname === "pan.quark.cn" && u.pathname.endsWith("/account/info")) {
        return makeJsonResp({ success: true, data: { uid: "acctA", nickname: "用户A" } })
      }
      if (u.hostname === "drive-pc.quark.cn" && u.pathname.endsWith("/member")) {
        return makeJsonResp({ code: 0, data: { uid: "acctA", nickname: "用户A", member_type: "VIP" } })
      }
      return makeJsonResp({ code: 0, data: {} })
    },
  })
  for (const [k, v] of h.kvUser.entries()) h2.kvUser.set(k, structuredClone(v))
  h2.setLibraryExists(false)
  h2.resetScanCount()
  const relogin = await h2.plugin.actions.importCookie({ provider: "quark", cookie: "k=acctA" })
  assert.equal(relogin.ok, true)
  assert.equal(h2.fsTree.size, 5, "re-logging in same account must restore synced .strm files")
  assert.equal(h2.getEnsureCount(), 1, "restoring synced .strm on login must recreate missing cloud media library")
  assert.equal(h2.isLibraryExists(), true)

  // 6. Cancellation stops job cleanly without scanning
  h.kvUser.set("account:v2:quark", { cookie: "k=acctA", userId: "acctA", nickname: "用户A" })
  h.resetScanCount()
  h.setCancelled(true)
  await assert.rejects(
    () =>
      h.plugin.jobs.syncFolder.run({
        jobRunId: "sync-run-cancel",
        input: { provider: "quark", folderId: "dir_media", folderName: "媒体" },
      }),
    /任务已取消/
  )
  assert.equal(h.getScanCount(), 0)

  // 7. Purge uninstall cleans all synced .strm and records
  const purgeRes = await h2.plugin.hooks.onUninstall({ userId: "u1", purge: true })
  assert.equal(purgeRes.removed, 5)
  assert.equal(h2.fsTree.size, 0)
})

test("account dialog folder picker browses folders, disables root sync, starts sync job, and renders progress", async () => {
  const uiBundle = fs.readFileSync(path.join(ROOT, "dist/ui.mjs"), "utf8")
  const uiNoImport = uiBundle
    .replace(/^import\s+\{[\s\S]*?\}\s+from\s+["']vue["'];?\s*/m, "")
    .replace(/\bexport\s*\{[^}]*\};?\s*$/m, "")
    .replace(/^export\s+default\s+register;?\s*$/m, "")
    .replace(/^export\s+function\s+register\b/m, "function register")

  const mountedCallbacks = []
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
    onMounted: (fn) => mountedCallbacks.push(fn),
    reactive: (obj) => obj,
    ref: (v) => ({ value: v }),
    watch: (_src, cb, opts) => { if (opts?.immediate) cb() },
  }
  vm.createContext(uiSandbox)
  const registerFn = new vm.Script(`${uiNoImport}\nregister;`, { filename: "dist/ui.mjs" }).runInContext(uiSandbox)

  const invoked = []
  const toasts = []
  let invalidated = 0
  let dialogClosedCount = 0
  const openedDialogs = []

  const reg = registerFn({
    media: {
      invalidateLibrary() {
        invalidated += 1
      },
    },
    ui: {
      components: {
        PosterCard: { name: "PosterCard" },
        Button: { name: "Button" },
        Tabs: { name: "Tabs" },
        Textarea: { name: "Textarea" },
        Loading: { name: "Loading" },
        ScrollBar: { name: "ScrollBar" },
        Progress: { name: "Progress" },
        Tag: { name: "Tag" },
        SvgIcon: { name: "SvgIcon" },
      },
      registerTranslations: () => () => {},
      t: (k, params) =>
        params
          ? String(k).replace(/\{\{\s*([^}\s]+)\s*\}\}/g, (m, n) => (params[n] != null ? String(params[n]) : m))
          : String(k),
      language: { value: "zh" },
      isMobile: { value: false },
      openDialog(opts) {
        openedDialogs.push(opts)
        return {
          close() {
            dialogClosedCount += 1
          },
        }
      },
      toast: {
        info: (m) => toasts.push(["info", m]),
        success: (m) => toasts.push(["success", m]),
        error: (m) => toasts.push(["error", m]),
        warning: (m) => toasts.push(["warning", m]),
      },
    },
    plugin: {
      async invoke(action, payload) {
        invoked.push([action, payload])
        if (action === "getAccounts") {
          return {
            accounts: [{ provider: "quark", loggedIn: true, nickname: "测试号", detail: "VIP", updatedAt: 1000 }],
            activeSyncJobs: [],
          }
        }
        if (action === "listRemoteFolders") {
          if (!payload.parentId) return { folders: [{ id: "f_movies", name: "电影" }] }
          if (payload.parentId === "f_movies") return { folders: [] }
        }
        if (action === "startFolderSync") {
          return {
            existing: false,
            job: {
              id: "sync-ui-1",
              status: "running",
              progress: 25,
              message: "正在扫描目录 (1/4)：电影",
              input: payload,
            },
          }
        }
        if (action === "getSyncJob") {
          return {
            job: {
              id: "sync-ui-1",
              status: "done",
              progress: 100,
              result: { syncedGroups: 2, syncedFiles: 5, skippedGroups: 0 },
              input: { provider: "quark", folderId: "f_movies", folderName: "电影" },
            },
          }
        }
        return {}
      },
    },
  })

  function findNodes(node, pred, acc = []) {
    if (!node || typeof node !== "object") return acc
    if (Array.isArray(node)) {
      for (const n of node) findNodes(n, pred, acc)
      return acc
    }
    if (pred(node)) acc.push(node)
    if (typeof node.children === "function") findNodes(node.children(), pred, acc)
    else if (node.children) findNodes(node.children, pred, acc)
    return acc
  }

  function nodeText(node) {
    if (node == null || typeof node === "boolean") return ""
    if (typeof node === "string" || typeof node === "number") return String(node)
    if (Array.isArray(node)) return node.map(nodeText).join("")
    if (typeof node === "function") return nodeText(node())
    if (typeof node === "object" && node.children !== undefined) return nodeText(node.children)
    return ""
  }

  reg.searchSections[0].toolbarActions[0].onClick()
  assert.equal(openedDialogs.length, 1)
  const render = openedDialogs[0].component.setup()
  for (const fn of mountedCallbacks) await fn()

  // Logged-in view exposes "同步影片" button
  let tree = render()
  const syncBtn = findNodes(tree, (n) => n.type?.name === "Button" && nodeText(n) === "同步影片")[0]
  assert.ok(syncBtn, "logged-in account view must show 同步影片 button")

  // Click to open folder picker -> hides drive tabs, matches FilePickerPC (address bar, nav arrows, no radio/chevron, no footer hint)
  syncBtn.props.onClick()
  await new Promise((r) => setTimeout(r, 10))
  tree = render()
  assert.equal(
    findNodes(tree, (n) => n.type?.name === "Tabs").length,
    0,
    "folder picker should hide top drive tabs to avoid nested chrome"
  )
  const svgNames = findNodes(tree, (n) => n.type?.name === "SvgIcon").map((n) => n.props?.name)
  assert.ok(svgNames.includes("media-library-folder"), "folders should use native media-library-folder SvgIcon")
  assert.equal(
    findNodes(tree, (n) => String(n.props?.class || "").includes("cloud-folder-radio")).length,
    0,
    "PC filepicker must not render left radio circles"
  )
  assert.equal(
    findNodes(tree, (n) => String(n.props?.class || "").includes("cloud-folder-enter")).length,
    0,
    "PC filepicker must not render right chevron enter buttons"
  )
  const footerNode = findNodes(tree, (n) => String(n.props?.class || "").includes("cloud-folder-footer"))[0]
  assert.ok(footerNode)
  assert.equal(nodeText(footerNode), "取消同步当前目录", "footer must not show bottom-left hint text")

  const navBtns = findNodes(tree, (n) => n.props?.class === "cloud-fp-nav-btn")
  assert.equal(navBtns.length, 1, "PC filepicker should render only a back button without a forward button")
  assert.equal(navBtns[0].props.title, "返回账号")
  assert.equal(navBtns[0].props.disabled, false, "back button should always be enabled to exit folder picker")
  assert.ok(
    findNodes(tree, (n) => n.type?.name === "ScrollBar").length >= 1,
    "PC filepicker should use host custom ScrollBar"
  )

  let confirmBtn = findNodes(tree, (n) => n.type?.name === "Button" && nodeText(n) === "同步当前目录")[0]
  assert.ok(confirmBtn, "folder picker must render 同步当前目录 button")
  assert.equal(confirmBtn.props.disabled, true, "root directory without selection must not be syncable")

  // Single-clicking a folder row selects it directly at root level without needing to drill in
  const movieRow = findNodes(tree, (n) => n.props?.role === "option")[0]
  assert.ok(movieRow)
  movieRow.props.onClick({ stopPropagation() {} })
  tree = render()
  confirmBtn = findNodes(tree, (n) => n.type?.name === "Button" && nodeText(n) === "同步当前目录")[0]
  assert.equal(confirmBtn.props.disabled, false, "selecting a folder directly should enable sync")

  // Double-clicking a folder row drills into "电影" subfolder
  movieRow.props.onDblclick({ stopPropagation() {} })
  await new Promise((r) => setTimeout(r, 10))
  tree = render()
  confirmBtn = findNodes(tree, (n) => n.type?.name === "Button" && nodeText(n) === "同步当前目录")[0]
  assert.equal(confirmBtn.props.disabled, false, "drilling into a subfolder should allow syncing it")

  // Clicking back button exits folder picker directly back to account view (same as Cancel)
  const backBtn = findNodes(tree, (n) => n.props?.class === "cloud-fp-nav-btn")[0]
  backBtn.props.onClick()
  tree = render()
  assert.equal(
    findNodes(tree, (n) => n.type?.name === "Tabs").length,
    1,
    "back button should exit folder picker back to account view"
  )

  // Re-open folder picker and drill back into "电影" to test sync start
  const syncBtnAgain = findNodes(tree, (n) => n.type?.name === "Button" && nodeText(n) === "同步影片")[0]
  syncBtnAgain.props.onClick()
  await new Promise((r) => setTimeout(r, 10))
  tree = render()
  const movieRowAgain = findNodes(tree, (n) => n.props?.role === "option")[0]
  movieRowAgain.props.onDblclick({ stopPropagation() {} })
  await new Promise((r) => setTimeout(r, 10))
  tree = render()
  confirmBtn = findNodes(tree, (n) => n.type?.name === "Button" && nodeText(n) === "同步当前目录")[0]
  assert.equal(confirmBtn.props.disabled, false)

  // Start sync -> returns to the account view (without closing dialog or popping toast) and shows the compact progress strip
  await confirmBtn.props.onClick()
  assert.equal(dialogClosedCount, 0, "starting folder sync should return to account view instead of closing dialog")
  assert.equal(toasts.length, 0, "starting folder sync should show inline progress without popping a toast")
  tree = render()
  const strip = findNodes(tree, (n) => n.props?.class === "cloud-sync-strip")[0]
  assert.ok(strip, "account dialog should show a compact sync progress strip while Stage 1 is running")
  assert.ok(nodeText(strip).includes("正在同步「电影」"))
  assert.ok(nodeText(strip).includes("25%"))
  const syncingBtn = findNodes(tree, (n) => n.type?.name === "Button" && nodeText(n) === "同步影片中…")[0]
  assert.ok(syncingBtn && syncingBtn.props.disabled === true, "account dialog sync button should show disabled 同步影片中… while running")
  assert.ok(
    invoked.some(([act, p]) => act === "startFolderSync" && p.provider === "quark" && p.folderId === "f_movies")
  )

  // Wait for poller to observe done status -> clears progress strip, silently invalidates library, and re-enables button without extra toasts
  await new Promise((r) => setTimeout(r, 1150))
  assert.equal(invalidated, 1)
  assert.equal(toasts.length, 0, "no extra toasts should be shown")
  tree = render()
  assert.equal(findNodes(tree, (n) => n.props?.class === "cloud-sync-strip").length, 0)
  const doneSyncBtn = findNodes(tree, (n) => n.type?.name === "Button" && nodeText(n) === "同步影片")[0]
  assert.ok(doneSyncBtn && doneSyncBtn.props.disabled === false)

  reg.dispose()
})

test("syncFolder groups compact hyphenated TV episodes into a single show folder with Season 01", async () => {
  const h = createBackendHarness({
    async fetchImpl(url) {
      const u = new URL(String(url))
      if (u.pathname.endsWith("/file/sort")) {
        const pdir = u.searchParams.get("pdir_fid")
        if (pdir === "dir_tv_root") {
          return makeJsonResp({
            code: 0,
            data: {
              list: [{ dir: true, fid: "dir_afxc2", file_name: "案发现场2 (2007)" }],
            },
          })
        }
        if (pdir === "dir_afxc2") {
          return makeJsonResp({
            code: 0,
            data: {
              list: [
                { dir: false, fid: "af_35", file_name: "案发现场2-35烈性杀手 (2007).mp4", size: 800_000_000 },
                { dir: false, fid: "af_19", file_name: "案发现场2-19狂犬之灾 (2007).mp4", size: 800_000_000 },
                { dir: false, fid: "af_20", file_name: "案发现场2-20电话玄机 (2007).mp4", size: 800_000_000 },
                { dir: false, fid: "af_21", file_name: "案发现场2-21四合院麻将 (2007).mp4", size: 800_000_000 },
                { dir: false, fid: "af_22", file_name: "案发现场2-22名车之殇 (2007).mp4", size: 800_000_000 },
              ],
            },
          })
        }
        return makeJsonResp({ code: 0, data: { list: [] } })
      }
      throw new Error(`Unexpected URL: ${url}`)
    },
  })

  h.kvUser.set("account:v2:quark", { cookie: "k=v", userId: "u_af", nickname: "QuarkUser" })
  const summary = await h.plugin.jobs.syncFolder.run({
    jobRunId: "sync-compact-tv",
    input: { mode: "sync", provider: "quark", folderId: "dir_tv_root", folderName: "剧集" },
  })
  assert.equal(summary.syncedGroups, 1)
  assert.equal(summary.syncedFiles, 5)
  const strmPaths = [...h.fsTree.keys()].sort()
  assert.deepEqual(strmPaths, [
    "云盘影视/夸克网盘/案发现场2 (2007)/Season 01/案发现场2 S01E19.strm",
    "云盘影视/夸克网盘/案发现场2 (2007)/Season 01/案发现场2 S01E20.strm",
    "云盘影视/夸克网盘/案发现场2 (2007)/Season 01/案发现场2 S01E21.strm",
    "云盘影视/夸克网盘/案发现场2 (2007)/Season 01/案发现场2 S01E22.strm",
    "云盘影视/夸克网盘/案发现场2 (2007)/Season 01/案发现场2 S01E35.strm",
  ])
})
