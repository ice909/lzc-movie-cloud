import {
  INVALID_CREDENTIAL_MESSAGE,
  PROVIDERS,
  PROVIDER_LABELS,
  allocateMovieVariantLabels,
  buildStrmTarget,
  canonicalShareKey,
  classifyTransferVideos,
  cleanMediaTitle,
  deobfuscateCjkText,
  extractMovieIdentityForVideo,
  extractSeasonEpisodeClassified,
  extractSeasonFromText,
  fileExt,
  fileStem,
  filterVideoFiles,
  formatCredentialImportError,
  isBonusOrAdFile,
  isObfuscatedCjkTitle,
  isObfuscatedVariantOf,
  isSupportedProvider,
  isVideoFilename,
  naturalCompare,
  normalizeSettings,
  normalizeTitleSymbols,
  parseShareLink,
  parseStrmSignedParams,
  providerLabel,
  resolveAccountIdentity,
  sanitizeManualCredential,
  sanitizeRelDir,
  stripSeasonSuffix,
  toAccountStatus,
} from "./core.mjs"
import {
  getGuangyaDownloadUrl,
  listGuangyaDir,
  listGuangyaFolders,
  listGuangyaVideosRecursive,
  pollGuangyaQRLogin,
  startGuangyaQRLogin,
  transferGuangyaShare,
  verifyGuangyaToken,
} from "./providers/guangya.mjs"
import {
  classifyPan115NonVideoError,
  getPan115DownloadUrl,
  listPan115FilesRecursive,
  listPan115Folders,
  pan115ListDir,
  pollPan115QRLogin,
  startPan115QRLogin,
  transferPan115Share,
  verifyPan115Cookie,
} from "./providers/pan115.mjs"
import {
  deleteQuarkFiles,
  getQuarkDownloadUrl,
  listQuarkDirEntries,
  listQuarkFolders,
  listQuarkVideosRecursive,
  pollQuarkQRLogin,
  setQuarkCookieUpdater,
  startQuarkQRLogin,
  transferQuarkShare,
  verifyQuarkCookie,
} from "./providers/quark.mjs"
import { normalizeMatchText, searchCloudResources, sortCloudSearchResults, splitTrailingSequelNum } from "./search.mjs"

const KV_LEGACY_ACCOUNTS = "accounts:v2"
const KV_ACCOUNT_PREFIX = "account:v2:"
const KV_LEGACY_TRANSFERRED = "transferred:v2"
const KV_TRANSFERRED_INDEX = "transferred:index:v2"
const KV_TRANSFERRED_ITEM_PREFIX = "transferred:item:"
const KV_FID_REMAP_PREFIX = "fidremap:"
const KV_QR_PREFIX = "qr:"
const KV_DEADLINK_PREFIX = "deadlink:"
const DEADLINK_TTL_SEC = 86400

const PROVIDER_DIR_NAMES = new Set(Object.values(PROVIDER_LABELS))

function isSameProviderAccount(provider, accA, accB) {
  if (!accA || !accB || typeof accA !== "object" || typeof accB !== "object") return false
  const uidA = String(accA.userId || accA.uid || "").trim()
  const uidB = String(accB.userId || accB.uid || "").trim()
  if (uidA && uidB) return uidA === uidB
  const nickA = String(accA.nickname || "").trim()
  const nickB = String(accB.nickname || "").trim()
  if (uidA || uidB) {
    // Same account upgrading from legacy nickname-only record to explicit userId
    if (nickA && nickB && nickA === nickB) return true
    return false
  }
  if (nickA && nickB) return nickA === nickB
  const idA = resolveAccountIdentity(provider, accA)
  const idB = resolveAccountIdentity(provider, accB)
  return Boolean(idA && idB && idA === idB)
}

function isRecordOwnedByAccount(record, provider, account) {
  if (!record || !account) return false
  if (String(record.provider || "") !== String(provider || "")) return false
  const recAccId = String(record.accountId || "").trim()
  const curAccId = resolveAccountIdentity(provider, account)
  if (!recAccId) return true
  if (curAccId && recAccId === curAccId) return true
  // Support smooth upgrade when record was stored with nick:<nickname> and account later gained userId
  const nick = String(account.nickname || "").trim()
  if (nick && recAccId === `${provider}:nick:${nick}`) return true
  const uid = String(account.userId || account.uid || "").trim()
  if (uid && recAccId === `${provider}:${uid}`) return true
  return false
}

function readUserKv(key, fallback = null) {
  const res = host.kv.get(key, { scope: "user" })
  return res?.found ? res.value : fallback
}

function writeUserKv(key, value, ttlSec) {
  host.kv.set(key, value, ttlSec ? { scope: "user", ttlSec } : { scope: "user" })
}

function deleteUserKv(key) {
  host.kv.delete(key, { scope: "user" })
}

function accountKvKey(provider) {
  return `${KV_ACCOUNT_PREFIX}${provider}`
}

function getProviderAccount(provider) {
  if (!isSupportedProvider(provider)) return null
  const direct = readUserKv(accountKvKey(provider), null)
  if (direct && typeof direct === "object") return direct

  const legacyMap = readUserKv(KV_LEGACY_ACCOUNTS, null)
  if (legacyMap && typeof legacyMap === "object" && legacyMap[provider]) {
    const migrated = legacyMap[provider]
    writeUserKv(accountKvKey(provider), migrated)
    return migrated
  }
  return null
}

function mergeProviderAccountPreservedFields(provider, prev, accountData) {
  const next = { ...accountData }
  if (!prev || typeof prev !== "object") return next
  const sameAccount = isSameProviderAccount(provider, prev, next)
  if (!sameAccount) return next

  if (!next.userId && prev.userId) {
    next.userId = prev.userId
  }
  if (provider === "115") {
    if (!next.transferRootCid && prev.transferRootCid) {
      next.transferRootCid = prev.transferRootCid
      next.transferRootName = prev.transferRootName || ""
    }
  } else if (provider === "quark") {
    if (!next.transferRootFid && prev.transferRootFid) {
      next.transferRootFid = prev.transferRootFid
      next.transferRootName = prev.transferRootName || ""
    }
  } else if (provider === "guangya") {
    if (!next.transferRootId && prev.transferRootId) {
      next.transferRootId = prev.transferRootId
      next.transferRootName = prev.transferRootName || ""
    }
    if (!next.refreshToken && prev.refreshToken) {
      next.refreshToken = prev.refreshToken
    }
  }
  return next
}

function saveAccount(provider, accountData) {
  const prev = getProviderAccount(provider)
  const next = mergeProviderAccountPreservedFields(provider, prev, accountData)
  writeUserKv(accountKvKey(provider), next)

  const legacyMap = readUserKv(KV_LEGACY_ACCOUNTS, null)
  if (legacyMap && typeof legacyMap === "object" && provider in legacyMap) {
    delete legacyMap[provider]
    if (Object.keys(legacyMap).length === 0) deleteUserKv(KV_LEGACY_ACCOUNTS)
    else writeUserKv(KV_LEGACY_ACCOUNTS, legacyMap)
  }
  return toAccountStatus(provider, next)
}

function patchAccount(provider, patch) {
  const latest = getProviderAccount(provider)
  if (!latest) return null
  return saveAccount(provider, { ...latest, ...patch })
}

setQuarkCookieUpdater((nextCookie) => {
  patchAccount("quark", { cookie: nextCookie })
})

function removeProviderAccount(provider) {
  deleteUserKv(accountKvKey(provider))
  const legacyMap = readUserKv(KV_LEGACY_ACCOUNTS, null)
  if (legacyMap && typeof legacyMap === "object" && provider in legacyMap) {
    delete legacyMap[provider]
    if (Object.keys(legacyMap).length === 0) deleteUserKv(KV_LEGACY_ACCOUNTS)
    else writeUserKv(KV_LEGACY_ACCOUNTS, legacyMap)
  }
}

function getAccountStatuses() {
  return PROVIDERS.map((p) => toAccountStatus(p, getProviderAccount(p)))
}

function deadLinkKey(provider, shareId) {
  const key = canonicalShareKey(provider, shareId)
  return key ? `${KV_DEADLINK_PREFIX}${key}` : ""
}

function isShareDeadLink(provider, shareId) {
  const key = deadLinkKey(provider, shareId)
  if (!key) return false
  try {
    return Boolean(host.kv.get(key, { scope: "global" })?.found)
  } catch {
    return false
  }
}

function markShareDeadLink(provider, shareId, reason = "") {
  const key = deadLinkKey(provider, shareId)
  if (!key) return
  try {
    host.kv.set(key, { reason: String(reason || "dead"), at: Date.now() }, { scope: "global", ttlSec: DEADLINK_TTL_SEC })
  } catch {
    // ignore
  }
}

const RE_RETRYABLE_SHARE_ERROR =
  /密码|提取码|访问码|接收码|口令|登[录陆]|凭证|账号|权限|cookie|token|password|passcode|access\s*code|receive_code|原盘|ISO|压缩包|限流|频繁|网络|超时|临时|暂时|稍后|繁忙|维护|服务端|服务器|网关|timeout|timed\s*out|rate\s*limit|too\s*many\s*requests|temporar|service\s*unavailable|\b(?:401|403|408|429|5\d\d|5xx)\b/i
const RE_DEAD_SHARE_ERROR =
  /已失效|不存在|已取消|已删除|已撤销|违规|无法访问|分享链接无效|分享内没有(?:可转存|可接收|文件)|没有可转存的视频|可能已被清理为空目录|没有可生成\s*STRM|未找到可播放的视频|expired|not\s*found|removed|revoked|cancelled/i

function shouldMarkDeadLinkOnError(errMessage) {
  const msg = String(errMessage || "").trim()
  if (!msg || RE_RETRYABLE_SHARE_ERROR.test(msg)) return false
  return RE_DEAD_SHARE_ERROR.test(msg)
}

function transferredItemKey(id) {
  return `${KV_TRANSFERRED_ITEM_PREFIX}${id}`
}

function migrateLegacyTransferredOnce() {
  const legacy = readUserKv(KV_LEGACY_TRANSFERRED, null)
  if (!Array.isArray(legacy) || legacy.length === 0) {
    if (legacy !== null) deleteUserKv(KV_LEGACY_TRANSFERRED)
    return
  }
  const ids = []
  for (const item of legacy) {
    if (!item?.id) continue
    writeUserKv(transferredItemKey(item.id), item)
    ids.push(String(item.id))
  }
  if (typeof host.kv.list !== "function") {
    const prevIdx = readUserKv(KV_TRANSFERRED_INDEX, [])
    writeUserKv(KV_TRANSFERRED_INDEX, [...new Set([...ids, ...(Array.isArray(prevIdx) ? prevIdx : [])])])
  }
  deleteUserKv(KV_LEGACY_TRANSFERRED)
}

function saveTransferredRecord(record) {
  if (!record?.id) return
  migrateLegacyTransferredOnce()
  writeUserKv(transferredItemKey(record.id), record)
  if (typeof host.kv.list !== "function") {
    const idx = readUserKv(KV_TRANSFERRED_INDEX, [])
    const nextIdx = [String(record.id), ...(Array.isArray(idx) ? idx : []).filter((x) => x !== String(record.id))]
    writeUserKv(KV_TRANSFERRED_INDEX, nextIdx.slice(0, 500))
  }
}

function removeTransferredRecordKv(id) {
  deleteUserKv(transferredItemKey(id))
  if (typeof host.kv.list !== "function") {
    const idx = readUserKv(KV_TRANSFERRED_INDEX, [])
    if (Array.isArray(idx)) writeUserKv(KV_TRANSFERRED_INDEX, idx.filter((x) => x !== String(id)))
  }
}

function listRawTransferredRecords() {
  migrateLegacyTransferredOnce()
  if (typeof host.kv.list === "function") {
    const items = []
    let cursor = ""
    for (let page = 0; page < 10; page++) {
      const res = host.kv.list({
        scope: "user",
        prefix: KV_TRANSFERRED_ITEM_PREFIX,
        limit: 100,
        ...(cursor ? { cursor } : {}),
      })
      for (const entry of res?.items || []) {
        if (entry?.value && typeof entry.value === "object") items.push(entry.value)
      }
      if (!res?.nextCursor) break
      cursor = res.nextCursor
    }
    items.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
    return items
  }
  const idx = readUserKv(KV_TRANSFERRED_INDEX, [])
  if (!Array.isArray(idx)) return []
  const out = []
  for (const id of idx) {
    const rec = readUserKv(transferredItemKey(id), null)
    if (rec && typeof rec === "object") out.push(rec)
  }
  out.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
  return out
}

function normalizeRelPath(p) {
  return String(p || "").replace(/^\/+/, "").replace(/\/+/g, "/").trim()
}

function extractTopFolderUnderBase(strmPath, baseDir) {
  const safeBase = normalizeRelPath(sanitizeRelDir(baseDir) || "云盘影视")
  const norm = normalizeRelPath(strmPath)
  if (!norm) return safeBase
  if (norm.startsWith(`${safeBase}/`)) {
    const rest = norm.slice(safeBase.length + 1)
    const parts = rest.split("/").filter(Boolean)
    if (parts.length >= 3 && PROVIDER_DIR_NAMES.has(parts[0])) {
      return `${safeBase}/${parts[0]}/${parts[1]}`
    }
    if (parts.length >= 2) {
      return `${safeBase}/${parts[0]}`
    }
    return safeBase
  }
  const parts = norm.split("/").filter(Boolean)
  return parts.length >= 2 ? parts.slice(0, -1).join("/") : norm
}

function detectProviderFromRelPath(relPath, baseDir) {
  const safeBase = normalizeRelPath(sanitizeRelDir(baseDir) || "云盘影视")
  const norm = normalizeRelPath(relPath)
  if (!norm.startsWith(`${safeBase}/`)) return ""
  const firstSeg = norm.slice(safeBase.length + 1).split("/")[0] || ""
  for (const [prov, label] of Object.entries(PROVIDER_LABELS)) {
    if (label === firstSeg) return prov
  }
  return ""
}

function scanDiskStrmInventory(baseDir) {
  if (typeof host.userHome?.list !== "function") return null
  const safeBase = sanitizeRelDir(baseDir) || "云盘影视"
  let topEntries
  try {
    topEntries = host.userHome.list(safeBase)
  } catch {
    return { strmFiles: new Map(), folderGroups: new Map() }
  }
  if (!Array.isArray(topEntries)) return { strmFiles: new Map(), folderGroups: new Map() }

  const strmFiles = new Map()
  const folderGroups = new Map()
  const MAX_SCAN_DEPTH = 5
  const queue = [{ dir: safeBase, entries: topEntries, depth: 0 }]

  while (queue.length > 0) {
    const current = queue.shift()
    for (const entry of current.entries || []) {
      const name = String(entry?.name || "").trim()
      if (!name || name.startsWith(".")) continue
      const entryPath = normalizeRelPath(entry?.path || `${current.dir}/${name}`)
      if (!entry.isDir) {
        if (name.toLowerCase().endsWith(".strm")) {
          const folderPath = extractTopFolderUnderBase(entryPath, safeBase)
          const info = {
            path: entryPath,
            name,
            folderPath,
            modifiedAt: Number(entry.modifiedAt || 0),
          }
          strmFiles.set(entryPath, info)
          if (!folderGroups.has(folderPath)) folderGroups.set(folderPath, [])
          folderGroups.get(folderPath).push(info)
        }
      } else if (current.depth < MAX_SCAN_DEPTH) {
        let children = []
        try {
          children = host.userHome.list(entryPath) || []
        } catch {
          children = []
        }
        if (Array.isArray(children) && children.length > 0) {
          queue.push({ dir: entryPath, entries: children, depth: current.depth + 1 })
        }
      }
    }
  }
  return { strmFiles, folderGroups }
}

function parseFolderDisplayMeta(folderName) {
  const raw = String(folderName || "").trim()
  const tmdbMatch = raw.match(/\{tmdb-(\d+)\}/i)
  const tmdbId = tmdbMatch ? Number(tmdbMatch[1]) : 0
  const withoutTmdb = raw.replace(/\s*\{tmdb-\d+\}\s*/gi, "").trim()
  const yearMatch = withoutTmdb.match(/\((\d{4})\)\s*$/)
  const year = yearMatch ? Number(yearMatch[1]) : 0
  const title = withoutTmdb.replace(/\s*\(\d{4}\)\s*$/, "").trim() || raw
  return { title, year, tmdbId }
}

function extractSeasonsFromFiles(files) {
  const seasons = new Set()
  for (const f of files || []) {
    const p = String(f?.strmPath || "")
    const m1 = /\/Season\s+0*(\d+)\//i.exec(p)
    if (m1) {
      const n = Number(m1[1])
      if (n > 0) seasons.add(n)
    }
    const m2 = /\bS0*(\d{1,2})E\d{1,3}\b/i.exec(p)
    if (m2) {
      const n = Number(m2[1])
      if (n > 0) seasons.add(n)
    }
  }
  return [...seasons].sort((a, b) => a - b)
}

function computeRecordSubfolders(files, baseDir) {
  const safeBase = normalizeRelPath(sanitizeRelDir(baseDir) || "云盘影视")
  const groups = new Map()
  for (const f of files || []) {
    if (!f?.strmPath) continue
    const folderPath = extractTopFolderUnderBase(f.strmPath, safeBase)
    if (!groups.has(folderPath)) groups.set(folderPath, [])
    groups.get(folderPath).push(f)
  }
  const out = []
  for (const [folderPath, list] of groups.entries()) {
    const leafName = folderPath === safeBase ? safeBase : folderPath.split("/").pop() || folderPath
    const meta = parseFolderDisplayMeta(leafName)
    const seasons = extractSeasonsFromFiles(list)
    const isTv = seasons.length > 0 || list.some(
      (f) => /\/Season\s+\d+\//i.test(String(f.strmPath || "")) || /\bS\d{2}E\d{2}\b/i.test(String(f.strmPath || ""))
    )
    out.push({
      folderPath,
      folderName: leafName,
      title: meta.title,
      year: meta.year,
      tmdbId: meta.tmdbId,
      mediaType: isTv ? "tv" : "movie",
      seasons,
      sampleStrmPath: normalizeRelPath(list[0]?.strmPath || ""),
      fileCount: list.length,
    })
  }
  return out
}

function attachItemSubfolders(items, baseDir) {
  return (items || []).map((item) => ({
    ...item,
    subfolders: computeRecordSubfolders(item?.files, baseDir),
  }))
}

const HYDRATE_PATH_BATCH_SIZE = 95
const MAX_HYDRATE_SAMPLE_PATHS = 475

function hydrateItemsWithHostMedia(items, baseDir = "云盘影视") {
  const withSubfolders = attachItemSubfolders(items, baseDir)
  if (!Array.isArray(withSubfolders) || withSubfolders.length === 0 || typeof host.ext?.media?.list !== "function") {
    return withSubfolders
  }
  const queryPathSet = new Set()
  const queryPaths = []
  const addSamplePath = (rawPath) => {
    const norm = normalizeRelPath(rawPath)
    if (!norm || queryPathSet.has(norm) || queryPaths.length >= MAX_HYDRATE_SAMPLE_PATHS) return
    queryPathSet.add(norm)
    queryPaths.push(norm)
  }
  for (const item of withSubfolders) {
    if (item?.files?.[0]?.strmPath) addSamplePath(item.files[0].strmPath)
    for (const sub of item?.subfolders || []) {
      if (sub?.sampleStrmPath) addSamplePath(sub.sampleStrmPath)
    }
  }
  if (queryPaths.length === 0) return withSubfolders
  const hitByPath = new Map()
  for (let offset = 0; offset < queryPaths.length; offset += HYDRATE_PATH_BATCH_SIZE) {
    const batchPaths = queryPaths.slice(offset, offset + HYDRATE_PATH_BATCH_SIZE)
    let mediaPage
    try {
      mediaPage = host.ext.media.list({ paths: batchPaths, limit: 100 })
    } catch {
      if (offset === 0) return withSubfolders
      break
    }
    for (const m of mediaPage?.items || []) {
      if (!m?.id) continue
      const mPath = normalizeRelPath(m.path || "")
      if (!mPath || hitByPath.has(mPath)) continue
      const isEpisode = String(m.itemType || "") === "Episode"
      const targetMediaId = isEpisode && Number(m.seriesId) > 0 ? Number(m.seriesId) : Number(m.id)
      const targetType = isEpisode && Number(m.seriesId) > 0 ? "Series" : String(m.itemType || "Movie")
      const hostTmdbId =
        Number(isEpisode ? m.topTmdbId || m.parentTmdbId || m.tmdbId || 0 : m.tmdbId || m.topTmdbId || m.parentTmdbId || 0) || 0
      const hostTitle = isEpisode ? String(m.seriesTitle || "") : String(m.title || "")
      const hostOriginalTitle = isEpisode ? "" : String(m.originalTitle || "")
      const hostYear = Number(m.productionYear || 0) || 0
      const hit = {
        mediaId: targetMediaId,
        episodeMediaId: isEpisode ? Number(m.id) : 0,
        mediaItemType: targetType,
        hostTmdbId,
        hostTitle,
        hostOriginalTitle,
        hostYear,
        poster: String(m.poster || ""),
      }
      hitByPath.set(mPath, hit)
      hitByPath.set(`/${mPath}`, hit)
    }
  }
  return withSubfolders.map((item) => {
    const subfolders = (item.subfolders || []).map((sub) => {
      const sh = sub.sampleStrmPath ? hitByPath.get(sub.sampleStrmPath) : null
      return sh
        ? {
            ...sub,
            mediaId: sh.mediaId,
            episodeMediaId: sh.episodeMediaId,
            mediaItemType: sh.mediaItemType,
            hostTmdbId: sh.hostTmdbId,
            hostTitle: sh.hostTitle,
            hostOriginalTitle: sh.hostOriginalTitle,
            hostYear: sh.hostYear,
            poster: sh.poster || "",
          }
        : sub
    })
    const firstPath = normalizeRelPath(item?.files?.[0]?.strmPath || "")
    const hit = (firstPath && hitByPath.get(firstPath)) || subfolders.find((s) => Number(s.mediaId || 0) > 0) || null
    return hit
      ? {
          ...item,
          subfolders,
          mediaId: hit.mediaId,
          episodeMediaId: hit.episodeMediaId || 0,
          mediaItemType: hit.mediaItemType,
          hostTmdbId: hit.hostTmdbId || 0,
          hostTitle: hit.hostTitle || "",
          hostOriginalTitle: hit.hostOriginalTitle || "",
          hostYear: hit.hostYear || 0,
          poster: hit.poster || item.poster || "",
        }
      : { ...item, subfolders }
  })
}

function buildImportedDriveMediaCatalog(reconciledList) {
  const byKey = new Map()
  const addEntry = (provider, recId, entry) => {
    const mediaId = Number(entry?.mediaId || 0)
    if (!isSupportedProvider(provider) || mediaId <= 0) return
    const key = `${provider}:${mediaId}`
    let existing = byKey.get(key)
    if (!existing) {
      existing = {
        id: String(recId || ""),
        provider,
        mediaId,
        mediaItemType: String(entry.mediaItemType || ""),
        mediaType: String(entry.mediaType || (entry.mediaItemType === "Series" ? "tv" : "movie")),
        tmdbId: Number(entry.hostTmdbId || entry.tmdbId || 0) || 0,
        year: Number(entry.hostYear || entry.year || 0) || 0,
        titles: [],
        seasons: [],
        poster: String(entry.poster || ""),
      }
      byKey.set(key, existing)
    }
    if (!existing.tmdbId && (entry.hostTmdbId || entry.tmdbId)) {
      existing.tmdbId = Number(entry.hostTmdbId || entry.tmdbId) || 0
    }
    if (!existing.year && (entry.hostYear || entry.year)) {
      existing.year = Number(entry.hostYear || entry.year) || 0
    }
    if (!existing.poster && entry.poster) {
      existing.poster = String(entry.poster)
    }
    for (const rawTitle of [entry.hostTitle, entry.title, entry.hostOriginalTitle]) {
      const t = String(rawTitle || "").trim()
      if (t && !existing.titles.includes(t)) existing.titles.push(t)
    }
    for (const s of entry.seasons || []) {
      const n = Number(s)
      if (n > 0 && !existing.seasons.includes(n)) existing.seasons.push(n)
    }
  }

  for (const rec of reconciledList || []) {
    const provider = String(rec?.provider || "").trim()
    if (!isSupportedProvider(provider)) continue
    const subs = Array.isArray(rec.subfolders) ? rec.subfolders : []
    if (subs.length > 0) {
      for (const sub of subs) {
        const effectiveSub = subs.length === 1 && !sub.mediaId && rec.mediaId
          ? { ...sub, mediaId: rec.mediaId, mediaItemType: rec.mediaItemType, hostTmdbId: rec.hostTmdbId, hostTitle: rec.hostTitle, hostOriginalTitle: rec.hostOriginalTitle, hostYear: rec.hostYear, poster: rec.poster }
          : sub
        addEntry(provider, rec.id, effectiveSub)
        if (subs.length === 1 && rec.title) {
          addEntry(provider, rec.id, { ...effectiveSub, title: rec.title })
        }
      }
    } else if (Number(rec.mediaId || 0) > 0) {
      addEntry(provider, rec.id, { ...rec, seasons: extractSeasonsFromFiles(rec.files) })
    }
  }
  return [...byKey.values()]
}

function isRecordVisibleForCurrentAccounts(rec, activeAccountsByProvider) {
  if (!rec || typeof rec !== "object") return false
  if (rec.hiddenByAccountSwitch) return false
  const prov = String(rec.provider || "").trim()
  if (!prov || !isSupportedProvider(prov)) return true
  const recAccId = String(rec.accountId || "").trim()
  const curAcc = activeAccountsByProvider.get(prov) || null
  if (!recAccId) {
    // Legacy records without accountId remain visible unless the provider was explicitly logged out
    // after account visibility tracking ran (which sets hiddenByAccountSwitch = true).
    return true
  }
  if (!curAcc) return false
  return isRecordOwnedByAccount(rec, prov, curAcc)
}

function getReconciledTransferredList(settings) {
  const rawRecords = listRawTransferredRecords()
  const activeAccountsByProvider = new Map(
    PROVIDERS.map((p) => [p, getProviderAccount(p)])
  )
  const inventory = scanDiskStrmInventory(settings.strmBaseDir)

  if (!inventory) {
    if (typeof host.userHome?.stat === "function") {
      const kept = []
      for (const rec of rawRecords) {
        if (!isRecordVisibleForCurrentAccounts(rec, activeAccountsByProvider)) {
          continue
        }
        const liveFiles = (rec.files || []).filter((f) => {
          try {
            return Boolean(host.userHome.stat(f.strmPath))
          } catch {
            return false
          }
        })
        if (liveFiles.length === 0) {
          removeTransferredRecordKv(rec.id)
          continue
        }
        if (liveFiles.length !== (rec.files || []).length) {
          const updated = { ...rec, files: liveFiles, fileCount: liveFiles.length }
          saveTransferredRecord(updated)
          kept.push(updated)
        } else {
          kept.push(rec)
        }
      }
      return hydrateItemsWithHostMedia(kept, settings.strmBaseDir)
    }
    return hydrateItemsWithHostMedia(
      rawRecords.filter((rec) => isRecordVisibleForCurrentAccounts(rec, activeAccountsByProvider)),
      settings.strmBaseDir
    )
  }

  const coveredPaths = new Set()
  const reconciled = []

  for (const rec of rawRecords) {
    const recFiles = Array.isArray(rec.files) ? rec.files : []
    if (!isRecordVisibleForCurrentAccounts(rec, activeAccountsByProvider)) {
      for (const f of recFiles) {
        if (f?.strmPath) coveredPaths.add(normalizeRelPath(f.strmPath))
      }
      continue
    }
    const liveFiles = recFiles.filter((f) => inventory.strmFiles.has(normalizeRelPath(f?.strmPath)))
    if (liveFiles.length === 0) {
      removeTransferredRecordKv(rec.id)
      continue
    }
    for (const f of liveFiles) coveredPaths.add(normalizeRelPath(f.strmPath))
    if (liveFiles.length !== recFiles.length) {
      const updated = { ...rec, files: liveFiles, fileCount: liveFiles.length }
      saveTransferredRecord(updated)
      reconciled.push(updated)
    } else {
      reconciled.push(rec)
    }
  }

  for (const [folderPath, strmList] of inventory.folderGroups.entries()) {
    const uncovered = strmList.filter((s) => !coveredPaths.has(s.path))
    if (uncovered.length === 0) continue

    let detectedProvider = detectProviderFromRelPath(folderPath, settings.strmBaseDir)
    const diskFiles = uncovered.map((s) => {
      let fid = ""
      if (typeof host.userHome?.read === "function") {
        try {
          const parsed = parseStrmSignedParams(host.userHome.read(s.path))
          if (parsed?.provider && !detectedProvider) detectedProvider = parsed.provider
          if (parsed?.fid) fid = parsed.fid
        } catch {
          // ignore
        }
      }
      return { fid, filename: s.name, strmPath: s.path }
    })

    const leafName = folderPath.split("/").pop() || folderPath
    const meta = parseFolderDisplayMeta(leafName)
    const isTv = uncovered.some((s) => /\/Season\s+\d+\//i.test(s.path) || /\bS\d{2}E\d{2}\b/i.test(s.name))
    const latestMod = uncovered.reduce((mx, s) => Math.max(mx, s.modifiedAt || 0), 0)

    reconciled.push({
      id: `disk:${folderPath}`,
      provider: detectedProvider || "cloud",
      providerLabel: detectedProvider ? providerLabel(detectedProvider) : "本地 .strm",
      shareId: "",
      title: meta.title,
      year: meta.year,
      tmdbId: meta.tmdbId,
      mediaType: isTv ? "tv" : "movie",
      fileCount: diskFiles.length,
      files: diskFiles,
      createdAt: latestMod || 0,
      fromDiskScan: true,
    })
  }

  reconciled.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
  return hydrateItemsWithHostMedia(reconciled, settings.strmBaseDir)
}

function normalizeLibDirPath(raw) {
  const clean = sanitizeRelDir(raw)
  return clean ? `/${clean}` : "/"
}

function isSameOrAncestorPath(ancestorPath, childPath) {
  const anc = normalizeLibDirPath(ancestorPath)
  const ch = normalizeLibDirPath(childPath)
  return anc === "/" || anc === ch || ch.startsWith(`${anc}/`)
}

function ensureAndScanCloudLibrary(settings) {
  try {
    return host.ext.library.ensureAndScan({
      name: settings.cloudLibraryName,
      path: settings.strmBaseDir,
    })
  } catch (err) {
    if (typeof host.ext?.library?.list === "function" && typeof host.ext?.library?.scan === "function") {
      try {
        const libs = host.ext.library.list() || []
        const targetPath = normalizeLibDirPath(settings.strmBaseDir)
        const covering = libs
          .filter((l) => l?.id && isSameOrAncestorPath(l.path || "", targetPath))
          .sort((a, b) => String(b.path || "").length - String(a.path || "").length)[0]
        if (covering) {
          host.ext.library.scan(Number(covering.id))
          return covering
        }
      } catch (fallbackErr) {
        host.log.warn("parent library scan fallback failed", {
          error: String(fallbackErr?.message || fallbackErr),
        })
      }
    }
    throw err
  }
}

function findLiveLocalTransferredRecord(provider, shareId, settings, currentAccount = null) {
  const wantKey = canonicalShareKey(provider, shareId)
  if (!wantKey) return null
  const activeAcc = currentAccount || getProviderAccount(provider)
  const rawRecords = listRawTransferredRecords()
  let inventory = null
  for (const rec of rawRecords) {
    if (rec?.hiddenByAccountSwitch) continue
    if (canonicalShareKey(rec?.provider, rec?.shareId) !== wantKey) continue
    if (rec?.accountId && activeAcc && !isRecordOwnedByAccount(rec, provider, activeAcc)) continue
    const files = Array.isArray(rec.files) ? rec.files : []
    if (files.length === 0) continue
    let liveFiles = []
    if (typeof host.userHome?.stat === "function") {
      liveFiles = files.filter((f) => {
        const rel = normalizeRelPath(f?.strmPath)
        if (!rel) return false
        try {
          return Boolean(host.userHome.stat(rel))
        } catch {
          return false
        }
      })
    } else {
      if (!inventory) inventory = scanDiskStrmInventory(settings.strmBaseDir)
      if (inventory) {
        liveFiles = files.filter((f) => inventory.strmFiles.has(normalizeRelPath(f?.strmPath)))
      }
    }
    if (liveFiles.length > 0) {
      return { ...rec, files: liveFiles, fileCount: liveFiles.length }
    }
  }
  return null
}

function waitForHydratedMedia(record, settings, checkCancelled, maxPolls = 10, pollIntervalMs = 350) {
  let hydrated = hydrateItemsWithHostMedia([record], settings.strmBaseDir)[0] || record
  if (Number(hydrated?.mediaId || 0) > 0) return hydrated
  if (typeof host.ext?.media?.list !== "function" || typeof host.sleep !== "function") {
    return hydrated
  }
  for (let i = 0; i < maxPolls; i++) {
    checkCancelled?.()
    host.sleep(pollIntervalMs)
    hydrated = hydrateItemsWithHostMedia([record], settings.strmBaseDir)[0] || record
    if (Number(hydrated?.mediaId || 0) > 0) return hydrated
  }
  return hydrated
}

function containsHan(s) {
  return /[\u4e00-\u9fff]/.test(String(s || ""))
}

function candidateYear(c) {
  const py = Number(c?.ProductionYear || c?.year || 0)
  if (py > 0) return py
  const rd = String(c?.ReleaseDate || c?.releaseDate || "")
  if (rd.length >= 4) {
    const y = Number(rd.slice(0, 4))
    if (Number.isFinite(y) && y > 0) return y
  }
  return 0
}

function normalizeMatchTitle(s) {
  return normalizeTitleSymbols(String(s || ""))
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .trim()
    .toLowerCase()
}

function isExactTitleCandidate(c, normQuery, rawQuery = "") {
  if (!normQuery) return false
  const rawTitle = String(c?.Title || c?.title || "")
  const rawOrig = String(c?.OriginalTitle || c?.originalTitle || "")
  const t = normalizeMatchTitle(rawTitle)
  const ot = normalizeMatchTitle(rawOrig)
  if ((t && t === normQuery) || (ot && ot === normQuery)) return true
  const altList = Array.isArray(c?.AltTitles) ? c.AltTitles : Array.isArray(c?.altTitles) ? c.altTitles : []
  for (const alt of altList) {
    const na = normalizeMatchTitle(alt)
    if (na && na === normQuery) return true
  }
  if (rawQuery && isObfuscatedCjkTitle(rawQuery) && rawTitle && isObfuscatedVariantOf(rawQuery, rawTitle)) {
    return true
  }
  return false
}

function pickBestTmdbCandidate(candidates, wantYear, rawTitle, queryTitle = "") {
  const wantsBonus = isBonusOrAdFile(rawTitle)
  const filtered = candidates.filter((c) => {
    if (wantsBonus) return true
    const t = String(c?.Title || c?.title || "")
    const ot = String(c?.OriginalTitle || c?.originalTitle || "")
    return !isBonusOrAdFile(t) && !isBonusOrAdFile(ot)
  })
  if (filtered.length === 0) return null
  const normQuery = normalizeMatchTitle(queryTitle)
  const obfRef = isObfuscatedCjkTitle(rawTitle) ? rawTitle : queryTitle
  if (wantYear > 0) {
    if (normQuery) {
      const exactTitleAndYear = filtered.find(
        (c) => candidateYear(c) === wantYear && isExactTitleCandidate(c, normQuery, obfRef)
      )
      if (exactTitleAndYear) return exactTitleAndYear
    }
    const exact = filtered.find((c) => candidateYear(c) === wantYear)
    if (exact) return exact
    if (normQuery) {
      const exactTitleNearYear = filtered.find((c) => {
        const y = candidateYear(c)
        return y > 0 && Math.abs(y - wantYear) <= 1 && isExactTitleCandidate(c, normQuery, obfRef)
      })
      if (exactTitleNearYear) return exactTitleNearYear
    }
    const near = filtered.find((c) => {
      const y = candidateYear(c)
      return y > 0 && Math.abs(y - wantYear) <= 1
    })
    if (near) return near
  }
  if (normQuery) {
    const exactTitle = filtered.find((c) => isExactTitleCandidate(c, normQuery, obfRef))
    if (exactTitle) return exactTitle
  }
  return filtered[0]
}

function resolveTmdbMetadata({ rawTitle, year = 0, kind = "movie", fallbackTitle = "" }) {
  const cleaned = cleanMediaTitle(rawTitle)
  const baseTitle = cleaned.title || String(rawTitle || "").trim()
  const baseYear = year || cleaned.year || 0
  const queries = []
  const addQuery = (q) => {
    const t = String(q || "").replace(/^[ \-_·.|丨｜/:：]+|[ \-_·.|丨｜/:：]+$/g, "").trim()
    if (t && !queries.some((ex) => ex.toLowerCase() === t.toLowerCase())) queries.push(t)
  }

  const seasonStripped = stripSeasonSuffix(baseTitle)
  const hasLaterSeason = kind === "tv" && (extractSeasonFromText(rawTitle) >= 2 || (seasonStripped && seasonStripped !== baseTitle))
  if (kind === "tv" && seasonStripped && seasonStripped !== baseTitle) addQuery(seasonStripped)
  addQuery(baseTitle)
  if (isObfuscatedCjkTitle(baseTitle)) {
    addQuery(deobfuscateCjkText(baseTitle))
  }
  if (seasonStripped) {
    const fields = seasonStripped.split(/\s+/).filter(Boolean)
    if (fields.length >= 2 && containsHan(fields[0]) && !containsHan(fields[1])) addQuery(fields[0])
    if (kind === "tv") {
      const colonIdx = seasonStripped.search(/[:：]/)
      if (colonIdx > 0) {
        const prefix = seasonStripped.slice(0, colonIdx).trim()
        if ([...prefix].length >= 2) addQuery(prefix)
      }
    }
  }
  if (fallbackTitle) addQuery(cleanMediaTitle(fallbackTitle).title || fallbackTitle)

  const searchYear = kind === "tv" && hasLaterSeason ? 0 : baseYear
  for (const q of queries) {
    const attemptYears = searchYear > 0 ? [searchYear, 0] : [0]
    for (const y of attemptYears) {
      try {
        const resolved = host.ext.media.resolveMetadata({ title: q, year: y > 0 ? y : undefined, kind })
        if (!Array.isArray(resolved) || resolved.length === 0) continue
        const sameKind = resolved.filter((c) => {
          const ck = String(c?.Kind || c?.mediaType || "").toLowerCase()
          return !ck || ck === kind
        })
        const picked = pickBestTmdbCandidate(sameKind, y, rawTitle, q)
        if (!picked) continue
        return {
          title: String(picked.Title || picked.title || picked.OriginalTitle || q),
          year: candidateYear(picked) || baseYear,
          tmdbId: Number(picked.ID || picked.tmdbId || 0) || 0,
          mediaType: kind,
        }
      } catch (err) {
        host.log.warn("resolveMetadata fallback", { query: q, error: String(err?.message || err) })
      }
    }
  }
  return { title: baseTitle, year: baseYear, tmdbId: 0, mediaType: kind }
}

function ensureUserHomeDir(relDir) {
  const parts = String(relDir || "").split("/").filter(Boolean)
  let acc = ""
  for (const part of parts) {
    acc = acc ? `${acc}/${part}` : part
    host.userHome.mkdir(acc)
  }
}

function ensureUniqueVariantTarget(baseArgs, usedPaths) {
  let target = buildStrmTarget(baseArgs)
  if (!usedPaths || !usedPaths.has(target.path)) {
    usedPaths?.add(target.path)
    return target
  }
  const stemHint = fileStem(baseArgs.originalFilename || "")
  for (let seq = 2; seq <= 999; seq++) {
    const nextVariant = baseArgs.variantLabel
      ? `${baseArgs.variantLabel} ${seq}`
      : stemHint && seq === 2
        ? stemHint
        : `Part ${seq}`
    target = buildStrmTarget({ ...baseArgs, variantLabel: nextVariant })
    if (!usedPaths.has(target.path)) {
      usedPaths.add(target.path)
      return target
    }
  }
  usedPaths.add(target.path)
  return target
}

function writeStrmEntry(
  provider,
  settings,
  {
    mediaType,
    title,
    year,
    tmdbId,
    season,
    episode,
    video,
    variantLabel = "",
    usedPaths = null,
    skipExistingFids = null,
    existingPathByFid = null,
  }
) {
  const fidKey = String(video?.fid || "").trim()
  if (fidKey && skipExistingFids?.has(fidKey)) {
    const knownPath = existingPathByFid?.get(fidKey)
    if (knownPath) usedPaths?.add(knownPath)
    const predicted = buildStrmTarget({
      baseDir: settings.strmBaseDir,
      provider,
      mediaType,
      title,
      year,
      tmdbId,
      season,
      episode,
      originalFilename: video.filename,
      variantLabel,
    })
    if (predicted?.path) usedPaths?.add(predicted.path)
    return null
  }
  const target = ensureUniqueVariantTarget(
    {
      baseDir: settings.strmBaseDir,
      provider,
      mediaType,
      title,
      year,
      tmdbId,
      season,
      episode,
      originalFilename: video.filename,
      variantLabel,
    },
    usedPaths
  )
  const signedUrl = host.serve.signUrl(
    "stream",
    { provider, fid: video.fid },
    { pathSuffix: target.streamSuffix, permanent: true }
  )
  ensureUserHomeDir(target.dir)
  host.userHome.write(target.path, signedUrl + "\n")
  return {
    fid: video.fid,
    filename: video.filename,
    strmPath: target.path,
    streamSuffix: target.streamSuffix,
  }
}

function writeMovieCollection(
  provider,
  settings,
  shareTitle,
  cleanedHint,
  videos,
  checkCancelled,
  usedPaths,
  onFileWritten,
  options = null
) {
  const skipExistingFids = options?.skipExistingFids || null
  const existingPathByFid = options?.existingPathByFid || null
  const skipTmdbLookup = Boolean(options?.skipTmdbLookup)
  const episodeOverrides = options?.episodeOverrides || null
  const getVideoSe = (v) =>
    episodeOverrides?.get(v) || extractSeasonEpisodeClassified(v.filename, v.relDir || "")
  const entries = videos.map((v) => {
    const mv = extractMovieIdentityForVideo(v)
    return { video: v, primaryTitle: mv.title, year: mv.year }
  })
  entries.sort((a, b) => {
    if (a.year !== b.year) {
      if (a.year === 0) return 1
      if (b.year === 0) return -1
      return a.year - b.year
    }
    return naturalCompare(a.video.filename, b.video.filename)
  })

  // When incrementally syncing a flat movie folder, avoid redundant TMDB lookups for
  // movies whose files are already fully present locally.
  let activeLookupKeys = null
  if (skipExistingFids && skipExistingFids.size > 0) {
    activeLookupKeys = new Set()
    for (const entry of entries) {
      const fidKey = String(entry.video?.fid || "").trim()
      if (!fidKey || !skipExistingFids.has(fidKey)) {
        activeLookupKeys.add(`${entry.primaryTitle.toLowerCase()}|${entry.year}`)
      }
    }
  }

  const lookupCache = new Map()
  const resolvedEntries = []
  let firstMeta = null

  for (const entry of entries) {
    checkCancelled()
    const key = `${entry.primaryTitle.toLowerCase()}|${entry.year}`
    if (activeLookupKeys && !activeLookupKeys.has(key)) {
      continue
    }
    let meta = lookupCache.get(key)
    if (!meta) {
      meta = skipTmdbLookup
        ? {
            title: entry.primaryTitle || cleanedHint || shareTitle,
            year: entry.year,
            tmdbId: 0,
            mediaType: "movie",
          }
        : resolveTmdbMetadata({
            rawTitle: entry.primaryTitle || cleanedHint || shareTitle,
            year: entry.year,
            kind: "movie",
          })
      lookupCache.set(key, meta)
    }
    if (!firstMeta) firstMeta = meta
    const effectiveTitle = meta.title || entry.primaryTitle || cleanedHint || shareTitle
    const movieGroupKey = `${effectiveTitle.toLowerCase()}|${meta.year || 0}|${meta.tmdbId || 0}`
    resolvedEntries.push({ entry, meta, effectiveTitle, movieGroupKey })
  }

  const groupedIndices = new Map()
  resolvedEntries.forEach((re, idx) => {
    if (!groupedIndices.has(re.movieGroupKey)) groupedIndices.set(re.movieGroupKey, [])
    groupedIndices.get(re.movieGroupKey).push(idx)
  })
  const variantByIdx = new Array(resolvedEntries.length).fill("")
  for (const indices of groupedIndices.values()) {
    if (indices.length > 1) {
      const labels = allocateMovieVariantLabels(indices.map((i) => resolvedEntries[i].entry.video))
      indices.forEach((entryIdx, k) => {
        variantByIdx[entryIdx] = labels[k]
      })
    }
  }

  const writtenFiles = []
  for (let i = 0; i < resolvedEntries.length; i++) {
    checkCancelled()
    const { entry, meta, effectiveTitle } = resolvedEntries[i]
    const written = writeStrmEntry(provider, settings, {
      mediaType: "movie",
      title: effectiveTitle,
      year: meta.year,
      tmdbId: meta.tmdbId,
      season: 1,
      episode: 0,
      video: entry.video,
      variantLabel: variantByIdx[i],
      usedPaths,
      skipExistingFids,
      existingPathByFid,
    })
    if (written) {
      writtenFiles.push(written)
      onFileWritten?.(written)
    }
  }

  return {
    writtenFiles,
    title: cleanedHint || firstMeta?.title || shareTitle,
    year: firstMeta?.year || 0,
    tmdbId: firstMeta?.tmdbId || 0,
    mediaType: "movie",
  }
}

function writeSingleGroup(
  provider,
  settings,
  mode,
  hintTitle,
  fallbackFileTitle,
  preferredYear,
  videos,
  checkCancelled,
  usedPaths,
  onFileWritten,
  options = null
) {
  const skipExistingFids = options?.skipExistingFids || null
  const existingPathByFid = options?.existingPathByFid || null
  const skipTmdbLookup = Boolean(options?.skipTmdbLookup)
  const episodeOverrides = options?.episodeOverrides || null
  const getVideoSe = (v) =>
    episodeOverrides?.get(v) || extractSeasonEpisodeClassified(v.filename, v.relDir || "")
  const meta = skipTmdbLookup
    ? (() => {
        const cleaned = cleanMediaTitle(hintTitle)
        return {
          title: cleaned.title || String(hintTitle || "").trim(),
          year: preferredYear || cleaned.year || 0,
          tmdbId: 0,
          mediaType: mode === "tv" ? "tv" : "movie",
        }
      })()
    : resolveTmdbMetadata({
        rawTitle: hintTitle,
        year: preferredYear,
        kind: mode === "tv" ? "tv" : "movie",
        fallbackTitle: fallbackFileTitle,
      })

  const ordered = [...videos]
  if (mode === "tv") {
    ordered.sort((a, b) => {
      const ea = getVideoSe(a)
      const eb = getVideoSe(b)
      const sa = ea.season || 1
      const sb = eb.season || 1
      if (sa !== sb) return sa - sb
      if (ea.episode !== eb.episode) {
        if (ea.episode <= 0) return 1
        if (eb.episode <= 0) return -1
        return ea.episode - eb.episode
      }
      return naturalCompare(a.filename, b.filename)
    })
  } else {
    ordered.sort((a, b) => naturalCompare(a.filename, b.filename))
  }

  let variantLabels = new Array(ordered.length).fill("")
  const episodePlan = []
  if (mode !== "tv") {
    variantLabels = allocateMovieVariantLabels(ordered)
  } else {
    const epBuckets = new Map()
    for (let i = 0; i < ordered.length; i++) {
      const v = ordered[i]
      const se = getVideoSe(v)
      const season = se.season || 1
      const ep = se.episode <= 0 ? i + 1 : se.episode
      episodePlan.push({ season, ep })
      const key = `${season}:${ep}`
      if (!epBuckets.has(key)) epBuckets.set(key, [])
      epBuckets.get(key).push(i)
    }
    for (const indices of epBuckets.values()) {
      if (indices.length > 1) {
        const labels = allocateMovieVariantLabels(indices.map((idx) => ordered[idx]))
        indices.forEach((idx, k) => {
          variantLabels[idx] = labels[k]
        })
      }
    }
  }

  const writtenFiles = []
  for (let i = 0; i < ordered.length; i++) {
    checkCancelled()
    const v = ordered[i]
    const season = mode === "tv" ? episodePlan[i].season : 1
    const ep = mode === "tv" ? episodePlan[i].ep : 0
    const written = writeStrmEntry(provider, settings, {
      mediaType: mode === "tv" ? "tv" : "movie",
      title: meta.title || hintTitle,
      year: meta.year,
      tmdbId: meta.tmdbId,
      season,
      episode: ep,
      video: v,
      variantLabel: variantLabels[i],
      usedPaths,
      skipExistingFids,
      existingPathByFid,
    })
    if (written) {
      writtenFiles.push(written)
      onFileWritten?.(written)
    }
  }

  return {
    writtenFiles,
    title: meta.title || hintTitle,
    year: meta.year,
    tmdbId: meta.tmdbId,
    mediaType: mode === "tv" ? "tv" : "movie",
  }
}

function writeClassifiedVideosGroup(
  provider,
  settings,
  shareTitle,
  videos,
  checkCancelled,
  usedPaths,
  onFileWritten,
  options = null
) {
  const classified = classifyTransferVideos(shareTitle, videos)
  if (classified.mode === "mixed") {
    const mvOut = writeMovieCollection(
      provider,
      settings,
      shareTitle,
      classified.cleanedHint,
      classified.movieVideos,
      checkCancelled,
      usedPaths,
      onFileWritten,
      options
    )
    const tvOut = writeSingleGroup(
      provider,
      settings,
      "tv",
      classified.tvHint || classified.cleanedHint || shareTitle,
      "",
      0,
      classified.tvVideos,
      checkCancelled,
      usedPaths,
      onFileWritten,
      options
    )
    return {
      writtenFiles: [...mvOut.writtenFiles, ...tvOut.writtenFiles],
      title: classified.cleanedHint || mvOut.title || shareTitle,
      year: mvOut.year || tvOut.year,
      tmdbId: mvOut.tmdbId || tvOut.tmdbId,
      mediaType: "movie",
    }
  }
  if (classified.mode === "movie_collection") {
    return writeMovieCollection(
      provider,
      settings,
      shareTitle,
      classified.cleanedHint,
      classified.videos,
      checkCancelled,
      usedPaths,
      onFileWritten,
      options
    )
  }
  return writeSingleGroup(
    provider,
    settings,
    classified.mode,
    classified.cleanedHint || shareTitle,
    classified.fallbackFileTitle || "",
    classified.preferredYear || 0,
    classified.videos,
    checkCancelled,
    usedPaths,
    onFileWritten,
    classified.episodeOverrides
      ? { ...(options || {}), episodeOverrides: classified.episodeOverrides }
      : options
  )
}

function stripShareHashSuffix(dirTitle) {
  const title = String(dirTitle || "").trim()
  const suffix = /_([a-z0-9-]+)$/i.exec(title)
  if (
    suffix &&
    (/^[a-f0-9]{6,}$/i.test(suffix[1]) ||
      /^[a-z]{6,8}$/i.test(suffix[1]) ||
      (/[a-z]/i.test(suffix[1]) && /\d/.test(suffix[1]) && suffix[1].length >= 5))
  ) {
    return title.slice(0, suffix.index) || title
  }
  return title
}

const POSTER_CACHE_TTL_SEC = 86400
const SEARCH_CACHE_TTL_SEC = 300
const MAX_POSTER_LOOKUPS_PER_SEARCH = 15

function readCacheJson(key) {
  if (typeof host.cache?.get !== "function") return null
  try {
    const res = host.cache.get(key)
    if (!res || !res.found || !res.value) return null
    return JSON.parse(res.value)
  } catch {
    return null
  }
}

function writeCacheJson(key, value, ttlSec = POSTER_CACHE_TTL_SEC) {
  if (typeof host.cache?.put !== "function") return
  try {
    host.cache.put(key, JSON.stringify(value), { ttlSec })
  } catch {
    // best-effort cache
  }
}

const POSTER_TITLE_PREFIX_RE =
  /^(?:(?:资源|影片|影视|电影|剧集|动漫|动画|综艺|节目)?(?:名称|片名|标题|资源名|剧名)|影视|电影|剧集|电视剧|连续剧|网剧|短剧|动漫|动画|番剧|国漫|日漫|综艺|纪录片|美剧|韩剧|日剧|港剧|台剧|泰剧|英剧)\s*[:：]\s*/
const LEADING_SYMBOL_RE = /^[^\p{L}\p{N}]+/u

function stripTitleDecorAndPrefix(text) {
  return String(text || "")
    .trim()
    .replace(LEADING_SYMBOL_RE, "")
    .replace(POSTER_TITLE_PREFIX_RE, "")
    .replace(LEADING_SYMBOL_RE, "")
    .replace(POSTER_TITLE_PREFIX_RE, "")
    .trim()
}

function extractPosterQueryVariants(rawTitle, fallbackTitle = "") {
  const stripped = stripTitleDecorAndPrefix(rawTitle || fallbackTitle || "")
  const cleaned = cleanMediaTitle(stripped || fallbackTitle || "")
  const base = stripTitleDecorAndPrefix(cleaned.title || fallbackTitle || "").replace(/\s+/g, " ").trim()
  const variants = []
  const push = (t) => {
    const s = String(t || "").trim()
    if (s && s.length >= 2 && !variants.includes(s)) variants.push(s)
  }
  push(base)
  if (isObfuscatedCjkTitle(base)) {
    push(deobfuscateCjkText(base))
  }
  // Handle bilingual "中文名 English/Japanese/Korean Title" patterns.
  const bilingualLead = /^([\u4e00-\u9fff0-9：:·\-]+)\s+[A-Za-z\u3040-\u30ff\uac00-\ud7af]/.exec(base)
  if (bilingualLead?.[1]) {
    push(bilingualLead[1])
  }
  // Handle "TitleA TitleB" collection titles or "Title ActorName" suffixes.
  if (base.includes(" ")) {
    push(base.split(" ")[0])
  }
  return { variants, year: Number(cleaned.year) || 0 }
}

const RE_MULTI_MOVIE_COLLECTION = /(?:合集|部曲|\d+\s*[-~至]\s*\d+\s*部)/i

function posterCacheKey(title, year = 0) {
  const norm = String(title || "").trim().toLowerCase()
  return year > 0 ? `cloud:poster:v2:${norm}:${year}` : `cloud:poster:v2:${norm}`
}

function readPosterCache(title, year = 0) {
  if (year > 0) {
    const exact = readCacheJson(posterCacheKey(title, year))
    if (exact && typeof exact === "object" && exact.poster) return exact
  }
  const generic = readCacheJson(posterCacheKey(title, 0))
  if (generic && typeof generic === "object" && generic.poster) {
    if (!year || !generic.year || Number(generic.year) === Number(year)) return generic
  }
  return null
}

function resolvePosterMetaForTitle(rawTitle, year = 0, fallbackTitle = "") {
  const { variants, year: parsedYear } = extractPosterQueryVariants(rawTitle, fallbackTitle)
  const isCollection = RE_MULTI_MOVIE_COLLECTION.test(String(rawTitle || ""))
  const wantYear = isCollection ? 0 : Number(year || parsedYear) || 0
  const primaryTitle = variants[0] || ""
  if (!primaryTitle) return { poster: "", displayTitle: "", year: wantYear, tmdbId: 0 }

  for (const queryTitle of variants) {
    const cached = readPosterCache(queryTitle, wantYear)
    if (cached) {
      return {
        poster: String(cached.poster || ""),
        displayTitle: String(cached.displayTitle || queryTitle),
        year: Number(cached.year || wantYear) || 0,
        tmdbId: Number(cached.tmdbId || 0) || 0,
      }
    }
  }

  let poster = ""
  let displayTitle = primaryTitle
  let resolvedYear = wantYear
  let resolvedTmdbId = 0
  const primaryHasHan = containsHan(primaryTitle)
  const normPrimary = normalizeMatchTitle(primaryTitle)

  if (typeof host.ext?.media?.resolveMetadata === "function") {
    for (const queryTitle of variants) {
      try {
        const candidates = host.ext.media.resolveMetadata({ title: queryTitle, year: wantYear || undefined }) || []
        const best = pickBestTmdbCandidate(candidates, wantYear, rawTitle || queryTitle, queryTitle)
        if (best) {
          const bestPoster = String(best.PosterURL || best.posterUrl || best.poster || "")
          if (bestPoster) {
            poster = bestPoster
            resolvedTmdbId = Number(best.ID || best.tmdbId || 0) || 0
            const candidateTitle = String(best.Title || best.title || "")
            if (candidateTitle) {
              if (
                !primaryHasHan ||
                normalizeMatchTitle(candidateTitle) === normPrimary ||
                isObfuscatedVariantOf(primaryTitle, candidateTitle)
              ) {
                displayTitle = candidateTitle
              }
            }
            const bestYear = candidateYear(best)
            if (bestYear) resolvedYear = bestYear
            const cachedPayload = { poster, displayTitle, year: resolvedYear, tmdbId: resolvedTmdbId }
            writeCacheJson(posterCacheKey(queryTitle, wantYear), cachedPayload, POSTER_CACHE_TTL_SEC)
            if (wantYear > 0 && !readPosterCache(queryTitle, 0)) {
              writeCacheJson(posterCacheKey(queryTitle, 0), cachedPayload, POSTER_CACHE_TTL_SEC)
            }
            break
          }
        }
      } catch {
        // metadata lookup is best-effort
      }
    }
  }

  const entry = { poster, displayTitle, year: resolvedYear, tmdbId: resolvedTmdbId }
  writeCacheJson(posterCacheKey(primaryTitle, wantYear), entry, poster ? POSTER_CACHE_TTL_SEC : 3600)
  return entry
}

function enrichItemsFromPosterCacheOnly(items, fallbackKeyword = "") {
  if (!Array.isArray(items) || items.length === 0) return []
  const memo = new Map()
  return items.map((item) => {
    const rawTitle = String(item?.title || "").trim()
    const isCollection = RE_MULTI_MOVIE_COLLECTION.test(rawTitle)
    const { variants, year: parsedYear } = extractPosterQueryVariants(rawTitle, fallbackKeyword)
    const keyYear = isCollection ? 0 : Number(item?.year || parsedYear) || 0
    const primaryTitle = variants[0] || rawTitle
    const memoKey = `${primaryTitle.toLowerCase()}|${keyYear}`

    let meta = null
    for (const v of variants) {
      const hit = memo.get(`${v.toLowerCase()}|${keyYear}`)
      if (hit && hit.poster) {
        meta = hit
        break
      }
    }
    if (!meta) {
      meta = memo.get(memoKey) || null
    }
    if (!meta) {
      for (const v of variants) {
        const cached = readPosterCache(v, keyYear)
        if (cached) {
          meta = {
            poster: String(cached.poster || ""),
            displayTitle: String(cached.displayTitle || v),
            year: Number(cached.year || keyYear) || 0,
            tmdbId: Number(cached.tmdbId || 0) || 0,
          }
          break
        }
      }
      if (!meta) {
        meta = { poster: "", displayTitle: primaryTitle, year: keyYear, tmdbId: 0 }
      }
      memo.set(memoKey, meta)
      if (meta.poster && meta.displayTitle) {
        memo.set(`${meta.displayTitle.toLowerCase()}|${keyYear}`, meta)
      }
    }

    return {
      ...item,
      poster: String(item.poster || meta.poster || ""),
      displayTitle: String((meta.poster ? meta.displayTitle : "") || item.displayTitle || meta.displayTitle || primaryTitle),
      year: Number((isCollection ? meta.year : item.year || meta.year) || 0) || 0,
      ...(Number(item.tmdbId || meta.tmdbId || 0) > 0 ? { tmdbId: Number(item.tmdbId || meta.tmdbId || 0) } : {}),
    }
  })
}

function enrichItemsWithPosters(items, fallbackKeyword = "") {
  if (!Array.isArray(items) || items.length === 0) return []
  const memo = new Map()
  let lookupBudget = MAX_POSTER_LOOKUPS_PER_SEARCH
  const posterDeadline = Date.now() + 4500

  return items.map((item) => {
    const rawTitle = String(item?.title || "").trim()
    const isCollection = RE_MULTI_MOVIE_COLLECTION.test(rawTitle)
    const { variants, year: parsedYear } = extractPosterQueryVariants(rawTitle, fallbackKeyword)
    const keyYear = isCollection ? 0 : Number(item?.year || parsedYear) || 0
    const primaryTitle = variants[0] || rawTitle
    const memoKey = `${primaryTitle.toLowerCase()}|${keyYear}`

    let meta = null
    for (const v of variants) {
      const hit = memo.get(`${v.toLowerCase()}|${keyYear}`)
      if (hit && hit.poster) {
        meta = hit
        break
      }
    }
    if (!meta) {
      meta = memo.get(memoKey) || null
    }
    if (!meta) {
      for (const v of variants) {
        const cached = readPosterCache(v, keyYear)
        if (cached) {
          meta = {
            poster: String(cached.poster || ""),
            displayTitle: String(cached.displayTitle || v),
            year: Number(cached.year || keyYear) || 0,
            tmdbId: Number(cached.tmdbId || 0) || 0,
          }
          break
        }
      }
      if (!meta && lookupBudget > 0 && primaryTitle && Date.now() < posterDeadline) {
        lookupBudget -= 1
        meta = resolvePosterMetaForTitle(rawTitle, keyYear, fallbackKeyword)
      }
      if (!meta) {
        meta = { poster: "", displayTitle: primaryTitle, year: keyYear, tmdbId: 0 }
      }
      memo.set(memoKey, meta)
      if (meta.poster && meta.displayTitle) {
        memo.set(`${meta.displayTitle.toLowerCase()}|${keyYear}`, meta)
      }
    }

    return {
      ...item,
      poster: String(item.poster || meta.poster || ""),
      displayTitle: String((meta.poster ? meta.displayTitle : "") || item.displayTitle || meta.displayTitle || primaryTitle),
      year: Number((isCollection ? meta.year : item.year || meta.year) || 0) || 0,
      ...(Number(item.tmdbId || meta.tmdbId || 0) > 0 ? { tmdbId: Number(item.tmdbId || meta.tmdbId || 0) } : {}),
    }
  })
}

function listActiveTransferJobs() {
  try {
    return (host.jobs.list({ jobId: "transfer", limit: 30 }) || []).filter(
      (j) => j.status === "queued" || j.status === "running"
    )
  } catch {
    return []
  }
}

function listActiveSyncJobs() {
  try {
    return (host.jobs.list({ jobId: "syncFolder", limit: 20 }) || []).filter(
      (j) => j.status === "queued" || j.status === "running"
    )
  } catch {
    return []
  }
}

function cancelProviderSyncJobs(provider) {
  if (!provider || typeof host.jobs?.cancel !== "function") return
  for (const job of listActiveSyncJobs()) {
    if (String(job?.input?.provider || "") === provider && job?.id) {
      try {
        host.jobs.cancel(job.id)
      } catch {
        // best-effort cancel on logout/account switch
      }
    }
  }
}

const SYNC_MAX_DEPTH = 5
const SYNC_MAX_VIDEOS = 2000

function isProviderRootFolder(provider, folderId) {
  const id = String(folderId || "").trim()
  if (!id) return true
  if ((provider === "quark" || provider === "115") && id === "0") return true
  return false
}

function requireLoggedInAccount(provider) {
  if (!isSupportedProvider(provider)) {
    throw new Error(`不支持的网盘类型: ${provider}`)
  }
  const account = getProviderAccount(provider)
  if (!account || (!account.cookie && !account.accessToken && !account.refreshToken)) {
    const err = new Error(`请先登录 ${providerLabel(provider)}`)
    err.code = "AUTH_REQUIRED"
    throw err
  }
  return account
}

function persistGuangyaTokenIfRefreshed(account, prevToken, prevRefresh) {
  if (
    account &&
    (account.accessToken !== prevToken || account.refreshToken !== prevRefresh)
  ) {
    patchAccount("guangya", {
      accessToken: account.accessToken,
      refreshToken: account.refreshToken,
      updatedAt: account.updatedAt || Date.now(),
    })
  }
}

async function listProviderRemoteFolders(provider, account, parentId = "", preferredName = "") {
  const pid = String(parentId || "").trim()
  if (provider === "quark") {
    return listQuarkFolders(account, pid || "0", preferredName)
  }
  if (provider === "115") {
    return listPan115Folders(account, pid || "0", preferredName)
  }
  if (provider === "guangya") {
    const prevToken = account.accessToken
    const prevRefresh = account.refreshToken
    const folders = await listGuangyaFolders(account, pid, preferredName)
    persistGuangyaTokenIfRefreshed(account, prevToken, prevRefresh)
    return folders
  }
  throw new Error(`不支持的网盘类型: ${provider}`)
}

async function listProviderDirectEntries(provider, account, folderId) {
  if (provider === "quark") {
    const rows = await listQuarkDirEntries(account.cookie, folderId)
    return rows.map((row) => ({
      dir: Boolean(row?.dir),
      id: String(row?.fid || ""),
      playId: String(row?.fid || ""),
      name: String(row?.file_name || ""),
      size: Number(row?.size || 0),
    }))
  }
  if (provider === "115") {
    const rows = await pan115ListDir(account.cookie, folderId)
    return rows.map((row) => ({
      dir: Boolean(row?.dir),
      id: String(row?.dir ? row.cid : row.fid || ""),
      playId: String(row?.pc || ""),
      name: String(row?.name || ""),
      size: Number(row?.size || 0),
    }))
  }
  if (provider === "guangya") {
    const prevToken = account.accessToken
    const prevRefresh = account.refreshToken
    const rows = await listGuangyaDir(account, folderId)
    persistGuangyaTokenIfRefreshed(account, prevToken, prevRefresh)
    return rows.map((row) => ({
      dir: Boolean(row?.isDir),
      id: String(row?.fileId || ""),
      playId: String(row?.fileId || ""),
      name: String(row?.fileName || ""),
      size: Number(row?.size || 0),
    }))
  }
  throw new Error(`不支持的网盘类型: ${provider}`)
}

function shortStableHash(text) {
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  const s = String(text || "")
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ code, 0x01000193)
    h2 = Math.imul(h2 ^ (code + i), 0x85ebca6b)
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0")
}

function syncGroupRecordId(provider, folderId, groupKey) {
  return `sync:${provider}:${shortStableHash(`${folderId}|${groupKey}`)}`
}

async function collectProviderSubtreeVideos(
  provider,
  account,
  startDirId,
  maxDepth,
  budget,
  seenFids,
  visitedDirs,
  checkCancelled
) {
  const rawVideos = []
  const queue = [{ id: startDirId, relDir: "", depth: 1 }]
  visitedDirs.add(startDirId)

  while (queue.length > 0 && budget.remaining > 0) {
    checkCancelled()
    const current = queue.shift()
    const latestAcc = getProviderAccount(provider) || account
    const entries = await listProviderDirectEntries(provider, latestAcc, current.id)
    for (const entry of entries) {
      if (!entry.name) continue
      if (entry.dir) {
        if (current.depth < maxDepth && entry.id && !visitedDirs.has(entry.id)) {
          visitedDirs.add(entry.id)
          queue.push({
            id: entry.id,
            relDir: current.relDir ? `${current.relDir}/${entry.name}` : entry.name,
            depth: current.depth + 1,
          })
        }
      } else if (entry.playId && isVideoFilename(entry.name)) {
        if (seenFids.has(entry.playId)) continue
        seenFids.add(entry.playId)
        rawVideos.push({
          fid: entry.playId,
          filename: entry.name,
          size: Number(entry.size || 0),
          relDir: current.relDir,
        })
        budget.remaining -= 1
        if (budget.remaining <= 0) break
      }
    }
  }

  return filterVideoFiles(rawVideos)
}

async function scanSyncFolderGroups(provider, account, folderId, folderName, checkCancelled, report) {
  const rootEntries = await listProviderDirectEntries(provider, account, folderId)
  const dirs = rootEntries
    .filter((e) => e.dir && e.id && e.id !== folderId && e.name)
    .sort((a, b) => naturalCompare(a.name, b.name))
  const directFiles = rootEntries
    .filter((e) => !e.dir && e.playId && isVideoFilename(e.name))
    .sort((a, b) => naturalCompare(a.name, b.name))

  const budget = { remaining: SYNC_MAX_VIDEOS }
  const seenFids = new Set()
  const visitedDirs = new Set([folderId])
  const groups = []

  for (let i = 0; i < dirs.length && budget.remaining > 0; i++) {
    checkCancelled()
    const dir = dirs[i]
    const scanPct = 8 + Math.round(((i + 1) / Math.max(1, dirs.length)) * 27)
    report(scanPct, `正在扫描目录 (${i + 1}/${dirs.length})：${dir.name}`, {
      stage: "scanning_remote",
      scannedDirs: i + 1,
      totalDirs: dirs.length,
    })
    let videos = []
    try {
      videos = await collectProviderSubtreeVideos(
        provider,
        account,
        dir.id,
        SYNC_MAX_DEPTH,
        budget,
        seenFids,
        visitedDirs,
        checkCancelled
      )
    } catch (err) {
      if (host.context?.isCancelled?.() || String(err?.message || "").includes("任务已取消")) {
        throw err
      }
      host.log.warn("syncFolder: scan subdir failed", {
        provider,
        folderId: dir.id,
        name: dir.name,
        error: String(err?.message || err),
      })
      continue
    }
    if (videos.length > 0) {
      groups.push({
        groupKey: `dir:${dir.id}`,
        title: stripShareHashSuffix(dir.name) || dir.name,
        videos,
      })
    }
  }

  if (directFiles.length > 0 && budget.remaining > 0) {
    const directVideos = []
    for (const file of directFiles) {
      if (seenFids.has(file.playId)) continue
      seenFids.add(file.playId)
      directVideos.push({
        fid: file.playId,
        filename: file.name,
        size: Number(file.size || 0),
        relDir: "",
      })
      budget.remaining -= 1
      if (budget.remaining <= 0) break
    }
    const filteredDirect = filterVideoFiles(directVideos)
    if (filteredDirect.length > 0) {
      const singleIdentity =
        filteredDirect.length === 1 ? extractMovieIdentityForVideo(filteredDirect[0]) : null
      const singleEp =
        filteredDirect.length === 1
          ? extractSeasonEpisodeClassified(filteredDirect[0].filename, "")
          : null
      const useSingleFileTitle = Boolean(
        singleIdentity?.title && !(singleEp && singleEp.episode > 0)
      )
      const fallbackTitle = useSingleFileTitle
        ? fileStem(filteredDirect[0].filename)
        : stripShareHashSuffix(folderName) ||
          folderName ||
          fileStem(filteredDirect[0].filename) ||
          "未命名影片"
      groups.push({
        groupKey: `direct:${folderId}`,
        title: fallbackTitle,
        videos: filteredDirect,
      })
    }
  }

  return { groups, truncated: budget.remaining <= 0 }
}

function collectExistingProviderSyncState(provider, settings) {
  const existingFids = new Set()
  const existingPathByFid = new Map()
  const usedPaths = new Set()
  const recordsById = new Map()

  const reconciled = getReconciledTransferredList(settings)
  for (const rec of reconciled) {
    if (rec?.id && String(rec.provider || "") === provider && !rec.fromDiskScan) {
      recordsById.set(String(rec.id), rec)
    }
    for (const f of Array.isArray(rec?.files) ? rec.files : []) {
      const rel = normalizeRelPath(f?.strmPath)
      if (rel) usedPaths.add(rel)
      if (String(rec?.provider || "") === provider) {
        const fid = String(f?.fid || "").trim()
        if (fid) {
          existingFids.add(fid)
          if (rel && !existingPathByFid.has(fid)) existingPathByFid.set(fid, rel)
        }
      }
    }
  }
  return { existingFids, existingPathByFid, usedPaths, recordsById }
}

function mergeSyncRecordFiles(existingFiles, newFiles) {
  const out = []
  const seen = new Set()
  for (const list of [existingFiles, newFiles]) {
    for (const f of Array.isArray(list) ? list : []) {
      if (!f) continue
      const key = `${String(f.fid || "")}|${normalizeRelPath(f.strmPath)}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push(f)
    }
  }
  return out
}

function resolveSearchTargetMetadata(keyword) {
  const kw = String(keyword || "").trim()
  if (!kw || typeof host.ext?.media?.resolveMetadata !== "function") return null
  const cacheKey = `cloud:searchmeta:v1:${kw.toLowerCase()}`
  const cached = readCacheJson(cacheKey)
  if (cached && typeof cached === "object") {
    return cached.found ? cached.meta : null
  }

  const cleaned = cleanMediaTitle(kw)
  const isPureYear = /^(?:19|20)\d{2}$/.test(kw)
  const queryTitle = isPureYear ? kw : cleaned.title || kw
  const wantYear = isPureYear ? 0 : Number(cleaned.year || 0) || 0
  const normKw = normalizeMatchText(queryTitle)
  if (!normKw || Array.from(normKw).length < 2) return null

  let candidates = []
  try {
    candidates = host.ext.media.resolveMetadata({ title: queryTitle, year: wantYear || undefined }) || []
  } catch {
    return null
  }
  if (!Array.isArray(candidates) || candidates.length === 0) {
    writeCacheJson(cacheKey, { found: false }, 3600)
    return null
  }

  const kwSplit = splitTrailingSequelNum(normKw)
  const isCandidateStrongMatch = (c) => {
    const names = [c?.Title, c?.title, c?.OriginalTitle, c?.originalTitle, ...(Array.isArray(c?.AltTitles) ? c.AltTitles : [])]
      .map((n) => String(n || "").trim())
      .filter(Boolean)
    for (const n of names) {
      const nn = normalizeMatchText(n)
      if (!nn) continue
      if (nn === normKw) return true
      if (kwSplit && kwSplit.num >= 2 && nn.startsWith(kwSplit.base) && nn !== kwSplit.base) {
        return true
      }
    }
    return false
  }

  const matched = candidates.filter(isCandidateStrongMatch)
  if (matched.length === 0) {
    writeCacheJson(cacheKey, { found: false }, 3600)
    return null
  }

  const best = pickBestTmdbCandidate(matched, wantYear, kw, queryTitle) || matched[0]
  if (!best) {
    writeCacheJson(cacheKey, { found: false }, 3600)
    return null
  }

  const kinds = new Set(
    matched.map((c) => String(c?.Kind || c?.mediaType || "").toLowerCase()).filter((k) => k === "movie" || k === "tv")
  )
  const years = new Set(matched.map((c) => candidateYear(c)).filter((y) => y > 0))
  const bestKind = String(best.Kind || best.mediaType || "").toLowerCase()
  const bestYear = candidateYear(best) || wantYear
  const bestPoster = String(best.PosterURL || best.posterUrl || best.poster || "").trim()
  const bestTmdbId = Number(best.ID || best.tmdbId || 0) || 0
  const meta = {
    title: String(best.Title || best.title || queryTitle).trim(),
    originalTitle: String(best.OriginalTitle || best.originalTitle || "").trim(),
    altTitles: Array.isArray(best.AltTitles) ? best.AltTitles.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 6) : [],
    mediaType: bestKind === "movie" || bestKind === "tv" ? bestKind : "",
    year: bestYear,
    poster: bestPoster,
    tmdbId: bestTmdbId,
    strictType: kinds.size === 1,
    strictYear: wantYear > 0 || years.size <= 1,
  }
  if (bestPoster && meta.title) {
    const posterPayload = {
      poster: bestPoster,
      displayTitle: meta.title,
      year: bestYear,
      tmdbId: bestTmdbId,
    }
    if (bestYear > 0) writeCacheJson(posterCacheKey(meta.title, bestYear), posterPayload, POSTER_CACHE_TTL_SEC)
    writeCacheJson(posterCacheKey(meta.title, 0), posterPayload, POSTER_CACHE_TTL_SEC)
    if (queryTitle && queryTitle.toLowerCase() !== meta.title.toLowerCase()) {
      writeCacheJson(posterCacheKey(queryTitle, bestYear), posterPayload, POSTER_CACHE_TTL_SEC)
      writeCacheJson(posterCacheKey(queryTitle, 0), posterPayload, POSTER_CACHE_TTL_SEC)
    }
  }
  writeCacheJson(cacheKey, { found: true, meta }, 21600)
  return meta
}

function resolveExternalSearchKeyword(rawKeyword) {
  const kw = String(rawKeyword || "").trim()
  const tmdbMatch = kw.match(/^(?:tmdb|themoviedb)\s*[:：#\-]\s*(\d+)$/i)
  if (tmdbMatch && typeof host.ext?.media?.list === "function") {
    try {
      const hit = host.ext.media.list({ tmdbId: tmdbMatch[1], limit: 1 })?.items?.[0]
      if (hit?.title) return String(hit.title)
    } catch {
      // ignore
    }
  }
  return kw
}

// ---- Uninstall cleanup ----

function isPluginStrm(relPath) {
  try {
    const parsed = parseStrmSignedParams(host.userHome.read(relPath))
    return Boolean(parsed?.provider && parsed?.fid && parsed.url.includes("/plugins/cloud/stream/"))
  } catch {
    return false
  }
}

function removeEmptyParents(relPath, baseDir) {
  const base = normalizeRelPath(baseDir)
  let dir = normalizeRelPath(relPath).split("/").slice(0, -1).join("/")
  while (dir && dir !== base && dir.startsWith(`${base}/`)) {
    try {
      const entries = host.userHome.list(dir)
      if (Array.isArray(entries) && entries.length > 0) return
      host.userHome.delete(dir)
    } catch {
      return
    }
    dir = dir.split("/").slice(0, -1).join("/")
  }
}

function findCoveringCloudLibrary(settings) {
  if (typeof host.ext?.library?.list !== "function") return null
  const libs = host.ext.library.list() || []
  const targetPath = normalizeLibDirPath(settings.strmBaseDir)
  return (
    libs
      .filter((l) => l?.id && l.canManage !== false && isSameOrAncestorPath(l.path || "", targetPath))
      .sort((a, b) => String(b.path || "").length - String(a.path || "").length)[0] || null
  )
}

function scanCoveringLibrary(settings) {
  const covering = findCoveringCloudLibrary(settings)
  if (!covering) return null
  host.ext.library.scan(Number(covering.id))
  return covering
}

function triggerCloudLibraryRescan(settings, { createIfMissing = false } = {}) {
  try {
    const scanned = scanCoveringLibrary(settings)
    if (scanned) return true
  } catch {
    // fallback below
  }
  if (!createIfMissing) return false
  try {
    return Boolean(ensureAndScanCloudLibrary(settings))
  } catch (err) {
    host.log.warn("cloud library rescan failed", { error: String(err?.message || err) })
    return false
  }
}

function deriveStreamSuffixFromEntry(fileEntry) {
  if (fileEntry?.streamSuffix) return String(fileEntry.streamSuffix)
  const strmName = String(fileEntry?.strmPath || "").split("/").pop() || "video.strm"
  const stem = fileStem(strmName) || "video"
  const ext = fileExt(fileEntry?.filename || "") || ".mkv"
  return `${stem}${ext}`
}

function readPluginStrmIfProviderMatches(relPath, wantProvider) {
  if (typeof host.userHome?.read !== "function") return { exists: true, matches: true, content: "" }
  try {
    const content = host.userHome.read(relPath)
    const parsed = parseStrmSignedParams(content)
    if (!parsed) return { exists: true, matches: false, content: "" }
    const isOurs = Boolean(parsed.url?.includes("/plugins/cloud/") && parsed.provider === wantProvider)
    return { exists: true, matches: isOurs, content: String(content || "") }
  } catch {
    return { exists: false, matches: false, content: "" }
  }
}

function reconcileProviderAccountVisibility(provider, prevAccount, nextAccount) {
  if (!isSupportedProvider(provider)) return { hiddenFiles: 0, restoredFiles: 0, scanned: false }
  const settings = normalizeSettings(host.settings.all())
  const base = normalizeRelPath(settings.strmBaseDir)
  const inBase = (rel) => rel.startsWith(`${base}/`) && rel.toLowerCase().endsWith(".strm") && !rel.includes("..")

  const hasPrev = Boolean(prevAccount && (prevAccount.cookie || prevAccount.accessToken || prevAccount.refreshToken))
  const hasNext = Boolean(nextAccount && (nextAccount.cookie || nextAccount.accessToken || nextAccount.refreshToken))
  const sameAcc = hasPrev && hasNext && isSameProviderAccount(provider, prevAccount, nextAccount)
  const prevId = hasPrev ? resolveAccountIdentity(provider, prevAccount) || `${provider}:legacy` : ""
  const nextId = hasNext ? resolveAccountIdentity(provider, nextAccount) : ""

  let hiddenFiles = 0
  let restoredFiles = 0
  const records = listRawTransferredRecords()
  const knownProviderPaths = new Set()

  for (const rec of records) {
    if (String(rec?.provider || "") !== provider) continue
    for (const f of Array.isArray(rec.files) ? rec.files : []) {
      const rel = normalizeRelPath(f?.strmPath)
      if (rel) knownProviderPaths.add(rel)
    }
  }

  // 1. Hide active records & disk orphan .strm belonging to the outgoing account when logging out or switching accounts
  if (!sameAcc && (hasPrev || !hasNext)) {
    for (const rec of records) {
      if (String(rec?.provider || "") !== provider) continue
      let targetRec = rec
      if (!targetRec.accountId && !targetRec.hiddenByAccountSwitch && prevId) {
        targetRec = { ...targetRec, accountId: prevId }
      }
      if (hasNext && isRecordOwnedByAccount(targetRec, provider, nextAccount)) {
        continue
      }
      if (targetRec.hiddenByAccountSwitch) {
        if (targetRec !== rec) saveTransferredRecord(targetRec)
        continue
      }

      const updatedFiles = []
      for (const f of Array.isArray(targetRec.files) ? targetRec.files : []) {
        const rel = normalizeRelPath(f?.strmPath)
        let nextFile = { ...f }
        if (rel && inBase(rel)) {
          const check = readPluginStrmIfProviderMatches(rel, provider)
          if (check.exists && check.matches) {
            if (check.content && !nextFile.strmContent) nextFile.strmContent = check.content
            try {
              host.userHome.delete(rel)
              removeEmptyParents(rel, settings.strmBaseDir)
              hiddenFiles += 1
            } catch (err) {
              host.log.warn("account switch: hide .strm failed", { path: rel, error: String(err?.message || err) })
            }
          }
        }
        updatedFiles.push(nextFile)
      }
      saveTransferredRecord({
        ...targetRec,
        accountId: targetRec.accountId || prevId || `${provider}:legacy`,
        hiddenByAccountSwitch: true,
        files: updatedFiles,
      })
    }

    // Archive any unrecorded orphan plugin .strm on disk for this provider under the outgoing account
    const inventory = scanDiskStrmInventory(settings.strmBaseDir)
    if (inventory) {
      const orphanByFolder = new Map()
      for (const [rel, info] of inventory.strmFiles.entries()) {
        if (knownProviderPaths.has(rel) || !inBase(rel)) continue
        const check = readPluginStrmIfProviderMatches(rel, provider)
        if (!check.exists || !check.matches) continue
        const parsed = check.content ? parseStrmSignedParams(check.content) : null
        if (!orphanByFolder.has(info.folderPath)) orphanByFolder.set(info.folderPath, [])
        orphanByFolder.get(info.folderPath).push({
          fid: parsed?.fid || "",
          filename: info.name,
          strmPath: rel,
          strmContent: check.content || "",
        })
        try {
          host.userHome.delete(rel)
          removeEmptyParents(rel, settings.strmBaseDir)
          hiddenFiles += 1
        } catch (err) {
          host.log.warn("account switch: hide orphan .strm failed", { path: rel, error: String(err?.message || err) })
        }
      }
      const archiveOwnerId = prevId || `${provider}:legacy`
      for (const [folderPath, files] of orphanByFolder.entries()) {
        const leafName = folderPath.split("/").pop() || folderPath
        const meta = parseFolderDisplayMeta(leafName)
        const orphanId = `orphan:${archiveOwnerId}:${folderPath}`
        saveTransferredRecord({
          id: orphanId,
          mode: "orphan",
          provider,
          providerLabel: providerLabel(provider),
          accountId: archiveOwnerId,
          hiddenByAccountSwitch: true,
          shareId: "",
          title: meta.title,
          year: meta.year,
          tmdbId: meta.tmdbId,
          mediaType: files.some((s) => /\/Season\s+\d+\//i.test(s.strmPath)) ? "tv" : "movie",
          fileCount: files.length,
          files,
          createdAt: Date.now(),
        })
      }
    }
  }

  // 2. Restore previously hidden records belonging to the newly active account (or upgrade accountId)
  if (hasNext) {
    const latestRecords = listRawTransferredRecords()
    for (const rec of latestRecords) {
      if (String(rec?.provider || "") !== provider) continue
      if (!isRecordOwnedByAccount(rec, provider, nextAccount)) continue

      if (!rec.hiddenByAccountSwitch) {
        if (nextId && rec.accountId !== nextId) {
          saveTransferredRecord({ ...rec, accountId: nextId })
        }
        continue
      }

      for (const f of Array.isArray(rec.files) ? rec.files : []) {
        const rel = normalizeRelPath(f?.strmPath)
        if (!rel || !inBase(rel)) continue
        const dir = rel.split("/").slice(0, -1).join("/")
        let content = ""
        if (f.fid) {
          const suffix = deriveStreamSuffixFromEntry(f)
          content =
            host.serve.signUrl("stream", { provider, fid: f.fid }, { pathSuffix: suffix, permanent: true }) + "\n"
        } else if (f.strmContent) {
          content = String(f.strmContent).endsWith("\n") ? String(f.strmContent) : `${f.strmContent}\n`
        }
        if (!content) continue
        try {
          if (dir) ensureUserHomeDir(dir)
          host.userHome.write(rel, content)
          restoredFiles += 1
        } catch (err) {
          host.log.warn("account switch: restore .strm failed", { path: rel, error: String(err?.message || err) })
        }
      }

      saveTransferredRecord({
        ...rec,
        ...(nextId ? { accountId: nextId } : {}),
        hiddenByAccountSwitch: false,
      })
    }
  }

  let scanned = false
  if (hiddenFiles > 0 || restoredFiles > 0) {
    scanned = triggerCloudLibraryRescan(settings, { createIfMissing: restoredFiles > 0 })
  }
  return { hiddenFiles, restoredFiles, scanned }
}

function fidRemapKvKey(provider, accountId, oldFid) {
  return `${KV_FID_REMAP_PREFIX}${provider}:${accountId || "default"}:${oldFid}`
}

function readFidRemap(provider, accountId, oldFid) {
  const val = readUserKv(fidRemapKvKey(provider, accountId, oldFid), null)
  return val && typeof val === "string" ? val : ""
}

function writeFidRemap(provider, accountId, oldFid, newFid) {
  if (!oldFid || !newFid || oldFid === newFid) return
  writeUserKv(fidRemapKvKey(provider, accountId, oldFid), String(newFid))
}

function deleteFidRemap(provider, accountId, oldFid) {
  if (!oldFid) return
  deleteUserKv(fidRemapKvKey(provider, accountId, oldFid))
}

// Called by the host before the plugin is uninstalled, once per user that has plugin data.
// Removes every .strm this plugin generated for the user (recorded transfers plus signed .strm
// found on disk), drops the transfer records, then rescans the covering library so the scanner
// removes the corresponding media items.
function cleanupOnUninstall() {
  const settings = normalizeSettings(host.settings.all())
  const targets = new Set()
  const base = normalizeRelPath(settings.strmBaseDir)
  const inBase = (rel) => rel.startsWith(`${base}/`) && rel.toLowerCase().endsWith(".strm") && !rel.includes("..")
  const records = listRawTransferredRecords()
  for (const rec of records) {
    for (const f of Array.isArray(rec?.files) ? rec.files : []) {
      const rel = normalizeRelPath(f?.strmPath)
      if (rel && inBase(rel)) targets.add(rel)
    }
  }
  const inventory = scanDiskStrmInventory(settings.strmBaseDir)
  if (inventory) {
    for (const rel of inventory.strmFiles.keys()) {
      if (!targets.has(rel) && inBase(rel) && isPluginStrm(rel)) targets.add(rel)
    }
  }

  let removed = 0
  for (const rel of targets) {
    try {
      host.userHome.delete(rel)
      removed += 1
      removeEmptyParents(rel, settings.strmBaseDir)
    } catch (err) {
      host.log.warn("uninstall: delete .strm failed", { path: rel, error: String(err?.message || err) })
    }
  }
  for (const rec of records) {
    if (rec?.id) removeTransferredRecordKv(rec.id)
  }
  if (typeof host.kv?.list === "function") {
    try {
      const remaps = host.kv.list({ scope: "user", prefix: KV_FID_REMAP_PREFIX, limit: 200 })
      for (const entry of remaps?.items || []) {
        if (entry?.key) deleteUserKv(entry.key)
      }
    } catch {
      // ignore
    }
  }

  let scanned = false
  if (removed > 0) {
    try {
      scanned = Boolean(scanCoveringLibrary(settings))
    } catch (err) {
      host.log.warn("uninstall: library scan failed", { error: String(err?.message || err) })
    }
  }
  return { removed, scanned }
}

export default {
  hooks: {
    // Plain uninstall keeps every business record so a reinstall restores playback;
    // only "delete plugin data" (purge) removes the generated .strm files and records.
    async onUninstall(payload) {
      if (payload?.purge !== true) return { removed: 0, scanned: false, kept: true }
      return cleanupOnUninstall()
    },
  },
  actions: {
    async getAccounts() {
      return {
        accounts: getAccountStatuses(),
        activeJobs: listActiveTransferJobs(),
        activeSyncJobs: listActiveSyncJobs(),
      }
    },

    async listRemoteFolders(payload) {
      const provider = String(payload?.provider || "").trim()
      const parentId = String(payload?.parentId || "").trim()
      const account = requireLoggedInAccount(provider)
      const settings = normalizeSettings(host.settings.all())
      const folders = await listProviderRemoteFolders(
        provider,
        account,
        parentId,
        settings.transferRootDir
      )
      return { folders }
    },

    async startFolderSync(payload) {
      const provider = String(payload?.provider || "").trim()
      const folderId = String(payload?.folderId || "").trim()
      const folderName = String(payload?.folderName || "").trim()
      requireLoggedInAccount(provider)
      if (isProviderRootFolder(provider, folderId)) {
        throw new Error("请选择要同步的文件夹")
      }
      return host.jobs.start({
        jobId: "syncFolder",
        dedupeKey: `sync:${provider}`,
        input: {
          mode: "sync",
          provider,
          folderId,
          folderName,
        },
      })
    },

    async getSyncJob(payload) {
      const runId = String(payload?.runId || "").trim()
      const provider = String(payload?.provider || "").trim()
      const jobs = host.jobs.list({ jobId: "syncFolder", limit: 20 }) || []
      let job = null
      if (runId) {
        job = jobs.find((j) => j.id === runId) || null
      } else if (provider) {
        job =
          jobs.find(
            (j) =>
              String(j?.input?.provider || "") === provider &&
              (j.status === "queued" || j.status === "running")
          ) || null
      }
      return { job }
    },

    async cancelSyncJob(payload) {
      const runId = String(payload?.runId || "").trim()
      if (!runId) throw new Error("缺少 runId")
      return { status: host.jobs.cancel(runId) }
    },

    async startQRLogin(payload) {
      const provider = String(payload?.provider || "").trim()
      if (!isSupportedProvider(provider)) throw new Error(`不支持的网盘类型: ${provider}`)
      let qr
      if (provider === "quark") qr = await startQuarkQRLogin()
      else if (provider === "115") qr = await startPan115QRLogin()
      else if (provider === "guangya") qr = await startGuangyaQRLogin()
      else throw new Error(`不支持的扫码网盘类型: ${provider}`)

      const sessionId = host.crypto.randomHex(12)
      writeUserKv(`${KV_QR_PREFIX}${sessionId}`, qr, 360)
      return {
        sessionId,
        provider,
        qrImageDataUri: qr.qrImageDataUri,
        qrContent: qr.qrContent,
        status: "pending",
        message: qr.message,
      }
    },

    async pollQRLogin(payload) {
      const sessionId = String(payload?.sessionId || "").trim()
      if (!sessionId) throw new Error("缺少 sessionId")
      const session = readUserKv(`${KV_QR_PREFIX}${sessionId}`)
      if (!session) return { status: "expired", message: "二维码会话已过期" }

      let res
      if (session.provider === "quark") res = await pollQuarkQRLogin(session)
      else if (session.provider === "115") res = await pollPan115QRLogin(session)
      else if (session.provider === "guangya") res = await pollGuangyaQRLogin(session)
      else return { status: "error", message: "不支持的扫码协议" }

      if (res.status === "confirmed" && res.account) {
        const prevAcc = getProviderAccount(session.provider)
        const status = saveAccount(session.provider, res.account)
        const nextAcc = getProviderAccount(session.provider)
        reconcileProviderAccountVisibility(session.provider, prevAcc, nextAcc)
        deleteUserKv(`${KV_QR_PREFIX}${sessionId}`)
        return { status: "confirmed", message: res.message, account: status, accounts: getAccountStatuses() }
      }
      if (res.status === "expired" || res.status === "cancelled" || res.status === "error") {
        deleteUserKv(`${KV_QR_PREFIX}${sessionId}`)
      }
      return res
    },

    async importCookie(payload) {
      const provider = String(payload?.provider || "").trim()
      const credential = String(payload?.cookie || payload?.token || "").trim()
      const refreshToken = String(payload?.refreshToken || "").trim()
      if (!isSupportedProvider(provider)) {
        return { ok: false, error: `不支持的网盘类型: ${provider}` }
      }

      const cleanCred = sanitizeManualCredential(provider, credential)
      const cleanRefresh = refreshToken ? sanitizeManualCredential("guangya", refreshToken) : ""
      if (!cleanCred && !(provider === "guangya" && cleanRefresh)) {
        return { ok: false, error: INVALID_CREDENTIAL_MESSAGE }
      }

      const prevAcc = getProviderAccount(provider)
      try {
        let account
        if (provider === "quark") account = await verifyQuarkCookie(cleanCred)
        else if (provider === "115") account = await verifyPan115Cookie(cleanCred)
        else account = await verifyGuangyaToken(cleanCred, cleanRefresh)
        const saved = saveAccount(provider, account)
        const nextAcc = getProviderAccount(provider)
        reconcileProviderAccountVisibility(provider, prevAcc, nextAcc)
        return { ok: true, ...saved, accounts: getAccountStatuses() }
      } catch (err) {
        return { ok: false, error: formatCredentialImportError(err) }
      }
    },

    async logoutAccount(payload) {
      const provider = String(payload?.provider || "").trim()
      const prevAcc = getProviderAccount(provider)
      cancelProviderSyncJobs(provider)
      removeProviderAccount(provider)
      reconcileProviderAccountVisibility(provider, prevAcc, null)
      return { ok: true, accounts: getAccountStatuses(), activeSyncJobs: listActiveSyncJobs() }
    },

    async refreshAccounts() {
      const quarkAcc = getProviderAccount("quark")
      if (quarkAcc?.cookie) {
        try {
          saveAccount("quark", await verifyQuarkCookie(quarkAcc.cookie))
        } catch {
          // ignore
        }
      }
      const pan115Acc = getProviderAccount("115")
      if (pan115Acc?.cookie) {
        try {
          saveAccount("115", await verifyPan115Cookie(pan115Acc.cookie, pan115Acc.nickname || ""))
        } catch {
          // ignore
        }
      }
      const guangyaAcc = getProviderAccount("guangya")
      if (guangyaAcc?.accessToken || guangyaAcc?.refreshToken) {
        try {
          saveAccount("guangya", await verifyGuangyaToken(guangyaAcc.accessToken || "", guangyaAcc.refreshToken || ""))
        } catch {
          // ignore
        }
      }
      return { accounts: getAccountStatuses() }
    },

    async search(payload) {
      const rawKeyword = String(payload?.keyword || "").trim()
      const driveFilter = String(payload?.driveType || "all").trim()
      const sort = String(payload?.sort || "default").trim()
      const page = Math.max(1, Number(payload?.page) || 1)
      const cursor = payload?.cursor && typeof payload.cursor === "object" ? payload.cursor : null
      const accounts = getAccountStatuses()
      const activeJobs = listActiveTransferJobs()
      if (!rawKeyword) return { items: [], hasMore: false, nextCursor: null, accounts, activeJobs }

      const settings = normalizeSettings(host.settings.all())
      const reconciledList = getReconciledTransferredList(settings)
      const importedMedia = page <= 1 ? buildImportedDriveMediaCatalog(reconciledList) : undefined
      const transferredByShareKey = new Map()
      for (const rec of reconciledList) {
        if (rec.provider && rec.shareId) {
          const sk = canonicalShareKey(rec.provider, rec.shareId)
          if (sk && !transferredByShareKey.has(sk)) transferredByShareKey.set(sk, rec)
        }
      }

      // Direct share link pasted into search box -> synthesize a ready-to-import poster card.
      const directShare = parseShareLink(rawKeyword)
      if (directShare) {
        const directDriveCounts = {
          all: 1,
          quark: directShare.provider === "quark" ? 1 : 0,
          "115": directShare.provider === "115" ? 1 : 0,
          guangya: directShare.provider === "guangya" ? 1 : 0,
        }
        if (driveFilter !== "all" && driveFilter !== directShare.provider) {
          return {
            items: [],
            ...(importedMedia !== undefined ? { importedMedia } : {}),
            total: 1,
            hasMore: false,
            nextCursor: null,
            driveCounts: directDriveCounts,
            accounts,
            activeJobs,
          }
        }
        const sk = canonicalShareKey(directShare.provider, directShare.shareId)
        const existing = sk ? transferredByShareKey.get(sk) : null
        const directTitle = existing?.title || directShare.title || `${providerLabel(directShare.provider)}分享链接`
        const directItem = {
          shareKey: sk || `${directShare.provider}:${directShare.shareId}`,
          title: directTitle,
          displayTitle: directTitle,
          link: directShare.rawUrl,
          password: directShare.password || "",
          driveType: directShare.provider,
          driveLabel: providerLabel(directShare.provider),
          shareId: directShare.shareId,
          tags: ["分享链接"],
          channel: "直接链接",
          isDirectLink: true,
          transferred: existing
            ? { id: existing.id, title: existing.title, mediaId: Number(existing.mediaId || 0) }
            : null,
        }
        const items = enrichItemsWithPosters([directItem], existing?.title || directShare.title || "")
        return {
          items,
          ...(importedMedia !== undefined ? { importedMedia } : {}),
          total: items.length,
          hasMore: false,
          nextCursor: null,
          driveCounts: {
            all: 1,
            quark: directShare.provider === "quark" ? 1 : 0,
            "115": directShare.provider === "115" ? 1 : 0,
            guangya: directShare.provider === "guangya" ? 1 : 0,
          },
          accounts,
          activeJobs,
        }
      }

      const effectiveKeyword = resolveExternalSearchKeyword(rawKeyword)
      const resolvedMedia = page <= 1 ? resolveSearchTargetMetadata(effectiveKeyword) : null
      const settingsRev = Number(host?.context?.settingsRevision || 1)
      const searchCacheKey = `cloud:search:v7:${settingsRev}:${effectiveKeyword.toLowerCase()}:p${page}`
      let baseResult = readCacheJson(searchCacheKey)
      if (!baseResult || !Array.isArray(baseResult.items)) {
        const fresh = await searchCloudResources({
          keyword: effectiveKeyword,
          pansouUrl: settings.pansouUrl,
          enableMelost: settings.enableMelost,
          enableTelegram: settings.enableTelegram,
          telegramChannels: settings.telegramChannelList,
          driveFilter: "all",
          sort: "default",
          page,
          cursor,
          isDeadLink: isShareDeadLink,
          resolvedMedia,
          verifyShares: true,
          verifyAccounts: {
            quark: getProviderAccount("quark"),
            "115": getProviderAccount("115"),
            guangya: getProviderAccount("guangya"),
          },
        })
        const freshItems = Array.isArray(fresh.items) ? fresh.items : []
        baseResult = {
          items: freshItems,
          hasMore: Boolean(fresh.hasMore),
          nextCursor: fresh.nextCursor || null,
          tgCooldownSkipped: Boolean(fresh.tgCooldownSkipped),
          aliasQueries: Array.isArray(fresh.aliasQueries) ? fresh.aliasQueries : [],
        }
        writeCacheJson(searchCacheKey, baseResult, SEARCH_CACHE_TTL_SEC)
      }

      const aliveItems = baseResult.items.filter(
        (it) => it && it.shareKey && !it.warning && !isShareDeadLink(it.driveType, it.shareId)
      )
      const driveCounts = { all: aliveItems.length, quark: 0, "115": 0, guangya: 0 }
      for (const hit of aliveItems) {
        if (hit.driveType && Object.prototype.hasOwnProperty.call(driveCounts, hit.driveType)) {
          driveCounts[hit.driveType] += 1
        }
      }

      let filtered =
        driveFilter && driveFilter !== "all"
          ? aliveItems.filter((it) => it.driveType === driveFilter)
          : aliveItems

      if (transferredByShareKey.size > 0) {
        filtered = filtered.map((it) => {
          const matched = transferredByShareKey.get(it.shareKey)
          if (!matched) return it
          return {
            ...it,
            transferred: true,
            transferredId: matched.id,
            mediaId: matched.mediaId || 0,
            mediaItemType: matched.mediaItemType || "",
          }
        })
      }

      const sorted = sortCloudSearchResults(
        filtered,
        sort,
        effectiveKeyword,
        resolvedMedia,
        Array.isArray(baseResult.aliasQueries) ? baseResult.aliasQueries : []
      ).slice(0, 120)
      const enrichedItems = enrichItemsFromPosterCacheOnly(sorted, effectiveKeyword)
      return {
        items: enrichedItems,
        ...(importedMedia !== undefined ? { importedMedia } : {}),
        hasMore: Boolean(baseResult.hasMore),
        nextCursor: baseResult.nextCursor || null,
        tgCooldownSkipped: Boolean(baseResult.tgCooldownSkipped),
        driveCounts,
        accounts,
        activeJobs,
        ...(effectiveKeyword !== rawKeyword ? { resolvedKeyword: effectiveKeyword } : {}),
      }
    },

    async resolvePosters(payload) {
      const rawItems = Array.isArray(payload?.items) ? payload.items.slice(0, MAX_POSTER_LOOKUPS_PER_SEARCH) : []
      const fallbackKeyword = String(payload?.keyword || "").trim()
      if (rawItems.length === 0) return { posters: {} }
      const enriched = enrichItemsWithPosters(rawItems, fallbackKeyword)
      const posters = {}
      for (const item of enriched) {
        const key = String(item?.shareKey || "").trim()
        if (!key) continue
        if (item.poster || item.displayTitle || item.year || item.tmdbId) {
          posters[key] = {
            poster: String(item.poster || ""),
            displayTitle: String(item.displayTitle || ""),
            year: Number(item.year || 0) || 0,
            ...(Number(item.tmdbId || 0) > 0 ? { tmdbId: Number(item.tmdbId) } : {}),
          }
        }
      }
      return { posters }
    },

    async startTransfer(payload) {
      const link = String(payload?.link || "").trim()
      const password = String(payload?.password || "").trim()
      const customTitle = String(payload?.title || "").trim()
      const parsed = parseShareLink(link, password)
      if (!parsed) throw new Error("无法识别的网盘分享链接（目前支持夸克、115、光鸭）")

      const account = getProviderAccount(parsed.provider)
      if (!account || (!account.cookie && !account.accessToken && !account.refreshToken)) {
        const err = new Error(`请先登录 ${providerLabel(parsed.provider)}`)
        err.code = "AUTH_REQUIRED"
        throw err
      }
      return host.jobs.start({
        jobId: "transfer",
        dedupeKey: `${parsed.provider}:${parsed.shareId}`,
        input: {
          mode: "share",
          provider: parsed.provider,
          shareId: parsed.shareId,
          password: parsed.password,
          rawUrl: parsed.rawUrl,
          title: customTitle,
        },
      })
    },

    async getTransferJob(payload) {
      const runId = String(payload?.runId || "").trim()
      const jobs = host.jobs.list({ jobId: "transfer", limit: 30 }) || []
      const job = runId ? jobs.find((j) => j.id === runId) || null : null
      if (job && job.status === "done" && job.result && !job.result.mediaId) {
        const settings = normalizeSettings(host.settings.all())
        const hydrated = hydrateItemsWithHostMedia([job.result], settings.strmBaseDir)[0]
        if (hydrated?.mediaId) {
          return { job: { ...job, result: { ...job.result, mediaId: hydrated.mediaId } } }
        }
      }
      return { job }
    },

    async cancelTransfer(payload) {
      const runId = String(payload?.runId || "").trim()
      if (!runId) throw new Error("缺少 runId")
      return { status: host.jobs.cancel(runId) }
    },
  },
  jobs: {
    transfer: {
      maxConcurrent: 2,
      maxDurationSec: 3600,
      async run({ jobRunId, input, resume }) {
        const checkCancelled = () => {
          if (host.context?.isCancelled?.()) throw new Error("任务已取消")
        }
        let currentCheckpoint = resume && typeof resume === "object" ? { ...resume } : { stage: "init" }
        const report = (progress, message, checkpointPatch = null) => {
          if (checkpointPatch && typeof checkpointPatch === "object") {
            currentCheckpoint = { ...currentCheckpoint, ...checkpointPatch }
          }
          host.jobs.reportProgress(jobRunId, { progress, message, checkpoint: currentCheckpoint })
        }

        const settings = normalizeSettings(host.settings.all())
        const account = getProviderAccount(input.provider)
        if (!account) throw new Error(`账号未登录: ${providerLabel(input.provider)}`)
        checkCancelled()

        let targetDirId = String(resume?.targetDirId || "")
        let shareTitle = String(input.title || resume?.shareTitle || "")
        let preloadedVideos = []

        if (!targetDirId) {
          const existingLocal = findLiveLocalTransferredRecord(input.provider, input.shareId, settings, account)
          if (existingLocal) {
            report(80, "检测到本地已有片源，正在恢复云盘媒体库索引...", {
              stage: "scanning_library",
              fileCount: existingLocal.fileCount,
            })
            let libraryId = 0
            try {
              libraryId = Number(ensureAndScanCloudLibrary(settings)?.id || 0)
            } catch (err) {
              host.log.warn("ensureAndScan failed", { error: String(err?.message || err) })
            }
            const activeAccountId = resolveAccountIdentity(input.provider, getProviderAccount(input.provider) || account)
            const refreshedRecord = {
              ...existingLocal,
              ...(activeAccountId ? { accountId: activeAccountId } : {}),
              ...(input.password && !existingLocal.password ? { password: String(input.password) } : {}),
              ...(input.rawUrl && !existingLocal.rawUrl ? { rawUrl: String(input.rawUrl) } : {}),
              libraryId: libraryId || Number(existingLocal.libraryId || 0),
              createdAt: existingLocal.createdAt || Date.now(),
            }
            saveTransferredRecord(refreshedRecord)
            report(95, "正在等待影视媒体库索引...", { stage: "indexing_media" })
            const hydratedLocal = waitForHydratedMedia(refreshedRecord, settings, checkCancelled, 15, 400)
            report(100, `完成：已恢复 ${refreshedRecord.fileCount} 个 .strm 媒体库索引`, {
              stage: "done",
              fileCount: refreshedRecord.fileCount,
            })
            return hydratedLocal
          }
        }

        const transferOutcome = await executeProviderShareTransferAndList({
          provider: input.provider,
          account,
          settings,
          shareId: input.shareId,
          password: input.password,
          title: input.title,
          resumeTargetDirId: targetDirId,
          resumeShareTitle: shareTitle,
          preloadedVideos,
          checkCancelled,
          report,
        })
        targetDirId = transferOutcome.targetDirId
        shareTitle = transferOutcome.shareTitle
        const videos = transferOutcome.videos

        checkCancelled()
        report(58, "正在校验网盘播放直链可用性...", { stage: "preflight_stream", videoCount: videos.length })
        await preflightVerifyTransferredVideos(input.provider, videos)

        checkCancelled()
        report(65, `找到 ${videos.length} 个视频，正在匹配元数据并生成 .strm...`, {
          stage: "writing_strm",
          videoCount: videos.length,
        })

        const usedPaths = new Set()
        let writtenCount = 0
        const writeOutcome = writeClassifiedVideosGroup(input.provider, settings, shareTitle, videos, checkCancelled, usedPaths, () => {
          writtenCount += 1
          if (writtenCount % 10 === 0) {
            const pct = Math.min(92, 65 + Math.round((writtenCount / Math.max(1, videos.length)) * 27))
            report(pct, `已写入 ${writtenCount}/${videos.length} 个 .strm...`, { writtenCount })
          }
        })

        let libraryId = 0
        try {
          libraryId = Number(ensureAndScanCloudLibrary(settings)?.id || 0)
        } catch (err) {
          host.log.warn("ensureAndScan failed", { error: String(err?.message || err) })
        }

        const latestAccount = getProviderAccount(input.provider) || account
        const accountId = resolveAccountIdentity(input.provider, latestAccount)
        const record = {
          id: jobRunId,
          mode: "share",
          provider: input.provider,
          providerLabel: providerLabel(input.provider),
          ...(accountId ? { accountId } : {}),
          shareId: input.shareId,
          ...(input.password ? { password: String(input.password) } : {}),
          ...(input.rawUrl ? { rawUrl: String(input.rawUrl) } : {}),
          title: writeOutcome.title || shareTitle,
          year: writeOutcome.year,
          tmdbId: writeOutcome.tmdbId,
          mediaType: writeOutcome.mediaType,
          libraryId,
          fileCount: writeOutcome.writtenFiles.length,
          files: writeOutcome.writtenFiles,
          createdAt: Date.now(),
        }
        saveTransferredRecord(record)
        report(95, "正在等待影视媒体库索引...", { stage: "indexing_media" })
        const hydratedRecord = waitForHydratedMedia(record, settings, checkCancelled, 10, 350)
        report(100, `完成：已生成 ${writeOutcome.writtenFiles.length} 个 .strm 并触发媒体库扫描`, {
          stage: "done",
          fileCount: writeOutcome.writtenFiles.length,
        })
        return hydratedRecord
      },
    },

    syncFolder: {
      maxConcurrent: 1,
      maxDurationSec: 3600,
      async run({ jobRunId, input, resume }) {
        const checkCancelled = () => {
          if (host.context?.isCancelled?.()) throw new Error("任务已取消")
        }
        let currentCheckpoint =
          resume && typeof resume === "object" ? { ...resume } : { stage: "init" }
        let lastProgress = 0
        const report = (progress, message, checkpointPatch = null) => {
          const safeProgress = Math.max(lastProgress, Math.min(100, Math.round(Number(progress) || 0)))
          lastProgress = safeProgress
          if (checkpointPatch && typeof checkpointPatch === "object") {
            currentCheckpoint = { ...currentCheckpoint, ...checkpointPatch }
          }
          host.jobs.reportProgress(jobRunId, {
            progress: safeProgress,
            message,
            checkpoint: currentCheckpoint,
          })
        }

        const provider = String(input?.provider || "").trim()
        const folderId = String(input?.folderId || "").trim()
        const folderName = String(input?.folderName || "").trim()
        const settings = normalizeSettings(host.settings.all())
        const account = requireLoggedInAccount(provider)
        if (isProviderRootFolder(provider, folderId)) {
          throw new Error("请选择要同步的文件夹")
        }
        checkCancelled()

        report(5, `正在读取${providerLabel(provider)}目录…`, {
          stage: "scanning_remote",
          provider,
          folderId,
          folderName,
        })

        const { existingFids, existingPathByFid, usedPaths, recordsById } =
          collectExistingProviderSyncState(provider, settings)
        const { groups, truncated } = await scanSyncFolderGroups(
          provider,
          account,
          folderId,
          folderName,
          checkCancelled,
          report
        )

        if (groups.length === 0) {
          const emptyResult = {
            provider,
            folderId,
            folderName,
            syncedGroups: 0,
            syncedFiles: 0,
            skippedGroups: 0,
            failedGroups: 0,
            truncated,
          }
          report(100, "在所选目录中未找到可同步的视频文件", { stage: "done" })
          return emptyResult
        }

        let syncedGroups = 0
        let syncedFiles = 0
        let skippedGroups = 0
        let failedGroups = 0
        let filesSinceLastScan = 0
        let libraryEnsured = false
        const hadCoveringLibrary = Boolean(findCoveringCloudLibrary(settings))
        const writeOptions = {
          skipExistingFids: existingFids,
          existingPathByFid,
          skipTmdbLookup: true,
        }

        for (let i = 0; i < groups.length; i++) {
          checkCancelled()
          const group = groups[i]
          const hasNewVideo = group.videos.some((v) => !existingFids.has(String(v?.fid || "")))
          if (!hasNewVideo) {
            skippedGroups += 1
            continue
          }

          const pct = Math.min(92, 36 + Math.round(((i + 1) / groups.length) * 56))
          report(pct, `正在同步 (${i + 1}/${groups.length})：${group.title}`, {
            stage: "writing_strm",
            processedGroups: i,
            totalGroups: groups.length,
            syncedGroups,
            syncedFiles,
            skippedGroups,
          })

          try {
            const writeOutcome = writeClassifiedVideosGroup(
              provider,
              settings,
              group.title,
              group.videos,
              checkCancelled,
              usedPaths,
              null,
              writeOptions
            )
            if (writeOutcome.writtenFiles.length > 0) {
              syncedGroups += 1
              syncedFiles += writeOutcome.writtenFiles.length
              for (const wf of writeOutcome.writtenFiles) {
                if (wf?.fid) {
                  existingFids.add(String(wf.fid))
                  if (wf.strmPath) existingPathByFid.set(String(wf.fid), normalizeRelPath(wf.strmPath))
                }
              }
              const latestAccount = getProviderAccount(provider) || account
              const accountId = resolveAccountIdentity(provider, latestAccount)
              const recId = syncGroupRecordId(provider, folderId, group.groupKey)
              const prevRec = recordsById.get(recId)
              const mergedFiles = mergeSyncRecordFiles(prevRec?.files, writeOutcome.writtenFiles)
              const savedRec = {
                id: recId,
                mode: "sync",
                provider,
                providerLabel: providerLabel(provider),
                ...(accountId ? { accountId } : {}),
                shareId: "",
                sourceFolderId: folderId,
                sourceFolderName: folderName,
                title: writeOutcome.title || group.title,
                year: writeOutcome.year || prevRec?.year || 0,
                tmdbId: writeOutcome.tmdbId || prevRec?.tmdbId || 0,
                mediaType: writeOutcome.mediaType || prevRec?.mediaType || "movie",
                libraryId: Number(prevRec?.libraryId || 0),
                fileCount: mergedFiles.length,
                files: mergedFiles,
                createdAt: Date.now(),
              }
              saveTransferredRecord(savedRec)
              recordsById.set(recId, savedRec)
              filesSinceLastScan += writeOutcome.writtenFiles.length
              const shouldCreateLibraryImmediately = !hadCoveringLibrary && !libraryEnsured
              if (shouldCreateLibraryImmediately || filesSinceLastScan >= 25) {
                filesSinceLastScan = 0
                try {
                  if (ensureAndScanCloudLibrary(settings)) {
                    libraryEnsured = true
                    if (shouldCreateLibraryImmediately) {
                      report(pct, `正在同步 (${i + 1}/${groups.length})：${group.title}`, {
                        libraryEnsured: true,
                      })
                    }
                  }
                } catch (err) {
                  host.log.warn("syncFolder: incremental ensureAndScan failed", {
                    error: String(err?.message || err),
                  })
                }
              }
            } else {
              skippedGroups += 1
            }
          } catch (err) {
            if (host.context?.isCancelled?.() || String(err?.message || "").includes("任务已取消")) {
              throw err
            }
            failedGroups += 1
            host.log.warn("syncFolder: group write failed", {
              provider,
              folderId,
              title: group.title,
              error: String(err?.message || err),
            })
          }
        }

        const missingCoveringLibrary = skippedGroups > 0 && !findCoveringCloudLibrary(settings)
        if (filesSinceLastScan > 0 || missingCoveringLibrary) {
          report(95, "正在触发媒体库扫描入库…", {
            stage: "scanning_library",
            syncedGroups,
            syncedFiles,
            skippedGroups,
          })
          try {
            if (ensureAndScanCloudLibrary(settings)) {
              libraryEnsured = true
            }
          } catch (err) {
            host.log.warn("syncFolder: ensureAndScan failed", {
              error: String(err?.message || err),
            })
          }
        }

        const summary = {
          provider,
          folderId,
          folderName,
          syncedGroups,
          syncedFiles,
          skippedGroups,
          failedGroups,
          libraryEnsured,
          truncated,
        }
        const finalMsg =
          syncedFiles > 0
            ? `已同步 ${syncedGroups} 部影片（${syncedFiles} 个文件），正在后台入库`
            : skippedGroups > 0
              ? `所选目录中的 ${skippedGroups} 部影片均已同步`
              : "在所选目录中未找到可同步的视频文件"
        report(100, finalMsg, { stage: "done", ...summary })
        return summary
      },
    },
  },

  serve: {
    async stream(req) {
      const provider = String(req.query?.provider || "").trim()
      const fid = String(req.query?.fid || "").trim()
      if (!provider || !fid) return { kind: "body", status: 400, contentType: "text/plain", body: "missing provider or fid" }
      if (!isSupportedProvider(provider)) {
        return { kind: "body", status: 400, contentType: "text/plain", body: "unsupported provider" }
      }

      const account = getProviderAccount(provider)
      if (!account) return { kind: "body", status: 401, contentType: "text/plain", body: "cloud account not logged in" }

      const clientUA = req.headers?.["user-agent"] || req.headers?.["User-Agent"] || ""
      const acctId = resolveAccountIdentity(provider, account)
      const remappedFid = readFidRemap(provider, acctId, fid)
      const candidateFid = remappedFid || fid

      let streamInfo
      try {
        streamInfo = await resolveProviderStreamInfo(provider, account, candidateFid, clientUA)
      } catch (err) {
        if (!isCloudFileMissingError(err)) {
          throw err
        }
        if (remappedFid) {
          deleteFidRemap(provider, acctId, fid)
        }
        streamInfo = await healDeletedCloudStreamFile(provider, getProviderAccount(provider) || account, fid, clientUA)
      }

      const settings = normalizeSettings(host.settings.all())
      if (provider === "quark" || settings.preferProxyStream) {
        return { kind: "proxyStream", url: streamInfo.url, headers: streamInfo.headers, cacheTtlSec: 300 }
      }
      return { kind: "redirect", url: streamInfo.url }
    },
  },
}

const RE_CLOUD_FILE_MISSING =
  /file\s*not\s*found|文件不存在|资源不存在|目标不存在|目录不存在|已删除|已被删除|文件已失效|not\s*exist|invalid\s*pickcode/i
const RE_CLOUD_NON_MISSING_GUARD =
  /cookie|token|未登录|登录|空间不足|容量|大小超过限制|开通会员|非会员|401|403|429|频繁|限流/i

function isCloudFileMissingError(err) {
  const msg = String(err?.message || err || "").trim()
  if (!msg || RE_CLOUD_NON_MISSING_GUARD.test(msg)) return false
  return RE_CLOUD_FILE_MISSING.test(msg)
}

async function resolveProviderStreamInfo(provider, account, fid, clientUA = "") {
  let streamInfo
  if (provider === "quark") streamInfo = await getQuarkDownloadUrl(account, fid)
  else if (provider === "115") streamInfo = await getPan115DownloadUrl(account, fid, clientUA)
  else if (provider === "guangya") streamInfo = await getGuangyaDownloadUrl(account, fid)
  else throw new Error(`不支持的网盘类型: ${provider}`)

  if (streamInfo.updatedCookie && streamInfo.updatedCookie !== account.cookie) {
    patchAccount(provider, { cookie: streamInfo.updatedCookie, updatedAt: Date.now() })
  } else if (streamInfo.updatedAccount) {
    patchAccount(provider, {
      accessToken: streamInfo.updatedAccount.accessToken,
      refreshToken: streamInfo.updatedAccount.refreshToken,
      updatedAt: streamInfo.updatedAccount.updatedAt || Date.now(),
    })
  }
  return streamInfo
}

async function preflightVerifyTransferredVideos(provider, videos) {
  if (!Array.isArray(videos) || videos.length === 0) return
  let probeVideo = videos[0]
  let maxSize = Number(probeVideo?.size || 0)
  for (const v of videos) {
    const sz = Number(v?.size || 0)
    if (sz > maxSize && v?.fid) {
      maxSize = sz
      probeVideo = v
    }
  }
  if (!probeVideo?.fid) return
  const latestAcc = getProviderAccount(provider)
  if (!latestAcc) throw new Error(`账号未登录: ${providerLabel(provider)}`)
  await resolveProviderStreamInfo(provider, latestAcc, probeVideo.fid, "")
}

async function executeProviderShareTransferAndList({
  provider,
  account,
  settings,
  shareId,
  password = "",
  title = "",
  resumeTargetDirId = "",
  resumeShareTitle = "",
  preloadedVideos = [],
  checkCancelled = () => {},
  report = () => {},
}) {
  let targetDirId = String(resumeTargetDirId || "")
  let shareTitle = String(title || resumeShareTitle || "")
  let videos = Array.isArray(preloadedVideos) ? preloadedVideos : []
  let targetDirWasEmpty = false
  let quarkTaskDone = true

  if (!targetDirId) {
    report(10, `正在转存到${providerLabel(provider)}...`, {
      stage: "transferring",
      provider,
      shareId,
    })
    let transferRes
    try {
      if (provider === "quark") {
        const prevQuarkCookie = account.cookie
        transferRes = await transferQuarkShare(account, {
          shareId,
          password,
          rootDirName: settings.transferRootDir,
          title,
        })
        targetDirId = String(transferRes.targetDirFid || "")
        targetDirWasEmpty = Boolean(transferRes.targetDirWasEmpty)
        quarkTaskDone = transferRes.taskDone !== false
        const quarkPatch = {}
        if (account.cookie && account.cookie !== prevQuarkCookie) {
          quarkPatch.cookie = account.cookie
          quarkPatch.updatedAt = Date.now()
        }
        if (transferRes.rootFid && (account.transferRootFid !== transferRes.rootFid || account.transferRootName !== transferRes.rootDirName)) {
          quarkPatch.transferRootFid = transferRes.rootFid
          quarkPatch.transferRootName = transferRes.rootDirName
        }
        if (Object.keys(quarkPatch).length > 0) {
          patchAccount("quark", quarkPatch)
        }
      } else if (provider === "115") {
        transferRes = await transferPan115Share(account, {
          shareId,
          password,
          rootDirName: settings.transferRootDir,
          title,
        })
        targetDirId = String(transferRes.targetDirId || "")
        if (transferRes.rootCid && (account.transferRootCid !== transferRes.rootCid || account.transferRootName !== transferRes.rootDirName)) {
          patchAccount("115", { transferRootCid: transferRes.rootCid, transferRootName: transferRes.rootDirName })
        }
      } else if (provider === "guangya") {
        const prevToken = account.accessToken
        transferRes = await transferGuangyaShare(account, {
          shareId,
          password,
          rootDirName: settings.transferRootDir,
          title,
        })
        targetDirId = String(transferRes.targetDirId || "")
        const patch = {}
        if (account.accessToken !== prevToken) {
          patch.accessToken = account.accessToken
          patch.refreshToken = account.refreshToken
          patch.updatedAt = account.updatedAt || Date.now()
        }
        if (transferRes.rootId && (account.transferRootId !== transferRes.rootId || account.transferRootName !== transferRes.rootDirName)) {
          patch.transferRootId = transferRes.rootId
          patch.transferRootName = transferRes.rootDirName
        }
        if (Object.keys(patch).length > 0) patchAccount("guangya", patch)
      } else {
        throw new Error("该网盘暂未启用转存协议")
      }
    } catch (err) {
      const msg = String(err?.message || err)
      if (shouldMarkDeadLinkOnError(msg)) markShareDeadLink(provider, shareId, msg)
      throw err
    }
    shareTitle = title || transferRes.shareTitle || ""
    videos = Array.isArray(transferRes.existingVideos) ? transferRes.existingVideos : []
  }

  checkCancelled()
  report(35, "网盘转存完成，正在扫描视频文件...", { stage: "transferred", targetDirId, shareTitle })

  const latestAcc = getProviderAccount(provider) || account
  if (videos.length === 0) {
    if (typeof host.sleep === "function") host.sleep(provider === "115" ? 600 : 300)
    if (provider === "quark") {
      const maxQuarkAttempts = quarkTaskDone ? 2 : 4
      try {
        for (let attempt = 0; attempt < maxQuarkAttempts; attempt++) {
          checkCancelled()
          videos = await listQuarkVideosRecursive(latestAcc, targetDirId)
          if (videos.length > 0) break
          if (attempt < maxQuarkAttempts - 1) {
            report(42 + attempt * 5, "正在等待夸克目录同步...")
            if (typeof host.sleep === "function") host.sleep(900 + attempt * 500)
          }
        }
      } catch (err) {
        if (targetDirWasEmpty && targetDirId) {
          await deleteQuarkFiles(latestAcc.cookie, [targetDirId])
        }
        throw err
      }
      if (videos.length === 0 && targetDirWasEmpty && targetDirId && quarkTaskDone) {
        await deleteQuarkFiles(latestAcc.cookie, [targetDirId])
      }
    } else if (provider === "115") {
      let allFiles = []
      for (let attempt = 0; attempt <= 3; attempt++) {
        checkCancelled()
        allFiles = await listPan115FilesRecursive(latestAcc, targetDirId)
        videos = filterVideoFiles(allFiles)
        if (videos.length > 0) break
        if (attempt < 3) {
          report(45 + attempt * 5, "正在等待 115 目录同步...")
          if (typeof host.sleep === "function") host.sleep(900 + attempt * 500)
        }
      }
      if (videos.length === 0) throw new Error(classifyPan115NonVideoError(allFiles))
    } else if (provider === "guangya") {
      const prevGyToken = latestAcc.accessToken
      const prevGyRefresh = latestAcc.refreshToken
      videos = await listGuangyaVideosRecursive(latestAcc, targetDirId)
      persistGuangyaTokenIfRefreshed(latestAcc, prevGyToken, prevGyRefresh)
    }
  }
  if (videos.length === 0) throw new Error("转存目录中未找到可播放的视频文件")

  return { targetDirId, shareTitle, videos }
}

function matchTransferredFilesToFreshVideos(recFiles, freshVideos) {
  const pairs = []
  const usedIdx = new Set()

  const tryClaim = (predicate) => {
    for (let i = 0; i < freshVideos.length; i++) {
      if (usedIdx.has(i)) continue
      if (predicate(freshVideos[i])) {
        usedIdx.add(i)
        return freshVideos[i]
      }
    }
    return null
  }

  if (recFiles.length === 1 && freshVideos.length === 1) {
    return [{ fileEntry: recFiles[0], freshVideo: freshVideos[0] }]
  }

  // Pass 1: exact filename match
  const unmatched = []
  for (const f of recFiles) {
    const wantName = String(f?.filename || "").trim().toLowerCase()
    const hit = wantName ? tryClaim((v) => String(v?.filename || "").trim().toLowerCase() === wantName) : null
    if (hit) pairs.push({ fileEntry: f, freshVideo: hit })
    else unmatched.push(f)
  }

  // Pass 2: stem or SxxExx match
  for (const f of unmatched) {
    const wantStem = fileStem(f?.filename || "").trim().toLowerCase()
    let hit = wantStem ? tryClaim((v) => fileStem(v?.filename || "").trim().toLowerCase() === wantStem) : null
    if (!hit) {
      const seWant = extractSeasonEpisodeClassified(f?.filename || f?.strmPath || "", "")
      if (seWant.episode > 0) {
        const sWant = seWant.season || 1
        hit = tryClaim((v) => {
          const seCand = extractSeasonEpisodeClassified(v?.filename || "", v?.relDir || "")
          return seCand.episode === seWant.episode && (seCand.season || 1) === sWant
        })
      }
    }
    if (hit) pairs.push({ fileEntry: f, freshVideo: hit })
  }

  return pairs
}

async function healDeletedCloudStreamFile(provider, account, requestedFid, clientUA = "") {
  const settings = normalizeSettings(host.settings.all())
  const acctId = resolveAccountIdentity(provider, account)
  const records = listRawTransferredRecords()

  let matchedRecord = null
  let matchedFileEntry = null
  let matchedSyncOnly = false
  for (const rec of records) {
    if (rec?.hiddenByAccountSwitch) continue
    if (String(rec?.provider || "") !== provider) continue
    if (rec?.accountId && !isRecordOwnedByAccount(rec, provider, account)) continue
    const files = Array.isArray(rec.files) ? rec.files : []
    const hit = files.find(
      (f) =>
        String(f?.fid || "") === requestedFid ||
        (Array.isArray(f?.prevFids) && f.prevFids.includes(requestedFid))
    )
    if (hit) {
      if (!rec?.shareId) {
        if (rec?.mode === "sync") matchedSyncOnly = true
        continue
      }
      matchedRecord = rec
      matchedFileEntry = hit
      break
    }
  }

  if (!matchedRecord || !matchedFileEntry) {
    if (matchedSyncOnly) {
      throw new Error(`${providerLabel(provider)}中的同步文件已被删除，请重新同步目录后再播放`)
    }
    throw new Error(`${providerLabel(provider)}中的转存文件已被删除且无分享源记录，请重新搜索转存后再播放`)
  }

  host.log.info("self-healing deleted cloud file via share re-transfer", {
    provider,
    shareId: matchedRecord.shareId,
    requestedFid,
  })

  const { videos } = await executeProviderShareTransferAndList({
    provider,
    account,
    settings,
    shareId: matchedRecord.shareId,
    password: matchedRecord.password || "",
    title: matchedRecord.title || "",
  })

  const recFiles = Array.isArray(matchedRecord.files) ? matchedRecord.files : []
  const pairs = matchTransferredFilesToFreshVideos(recFiles, videos)
  const newFidByEntry = new Map()
  let targetNewFid = ""

  for (const { fileEntry, freshVideo } of pairs) {
    const newFid = String(freshVideo?.fid || "").trim()
    if (!newFid) continue
    newFidByEntry.set(fileEntry, newFid)
    if (fileEntry.fid) writeFidRemap(provider, acctId, fileEntry.fid, newFid)
    for (const old of fileEntry.prevFids || []) {
      writeFidRemap(provider, acctId, old, newFid)
    }
    if (fileEntry === matchedFileEntry) {
      targetNewFid = newFid
      writeFidRemap(provider, acctId, requestedFid, newFid)
    }
  }

  if (!targetNewFid) {
    throw new Error(`自动补转存完成，但未在分享中找到对应视频文件 (${matchedFileEntry.filename || requestedFid})`)
  }

  const updatedFiles = recFiles.map((f) => {
    const newFid = newFidByEntry.get(f)
    if (!newFid || newFid === f.fid) return f
    const prevFids = [...new Set([...(Array.isArray(f.prevFids) ? f.prevFids : []), f.fid].filter(Boolean))]
    const rel = normalizeRelPath(f.strmPath)
    if (rel) {
      try {
        const exists =
          typeof host.userHome?.stat === "function" ? Boolean(host.userHome.stat(rel)) : true
        if (exists) {
          const suffix = deriveStreamSuffixFromEntry(f)
          const signedUrl = host.serve.signUrl(
            "stream",
            { provider, fid: newFid },
            { pathSuffix: suffix, permanent: true }
          )
          host.userHome.write(rel, signedUrl + "\n")
        }
      } catch {
        // best-effort .strm refresh; fidremap KV already covers immediate & future playback
      }
    }
    return { ...f, fid: newFid, prevFids }
  })

  const latestAcc = getProviderAccount(provider) || account
  const latestAccId = resolveAccountIdentity(provider, latestAcc)
  saveTransferredRecord({
    ...matchedRecord,
    ...(latestAccId ? { accountId: latestAccId } : {}),
    files: updatedFiles,
  })

  return resolveProviderStreamInfo(provider, latestAcc, targetNewFid, clientUA)
}
