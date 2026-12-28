import { defineComponent, h, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue"
import {
  INVALID_CREDENTIAL_MESSAGE,
  formatCredentialImportError,
  isObfuscatedCjkTitle,
  isObfuscatedVariantOf,
  sanitizeManualCredential,
} from "./core.mjs"
import {
  createPluginTranslator,
  localizeAccountDetail,
  localizeBackendMessage,
  localizeTag,
} from "./i18n.mjs"

const DRIVE_LIST = [
  { key: "quark", label: "夸克网盘", short: "夸克", credentialLabel: "Cookie", qrPrompt: "请使用夸克 App 扫码登录" },
  { key: "115", label: "115网盘", short: "115", credentialLabel: "Cookie", qrPrompt: "请使用 115 App 扫码登录" },
  { key: "guangya", label: "光鸭云盘", short: "光鸭", credentialLabel: "Access Token", qrPrompt: "请使用光鸭云盘 App 或微信扫码登录" },
]

const MAX_POSTER_ENRICH_BATCH = 6
const RE_TMDB_POSTER_URL = new RegExp(
  "^https://(image\\.tmdb\\.org|" +
    ["tmdb", "services", "lazycat", "cloud"].join("\\.") +
    ")(/t/p/)([^/]+)(/.+)$",
  "i"
)

function toProxiedPosterUrl(rawUrl, size = "w342") {
  const trimmed = String(rawUrl || "").trim()
  if (!trimmed) return ""
  if (trimmed.startsWith("lzc-local-image://")) {
    return `/api/media/image?url=${encodeURIComponent(trimmed)}`
  }
  const m = RE_TMDB_POSTER_URL.exec(trimmed)
  if (m) {
    const rewritten = `https://${m[1]}${m[2]}${size}${m[4]}`
    return `/api/media/image?url=${encodeURIComponent(rewritten)}`
  }
  return trimmed
}

function shareKeyOf(item) {
  if (item?.shareKey) return String(item.shareKey)
  const drive = String(item?.driveType || "").trim()
  const shareId = String(item?.shareId || item?.link || item?.url || item?.id || "").trim()
  return `${drive}:${shareId}`
}

function normalizeTitleText(value) {
  let base = String(value || "")
    .replace(
      /[\(\[（【][^)\]）】]*(?:4k|2160p|1080p|720p|hdr|remux|bluray|blu-ray|web-dl|高码|国语|粤语|中字|双语|简繁|杜比|全景声|全集|完结|\d+集|合集|部曲|系列|夸克|115|光鸭|网盘|云盘)[^)\]）】]*[\)\]）】]/gi,
      " "
    )
    .replace(/[\(\[（【]\s*(?:19|20)\d{2}(?:\s*[-~至]\s*(?:19|20)\d{2})?\s*[\)\]）】]/g, " ")
    .replace(/^(?:【(?:夸克|115|光鸭|网盘|云盘|4k|蓝光)[^】]{0,8}】|\[(?:夸克|115|光鸭|网盘|云盘|4k|蓝光)[^\]]{0,8}\])\s*/gi, " ")
    .replace(/^(?:(?:资源|影片|影视|电影|剧集|动漫|动画|综艺|节目)?(?:名称|片名|标题|资源名|剧名)|影视|电影|剧集|电视剧|动漫|动画|夸克|115|光鸭)\s*[:：丨|｜\-]\s*/i, " ")
    .replace(
      /(?:^|[\s._\-·|丨｜/\\])(?:4k|2160p|1080p|720p|uhd|fhd|remux|bluray|blu-ray|web-dl|webrip|hdr10\+?|hdr|dv|dovi|hevc|x265|x264|h\.?265|h\.?264|60fps|120fps|\d+(?:\.\d+)?\s*[tgm]b)\b.*$/i,
      " "
    )
    .replace(
      /(?:^|[\s._\-·|丨｜/\\])(?:杜比视界|杜比全景声|高码率?|内封简繁|国粤双语|中文字幕|中字|全\s*\d+\s*[集话期]|更新至\s*\d+\s*[集话期]|完结)(?:[\s._\-·|丨｜/\\].*|$)/i,
      " "
    )
    .replace(/\s+/g, " ")
    .trim()
  const bilingualMatch = /^((?:[A-Za-z][\u4e00-\u9fff]|[\u4e00-\u9fff]{2})[\u4e00-\u9fff0-9：:·\-—]*)\s+[A-Za-z]{2,}[A-Za-z0-9'’:.,\-\s]*$/.exec(
    base
  )
  if (bilingualMatch?.[1]) {
    base = bilingualMatch[1]
  }
  const strippedYear = base
    .replace(/(?:19|20)\d{2}/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .trim()
    .toLowerCase()
  if (strippedYear) return strippedYear
  return base
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .trim()
    .toLowerCase()
}

function rawTitleKeyOf(item) {
  const key = shareKeyOf(item)
  return normalizeTitleText(item?.displayTitle || item?.cleanTitle || item?.title || "") || key
}

const CN_NUM_MAP = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }

function parseCnSeasonNumber(raw) {
  const s = String(raw || "").trim()
  if (!s) return 0
  if (/^\d+$/.test(s)) return Number(s)
  if (s === "十") return 10
  if (s.length === 2 && s.startsWith("十") && CN_NUM_MAP[s[1]]) return 10 + CN_NUM_MAP[s[1]]
  return CN_NUM_MAP[s] || 0
}

function extractExplicitSeasonNumber(raw) {
  const text = String(raw || "")
  if (!text) return 0
  if (/第\s*[0-9一二三四五六七八九十]+\s*[-~至]\s*[0-9一二三四五六七八九十]+\s*季/.test(text)) return 0
  if (/\bS0?\d{1,2}\s*[-~]\s*S?0?\d{1,2}\b/i.test(text)) return 0
  const mCn = /第\s*([0-9一二三四五六七八九十]{1,2})\s*季/.exec(text)
  if (mCn) return parseCnSeasonNumber(mCn[1])
  const mEn = /\b(?:Season\s*0*(\d{1,2})|S0*(\d{1,2})(?!\s*E\d))\b/i.exec(text)
  if (mEn) return Number(mEn[1] || mEn[2] || 0)
  return 0
}

function stripSeasonLabelForMatch(raw) {
  return String(raw || "")
    .replace(/第\s*[0-9一二三四五六七八九十]{1,2}\s*季/g, " ")
    .replace(/\b(?:Season\s*\d{1,2}|S0?\d{1,2}(?!\s*E\d))\b/gi, " ")
}

function jobProgressValue(job) {
  const raw = Number(job?.progress)
  if (Number.isFinite(raw) && raw > 0) {
    return Math.max(5, Math.min(99, Math.round(raw)))
  }
  if (job?.status === "queued") return 10
  return 15
}

function summarizeStage(job, t) {
  if (!job) return t("准备中…")
  if (typeof job.progress === "number" && Number.isFinite(job.progress) && job.progress > 0 && job.progress < 100) {
    return t("准备中 {{percent}}%", { percent: Math.round(job.progress) })
  }
  if (job.status === "queued") return t("准备中…")
  return t("准备中 {{percent}}%", { percent: 15 })
}

const DEAD_LINK_ERROR_RE =
  /失效|不存在|已取消|已删除|已被分享者删除|分享内没有|违规|过期|空分享|无视频|未找到视频|没有可生成\s*STRM|404/i

function isDeadLinkErrorMessage(msg) {
  const s = String(msg || "")
  if (!s) return false
  if (/提取码|密码|登录|cookie|token|401|403|429|限流|频繁|超时/i.test(s)) return false
  return DEAD_LINK_ERROR_RE.test(s)
}

function formatBytes(bytes) {
  const n = Number(bytes || 0)
  if (!Number.isFinite(n) || n <= 0) return "0B"
  const units = ["B", "KB", "MB", "GB", "TB", "PB"]
  let v = n
  let idx = 0
  while (v >= 1024 && idx < units.length - 1) {
    v /= 1024
    idx += 1
  }
  if (idx === 0) return `${Math.round(v)}B`
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)}${units[idx]}`
}

function formatShortDate(raw) {
  const s = String(raw || "").trim()
  if (!s) return ""
  const m = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`
  const ts = Number(s)
  if (Number.isFinite(ts) && ts > 1e9) {
    const d = new Date(ts < 1e11 ? ts * 1000 : ts)
    if (!Number.isNaN(d.getTime())) {
      const pad = (v) => String(v).padStart(2, "0")
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    }
  }
  return ""
}

export function register(ctx) {
  const t = createPluginTranslator(ctx)
  const UI = ctx.ui.components

  function driveLabel(driveType) {
    const hit = DRIVE_LIST.find((d) => d.key === driveType)
    return hit ? t(hit.label) : t(String(driveType || "网盘"))
  }

  function driveShortLabel(driveType) {
    const hit = DRIVE_LIST.find((d) => d.key === driveType)
    return hit ? t(hit.short) : t(String(driveType || "网盘"))
  }

  function runWithDelayToast(task, { loading, success, error, delay = 300 } = {}) {
    if (typeof ctx.ui?.toast?.promise === "function") {
      return ctx.ui.toast.promise(task, { loading, success, error, delay })
    }
    const resolveMsg = (v, arg) => (typeof v === "function" ? v(arg) : v)
    return Promise.resolve(task).then(
      (res) => {
        const msg = resolveMsg(success, res)
        if (msg) ctx.ui.toast.success(msg)
        return res
      },
      (err) => {
        const msg = resolveMsg(error, err)
        if (msg) ctx.ui.toast.error(msg)
        throw err
      }
    )
  }

  function defaultQrPrompt(driveType) {
    const hit = DRIVE_LIST.find((d) => d.key === driveType)
    if (hit?.qrPrompt) return t(hit.qrPrompt)
    return t("请使用{{drive}} App 扫码登录", { drive: driveShortLabel(driveType) })
  }

  const accountsState = reactive({
    quark: { loggedIn: false, accountId: "", nickname: "", detail: "", usedBytes: 0, totalBytes: 0, freeBytes: 0, usagePercent: 0, lowSpace: false, updatedAt: 0 },
    "115": { loggedIn: false, accountId: "", nickname: "", detail: "", usedBytes: 0, totalBytes: 0, freeBytes: 0, usagePercent: 0, lowSpace: false, updatedAt: 0 },
    guangya: { loggedIn: false, accountId: "", nickname: "", detail: "", usedBytes: 0, totalBytes: 0, freeBytes: 0, usagePercent: 0, lowSpace: false, updatedAt: 0 },
  })
  const syncStates = reactive({ quark: null, "115": null, guangya: null })
  // shareKey -> { status: "loading" | "done", text: string, runId?: string, mediaId?: number }
  const cardStates = reactive({})
  // Drives whose account changed/logged out since the current search result list was fetched
  const invalidatedDrives = reactive({ quark: false, "115": false, guangya: false })
  // shareKey -> { poster: string, displayTitle: string, year: number, tmdbId?: number }
  const resolvedPosters = reactive({})
  // Non-proxied pre-indexed imported catalog per drive + lightweight version ref for O(1) computed lookup
  let importedRawEntries = []
  const importedIndexByDrive = new Map()
  const importedRev = ref(0)
  const posterRequestedKeys = new Set()
  const activePollers = new Map()
  const activeSyncPollers = new Map()
  const searchCursorByKey = new Map()
  let disposed = false
  let accountDialogOpen = false
  let activeAccountDialog = null
  const lastPreviewKeyword = ref("")

  function queuePosterEnrichment(items, keyword) {
    if (!Array.isArray(items) || items.length === 0) return
    const currentReps = groupPreviewItems(items)
    if (currentReps.length > 0 && currentReps.every((card) => cardHasPoster(card))) {
      return
    }

    const coveredTitles = new Set()
    const driveBuckets = new Map()
    for (const d of DRIVE_LIST) {
      driveBuckets.set(d.key, [])
    }
    const seenKeys = new Set()

    for (const item of items) {
      const key = shareKeyOf(item)
      if (!key) continue
      const titleKey = rawTitleKeyOf(item)
      if (item.poster || resolvedPosters[key]?.poster) {
        if (titleKey) coveredTitles.add(titleKey)
        continue
      }
      if (posterRequestedKeys.has(key) || seenKeys.has(key)) continue
      seenKeys.add(key)

      const driveKey = String(item?.driveType || "other").trim() || "other"
      if (!driveBuckets.has(driveKey)) {
        driveBuckets.set(driveKey, [])
      }
      driveBuckets.get(driveKey).push({ item, key, driveKey, titleKey })
    }

    const activeBuckets = [...driveBuckets.entries()]
      .filter(([, list]) => list.length > 0)
      .sort(
        ([dA], [dB]) =>
          Number(Boolean(accountsState[dB]?.loggedIn)) - Number(Boolean(accountsState[dA]?.loggedIn))
      )
      .map(([, list]) => list)

    if (activeBuckets.length === 0) return

    const picked = []
    const pickedKeys = new Set()
    const coveredDriveTitles = new Set()

    const runRoundRobinPass = (predicate) => {
      while (picked.length < MAX_POSTER_ENRICH_BATCH) {
        let progressed = false
        for (const bucket of activeBuckets) {
          if (picked.length >= MAX_POSTER_ENRICH_BATCH) break
          const cand = bucket.find((entry) => !pickedKeys.has(entry.key) && predicate(entry))
          if (!cand) continue
          picked.push(cand)
          pickedKeys.add(cand.key)
          if (cand.titleKey) {
            coveredTitles.add(cand.titleKey)
            coveredDriveTitles.add(`${cand.driveKey}|${cand.titleKey}`)
          }
          progressed = true
        }
        if (!progressed) break
      }
    }

    // Pass 0: prioritize representative cards currently selected for the "全部" preview
    const repKeys = new Set(currentReps.map((c) => shareKeyOf(c)))
    runRoundRobinPass((entry) => repKeys.has(entry.key))
    // Pass 1: ensure every active drive gets its top uncovered (drive, title) sampled first
    runRoundRobinPass(
      (entry) =>
        !coveredTitles.has(entry.titleKey) ||
        !coveredDriveTitles.has(`${entry.driveKey}|${entry.titleKey}`)
    )
    // Pass 2: fill remaining budget evenly across drives
    runRoundRobinPass(() => true)

    if (picked.length === 0) return

    const batch = picked.map(({ item, key }) => {
      posterRequestedKeys.add(key)
      return {
        shareKey: key,
        title: String(item.title || item.displayTitle || ""),
        year: Number(item.year || 0) || 0,
      }
    })

    for (const entry of batch) {
      ctx.plugin
        .invoke("resolvePosters", { keyword: String(keyword || ""), items: [entry] })
        .then((res) => {
          if (disposed) return
          const posters = res?.posters
          if (!posters || typeof posters !== "object") return
          for (const [key, meta] of Object.entries(posters)) {
            if (meta && (meta.poster || meta.displayTitle || meta.year || meta.tmdbId)) {
              resolvedPosters[key] = {
                poster: String(meta.poster || ""),
                displayTitle: String(meta.displayTitle || ""),
                year: Number(meta.year || 0) || 0,
                tmdbId: Number(meta.tmdbId || 0) || 0,
              }
            }
          }
        })
        .catch(() => {
          // best-effort poster enrichment
        })
    }
  }

  function clearDriveImportedState(provider) {
    const drive = String(provider || "").trim()
    if (!drive) return
    stopSyncPoller(drive)
    if (Object.prototype.hasOwnProperty.call(syncStates, drive)) {
      syncStates[drive] = null
    }
    if (Object.prototype.hasOwnProperty.call(invalidatedDrives, drive)) {
      invalidatedDrives[drive] = true
    }
    const prefix = `${drive}:`
    for (const k of Object.keys(cardStates)) {
      if (k.startsWith(prefix)) {
        stopPoller(k)
        delete cardStates[k]
      }
    }
    if (importedRawEntries.length > 0) {
      const remaining = importedRawEntries.filter((e) => String(e?.provider || "") !== drive)
      if (remaining.length !== importedRawEntries.length) {
        rebuildImportedIndex(remaining)
      }
    }
  }

  function syncAccounts(list) {
    if (!Array.isArray(list)) return
    for (const acc of list) {
      const key = String(acc?.provider || "")
      if (key && Object.prototype.hasOwnProperty.call(accountsState, key)) {
        const prev = accountsState[key]
        const nextLoggedIn = Boolean(acc.loggedIn)
        const nextAccountId = String(acc.accountId || "")
        const loggedOut = Boolean(prev?.loggedIn && !nextLoggedIn)
        const switchedAccount = Boolean(
          prev?.loggedIn &&
            nextLoggedIn &&
            prev.accountId &&
            nextAccountId &&
            prev.accountId !== nextAccountId
        )
        accountsState[key] = {
          loggedIn: nextLoggedIn,
          accountId: nextAccountId,
          nickname: String(acc.nickname || ""),
          detail: String(acc.detail || ""),
          usedBytes: Number(acc.usedBytes || 0),
          totalBytes: Number(acc.totalBytes || 0),
          freeBytes: Number(acc.freeBytes || 0),
          usagePercent: Number(acc.usagePercent || 0),
          lowSpace: Boolean(acc.lowSpace),
          updatedAt: Number(acc.updatedAt || 0),
        }
        if (loggedOut || switchedAccount) {
          clearDriveImportedState(key)
        }
      }
    }
  }

  function parseAccountMeta(detail) {
    const raw = String(detail || "").trim()
    if (!raw) return { vipBadge: "", extraText: "" }
    const parts = raw
      .split(/[·|｜/／]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    const vipIdx = parts.findIndex((p) => /(?:svip|vip|会员|超级会员|年费)/i.test(p))
    if (vipIdx >= 0) {
      const vipBadge = parts[vipIdx]
      const rest = parts.filter((_, idx) => idx !== vipIdx).join(" · ")
      return { vipBadge, extraText: rest }
    }
    return { vipBadge: "", extraText: raw }
  }

  function formatUpdatedTime(ts) {
    const n = Number(ts || 0)
    if (!n) return t("刚刚")
    const d = new Date(n)
    if (Number.isNaN(d.getTime())) return ""
    const pad = (v) => String(v).padStart(2, "0")
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  function loggedInCount() {
    return DRIVE_LIST.filter((d) => accountsState[d.key]?.loggedIn).length
  }

  function accountToolbarAction() {
    return {
      get label() {
        const count = loggedInCount()
        return count > 0
          ? t("账号 {{count}}/{{total}}", { count, total: DRIVE_LIST.length })
          : t("登录网盘")
      },
      get tone() {
        return loggedInCount() > 0 ? undefined : "primary"
      },
      get dot() {
        return loggedInCount() > 0 ? "success" : undefined
      },
      onClick: () => openAccountDialog(),
    }
  }

  function stopPoller(key) {
    const timer = activePollers.get(key)
    if (timer) {
      clearTimeout(timer)
      activePollers.delete(key)
    }
  }

  function stopSyncPoller(provider) {
    const timer = activeSyncPollers.get(provider)
    if (timer) {
      clearTimeout(timer)
      activeSyncPollers.delete(provider)
    }
  }

  function syncJobProgressValue(job) {
    const raw = Number(job?.progress)
    if (Number.isFinite(raw) && raw > 0) {
      return Math.max(5, Math.min(99, Math.round(raw)))
    }
    return 5
  }

  function applySyncJobSnapshot(provider, job) {
    if (!provider || !Object.prototype.hasOwnProperty.call(syncStates, provider)) return
    if (!job || (job.status !== "queued" && job.status !== "running")) {
      syncStates[provider] = null
      return
    }
    const runId = String(job.id || "")
    const prev = syncStates[provider]
    const rawProgress = syncJobProgressValue(job)
    const progress =
      prev && prev.runId && prev.runId === runId ? Math.max(prev.progress, rawProgress) : rawProgress
    syncStates[provider] = {
      runId,
      status: String(job.status || "running"),
      progress,
      message: String(job.message || ""),
      folderName: String(job.input?.folderName || ""),
    }
  }

  function pollSyncJob(provider, runId) {
    if (!provider || !runId || disposed) return
    stopSyncPoller(provider)
    let notifiedLibraryMidRun = false
    const tick = async () => {
      if (disposed) return
      try {
        const res = await ctx.plugin.invoke("getSyncJob", { runId, provider })
        if (disposed) return
        const job = res?.job
        if (!job) {
          stopSyncPoller(provider)
          syncStates[provider] = null
          return
        }
        if (job.status === "done") {
          stopSyncPoller(provider)
          syncStates[provider] = null
          const syncedFiles = Number(job.result?.syncedFiles || 0)
          if (syncedFiles > 0 || job.result?.libraryEnsured) {
            ctx.media?.invalidateLibrary?.()
          }
          return
        }
        if (job.status === "failed" || job.status === "cancelled") {
          stopSyncPoller(provider)
          syncStates[provider] = null
          return
        }
        if (!notifiedLibraryMidRun && job.checkpoint?.libraryEnsured) {
          notifiedLibraryMidRun = true
          ctx.media?.invalidateLibrary?.()
        }
        applySyncJobSnapshot(provider, job)
        activeSyncPollers.set(provider, setTimeout(tick, 1500))
      } catch {
        if (!disposed) {
          activeSyncPollers.set(provider, setTimeout(tick, 2200))
        }
      }
    }
    activeSyncPollers.set(provider, setTimeout(tick, 1000))
  }

  function syncActiveSyncJobs(jobs) {
    if (!Array.isArray(jobs)) return
    const activeProviders = new Set()
    for (const job of jobs) {
      if (!job || (job.status !== "queued" && job.status !== "running")) continue
      const provider = String(job.input?.provider || "")
      if (!provider || !Object.prototype.hasOwnProperty.call(syncStates, provider)) continue
      activeProviders.add(provider)
      applySyncJobSnapshot(provider, job)
      if (!activeSyncPollers.has(provider) && job.id) {
        pollSyncJob(provider, String(job.id))
      }
    }
    for (const d of DRIVE_LIST) {
      if (!activeProviders.has(d.key) && syncStates[d.key]) {
        stopSyncPoller(d.key)
        syncStates[d.key] = null
      }
    }
  }

  function renderFolderSvg(size = 20) {
    if (UI.SvgIcon) {
      return h(UI.SvgIcon, {
        class: "cloud-folder-icon",
        name: "media-library-folder",
        width: size,
        height: size,
        color: "",
      })
    }
    return h(
      "svg",
      {
        class: "cloud-folder-icon",
        width: size,
        height: size,
        viewBox: "0 0 32 32",
        fill: "none",
        "aria-hidden": "true",
      },
      [
        h("path", {
          "fill-rule": "evenodd",
          "clip-rule": "evenodd",
          d: "M5.05263 2H14.7492C16.0893 2 17.3744 2.53233 18.322 3.47989L18.7306 3.88855C19.6782 4.83611 20.9634 5.36844 22.3034 5.36844H26.9474C29.7379 5.36844 32 7.63059 32 10.4211V20.5264H0V7.05266C0 4.26215 2.26214 2 5.05263 2Z",
          fill: "#6BBBF5",
        }),
        h("path", {
          "fill-rule": "evenodd",
          "clip-rule": "evenodd",
          d: "M6.73683 7.89453H25.2631C27.1235 7.89453 28.6316 9.40263 28.6316 11.263V18.842H3.36841V11.263C3.36841 9.40263 4.8765 7.89453 6.73683 7.89453Z",
          fill: "#E2F3FF",
        }),
        h("path", {
          "fill-rule": "evenodd",
          "clip-rule": "evenodd",
          d: "M5.05263 10.4209H26.9474C29.7379 10.4209 32 12.6831 32 15.4736V25.5789C32 28.3694 29.7379 30.6315 26.9474 30.6315H5.05263C2.26214 30.6315 0 28.3694 0 25.5789V15.4736C0 12.6831 2.26214 10.4209 5.05263 10.4209Z",
          fill: "#8AD1FF",
        }),
      ]
    )
  }

  function renderNavBackSvg() {
    return h(
      "svg",
      {
        width: 20,
        height: 20,
        viewBox: "0 0 24 24",
        fill: "none",
        "aria-hidden": "true",
      },
      [
        h("path", {
          d: "M14 17L9 12L14 7",
          stroke: "currentColor",
          "stroke-width": 1.6,
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
        }),
      ]
    )
  }

  function renderMobileBreadcrumbSlashSvg() {
    return h(
      "svg",
      {
        class: "cloud-fp-mobile-slash",
        width: 7,
        height: 13,
        viewBox: "0 0 7 13",
        fill: "none",
        "aria-hidden": "true",
      },
      [
        h("path", {
          d: "M4.927 0.339999H6.123L1.586 12.3H0.377L4.927 0.339999Z",
          fill: "currentColor",
        }),
      ]
    )
  }

  function renderMobileCheckboxSvg(checked) {
    if (UI.SvgIcon) {
      return h(UI.SvgIcon, {
        name: checked ? "app-选中" : "app-不透明未选中",
        width: 18,
        height: 18,
        color: "",
      })
    }
    return h(
      "svg",
      {
        width: 18,
        height: 18,
        viewBox: "0 0 16 16",
        fill: "none",
        "aria-hidden": "true",
      },
      checked
        ? [
            h("rect", { width: 16, height: 16, rx: 8, fill: "var(--primary, #2563eb)" }),
            h("path", {
              d: "M4.5 8L7 10.5L12 5.5",
              stroke: "#ffffff",
              "stroke-width": 1.6,
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
            }),
          ]
        : [
            h("rect", {
              x: 0.5,
              y: 0.5,
              width: 15,
              height: 15,
              rx: 7.5,
              stroke: "var(--divider, #cdcdcd)",
            }),
          ]
    )
  }

  function syncActiveJobs(jobs) {
    if (!Array.isArray(jobs)) return
    for (const job of jobs) {
      if (!job || (job.status !== "queued" && job.status !== "running")) continue
      const provider = String(job.input?.provider || "")
      const shareId = String(job.input?.shareId || "")
      if (!provider || !shareId) continue
      const key = `${provider}:${shareId}`
      cardStates[key] = {
        status: "loading",
        text: summarizeStage(job, t),
        progress: jobProgressValue(job),
        runId: job.id,
      }
      if (!activePollers.has(key)) {
        pollTransferJob(key, job.id, String(job.input?.title || ""))
      }
    }
  }

  function reconcileCardStates(items) {
    if (!Array.isArray(items)) return
    for (const item of items) {
      const key = shareKeyOf(item)
      const st = key ? cardStates[key] : null
      if (!st || st.status !== "done") continue
      const freshMediaId = Number(item?.mediaId || item?.transferred?.mediaId || 0)
      if (freshMediaId <= 0) {
        delete cardStates[key]
      } else if (st.mediaId !== freshMediaId) {
        cardStates[key] = { ...st, mediaId: freshMediaId }
      }
    }
  }

  async function openOrPlayImportedMedia(mediaId, fallbackTitle = "") {
    const id = Number(mediaId || 0)
    if (id <= 0) return false
    if (typeof ctx.media?.getMedia === "function") {
      let media = null
      try {
        media = await ctx.media.getMedia(id)
      } catch (err) {
        const status = Number(err?.status || err?.response?.status || err?.statusCode || 0)
        const msg = String(err?.message || err || "")
        if (status === 404 || /404|not\s*found|不存在|已删除/i.test(msg)) {
          return false
        }
        if (typeof ctx.navigation?.openMediaDetail === "function") {
          await ctx.navigation.openMediaDetail(id)
          return true
        }
        return false
      }
      if (!media || !media.id) {
        return false
      }
      if ((media.itemType === "Movie" || media.itemType === "Video") && typeof ctx.player?.playMedia === "function") {
        await ctx.player.playMedia(media)
        return true
      }
      if (typeof ctx.navigation?.openMediaDetail === "function") {
        await ctx.navigation.openMediaDetail(id, media.itemType)
        return true
      }
      return true
    }
    if (typeof ctx.navigation?.openMediaDetail === "function") {
      await ctx.navigation.openMediaDetail(id)
      return true
    }
    return true
  }

  function shortToastTitle(rawTitle, maxChars = 8) {
    const chars = [...String(rawTitle || t("影片")).trim()]
    if (chars.length === 0) return t("影片")
    return chars.length > maxChars ? `${chars.slice(0, maxChars).join("")}…` : chars.join("")
  }

  function pickFallbackForTransferFailure(errMsg, currentDriveType, fallbacks) {
    if (!Array.isArray(fallbacks) || fallbacks.length === 0) return null
    if (!isDeadLinkErrorMessage(errMsg)) return null
    const sameDriveIdx = fallbacks.findIndex(
      (cand) => !currentDriveType || cand?.driveType === currentDriveType
    )
    if (sameDriveIdx < 0) return null
    const nextItem = fallbacks[sameDriveIdx]
    const restFallbacks = fallbacks.filter((_, idx) => idx !== sameDriveIdx)
    return {
      nextItem,
      restFallbacks,
      toastMsg: t("片源不可用，自动切换{{drive}}备用源…", {
        drive: driveShortLabel(nextItem.driveType),
      }),
    }
  }

  function pollTransferJob(key, runId, fallbackTitle, opts = {}) {
    stopPoller(key)
    const { autoPlay = false, fallbacks = [], groupKey = "", driveType = "" } = opts
    const MAX_FRONTEND_INDEX_POLLS = 8
    let indexWaitCount = 0
    const setGroupState = (nextState) => {
      if (nextState) {
        cardStates[key] = nextState
        if (groupKey && groupKey !== key) cardStates[groupKey] = nextState
      } else {
        delete cardStates[key]
        if (groupKey && groupKey !== key) delete cardStates[groupKey]
      }
    }

    const tick = async () => {
      try {
        const res = await ctx.plugin.invoke("getTransferJob", { runId })
        const job = res?.job
        if (!job) {
          setGroupState(null)
          activePollers.delete(key)
          return
        }
        if (job.status === "done") {
          const mediaId = Number(job.result?.mediaId || 0)
          const doneTitle = job.result?.title || fallbackTitle || t("影片")
          if (mediaId > 0) {
            activePollers.delete(key)
            setGroupState({
              status: "done",
              text: t("播放"),
              progress: 100,
              mediaId,
            })
            const doneProvider = String(job.result?.provider || job.input?.provider || "")
            if (doneProvider) {
              appendImportedMediaEntry({
                id: String(job.result?.id || runId),
                provider: doneProvider,
                mediaId,
                mediaItemType: String(job.result?.mediaItemType || ""),
                mediaType: String(job.result?.mediaType || "movie"),
                tmdbId: Number(job.result?.hostTmdbId || job.result?.tmdbId || 0) || 0,
                year: Number(job.result?.hostYear || job.result?.year || 0) || 0,
                titles: [String(job.result?.hostTitle || ""), String(doneTitle)].filter(Boolean),
                seasons: [],
                poster: String(job.result?.poster || ""),
              })
            }
            if (autoPlay && !disposed) {
              void openOrPlayImportedMedia(mediaId, doneTitle)
            }
            return
          }
          if (!disposed && indexWaitCount < MAX_FRONTEND_INDEX_POLLS) {
            indexWaitCount += 1
            setGroupState({
              status: "loading",
              text: t("正在索引…"),
              progress: 96,
              runId,
            })
            activePollers.set(key, setTimeout(tick, 1200))
            return
          }
          activePollers.delete(key)
          setGroupState(null)
          return
        }
        if (job.status === "failed" || job.status === "cancelled") {
          setGroupState(null)
          activePollers.delete(key)
          const rawErrMsg = String(job.error || "")
          const curDrive = String(driveType || job.input?.provider || "")
          if (job.status === "failed") {
            const fb = pickFallbackForTransferFailure(rawErrMsg, curDrive, fallbacks)
            if (fb) {
              ctx.ui.toast.info(fb.toastMsg)
              void startItemImport(fb.nextItem, { fallbacks: fb.restFallbacks, groupKey: groupKey || key })
              return
            }
          }
          ctx.ui.toast.error(localizeBackendMessage(rawErrMsg, t, "入库失败"))
          return
        }
        setGroupState({
          status: "loading",
          text: summarizeStage(job, t),
          progress: jobProgressValue(job),
          runId,
        })
        activePollers.set(key, setTimeout(tick, 1200))
      } catch {
        activePollers.set(key, setTimeout(tick, 2000))
      }
    }
    activePollers.set(key, setTimeout(tick, 900))
  }

  async function startItemImport(item, opts = {}) {
    const key = shareKeyOf(item)
    const groupKey = opts.groupKey || key
    const fallbacks = Array.isArray(opts.fallbacks)
      ? opts.fallbacks
      : Array.isArray(item?.fallbacks)
        ? item.fallbacks
        : []
    const driveType = String(item?.driveType || "")
    const existingState = cardStates[key] || (groupKey !== key ? cardStates[groupKey] : null)
    const displayTitle = String(
      resolvedPosters[key]?.displayTitle || item?.displayTitle || item?.title || t("该资源")
    )

    if (item?.warning) {
      ctx.ui.toast.error(
        t("{{warning}}，请选择其他 MP4 / MKV 片源", { warning: localizeTag(item.warning, t) })
      )
      return
    }

    if (existingState?.status === "loading") return

    const driveInvalidated = Boolean(driveType && invalidatedDrives[driveType])
    const doneMediaId = driveInvalidated
      ? 0
      : Number(existingState?.mediaId || item?.mediaId || item?.transferred?.mediaId || 0)
    if (doneMediaId > 0 && (existingState?.status === "done" || item?.transferred)) {
      const opened = await openOrPlayImportedMedia(doneMediaId, displayTitle)
      if (opened) return
      delete cardStates[key]
      if (groupKey !== key) delete cardStates[groupKey]
      removeImportedMediaById(doneMediaId)
      item.mediaId = 0
      if (item.transferred && typeof item.transferred === "object") {
        item.transferred.mediaId = 0
      }
    }

    if (driveType && !accountsState[driveType]?.loggedIn) {
      openAccountDialog({
        initialProvider: driveType,
        reason: t("请先登录{{drive}}网盘，登录后将自动播放《{{title}}》", {
          drive: driveShortLabel(driveType),
          title: displayTitle,
        }),
        onLoggedIn: () => {
          void startItemImport(item, { fallbacks, groupKey })
        },
      })
      return
    }

    const loadingState = { status: "loading", text: t("准备中…"), progress: 15 }
    cardStates[key] = loadingState
    if (groupKey !== key) cardStates[groupKey] = loadingState
    try {
      const started = await ctx.plugin.invoke("startTransfer", {
        link: item.link || item.url || "",
        password: item.password || "",
        title: displayTitle,
      })
      const job = started?.job || started
      const runId = String(job?.id || "")
      if (!runId) {
        delete cardStates[key]
        if (groupKey !== key) delete cardStates[groupKey]
        ctx.ui.toast.error(t("未能启动播放准备任务"))
        return
      }
      const nextState = {
        status: "loading",
        text: summarizeStage(job, t),
        progress: jobProgressValue(job),
        runId,
      }
      cardStates[key] = nextState
      if (groupKey !== key) cardStates[groupKey] = nextState
      pollTransferJob(key, runId, displayTitle, {
        autoPlay: true,
        fallbacks,
        groupKey,
        driveType,
      })
    } catch (err) {
      delete cardStates[key]
      if (groupKey !== key) delete cardStates[groupKey]
      const rawMsg = String(err?.message || "")
      if (rawMsg.includes("请先登录") && driveType) {
        accountsState[driveType] = {
          loggedIn: false,
          accountId: "",
          nickname: "",
          detail: "",
          usedBytes: 0,
          totalBytes: 0,
          freeBytes: 0,
          usagePercent: 0,
          lowSpace: false,
          updatedAt: 0,
        }
        openAccountDialog({
          initialProvider: driveType,
          reason: t("请先登录{{drive}}网盘，登录后将自动播放《{{title}}》", {
            drive: driveShortLabel(driveType),
            title: displayTitle,
          }),
          onLoggedIn: () => {
            void startItemImport(item, { fallbacks, groupKey })
          },
        })
        return
      }
      const fb = pickFallbackForTransferFailure(rawMsg, driveType, fallbacks)
      if (fb) {
        ctx.ui.toast.info(fb.toastMsg)
        void startItemImport(fb.nextItem, { fallbacks: fb.restFallbacks, groupKey })
        return
      }
      ctx.ui.toast.error(localizeBackendMessage(rawMsg, t, "入库失败"))
    }
  }

  function openAccountDialog(options = {}) {
    if (accountDialogOpen) return
    accountDialogOpen = true

    const initialProvider = DRIVE_LIST.some((d) => d.key === options.initialProvider)
      ? options.initialProvider
      : "quark"

    let dialogHandle = null
    const closeDialog = () => {
      dialogHandle?.close?.()
    }

    const DialogContent = defineComponent({
      name: "CloudAccountDialog",
      setup() {
        const activeTab = ref(initialProvider)
        const qrLoading = ref(false)
        const qrData = ref(null)
        const qrStatus = ref("")
        const showManual = ref(false)
        const manualCredential = ref("")
        const manualSubmitting = ref(false)
        const actionBusy = ref(false)
        const showFolderPicker = ref(false)
        const folderPath = ref([])
        const folderEntries = ref([])
        const selectedFolder = ref(null)
        const folderLoading = ref(false)
        const folderError = ref("")
        const syncSubmitting = ref(false)
        const folderListRef = ref(null)
        const accScrollRef = ref(null)
        let folderReqSeq = 0
        let pollTimer = null
        let dialogUnmounted = false

        function clearQrPoll() {
          if (pollTimer) {
            clearTimeout(pollTimer)
            pollTimer = null
          }
        }

        async function loadQr(provider) {
          clearQrPoll()
          if (dialogUnmounted) return
          qrData.value = null
          qrStatus.value = defaultQrPrompt(provider)
          if (accountsState[provider]?.loggedIn) return

          qrLoading.value = true
          try {
            const res = await ctx.plugin.invoke("startQRLogin", { provider })
            if (dialogUnmounted || activeTab.value !== provider) return
            qrData.value = res
            qrStatus.value = res.message
              ? localizeBackendMessage(res.message, t)
              : defaultQrPrompt(provider)
            scheduleQrPoll(res.sessionId, provider)
          } catch (err) {
            if (dialogUnmounted) return
            qrStatus.value = localizeBackendMessage(err?.message, t, "获取二维码失败")
          } finally {
            qrLoading.value = false
          }
        }

        function scheduleQrPoll(sessionId, provider, failCount = 0) {
          clearQrPoll()
          if (dialogUnmounted) return
          pollTimer = setTimeout(async () => {
            if (dialogUnmounted || activeTab.value !== provider || !sessionId) return
            try {
              const res = await ctx.plugin.invoke("pollQRLogin", { sessionId })
              if (dialogUnmounted || activeTab.value !== provider) return
              if (res?.status === "confirmed") {
                if (res.accounts) syncAccounts(res.accounts)
                else accountsState[provider] = { loggedIn: true, nickname: res.account?.nickname || "" }
                qrData.value = null
                qrStatus.value = ""
                ctx.media?.invalidateLibrary?.()
                ctx.ui.toast.success(t("{{drive}}网盘登录成功", { drive: driveShortLabel(provider) }))
                if (typeof options.onLoggedIn === "function" && provider === initialProvider) {
                  closeDialog()
                  options.onLoggedIn()
                }
                return
              }
              if (res?.status === "expired" || res?.status === "cancelled" || res?.status === "error") {
                qrStatus.value = localizeBackendMessage(
                  res.message,
                  t,
                  "二维码已失效，请点击刷新"
                )
                return
              }
              if (res?.status !== "pending" && res?.message) {
                qrStatus.value = localizeBackendMessage(res.message, t)
              }
              scheduleQrPoll(sessionId, provider, 0)
            } catch (err) {
              if (failCount + 1 >= 3) {
                qrStatus.value = localizeBackendMessage(
                  err?.message,
                  t,
                  "轮询扫码状态失败，请点击刷新重试"
                )
                return
              }
              scheduleQrPoll(sessionId, provider, failCount + 1)
            }
          }, 2000)
        }

        async function handleManualImport() {
          const provider = activeTab.value
          const rawVal = manualCredential.value.trim()
          if (!rawVal || manualSubmitting.value) return
          const cleanVal = sanitizeManualCredential(provider, rawVal)
          if (!cleanVal) {
            ctx.ui.toast.error(localizeBackendMessage(INVALID_CREDENTIAL_MESSAGE, t))
            return
          }
          manualSubmitting.value = true
          try {
            const task = ctx.plugin
              .invoke("importCookie", {
                provider,
                cookie: cleanVal,
                token: cleanVal,
              })
              .then((res) => {
                if (!res || res.ok === false || res.error) {
                  throw new Error(formatCredentialImportError(res?.error))
                }
                return res
              })
            const res = await runWithDelayToast(task, {
              loading: t("正在登录{{drive}}…", { drive: driveLabel(provider) }),
              success: t("{{drive}}登录成功", { drive: driveLabel(provider) }),
              error: (err) => localizeBackendMessage(formatCredentialImportError(err), t),
              delay: 300,
            })
            if (res?.accounts) syncAccounts(res.accounts)
            else accountsState[provider] = { loggedIn: true, nickname: res?.nickname || "" }
            manualCredential.value = ""
            showManual.value = false
            clearQrPoll()
            ctx.media?.invalidateLibrary?.()
            if (typeof options.onLoggedIn === "function" && provider === initialProvider) {
              closeDialog()
              options.onLoggedIn()
            }
          } catch {
            // error toast already surfaced by runWithDelayToast
          } finally {
            manualSubmitting.value = false
          }
        }

        async function handleLogout(provider) {
          if (actionBusy.value) return
          actionBusy.value = true
          try {
            const res = await runWithDelayToast(
              ctx.plugin.invoke("logoutAccount", { provider }),
              {
                loading: t("正在退出{{drive}}网盘…", { drive: driveShortLabel(provider) }),
                success: t("已退出{{drive}}网盘", { drive: driveShortLabel(provider) }),
                error: (err) => localizeBackendMessage(err?.message, t, "退出失败"),
                delay: 300,
              }
            )
            stopSyncPoller(provider)
            syncStates[provider] = null
            showFolderPicker.value = false
            syncAccounts(res?.accounts)
            if (res?.activeSyncJobs) syncActiveSyncJobs(res.activeSyncJobs)
            ctx.media?.invalidateLibrary?.()
            void loadQr(provider)
          } catch {
            // error toast already surfaced by runWithDelayToast
          } finally {
            actionBusy.value = false
          }
        }

        async function handleRefreshAccounts() {
          if (actionBusy.value) return
          actionBusy.value = true
          try {
            const res = await runWithDelayToast(
              ctx.plugin.invoke("refreshAccounts", {}),
              {
                loading: t("正在刷新账号状态…"),
                success: t("账号与会员状态已刷新"),
                error: (err) => localizeBackendMessage(err?.message, t, "刷新失败"),
                delay: 300,
              }
            )
            syncAccounts(res?.accounts)
          } catch {
            // error toast already surfaced by runWithDelayToast
          } finally {
            actionBusy.value = false
          }
        }

        async function browseRemoteFolder(nextPath) {
          const provider = activeTab.value
          if (!accountsState[provider]?.loggedIn || syncSubmitting.value) return
          const normalizedPath = Array.isArray(nextPath) ? [...nextPath] : []
          const reqId = ++folderReqSeq
          folderPath.value = normalizedPath
          selectedFolder.value = null
          folderEntries.value = []
          folderLoading.value = true
          folderError.value = ""
          const parent = normalizedPath.length > 0 ? normalizedPath[normalizedPath.length - 1] : null
          try {
            const res = await ctx.plugin.invoke("listRemoteFolders", {
              provider,
              parentId: parent ? parent.id : "",
            })
            if (dialogUnmounted || reqId !== folderReqSeq || activeTab.value !== provider) return
            folderEntries.value = Array.isArray(res?.folders) ? res.folders : []
          } catch (err) {
            if (dialogUnmounted || reqId !== folderReqSeq || activeTab.value !== provider) return
            folderError.value = localizeBackendMessage(err?.message, t, "读取网盘目录失败")
          } finally {
            if (!dialogUnmounted && reqId === folderReqSeq) {
              folderLoading.value = false
            }
          }
        }

        function toggleSelectFolder(folder) {
          if (syncSubmitting.value) return
          if (selectedFolder.value?.id === folder.id) {
            selectedFolder.value = null
          } else {
            selectedFolder.value = folder
          }
        }

        function openFolderPicker() {
          const provider = activeTab.value
          if (!accountsState[provider]?.loggedIn || syncStates[provider]) return
          showFolderPicker.value = true
          void browseRemoteFolder([])
        }

        function closeFolderPicker() {
          folderReqSeq += 1
          showFolderPicker.value = false
          folderPath.value = []
          selectedFolder.value = null
          folderEntries.value = []
          folderLoading.value = false
          folderError.value = ""
        }

        async function handleStartFolderSync() {
          const provider = activeTab.value
          const currentFolder =
            folderPath.value.length > 0 ? folderPath.value[folderPath.value.length - 1] : null
          const targetFolder = selectedFolder.value || currentFolder
          if (
            !targetFolder?.id ||
            folderLoading.value ||
            folderError.value ||
            syncSubmitting.value
          ) {
            return
          }
          syncSubmitting.value = true
          try {
            const res = await ctx.plugin.invoke("startFolderSync", {
              provider,
              folderId: targetFolder.id,
              folderName: targetFolder.name,
            })
            const job = res?.job || res
            if (!job?.id) {
              ctx.ui.toast.error(t("同步影片失败"))
              return
            }
            applySyncJobSnapshot(provider, job)
            pollSyncJob(provider, String(job.id))
            closeFolderPicker()
          } catch (err) {
            ctx.ui.toast.error(localizeBackendMessage(err?.message, t, "同步影片失败"))
          } finally {
            syncSubmitting.value = false
          }
        }

        watch(activeTab, (provider) => {
          showManual.value = false
          manualCredential.value = ""
          closeFolderPicker()
          void loadQr(provider)
        })

        onMounted(async () => {
          try {
            const res = await ctx.plugin.invoke("getAccounts", {})
            syncAccounts(res?.accounts)
            syncActiveSyncJobs(res?.activeSyncJobs)
          } catch {
            // ignore
          }
          void loadQr(activeTab.value)
        })

        onBeforeUnmount(() => {
          dialogUnmounted = true
          folderReqSeq += 1
          clearQrPoll()
          accountDialogOpen = false
          activeAccountDialog = null
        })

        return () => {
          const provider = activeTab.value
          const drive = DRIVE_LIST.find((d) => d.key === provider) || DRIVE_LIST[0]
          const currentDriveLabel = t(drive.label)
          const currentDriveShort = t(drive.short)
          const acc = accountsState[provider] || { loggedIn: false, nickname: "", detail: "", updatedAt: 0 }
          const localizedDetail = localizeAccountDetail(acc.detail, t)
          const { vipBadge, extraText } = parseAccountMeta(localizedDetail)
          const displayNickname = acc.nickname
            ? localizeBackendMessage(acc.nickname, t)
            : t("{{drive}}账号", { drive: currentDriveLabel })

          const tabItems = DRIVE_LIST.map((d) => ({
            key: d.key,
            label: t(d.label),
          }))

          const activeSync = syncStates[provider]
          const isMobilePicker = Boolean(ctx.ui?.isMobile?.value)
          const useHostScrollBar = Boolean(!isMobilePicker && UI.ScrollBar)
          const currentFolder =
            folderPath.value.length > 0 ? folderPath.value[folderPath.value.length - 1] : null
          const targetFolder = selectedFolder.value || currentFolder

          const pcBreadcrumbNode = h("div", { class: "cloud-fp-toolbar" }, [
            h(
              "button",
              {
                type: "button",
                class: "cloud-fp-nav-btn",
                title: t("返回账号"),
                "aria-label": t("返回账号"),
                disabled: syncSubmitting.value,
                onClick: closeFolderPicker,
              },
              [renderNavBackSvg()]
            ),
            h("div", { class: "cloud-fp-address-box" }, [
              h("nav", { class: "cloud-fp-breadcrumb", "aria-label": t("目录") }, [
                h(
                  "button",
                  {
                    type: "button",
                    class: [
                      "cloud-fp-crumb-btn",
                      folderPath.value.length === 0 ? "is-current" : "",
                    ],
                    disabled: syncSubmitting.value || folderPath.value.length === 0,
                    onClick: () => browseRemoteFolder([]),
                  },
                  currentDriveLabel
                ),
                folderPath.value.length > 1
                  ? h("span", { class: "cloud-fp-crumb-sep", "aria-hidden": "true" }, "/")
                  : null,
                folderPath.value.length > 1
                  ? h(
                      "button",
                      {
                        type: "button",
                        class: "cloud-fp-crumb-btn",
                        title: folderPath.value[folderPath.value.length - 2].name,
                        disabled: syncSubmitting.value,
                        onClick: () => browseRemoteFolder(folderPath.value.slice(0, -1)),
                      },
                      "..."
                    )
                  : null,
                currentFolder
                  ? h("span", { class: "cloud-fp-crumb-sep", "aria-hidden": "true" }, "/")
                  : null,
                currentFolder
                  ? h(
                      "span",
                      { class: "cloud-fp-crumb-current", title: currentFolder.name },
                      currentFolder.name
                    )
                  : null,
              ]),
            ]),
          ])

          const mobileBreadcrumbNode = h(
            "nav",
            { class: "cloud-fp-mobile-breadcrumb", "aria-label": t("目录") },
            [
              h(
                "button",
                {
                  type: "button",
                  class: [
                    "cloud-fp-mobile-root-chip",
                    folderPath.value.length === 0 ? "is-current" : "",
                  ],
                  disabled: syncSubmitting.value || folderPath.value.length === 0,
                  onClick: () => browseRemoteFolder([]),
                },
                currentDriveLabel
              ),
              ...folderPath.value.flatMap((seg, idx) => {
                const isLast = idx === folderPath.value.length - 1
                return [
                  renderMobileBreadcrumbSlashSvg(),
                  isLast
                    ? h(
                        "span",
                        { class: "cloud-fp-mobile-crumb is-current", title: seg.name },
                        seg.name
                      )
                    : h(
                        "button",
                        {
                          type: "button",
                          class: "cloud-fp-mobile-crumb",
                          title: seg.name,
                          disabled: syncSubmitting.value,
                          onClick: () => browseRemoteFolder(folderPath.value.slice(0, idx + 1)),
                        },
                        seg.name
                      ),
                ]
              }),
            ]
          )

          const folderListBody = folderLoading.value
            ? h(
                "div",
                {
                  class: "cloud-folder-state",
                  role: "status",
                  "aria-label": t("正在读取文件夹…"),
                },
                [h(UI.Loading, { width: 26, height: 26 })]
              )
            : folderError.value
              ? h("div", { class: "cloud-folder-state is-error" }, [
                  h("span", folderError.value),
                  h(
                    UI.Button,
                    {
                      size: "small",
                      variant: "default",
                      onClick: () => browseRemoteFolder(folderPath.value),
                    },
                    () => t("重试")
                  ),
                ])
              : folderEntries.value.length === 0
                ? h(
                    "div",
                    { class: "cloud-folder-state" },
                    currentFolder
                      ? t("此目录没有子文件夹，可直接同步当前目录")
                      : t("此目录没有子文件夹")
                  )
                : folderEntries.value.map((folder) => {
                    const isSelected = selectedFolder.value?.id === folder.id
                    if (isMobilePicker) {
                      return h(
                        "div",
                        {
                          key: folder.id,
                          role: "option",
                          "aria-selected": String(isSelected),
                          class: ["cloud-fp-row", "is-mobile", isSelected ? "is-selected" : ""],
                          onClick: () => browseRemoteFolder([...folderPath.value, folder]),
                        },
                        [
                          renderFolderSvg(28),
                          h(
                            "span",
                            { class: "cloud-fp-row-name", title: folder.name },
                            folder.name
                          ),
                          h(
                            "button",
                            {
                              type: "button",
                              class: "cloud-fp-mobile-check",
                              "aria-label": t("选择文件夹"),
                              "aria-pressed": String(isSelected),
                              disabled: syncSubmitting.value,
                              onClick: (e) => {
                                e.stopPropagation()
                                toggleSelectFolder(folder)
                              },
                            },
                            [renderMobileCheckboxSvg(isSelected)]
                          ),
                        ]
                      )
                    }
                    return h(
                      "div",
                      {
                        key: folder.id,
                        role: "option",
                        "aria-selected": String(isSelected),
                        class: ["cloud-fp-row", isSelected ? "is-selected" : ""],
                        onClick: (e) => {
                          e.stopPropagation()
                          toggleSelectFolder(folder)
                        },
                        onDblclick: (e) => {
                          e.stopPropagation()
                          void browseRemoteFolder([...folderPath.value, folder])
                        },
                      },
                      [
                        renderFolderSvg(20),
                        h(
                          "span",
                          { class: "cloud-fp-row-name", title: folder.name },
                          folder.name
                        ),
                      ]
                    )
                  })

          const bodyNode = acc.loggedIn
            ? showFolderPicker.value
              ? h(
                  "div",
                  {
                    class: [
                      "cloud-acc-panel",
                      "cloud-folder-panel",
                      isMobilePicker ? "is-mobile" : "is-pc",
                    ],
                  },
                  [
                    isMobilePicker ? mobileBreadcrumbNode : pcBreadcrumbNode,
                    h("div", { class: "cloud-fp-body" }, [
                      h("div", { class: "cloud-fp-list-wrap" }, [
                        useHostScrollBar
                          ? h(UI.ScrollBar, {
                              containerEl: folderListRef.value,
                              rightOffset: 2,
                              thin: true,
                            })
                          : null,
                        h(
                          "div",
                          {
                            ref: folderListRef,
                            class: [
                              "cloud-folder-list",
                              isMobilePicker ? "is-mobile" : "is-pc",
                              useHostScrollBar ? "has-custom-scrollbar" : "",
                            ],
                            role: "listbox",
                            onClick: () => {
                              if (!isMobilePicker && !syncSubmitting.value) {
                                selectedFolder.value = null
                              }
                            },
                          },
                          [folderListBody]
                        ),
                      ]),
                    ]),
                    h(
                      "div",
                      { class: ["cloud-folder-footer", isMobilePicker ? "is-mobile" : "is-pc"] },
                      [
                        h(
                          UI.Button,
                          {
                            size: isMobilePicker ? "medium" : "small",
                            variant: "default",
                            disabled: syncSubmitting.value,
                            onClick: closeFolderPicker,
                          },
                          () => t("取消")
                        ),
                        h(
                          UI.Button,
                          {
                            size: isMobilePicker ? "medium" : "small",
                            variant: "primary",
                            disabled:
                              !targetFolder ||
                              folderLoading.value ||
                              Boolean(folderError.value) ||
                              syncSubmitting.value,
                            onClick: handleStartFolderSync,
                          },
                          () => t("同步当前目录")
                        ),
                      ]
                    ),
                  ]
                )
              : h("div", { class: "cloud-acc-panel cloud-acc-connected" }, [
                  h("div", { class: "cloud-acc-scroll-wrap" }, [
                    useHostScrollBar
                      ? h(UI.ScrollBar, {
                          containerEl: accScrollRef.value,
                          rightOffset: 2,
                          thin: true,
                        })
                      : null,
                    h(
                      "div",
                      {
                        ref: accScrollRef,
                        class: [
                          "cloud-acc-scroll",
                          useHostScrollBar ? "has-custom-scrollbar" : "",
                        ],
                      },
                      [
                    h("div", { class: "cloud-acc-card" }, [
                      h("div", { class: `cloud-acc-avatar cloud-acc-avatar-${provider}` }, currentDriveShort.slice(0, 2)),
                      h("div", { class: "cloud-acc-identity" }, [
                        h("div", { class: "cloud-acc-title-row" }, [
                          h("span", { class: "cloud-acc-name" }, displayNickname),
                          vipBadge ? h("span", { class: "cloud-acc-vip" }, vipBadge) : null,
                        ]),
                        h(
                          "div",
                          { class: "cloud-acc-sub" },
                          extraText || t("{{drive}} · 授权有效", { drive: currentDriveLabel })
                        ),
                      ]),
                      h("span", { class: "cloud-acc-online" }, t("已登录")),
                    ]),
                    h("div", { class: "cloud-acc-meta-list" }, [
                      h("div", { class: "cloud-acc-meta-row" }, [
                        h("span", { class: "cloud-acc-meta-label" }, t("所属渠道")),
                        h("span", { class: "cloud-acc-meta-val" }, currentDriveLabel),
                      ]),
                      h("div", { class: "cloud-acc-meta-row" }, [
                        h("span", { class: "cloud-acc-meta-label" }, t("会员 / 详情")),
                        h("span", { class: "cloud-acc-meta-val" }, localizedDetail || t("普通账号")),
                      ]),
                      h("div", { class: "cloud-acc-meta-row" }, [
                        h("span", { class: "cloud-acc-meta-label" }, t("最近同步")),
                        h("span", { class: "cloud-acc-meta-val" }, formatUpdatedTime(acc.updatedAt)),
                      ]),
                      acc.totalBytes > 0
                        ? h("div", { class: "cloud-acc-quota-row" }, [
                            h("div", { class: "cloud-acc-meta-row" }, [
                              h("span", { class: "cloud-acc-meta-label" }, acc.lowSpace ? t("空间告警") : t("空间容量")),
                              h(
                                "span",
                                { class: acc.lowSpace ? "cloud-acc-meta-val cloud-acc-low-space" : "cloud-acc-meta-val" },
                                t("{{used}} / {{total}}（剩余 {{free}}）", {
                                  used: formatBytes(acc.usedBytes),
                                  total: formatBytes(acc.totalBytes),
                                  free: formatBytes(acc.freeBytes),
                                })
                              ),
                            ]),
                            h(UI.Progress, {
                              percent: acc.usagePercent,
                              status: acc.lowSpace ? "danger" : "normal",
                              showText: false,
                            }),
                          ])
                        : null,
                    ]),
                    activeSync
                      ? h("div", { class: "cloud-sync-strip", role: "status" }, [
                          h(
                            "span",
                            {
                              class: "cloud-sync-strip-text",
                              title: localizeBackendMessage(activeSync.message, t) || undefined,
                            },
                            activeSync.folderName
                              ? t("正在同步「{{folder}}」", { folder: activeSync.folderName })
                              : t("正在同步网盘影片…")
                          ),
                          h("div", { class: "cloud-sync-strip-track", "aria-hidden": "true" }, [
                            h("div", {
                              class: "cloud-sync-strip-bar",
                              style: { width: `${activeSync.progress}%` },
                            }),
                          ]),
                          h("span", { class: "cloud-sync-strip-pct" }, `${activeSync.progress}%`),
                        ])
                      : null,
                  ]),
                ]),
                h("div", { class: "cloud-acc-footer" }, [
                    h("div", { class: "cloud-acc-footer-left" }, [
                      h(
                        UI.Button,
                        {
                          size: "small",
                          variant: "default",
                          disabled: actionBusy.value,
                          onClick: handleRefreshAccounts,
                        },
                        () => t("刷新状态")
                      ),
                      h(
                        UI.Button,
                        {
                          size: "small",
                          variant: "danger",
                          disabled: actionBusy.value,
                          onClick: () => handleLogout(provider),
                        },
                        () => t("退出登录")
                      ),
                    ]),
                    h(
                      UI.Button,
                      {
                        size: "small",
                        variant: "primary",
                        disabled: Boolean(activeSync) || actionBusy.value,
                        onClick: openFolderPicker,
                      },
                      () => (activeSync ? t("同步影片中…") : t("同步影片"))
                    ),
                  ]),
                ])
            : showManual.value
              ? h("div", { class: "cloud-acc-panel cloud-manual-panel" }, [
                  h("div", { class: "cloud-manual-head" }, [
                    h(
                      "div",
                      { class: "cloud-manual-title" },
                      t("手动导入 {{drive}} {{credential}}", {
                        drive: currentDriveLabel,
                        credential: drive.credentialLabel,
                      })
                    ),
                    h(
                      "div",
                      { class: "cloud-manual-desc" },
                      t("若扫码受限，可从网页端复制有效凭证粘贴到下方，提交后自动校验并保存。")
                    ),
                  ]),
                  h("div", { class: "cloud-manual-input" }, [
                    h(UI.Textarea, {
                      modelValue: manualCredential.value,
                      rows: 5,
                      placeholder: t("粘贴 {{drive}} {{credential}}...", {
                        drive: currentDriveLabel,
                        credential: drive.credentialLabel,
                      }),
                      "onUpdate:modelValue": (v) => {
                        manualCredential.value = String(v)
                      },
                    }),
                  ]),
                  h("div", { class: "cloud-acc-footer" }, [
                    h(
                      UI.Button,
                      {
                        size: "small",
                        variant: "default",
                        onClick: () => {
                          showManual.value = false
                          if (!qrData.value) void loadQr(provider)
                        },
                      },
                      () => t("返回扫码")
                    ),
                    h(
                      UI.Button,
                      {
                        size: "small",
                        variant: "primary",
                        disabled: !manualCredential.value.trim() || manualSubmitting.value,
                        onClick: handleManualImport,
                      },
                      () => t("验证并登录")
                    ),
                  ]),
                ])
              : h("div", { class: "cloud-acc-panel cloud-qr-panel" }, [
                  h("div", { class: "cloud-qr-center" }, [
                    h("div", { class: "cloud-qr-box" }, [
                      qrLoading.value
                        ? h(UI.Loading, { width: 26, height: 26 })
                        : qrData.value?.qrImageDataUri
                          ? h("img", {
                              src: qrData.value.qrImageDataUri,
                              alt: t("{{drive}}登录二维码", { drive: currentDriveLabel }),
                              class: "cloud-qr-img",
                            })
                          : h("span", { class: "cloud-qr-empty" }, t("二维码加载失败")),
                    ]),
                    h("div", { class: "cloud-qr-status" }, qrStatus.value || defaultQrPrompt(provider)),
                  ]),
                  h("div", { class: "cloud-acc-footer" }, [
                    h(
                      UI.Button,
                      {
                        size: "small",
                        variant: "default",
                        disabled: qrLoading.value,
                        onClick: () => loadQr(provider),
                      },
                      () => t("刷新二维码")
                    ),
                    h(
                      UI.Button,
                      {
                        size: "small",
                        variant: "text",
                        onClick: () => {
                          showManual.value = true
                        },
                      },
                      () => t("改用 {{credential}} 登录", { credential: drive.credentialLabel })
                    ),
                  ]),
                ])

          return h("div", { class: "cloud-account-dialog" }, [
            options.reason && !showFolderPicker.value
              ? h("div", { class: "cloud-account-tip" }, options.reason)
              : null,
            !showFolderPicker.value
              ? h(UI.Tabs, {
                  modelValue: activeTab.value,
                  items: tabItems,
                  "onUpdate:modelValue": (v) => {
                    activeTab.value = String(v)
                  },
                })
              : null,
            bodyNode,
          ])
        }
      },
    })

    dialogHandle = ctx.ui.openDialog({
      title: options.initialProvider
        ? t("{{drive}}登录", { drive: driveLabel(initialProvider) })
        : t("网盘账号"),
      component: DialogContent,
    })
    activeAccountDialog = dialogHandle
  }

  function hasReadyMediaId(item, state) {
    const drive = String(item?.driveType || "")
    if (drive && invalidatedDrives[drive] && state?.status !== "done") {
      return false
    }
    const id = Number(state?.mediaId || item?.mediaId || item?.transferred?.mediaId || 0)
    return id > 0 && (state?.status === "done" || Boolean(item?.transferred))
  }

  function rankSourceCandidate(item) {
    const key = shareKeyOf(item)
    const state = cardStates[key]
    const done = hasReadyMediaId(item, state)
    const indexing = !done && Boolean(item?.transferred)
    const loggedIn = Boolean(accountsState[item?.driveType]?.loggedIn)
    const q = Number(item?.qualityScore || 0)
    return (done ? 10000 : indexing ? 5000 : 0) + (loggedIn ? 1000 : 0) + q
  }

  function pushToBucketMap(map, key, val) {
    if (!key) return
    let arr = map.get(key)
    if (!arr) {
      arr = []
      map.set(key, arr)
    }
    if (!arr.includes(val)) arr.push(val)
  }

  function indexImportedEntry(entry) {
    const provider = String(entry?.provider || "").trim()
    const mediaId = Number(entry?.mediaId || 0)
    if (!provider || mediaId <= 0) return false
    let bucket = importedIndexByDrive.get(provider)
    if (!bucket) {
      bucket = { byMediaId: new Set(), byTmdbId: new Map(), byExactKey: new Map(), byTvKey: new Map() }
      importedIndexByDrive.set(provider, bucket)
    }
    if (bucket.byMediaId.has(mediaId)) return false
    bucket.byMediaId.add(mediaId)

    const tmdbId = Number(entry.tmdbId || 0)
    if (tmdbId > 0) pushToBucketMap(bucket.byTmdbId, tmdbId, entry)

    const isTv = entry.mediaType === "tv" || entry.mediaItemType === "Series"
    for (const rawTitle of entry.titles || []) {
      const exactKey = normalizeTitleText(rawTitle)
      if (exactKey) pushToBucketMap(bucket.byExactKey, exactKey, entry)
      if (isTv) {
        const tvKey = normalizeTitleText(stripSeasonLabelForMatch(rawTitle))
        if (tvKey) pushToBucketMap(bucket.byTvKey, tvKey, entry)
      }
    }
    return true
  }

  function rebuildImportedIndex(entries) {
    importedRawEntries = []
    importedIndexByDrive.clear()
    if (Array.isArray(entries)) {
      for (const entry of entries) {
        if (indexImportedEntry(entry)) {
          importedRawEntries.push(entry)
        }
      }
    }
    importedRev.value += 1
  }

  function syncImportedMedia(list) {
    rebuildImportedIndex(list)
  }

  function appendImportedMediaEntry(entry) {
    if (indexImportedEntry(entry)) {
      importedRawEntries.push(entry)
      importedRev.value += 1
    }
  }

  function removeImportedMediaById(mediaId) {
    const target = Number(mediaId || 0)
    if (target <= 0 || importedRawEntries.length === 0) return
    const filtered = importedRawEntries.filter((e) => Number(e?.mediaId || 0) !== target)
    if (filtered.length !== importedRawEntries.length) {
      rebuildImportedIndex(filtered)
    }
  }

  function findImportedDriveMatch(driveKey, bucketItems, displayTitle, cardYear, cardTmdbId) {
    // Subscribe to catalog revision without deep Proxy traversal
    void importedRev.value
    if (!driveKey || importedIndexByDrive.size === 0) return null
    const bucket = importedIndexByDrive.get(driveKey)
    if (!bucket) return null

    const wantsCollection = /(?:合集|部曲)/.test(String(lastPreviewKeyword.value || ""))
    const kwSeason = extractExplicitSeasonNumber(lastPreviewKeyword.value)
    const cardSeason =
      kwSeason ||
      extractExplicitSeasonNumber(displayTitle) ||
      extractExplicitSeasonNumber(bucketItems?.[0]?.title || "")

    const isSeasonCompatible = (imp) => {
      const isTv = imp.mediaType === "tv" || imp.mediaItemType === "Series"
      if (isTv && cardSeason > 0 && Array.isArray(imp.seasons) && imp.seasons.length > 0) {
        return imp.seasons.includes(cardSeason)
      }
      return true
    }

    const wantTmdbId = Number(cardTmdbId || 0)
    if (wantTmdbId > 0) {
      const tmdbCandidates = bucket.byTmdbId.get(wantTmdbId)
      if (tmdbCandidates) {
        const byTmdb = tmdbCandidates.find(isSeasonCompatible)
        if (byTmdb) return byTmdb
      }
    }
    if (wantsCollection) return null

    const wantYear = Number(cardYear || 0)
    const isCandidateCompatible = (imp) => {
      if (!isSeasonCompatible(imp)) return false
      if (wantTmdbId > 0 && Number(imp.tmdbId || 0) > 0 && Number(imp.tmdbId) !== wantTmdbId) {
        return false
      }
      const isTv = imp.mediaType === "tv" || imp.mediaItemType === "Series"
      if (!isTv && wantYear > 0 && Number(imp.year || 0) > 0 && Math.abs(wantYear - Number(imp.year)) > 1) {
        return false
      }
      return true
    }

    for (const candTitle of [displayTitle, bucketItems?.[0]?.displayTitle, bucketItems?.[0]?.title]) {
      const t = String(candTitle || "").trim()
      if (!t) continue
      const exactKey = normalizeTitleText(t)
      if (exactKey) {
        const hits = bucket.byExactKey.get(exactKey)
        if (hits) {
          const matched = hits.find(isCandidateCompatible)
          if (matched) return matched
        }
      }
      const tvKey = normalizeTitleText(stripSeasonLabelForMatch(t))
      if (tvKey) {
        const tvHits = bucket.byTvKey.get(tvKey)
        if (tvHits) {
          const matched = tvHits.find(isCandidateCompatible)
          if (matched) return matched
        }
      }
    }
    return null
  }

  function cardHasPoster(card) {
    return Boolean(card?.poster || resolvedPosters[shareKeyOf(card)]?.poster)
  }

  function rankPreviewCard(card) {
    return rankSourceCandidate(card) + (cardHasPoster(card) ? 100 : 0)
  }

  function titleKeywordMatchScore(tKey, activeKw) {
    if (!activeKw || !tKey) return 0
    if (tKey === activeKw) return 600
    if (tKey.startsWith(activeKw)) return 320
    if (tKey.includes(activeKw) || (tKey.length >= 2 && activeKw.includes(tKey))) return 220
    return 0
  }

  function scoreDriveRepresentative(
    card,
    idxInDrive,
    activeKw,
    consensusTitleKey,
    hasKeywordMatchedGroup = false
  ) {
    const tKey = String(card?.__titleKey || "")
    const kwScore = titleKeywordMatchScore(tKey, activeKw)
    // Pure search relevance + quality: never distort movie selection by imported/logged-in status
    let score = Number(card?.qualityScore || 0) + kwScore
    if (hasKeywordMatchedGroup && kwScore === 0) {
      score -= 20000
    }
    if (consensusTitleKey && tKey === consensusTitleKey) {
      score += 150
    }
    if (cardHasPoster(card)) {
      score += 100
    }
    score += Math.min(30, Math.max(0, (Number(card?.sourceCount || 1) - 1) * 5))
    score -= idxInDrive * 10
    return score
  }

  function pickOneRepresentativePerDrive(cards, activeKw, consensusTitleKey, hasKeywordMatchedGroup = false) {
    if (cards.length <= 1) return cards

    // Filter out unrelated CJK-titled synopsis-only false positives BEFORE bucketing by drive,
    // so even an already-transferred unrelated show (+10000) cannot hijack a drive's representative slot.
    let pool = cards
    if (hasKeywordMatchedGroup && /[\u4e00-\u9fff]/.test(activeKw)) {
      const relevant = cards.filter((card) => {
        const tKey = String(card?.__titleKey || "")
        if (titleKeywordMatchScore(tKey, activeKw) > 0) return true
        return !/[\u4e00-\u9fff]/.test(tKey)
      })
      if (relevant.length > 0) {
        pool = relevant
      }
    }
    if (pool.length <= 1) return pool

    const driveBuckets = new Map()
    const firstDriveIdx = new Map()

    pool.forEach((card, idx) => {
      const driveKey = String(card?.driveType || "other").trim() || "other"
      if (!driveBuckets.has(driveKey)) {
        driveBuckets.set(driveKey, [])
        firstDriveIdx.set(driveKey, idx)
      }
      driveBuckets.get(driveKey).push(card)
    })

    const representatives = []
    for (const [driveKey, list] of driveBuckets.entries()) {
      let bestCard = list[0]
      let bestScore = -Infinity
      list.forEach((cand, idxInDrive) => {
        const s = scoreDriveRepresentative(
          cand,
          idxInDrive,
          activeKw,
          consensusTitleKey,
          hasKeywordMatchedGroup
        )
        if (s > bestScore) {
          bestScore = s
          bestCard = cand
        }
      })
      representatives.push({
        driveKey,
        firstIdx: firstDriveIdx.get(driveKey) ?? 0,
        card: {
          ...bestCard,
          key: `drive:${driveKey}`,
        },
      })
    }

    representatives.sort(
      (a, b) =>
        rankPreviewCard(b.card) - rankPreviewCard(a.card) ||
        a.firstIdx - b.firstIdx
    )
    return representatives.map((entry) => entry.card)
  }

  function groupPreviewItems(rawItems) {
    if (!Array.isArray(rawItems) || rawItems.length === 0) return []

    // Bridge raw title keys to TMDB-resolved canonical title keys (and bridge obfuscated CJK
    // titles like "云@边有G小卖部" to clean peer titles like "云边有个小卖部") so sibling drives
    // share the same poster, year, and canonical display title.
    const rawToCanonicalKey = new Map()
    const cleanTitlesForBridge = []
    const seenBridgeTitles = new Set()
    const itemMetaList = rawItems.map((item) => {
      const sKey = shareKeyOf(item)
      const resolved = resolvedPosters[sKey]
      const rawDisplay = String(item?.displayTitle || item?.cleanTitle || item?.title || "").trim()
      const rawKey = rawTitleKeyOf(item)
      const resolvedTitle = String(resolved?.displayTitle || "").trim()
      const resolvedKey = resolvedTitle ? normalizeTitleText(resolvedTitle) : ""
      if (resolvedKey && rawKey && resolvedKey !== rawKey && !rawToCanonicalKey.has(rawKey)) {
        rawToCanonicalKey.set(rawKey, resolvedKey)
      }
      for (const candTitle of [resolvedTitle, rawDisplay]) {
        if (!candTitle || isObfuscatedCjkTitle(candTitle)) continue
        const ck = normalizeTitleText(candTitle)
        if (ck && !seenBridgeTitles.has(ck)) {
          seenBridgeTitles.add(ck)
          cleanTitlesForBridge.push({ title: candTitle, key: ck })
        }
      }
      return { item, rawDisplay, rawKey, resolvedKey }
    })

    for (const meta of itemMetaList) {
      if (meta.resolvedKey || !meta.rawDisplay || !isObfuscatedCjkTitle(meta.rawDisplay)) continue
      const peer = cleanTitlesForBridge.find((c) => isObfuscatedVariantOf(meta.rawDisplay, c.title))
      if (peer && peer.key && peer.key !== meta.rawKey) {
        rawToCanonicalKey.set(meta.rawKey, peer.key)
      }
    }

    const titleGroups = new Map()
    for (const { item, rawKey, resolvedKey } of itemMetaList) {
      const tKey = resolvedKey || rawToCanonicalKey.get(rawKey) || rawKey
      let group = titleGroups.get(tKey)
      if (!group) {
        group = { tKey, orderIdx: titleGroups.size, allItems: [], byDrive: new Map() }
        titleGroups.set(tKey, group)
      }
      group.allItems.push(item)
      const driveKey = String(item?.driveType || "other").trim() || "other"
      let driveBucket = group.byDrive.get(driveKey)
      if (!driveBucket) {
        driveBucket = []
        group.byDrive.set(driveKey, driveBucket)
      }
      driveBucket.push(item)
    }

    const normKw = normalizeTitleText(lastPreviewKeyword.value)
    const activeKw =
      normKw && [...titleGroups.keys()].some((k) => titleKeywordMatchScore(k, normKw) > 0)
        ? normKw
        : ""
    const hasKeywordMatchedGroup = Boolean(activeKw)

    let consensusTitleKey = ""
    let bestConsensusScore = -Infinity
    for (const group of titleGroups.values()) {
      const kwScore = titleKeywordMatchScore(group.tKey, activeKw)
      if (hasKeywordMatchedGroup && kwScore === 0) continue
      const cScore = kwScore + group.byDrive.size * 40 - group.orderIdx * 10
      if (cScore > bestConsensusScore) {
        bestConsensusScore = cScore
        consensusTitleKey = group.tKey
      }
    }

    const aggregated = []
    for (const group of titleGroups.values()) {
      const allSorted = [...group.allItems].sort(
        (a, b) => rankSourceCandidate(b) - rankSourceCandidate(a)
      )
      let sharedPoster = ""
      let sharedYear = 0
      let sharedDisplayTitle = ""
      let sharedTmdbId = 0
      for (const cand of allSorted) {
        const cKey = shareKeyOf(cand)
        const cResolved = resolvedPosters[cKey]
        const p = cand.poster || cResolved?.poster || ""
        const y = cand.year || cResolved?.year || 0
        const tid = Number(cand.tmdbId || cResolved?.tmdbId || 0) || 0
        if (!sharedPoster && p) {
          sharedPoster = p
          sharedDisplayTitle = String(cResolved?.displayTitle || cand.displayTitle || "")
        }
        if (!sharedDisplayTitle && cResolved?.displayTitle) {
          sharedDisplayTitle = String(cResolved.displayTitle)
        }
        if (!sharedYear && y) {
          sharedYear = y
        }
        if (!sharedTmdbId && tid) {
          sharedTmdbId = tid
        }
        if (sharedPoster && sharedYear && sharedDisplayTitle && sharedTmdbId) break
      }

      for (const [driveKey, driveBucket] of group.byDrive.entries()) {
        const sorted = [...driveBucket].sort(
          (a, b) => rankSourceCandidate(b) - rankSourceCandidate(a)
        )
        const primary = sorted[0]
        const primaryKey = shareKeyOf(primary)
        const primaryResolved = resolvedPosters[primaryKey]
        const fallbacks = sorted.slice(1, 6)

        let cardPoster = primary.poster || primaryResolved?.poster || ""
        let cardPosterTitle = cardPoster
          ? String(primaryResolved?.displayTitle || primary.displayTitle || "")
          : ""
        let cardYear = primary.year || primaryResolved?.year || 0
        let cardTmdbId = Number(primary.tmdbId || primaryResolved?.tmdbId || 0) || 0
        if (!cardPoster) {
          for (const cand of sorted) {
            const cResolved = resolvedPosters[shareKeyOf(cand)]
            const p = cand.poster || cResolved?.poster || ""
            if (p) {
              cardPoster = p
              cardPosterTitle = String(cResolved?.displayTitle || cand.displayTitle || "")
              break
            }
          }
        }
        if (!cardYear) {
          for (const cand of sorted) {
            const y = cand.year || resolvedPosters[shareKeyOf(cand)]?.year || 0
            if (y) {
              cardYear = y
              break
            }
          }
        }
        if (!cardTmdbId) {
          for (const cand of sorted) {
            const tid = Number(cand.tmdbId || resolvedPosters[shareKeyOf(cand)]?.tmdbId || 0) || 0
            if (tid) {
              cardTmdbId = tid
              break
            }
          }
        }

        const finalPoster = cardPoster || sharedPoster || primary.poster
        const finalYear = cardYear || sharedYear || primary.year
        const finalTmdbId = cardTmdbId || sharedTmdbId
        const finalDisplayTitle =
          primaryResolved?.displayTitle ||
          cardPosterTitle ||
          sharedDisplayTitle ||
          primary.displayTitle ||
          primary.title

        const alreadyReady = hasReadyMediaId(primary, cardStates[primaryKey])
        const matchedImport = alreadyReady
          ? null
          : findImportedDriveMatch(driveKey, sorted, finalDisplayTitle, finalYear, finalTmdbId)

        aggregated.push({
          ...primary,
          __titleKey: group.tKey,
          key: `drive:${driveKey}`,
          displayTitle: finalDisplayTitle,
          poster: finalPoster || matchedImport?.poster || "",
          year: finalYear,
          ...(finalTmdbId ? { tmdbId: finalTmdbId } : {}),
          ...(matchedImport
            ? {
                transferred: {
                  id: matchedImport.id || "",
                  title: matchedImport.titles?.[0] || finalDisplayTitle,
                  mediaId: matchedImport.mediaId,
                },
                mediaId: matchedImport.mediaId,
                mediaItemType: matchedImport.mediaItemType || primary.mediaItemType || "",
              }
            : {}),
          sourceCount: sorted.length,
          fallbacks,
        })
      }
    }

    return pickOneRepresentativePerDrive(aggregated, activeKw, consensusTitleKey, hasKeywordMatchedGroup)
  }

  const CloudPosterItem = defineComponent({
    name: "CloudPosterItem",
    props: {
      item: { type: Object, required: true },
      mode: { type: String, default: "full" },
      isMobile: { type: Boolean, default: false },
    },
    setup(props) {
      return () => {
        const item = props.item
        const key = shareKeyOf(item)
        const state = cardStates[key]
        const resolved = resolvedPosters[key]
        const isLoading = state?.status === "loading"
        const isDone = hasReadyMediaId(item, state)

        const title = String(resolved?.displayTitle || item.displayTitle || item.title || t("未命名资源"))
        const year = resolved?.year || item.year
        const sourceCount = Number(item.sourceCount || 1)
        const subtitleParts = []
        if (year) subtitleParts.push(String(year))
        if (isDone) subtitleParts.push(t("已就绪"))
        if (sourceCount > 1) subtitleParts.push(t("{{count}}源", { count: sourceCount }))
        else if (!isDone && item.size) subtitleParts.push(String(item.size))
        const rawQualityMeta =
          item.quality ||
          (Array.isArray(item.tags) && item.tags.length > 0 ? String(item.tags[0]) : "")
        const qualityMeta = rawQualityMeta
          ? localizeTag(rawQualityMeta, t)
          : item.isDirectLink
            ? t("分享链接")
            : ""

        return h(UI.PosterCard, {
          title,
          subtitle: subtitleParts.join(" · "),
          poster: toProxiedPosterUrl(resolved?.poster || item.poster || ""),
          badge: driveShortLabel(item.driveType),
          meta: qualityMeta,
          loading: isLoading,
          loadingText: state?.text || t("准备中…"),
          onClick: () => startItemImport(item),
        })
      }
    },
  })

  const CloudListRow = defineComponent({
    name: "CloudListRow",
    props: {
      item: { type: Object, required: true },
      isMobile: { type: Boolean, default: false },
    },
    setup(props) {
      return () => {
        const item = props.item
        const key = shareKeyOf(item)
        const state = cardStates[key]
        const resolved = resolvedPosters[key]
        const isLoading = state?.status === "loading"
        const isDone = hasReadyMediaId(item, state)

        const title = String(item.title || resolved?.displayTitle || item.displayTitle || t("未命名资源"))
        const tags = Array.isArray(item.tags) ? item.tags.filter(Boolean).slice(0, 4) : []
        const dateText = formatShortDate(item.updatedAt || item.datetime || item.date)
        const metaParts = []
        if (item.size) metaParts.push(String(item.size))
        if (dateText) metaParts.push(dateText)
        if (item.sourceChannel) metaParts.push(String(item.sourceChannel))

        const progressPercent = isLoading ? Math.max(5, Math.min(99, Number(state?.progress || 15))) : 0
        const actionLabel = isDone ? t("播放") : t("转存")

        return h(
          "div",
          {
            class: [
              "cloud-list-row",
              isLoading ? "is-loading" : "",
              isDone ? "is-done" : "",
            ],
            onClick: () => startItemImport(item),
          },
          [
            h("div", { class: "cloud-list-main" }, [
              h("div", { class: "cloud-list-title-row" }, [
                h("span", { class: `cloud-drive-badge cloud-drive-${item.driveType || "other"}` }, driveShortLabel(item.driveType)),
                h("span", { class: "cloud-list-title", title }, title),
              ]),
              h("div", { class: "cloud-list-sub" }, [
                ...tags.map((tag) =>
                  h(
                    UI.Tag,
                    {
                      type: /4K|2160P|HDR|杜比|REMUX/i.test(String(tag)) ? "info" : "default",
                    },
                    () => localizeTag(tag, t)
                  )
                ),
                metaParts.length > 0
                  ? h("span", { class: "cloud-list-meta" }, metaParts.join(" · "))
                  : null,
              ]),
            ]),
            h("div", { class: "cloud-list-action", onClick: (e) => e.stopPropagation() }, [
              isLoading
                ? h("span", { class: "cloud-progress-pill" }, [
                    h("span", { class: "cloud-progress-spinner", "aria-hidden": "true" }),
                    h("span", state?.text || t("准备中 {{percent}}%", { percent: progressPercent })),
                  ])
                : h(
                    UI.Button,
                    {
                      size: "small",
                      variant: isDone ? "primary" : "default",
                      onClick: () => startItemImport(item),
                    },
                    () => actionLabel
                  ),
            ]),
            isLoading
              ? h("div", { class: "cloud-list-progress-track", "aria-hidden": "true" }, [
                  h("div", {
                    class: "cloud-list-progress-bar",
                    style: { width: `${progressPercent}%` },
                  }),
                ])
              : null,
          ]
        )
      }
    },
  })

  return {
    searchSections: [
      {
        id: "cloud-search",
        label: t("云盘片源"),
        layout: "list",
        previewLayout: "poster-grid",
        previewItemComponent: CloudPosterItem,
        previewTransform: groupPreviewItems,
        order: 20,
        showInAll: true,
        pageSize: 24,
        filters: [
          {
            key: "driveType",
            label: "",
            options: [
              { value: "all", label: t("全部") },
              { value: "quark", label: t("夸克") },
              { value: "115", label: t("115") },
              { value: "guangya", label: t("光鸭") },
            ],
          },
        ],
        sorts: [
          { value: "default", label: t("综合推荐") },
          { value: "latest", label: t("最新发布") },
        ],
        toolbarActions: [accountToolbarAction()],
        itemKey: (item) => shareKeyOf(item),
        itemComponent: CloudListRow,
        emptyText: t("未搜到相关网盘片源，也可直接粘贴夸克/115/光鸭分享链接入库"),
        emptyAction: {
          label: t("管理网盘账号"),
          onClick: () => openAccountDialog(),
        },
        async search(query) {
          const keyword = String(query.keyword || "").trim()
          const driveType = String(query.filters?.driveType || "all")
          const sort = String(query.sort || "default")
          const cursorKey = `${keyword}|${driveType}|${sort}`
          if (query.page <= 1) {
            searchCursorByKey.delete(cursorKey)
            if (driveType === "all" || !lastPreviewKeyword.value) {
              lastPreviewKeyword.value = keyword
            }
          }

          let res
          try {
            res = await ctx.plugin.invoke("search", {
              keyword,
              driveType,
              sort,
              page: query.page,
              cursor: query.page > 1 ? searchCursorByKey.get(cursorKey) || null : null,
            })
          } catch (err) {
            const rawMsg = String(err?.message || "")
            if (rawMsg) {
              throw new Error(localizeBackendMessage(rawMsg, t))
            }
            throw err
          }

          syncAccounts(res?.accounts)
          invalidatedDrives.quark = false
          invalidatedDrives["115"] = false
          invalidatedDrives.guangya = false
          syncActiveJobs(res?.activeJobs)
          if (query.page <= 1) {
            syncImportedMedia(Array.isArray(res?.importedMedia) ? res.importedMedia : [])
          } else if (Array.isArray(res?.importedMedia)) {
            syncImportedMedia(res.importedMedia)
          }

          if (res?.nextCursor) {
            searchCursorByKey.set(cursorKey, res.nextCursor)
          } else {
            searchCursorByKey.delete(cursorKey)
          }

          const counts = res?.driveCounts || {}
          const totalCount =
            typeof counts.all === "number"
              ? counts.all
              : typeof res?.total === "number"
                ? res.total
                : Array.isArray(res?.items)
                  ? res.items.length
                  : 0

          const resultItems = Array.isArray(res?.items) ? res.items : []
          reconcileCardStates(resultItems)
          const effectiveKeyword = String(res?.resolvedKeyword || keyword || "").trim()
          if (query.page <= 1) {
            if (driveType === "all" || !lastPreviewKeyword.value) {
              lastPreviewKeyword.value = effectiveKeyword
            }
            if (driveType === "all") {
              queuePosterEnrichment(resultItems, effectiveKeyword)
            }
          }

          if (query.page > 1) {
            return {
              items: resultItems,
              hasMore: Boolean(res?.hasMore),
            }
          }

          return {
            items: resultItems,
            total: typeof counts.all === "number" ? counts.all : res?.total,
            hasMore: false,
            filterOptions: {
              driveType: [
                { value: "all", label: t("全部"), count: totalCount },
                { value: "quark", label: t("夸克"), count: Number(counts.quark || 0) },
                { value: "115", label: t("115"), count: Number(counts["115"] || 0) },
                { value: "guangya", label: t("光鸭"), count: Number(counts.guangya || 0) },
              ],
            },
            toolbarActions: [accountToolbarAction()],
            notice: res?.resolvedKeyword
              ? t("已按片名「{{keyword}}」检索", { keyword: res.resolvedKeyword })
              : undefined,
          }
        },
      },
    ],

    dispose() {
      disposed = true
      for (const key of [...activePollers.keys()]) {
        stopPoller(key)
      }
      for (const provider of [...activeSyncPollers.keys()]) {
        stopSyncPoller(provider)
      }
      syncStates.quark = null
      syncStates["115"] = null
      syncStates.guangya = null
      lastPreviewKeyword.value = ""
      importedRawEntries = []
      importedIndexByDrive.clear()
      searchCursorByKey.clear()
      posterRequestedKeys.clear()
      for (const key of Object.keys(resolvedPosters)) {
        delete resolvedPosters[key]
      }
      activeAccountDialog?.close?.()
      activeAccountDialog = null
      accountDialogOpen = false
    },
  }
}
