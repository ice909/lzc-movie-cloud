export const PROVIDERS = ["quark", "115", "guangya"]

export const PROVIDER_LABELS = {
  quark: "夸克网盘",
  "115": "115网盘",
  guangya: "光鸭云盘",
}

export const DEFAULT_TG_CHANNELS = [
  "Quark_Movies",
  "Lsp115",
  "regengguangya",
  "yunpanquark",
  "Channel_Shares_115",
  "pan_guangya",
  "QukanMovie",
  "vip115hot",
  "guangyapan_episode",
  "FLMdongtianfudi",
  "regeng115",
  "guangya_hdhive",
  "dianying4k",
  "gimy115iso",
  "guangyapindao",
  "SharePanFilms",
  "guoman4K",
  "guangyaya2026",
  "Netdisk_Movies",
  "tgsearchers7",
  "Aliyun_4K_Movies",
  "movielover8888_film3",
  "seedhub_pro",
]

export const DEFAULT_SETTINGS = {
  enableMelost: true,
  enableTelegram: true,
  telegramChannels: DEFAULT_TG_CHANNELS.join("\n"),
  pansouUrl: "",
  transferRootDir: "懒猫影视转存",
  cloudLibraryName: "云盘影视",
  strmBaseDir: "云盘影视",
  preferProxyStream: false,
}

export const VIDEO_EXTENSIONS = new Set([
  ".mp4",
  ".mkv",
  ".avi",
  ".mov",
  ".ts",
  ".m2ts",
  ".rmvb",
  ".wmv",
  ".flv",
  ".webm",
  ".m4v",
])

export function providerLabel(provider) {
  return PROVIDER_LABELS[provider] || String(provider || "")
}

export function isSupportedProvider(provider) {
  return PROVIDERS.includes(provider)
}

export const INVALID_CREDENTIAL_MESSAGE = "登录凭证无效或已过期，请重新获取"
export const CREDENTIAL_NETWORK_ERROR_MESSAGE = "网络连接异常，请稍后重试"

export function sanitizeManualCredential(provider, raw) {
  let cleaned = String(raw || "")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]+/g, "")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
  if (!cleaned) return ""

  if (provider === "guangya") {
    cleaned = cleaned
      .replace(/^authorization\s*:\s*/i, "")
      .replace(/^bearer\s+/i, "")
      .trim()
    if (cleaned.startsWith("{") && cleaned.endsWith("}")) {
      try {
        const parsed = JSON.parse(cleaned)
        const at = String(parsed?.accessToken || parsed?.access_token || "").trim()
        const rt = String(parsed?.refreshToken || parsed?.refresh_token || "").trim()
        if ((at && /^[\x21-\x7e]{6,}$/.test(at)) || (rt && /^[\x21-\x7e]{6,}$/.test(rt))) {
          return cleaned
        }
      } catch {
        return ""
      }
      return ""
    }
    if (!cleaned || !/^[\x21-\x7e]{6,}$/.test(cleaned)) {
      return ""
    }
    return cleaned
  }

  cleaned = cleaned.replace(/^cookie\s*:\s*/i, "").trim()
  if (!cleaned) return ""
  const hasAsciiCookiePair = cleaned
    .split(";")
    .some((part) => /^[A-Za-z0-9_.$@-]+=\S+/.test(part.trim()))
  if (!hasAsciiCookiePair) {
    return ""
  }
  return cleaned
}

export function formatCredentialImportError(err) {
  const raw = String(err?.response?.data?.error || err?.message || err || "").trim()
  if (!raw) return INVALID_CREDENTIAL_MESSAGE
  if (raw === INVALID_CREDENTIAL_MESSAGE || raw === CREDENTIAL_NETWORK_ERROR_MESSAGE) {
    return raw
  }
  if (raw.startsWith("不支持的网盘类型")) {
    return raw
  }
  if (
    /timeout|timed\s*out|deadline\s*exceeded|no\s*such\s*host|dial\s*tcp|connection\s*refused|network\s*error|网络连接异常|网络超时/i.test(
      raw
    )
  ) {
    return CREDENTIAL_NETWORK_ERROR_MESSAGE
  }
  return INVALID_CREDENTIAL_MESSAGE
}

export function parseTelegramChannelList(raw) {
  if (Array.isArray(raw)) {
    const list = [...new Set(raw.map((s) => String(s || "").trim()).filter((s) => /^[A-Za-z0-9_]{3,64}$/.test(s)))]
    return list.length > 0 ? list : [...DEFAULT_TG_CHANNELS]
  }
  const text = String(raw ?? "").trim()
  if (!text) return [...DEFAULT_TG_CHANNELS]
  const parsed = [
    ...new Set(
      text
        .split(/[\s,，;；]+/)
        .map((s) => s.trim().replace(/^@/, ""))
        .filter((s) => /^[A-Za-z0-9_]{3,64}$/.test(s))
    ),
  ]
  return parsed.length > 0 ? parsed : [...DEFAULT_TG_CHANNELS]
}

export function normalizeSettings(raw) {
  const s = raw && typeof raw === "object" ? raw : {}
  const enableMelost = s.enableMelost === undefined ? DEFAULT_SETTINGS.enableMelost : Boolean(s.enableMelost)
  const enableTelegram = s.enableTelegram === undefined ? DEFAULT_SETTINGS.enableTelegram : Boolean(s.enableTelegram)
  const telegramChannelList = parseTelegramChannelList(s.telegramChannels)
  return {
    enableMelost,
    enableTelegram,
    telegramChannels: telegramChannelList.join("\n"),
    telegramChannelList,
    pansouUrl: String(s.pansouUrl || "").trim().replace(/\/+$/, ""),
    transferRootDir: sanitizePathSegment(s.transferRootDir || DEFAULT_SETTINGS.transferRootDir) || "懒猫影视转存",
    cloudLibraryName: String(s.cloudLibraryName || DEFAULT_SETTINGS.cloudLibraryName).trim() || "云盘影视",
    strmBaseDir: sanitizeRelDir(s.strmBaseDir || DEFAULT_SETTINGS.strmBaseDir) || "云盘影视",
    preferProxyStream: Boolean(s.preferProxyStream),
  }
}

function utf8CharBytes(codePoint) {
  if (codePoint <= 0x7f) return 1
  if (codePoint <= 0x7ff) return 2
  if (codePoint <= 0xffff) return 3
  return 4
}

export function truncateUtf8Bytes(str, maxBytes) {
  const text = String(str || "")
  const limit = Math.max(0, Math.floor(Number(maxBytes) || 0))
  if (limit === 0 || !text) return ""
  let used = 0
  let out = ""
  for (const ch of text) {
    const bytes = utf8CharBytes(ch.codePointAt(0))
    if (used + bytes > limit) break
    out += ch
    used += bytes
  }
  return out
}

export function sanitizePathSegment(name, maxBytes = 100) {
  const cleaned = String(name || "")
    .replace(/[\\/:*?"<>|\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
  return truncateUtf8Bytes(cleaned, maxBytes).trim()
}

export function sanitizeRelDir(relPath) {
  return String(relPath || "")
    .split("/")
    .map((seg) => sanitizePathSegment(seg))
    .filter((seg) => seg && seg !== "." && seg !== "..")
    .join("/")
}

export function fileExt(filename) {
  const name = String(filename || "").trim()
  const idx = name.lastIndexOf(".")
  if (idx < 0) return ""
  return name.slice(idx).toLowerCase()
}

export function fileStem(filename) {
  const name = String(filename || "").trim()
  const idx = name.lastIndexOf(".")
  if (idx <= 0) return name
  return name.slice(0, idx)
}

export function isVideoFilename(filename) {
  return VIDEO_EXTENSIONS.has(fileExt(filename))
}

const RE_SPAM_AD = /(?:更多高清|更多电视剧|更多剧集|下载请访问|扫码关注|公众号|宣传片|片头广告|网址发布)/i
const RE_BONUS_EXTRA =
  /(?:^|[/\\_\s.\-:：])(?:extras?|featurettes?|behind[\s._-]*the[\s._-]*scenes?|deleted[\s._-]*scenes?|bonus|trailers?|making[\s._-]*of|ncop|nced)(?:$|[/\\_\s.\-\d])|(?:幕后特辑|幕后纪录片|幕后花絮|花絮|预告片?|幕后|特辑|加更|彩蛋|采访|宣传片)/i
const RE_DUP_COPY_SUFFIX = /\s*[（(]\s*\d{1,2}\s*[）)]\s*$/
const RE_DISGUISED = /^(?:4k|2160p|1080p|\d+|[a-z0-9._-]{1,10})$/i
const RE_DATE_STAMP_FILE = /^\s*(?:19|20)\d{2}[.\-_]\d{1,2}[.\-_]\d{1,2}/
const RE_SERIES_CUE =
  /(?:第\s*[一二三四五六七八九十\d]+\s*[季集话期]|全\s*\d+\s*[集话季期]|更新至|更至|连载|剧集|电视剧|动漫|动画|综艺|纪录片|Season\s*\d+|\bS\d{1,2}\b|[一二三四五六七八九十两\d]+季合集)/i
const RE_LEAD_INDEX_PREFIX = /^\s*\d{1,2}\s*[._、\-]\s*/
const RE_TRAILING_YEAR = /[\s._-]+(?:19|20)\d{2}\s*$/
const RE_ATTACHED_YEAR = /([\u4e00-\u9fff])((?:19[2-9]\d|20[0-3]\d))$/
const RE_PART_SUFFIX_KEY = /(?:cd\d+|part\d+|disc\d+|pt\d+|[上中下]集?)$/i
const RE_NON_ALNUM_KEY = /[\s._\-:：/\\()（）[\]【】'"?!？！,，·]+/g
const RE_BRACKET_CONTENT = /[\[【]([^\]】]+)[\]】]/g
const RE_BRACKET_NOISE =
  /^(?:\d{4}|\d+(?:\.\d+)?\s*[GMK]B?|(?:4K|2160P|1080P|720P|UHD|FHD|REMUX|HDR\d*\+?|DV|原盘|蓝光|高码|纯净版|未删减|国内电影|欧美电影|日韩电影|国语|粤语|国英|国粤|双语|多音轨|外挂|内封|中字|字幕|全\d+集).*)$/i
const RE_SEASON_SUFFIX =
  /(?:\s*第\s*[一二三四五六七八九十两\d]+\s*[季期部].*|\s*Season\s*\d+.*|\s*[一二三四五六七八九十两\d]*季合集.*|\s*全\s*[一二三四五六七八九十两\d]+\s*季.*|\s*\d+\s*部合集.*|\s*真人版.*|\s*合集.*)$/i
const RE_MULTI_DISC_PREFIX_END = /(?:^|[\s._\-])(?:cd|disc|part|pt)$/i
const RE_CODEC_OR_SEASON_PREFIX_END = /(?:^|[\s._\-])(?:h|x|s|season|ep?|第)$/i
const RE_EXPLICIT_MOVIE_COLLECTION_HINT = /(?:电影|合集|系列|部曲|打包|大合集|全系列|多部|影集|片单|全?\d+\s*部(?:合集|电影)?)/i
const RE_GENERIC_SERIES_HINT =
  /^(?:(?:夸克|115|光鸭)?(?:网盘)?(?:分享链接?|转存|资源|合集|文件)|懒猫影视转存|云盘影视|影视|电影|剧集|电视剧|连续剧|网剧|短剧|国产剧|港剧|台剧|韩剧|日剧|美剧|英剧|泰剧|动漫|动画|番剧|综艺|纪录片|视频|新建文件夹)$/i
const RESOLUTION_NUMS = new Set([360, 480, 720, 1080, 2160])

export function isSpamAdFile(filename, relDir = "") {
  const name = String(filename || "")
  const dir = String(relDir || "")
  return RE_SPAM_AD.test(name) || (dir ? RE_SPAM_AD.test(dir) : false)
}

export function isBonusOrAdFile(filename, relDir = "") {
  const name = String(filename || "")
  const dir = String(relDir || "")
  if (isSpamAdFile(name, dir)) return true
  return RE_BONUS_EXTRA.test(name) || (dir ? RE_BONUS_EXTRA.test(dir) : false)
}

export function isSeriesCue(text) {
  return RE_SERIES_CUE.test(String(text || ""))
}

export function isSynopsisLike(text) {
  const s = String(text || "")
  if (!s) return false
  if ([...s].length > 36) return true
  return /[。，]/.test(s)
}

export function hasISOFiles(files) {
  return (files || []).some((f) => fileExt(f?.filename || f?.name) === ".iso")
}

export function hasArchiveFiles(files) {
  return (files || []).some((f) => {
    const ext = fileExt(f?.filename || f?.name)
    return ext === ".zip" || ext === ".rar" || ext === ".7z" || ext === ".tar" || ext === ".gz"
  })
}

export function dedupDuplicateVideoCopies(files) {
  if (!Array.isArray(files) || files.length <= 1) return Array.isArray(files) ? files : []
  const bestIdx = new Map()
  const out = []
  for (const f of files) {
    const name = String(f?.filename || f?.name || "")
    const ext = fileExt(name)
    const stem = fileStem(name)
    const baseStem = stem.replace(RE_DUP_COPY_SUFFIX, "").trim().toLowerCase()
    const size = Number(f?.size || 0)
    const key = `${baseStem}|${ext}|${size}`
    if (bestIdx.has(key)) {
      const idx = bestIdx.get(key)
      const prevName = String(out[idx]?.filename || out[idx]?.name || "")
      if (name.length < prevName.length) {
        out[idx] = f
      }
      continue
    }
    bestIdx.set(key, out.length)
    out.push(f)
  }
  return out
}

export function filterVideoFiles(files) {
  const MIN_VIDEO_BYTES = 20 * 1024 * 1024
  const MIN_FALLBACK_BYTES = 5 * 1024 * 1024
  const MAX_SPAM_BYTES = 50 * 1024 * 1024
  const primary = []
  const fallback = []
  for (const f of files || []) {
    const name = String(f?.filename || f?.name || "")
    if (!isVideoFilename(name)) continue
    const size = Number(f?.size || 0)
    if (RE_SPAM_AD.test(name) && size > 0 && size < MAX_SPAM_BYTES) continue
    if (size === 0 || size >= MIN_VIDEO_BYTES) {
      primary.push(f)
    } else if (size >= MIN_FALLBACK_BYTES) {
      fallback.push(f)
    }
  }
  return dedupDuplicateVideoCopies(primary.length > 0 ? primary : fallback)
}

export function canonicalShareKey(provider, shareId) {
  const p = String(provider || "").trim().toLowerCase()
  const s = String(shareId || "").trim()
  return p && s ? `${p}:${s}` : ""
}

export function parseShareLink(rawInput, explicitPassword = "") {
  const text = String(rawInput || "").trim()
  if (!text) return null

  const urlMatch = text.match(/https?:\/\/[^\s<>"'，。]+/i)
  const rawUrl = (urlMatch ? urlMatch[0] : text).replace(/[.,;)\]}>]+$/, "")

  let pwd = String(explicitPassword || "").trim()
  if (!pwd) {
    const pwdMatch = text.match(/(?:提取码|访问码|密码|receive_code|password|pwd)\s*[:：=\s]\s*([A-Za-z0-9]{4})\b/i)
    if (pwdMatch) pwd = pwdMatch[1]
  }

  let title = ""
  const quotedTitleMatch = text.match(/「([^」]{1,80})」/)
  if (quotedTitleMatch) {
    title = String(quotedTitleMatch[1] || "").trim()
  } else {
    const labeledTitleMatch = text.match(/(?:文件|名称|片名|标题)\s*[:：]\s*([^\n\r链]{1,80})/)
    if (labeledTitleMatch) {
      title = String(labeledTitleMatch[1] || "")
        .replace(/https?:\/\/\S+/gi, "")
        .trim()
    }
  }

  let parsed
  try {
    parsed = new URL(rawUrl)
  } catch {
    return null
  }

  const host = parsed.hostname.toLowerCase()
  const pathname = parsed.pathname

  if (!pwd) {
    pwd = parsed.searchParams.get("pwd") || parsed.searchParams.get("password") || parsed.searchParams.get("receive_code") || ""
  }
  if (!pwd && parsed.hash) {
    const hashPwd = parsed.hash.match(/(?:提取码|访问码|密码|receive_code|password|pwd)\s*[:：=\s]\s*([A-Za-z0-9]{4})\b/i)
    if (hashPwd) pwd = hashPwd[1]
  }
  const cleanUrl = rawUrl.replace(/#.*$/, "")

  if (host.includes("quark.cn") || host.includes("qoark.cn")) {
    const m = pathname.match(/\/s\/([A-Za-z0-9]+)/)
    if (!m) return null
    const normalizedUrl = cleanUrl.replace(/pan\.qoark\.cn/i, "pan.quark.cn")
    return { provider: "quark", shareId: m[1], password: pwd, rawUrl: normalizedUrl, ...(title ? { title } : {}) }
  }

  if (host.includes("115.com") || host.includes("115cdn.com") || host.includes("anxia.com")) {
    const m = pathname.match(/\/s\/([A-Za-z0-9]+)/)
    if (!m) return null
    return { provider: "115", shareId: m[1], password: pwd, rawUrl: cleanUrl, ...(title ? { title } : {}) }
  }

  if (host.includes("guangyapan.com")) {
    const m = pathname.match(/\/(?:s|share)\/([A-Za-z0-9_-]+)/)
    if (!m) return null
    return { provider: "guangya", shareId: m[1], password: pwd, rawUrl: cleanUrl, ...(title ? { title } : {}) }
  }

  return null
}

export function parseStrmSignedParams(content) {
  const line = String(content || "")
    .split(/\r?\n/)
    .map((s) => s.trim())
    .find((s) => s && !s.startsWith("#"))
  if (!line) return null
  try {
    const u = new URL(line, "https://movie.local")
    const provider = String(u.searchParams.get("provider") || "").trim()
    const fid = String(u.searchParams.get("fid") || "").trim()
    return {
      url: line,
      provider,
      fid,
    }
  } catch {
    return null
  }
}

export function extractBestYear(raw) {
  const text = String(raw || "")
  let best = 0
  for (const m of text.matchAll(/[(\[（【]\s*((?:19|20)\d{2})(?:\D[^)\]）】]*)?[)\]）】]/g)) {
    const y = Number(m[1])
    if (y >= 1920 && y <= 2035) best = y
  }
  if (best > 0) return best
  for (const m of text.matchAll(/[(\[（【\s.]?((?:19|20)\d{2})[)\]）】\s.]?/g)) {
    const y = Number(m[1])
    if (y >= 1920 && y <= 2035) best = y
  }
  return best
}

const SYNOPSIS_CUT_RE =
  /(?:\s+简介(?:\s*[:：])?.*$|简介\s*[:：].*$|(?:剧情|内容)?(?:简介|介绍)\s*[:：].*$|\s+(?:剧情简介|内容简介|剧情介绍|内容介绍|故事梗概).*$)/s

function collapseCjkDots(str) {
  let s = String(str || "")
  for (let i = 0; i < 6; i++) {
    const next = s.replace(/([\u4e00-\u9fff])\.+([\u4e00-\u9fff\d：:])/g, "$1$2")
    if (next === s) break
    s = next
  }
  return s
}

const CIRCLED_NUM_MAP = {
  "①": "1",
  "②": "2",
  "③": "3",
  "④": "4",
  "⑤": "5",
  "⑥": "6",
  "⑦": "7",
  "⑧": "8",
  "⑨": "9",
  "⑩": "10",
  "⑪": "11",
  "⑫": "12",
  "⑬": "13",
  "⑭": "14",
  "⑮": "15",
  "⑯": "16",
  "⑰": "17",
  "⑱": "18",
  "⑲": "19",
  "⑳": "20",
}

const ROMAN_UNICODE_MAP = {
  "Ⅰ": "1",
  "Ⅱ": "2",
  "Ⅲ": "3",
  "Ⅳ": "4",
  "Ⅴ": "5",
  "Ⅵ": "6",
  "Ⅶ": "7",
  "Ⅷ": "8",
  "Ⅸ": "9",
  "Ⅹ": "10",
  "Ⅺ": "11",
  "Ⅻ": "12",
}

export function normalizeTitleSymbols(raw) {
  return String(raw || "")
    .replace(/[①-⑳]/g, (ch) => ` ${CIRCLED_NUM_MAP[ch] || ch} `)
    .replace(/[Ⅰ-Ⅻ]/g, (ch) => ` ${ROMAN_UNICODE_MAP[ch] || ch} `)
    .replace(/[\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    )
}

export function cleanMediaTitle(raw) {
  if (!String(raw || "").trim()) return { title: "", year: 0 }
  const normalizedRaw = normalizeTitleSymbols(raw)
  const noUrl = normalizedRaw.replace(/https?:\/\/\S+/g, " ")
  const withoutSynopsis = noUrl.replace(SYNOPSIS_CUT_RE, " ")
  const year = extractBestYear(withoutSynopsis) || extractBestYear(noUrl)

  let bracketTitle = ""
  for (const bm of withoutSynopsis.matchAll(RE_BRACKET_CONTENT)) {
    const cand = String(bm[1] || "").trim()
    if (cand && !RE_BRACKET_NOISE.test(cand)) {
      bracketTitle = cand
      break
    }
  }

  let s = withoutSynopsis
    .replace(/[\u{10000}-\u{10FFFF}\u2600-\u27BF\uFE0F\u200D]/gu, " ")
    .replace(/\([^)]*\)|（[^）]*）|\[.*?\]|【.*?】/g, " ")
    .trim()
    .replace(/^(?:\d+\s*_\s*|\d{5,}\s*[-._]\s*)/, "")
    .replace(/^(?:(?:豆瓣\s*)?(?:TOP|NO\.?)\s*\d+\s*[-._、\s]*|\d{1,3}\s*[.、]\s*)/i, "")
    .replace(/^[A-Za-z]\s*[丨|｜]\s*/, "")
    .replace(/^[A-Za-z]\s+(?=[\u4e00-\u9fff])/, "")
    .replace(/^(?:(?:资源|影片|影视|电影|剧集|动漫|动画|综艺|节目)?(?:名称|片名|标题|资源名|剧名)|电影|剧集|电视剧|动漫|动画|综艺|纪录片|4K电影|4K剧集|夸克|115|光鸭|资源|分享)\s*[:：丨|｜\-]\s*/i, "")
    .replace(/^(?:(?:资源|影片|影视|电影|剧集|动漫|动画|综艺|节目)?(?:名称|片名|标题|资源名|剧名)|电影|剧集|电视剧|动漫|动画|综艺|纪录片|4K电影|4K剧集|夸克|115|光鸭|资源|分享)\s*[:：丨|｜\-]\s*/i, "")

  const bookGuillemet = /^[\u4e00-\u9fff]{2,6}《([^》]{2,40})》/.exec(s)
  if (bookGuillemet?.[1]) {
    s = bookGuillemet[1].trim()
  } else {
    const leadGuillemet = /^《([^》]{2,40})》(?:\s*(?:19|20)\d{2}\b.*)?$/.exec(s)
    if (leadGuillemet?.[1]) s = leadGuillemet[1].trim()
  }

  s = s
    .replace(/(?:\b(?:4K|2160P|1080P|720P|UHD|FHD|REMUX|BLURAY|BLU-RAY|WEB-DL|WEBRIP|HDTV|HDR10\+?|HDR|DV|DOVI|DOLBY\s*VISION|HEVC|H\.?265|H\.?264|X265|X264|AAC|ATMOS|TRUEHD|DTS-HD|60FPS|120FPS|S\d{1,2}E\d{1,4}|BD\d+P)\b.*$|(?:杜比视界|杜比全景声|高码率|高码|高帧率|内封.*|外挂.*|国粤.*|简繁.*|中英.*|双语.*|特效字幕.*|特效修复.*|中字.*|更新至\s*\d+\s*[集话期].*|更至\s*\d+.*|全\s*\d+\s*[集话季期].*|第\s*\d+\s*[-~至]\s*\d+\s*[集话].*|完结.*|未删减.*|导演剪辑版.*|加长版.*|正序版.*|重映版.*|原盘.*|蓝光.*|剧场版.*|劇場版.*|豆瓣\s*\d+(?:\.\d+)?.*|·\s*(?:链接[:：]?)?(?:夸克|115|光鸭|网盘).*)$)/i, "")
    .replace(RE_SEASON_SUFFIX, "")

  const slashIdx = s.indexOf("/")
  if (slashIdx > 0) {
    const left = s.slice(0, slashIdx).trim()
    if ([...left].length >= 2) s = left
  }

  s = collapseCjkDots(s)
  s = s
    .replace(/[._]+/g, " ")
    .replace(RE_TRAILING_YEAR, "")
    .replace(RE_ATTACHED_YEAR, "$1")
    .replace(/\s+/g, " ")
    .replace(/^[ #\-_·.|丨｜/\\:：《》「」『』【】\[\]]+|[ #\-_·.|丨｜/\\:：《》「」『』【】\[\]]+$/g, "")
    .trim()

  if (!s && bracketTitle) {
    s = collapseCjkDots(bracketTitle)
      .replace(/^[ #\-_·.|丨｜/\\:：《》「」『』【】\[\]]+|[ #\-_·.|丨｜/\\:：《》「」『』【】\[\]]+$/g, "")
      .trim()
  }
  if (!s) {
    s = sanitizePathSegment(withoutSynopsis, 100) || sanitizePathSegment(noUrl, 100)
  }
  return { title: s, year }
}

export function stripSeasonSuffix(title) {
  return String(title || "").replace(RE_SEASON_SUFFIX, "").trim()
}

const CN_NUM_MAP = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }

function parseCnInteger(raw) {
  const s = String(raw || "").trim()
  if (!s) return 0
  if (/^\d+$/.test(s)) return Number(s)
  let total = 0
  let current = 0
  for (const ch of s) {
    if (ch === "百") {
      total += (current || 1) * 100
      current = 0
    } else if (ch === "十") {
      total += (current || 1) * 10
      current = 0
    } else if (Object.prototype.hasOwnProperty.call(CN_NUM_MAP, ch)) {
      current = CN_NUM_MAP[ch]
    } else {
      return 0
    }
  }
  return total + current
}

export function extractSeasonFromText(text) {
  const s = String(text || "")
  const cnSe = s.match(/第\s*(\d{1,2})\s*季|Season[\s._-]*(\d{1,2})|\b[Ss](\d{1,2})\b/i)
  if (cnSe) {
    const n = Number(cnSe[1] || cnSe[2] || cnSe[3] || 0)
    if (n > 0 && n < 100) return n
  }
  const cnWord = s.match(/第\s*([一二两三四五六七八九十]{1,3})\s*[季期]/)
  if (cnWord) {
    const n = parseCnInteger(cnWord[1])
    if (n > 0 && n < 100) return n
  }
  return 0
}

export function extractSeasonEpisodeClassified(filename, relDir = "") {
  const name = String(filename || "")
  const dirSeason = extractSeasonFromText(relDir)

  const se = name.match(/[Ss](\d{1,2})[\s._-]*[Ee](\d{1,4})/)
  if (se) {
    return { season: Number(se[1]), episode: Number(se[2]), kind: "strong" }
  }

  const cnEp = name.match(/第\s*(\d{1,4})\s*[集话話期]/)
  if (cnEp) {
    const season = extractSeasonFromText(name) || dirSeason || 1
    return { season, episode: Number(cnEp[1]), kind: "strong" }
  }

  const cnWordEp = name.match(/第\s*([一二两三四五六七八九十百零]{1,5})\s*[集话話期]/)
  if (cnWordEp) {
    const ep = parseCnInteger(cnWordEp[1])
    if (ep > 0) {
      const season = extractSeasonFromText(name) || dirSeason || 1
      return { season, episode: ep, kind: "strong" }
    }
  }

  const simpleEp = name.match(/(?:^|[\s.\-_\[（(])[Ee][Pp]?(\d{1,4})(?:$|[\s.\-_\]）)])/)
  if (simpleEp) {
    return { season: dirSeason || 1, episode: Number(simpleEp[1]), kind: "strong" }
  }

  const stem = fileStem(name)
  const bracketEp = stem.match(/[\[【]\s*(\d{1,3})\s*[\]】]/)
  if (bracketEp) {
    const rawN = Number(bracketEp[1])
    if (rawN > 0 && rawN <= 999 && rawN !== 360 && rawN !== 480 && rawN !== 720) {
      return { season: dirSeason || 1, episode: rawN, kind: "delimited" }
    }
  }

  const delim = stem.match(
    /(?:_(\d{1,3})_|\s-\s*(\d{1,3})(?:[\s.\-_\[（(]|$)|\.(\d{2,3})\.(?:4K|2160p|1080p|720p|HD|WEB|BD|UHD|HEVC|H\.?265|H\.?264|国|粤|中))/i
  )
  if (delim) {
    const rawN = Number(delim[1] || delim[2] || delim[3] || 0)
    if (rawN > 0 && rawN <= 999 && rawN !== 360 && rawN !== 480 && rawN !== 720) {
      return { season: dirSeason || 1, episode: rawN, kind: "delimited" }
    }
  }

  const bare = stem.match(/^\s*(\d{1,4})(?:[\s.\-_（(\[]|$)/)
  if (bare && !RE_DATE_STAMP_FILE.test(name)) {
    const rawN = Number(bare[1])
    if (rawN > 0 && rawN !== 720 && rawN !== 1080 && rawN !== 2160 && (rawN < 1900 || rawN > 2099)) {
      return { season: dirSeason || 1, episode: rawN, kind: "bare" }
    }
  }

  return { season: dirSeason || 1, episode: 0, kind: "none" }
}

export function parseSeasonEpisode(filename, relDir = "") {
  const { season, episode } = extractSeasonEpisodeClassified(filename, relDir)
  return { season, episode }
}

function extractPrefixEpisodeCandidatesForStem(rawStem) {
  const stem = String(rawStem || "").trim()
  if (!stem || RE_DATE_STAMP_FILE.test(stem)) return []
  const candidates = []
  const seenKeys = new Set()

  const addCandidate = (prefixRaw, sepKind, numStr, afterChar) => {
    const prefix = String(prefixRaw || "").replace(/[\s._\-]+$/g, "").trim()
    if (!prefix || [...prefix].length < 2) return
    if (RE_MULTI_DISC_PREFIX_END.test(prefix) || RE_CODEC_OR_SEASON_PREFIX_END.test(prefix)) return
    if (afterChar && /^[pPkKfFgGmMbBxXiI\d]/.test(afterChar)) return
    const ep = Number(numStr)
    if (!Number.isInteger(ep) || ep <= 0 || ep > 2000) return
    if (ep >= 1900 && ep <= 2099) return
    const isZeroPadded = numStr.length >= 2 && numStr.startsWith("0")
    const normPrefix = prefix.toLowerCase().replace(/[\s._\-]+/g, " ")
    const bucketKey = `${sepKind}|${normPrefix}`
    if (seenKeys.has(bucketKey)) return
    seenKeys.add(bucketKey)
    candidates.push({ bucketKey, prefix, sepKind, ep, isZeroPadded })
  }

  // 1. Separated: "<prefix><sep><digits><boundary or CJK>"
  // e.g. "案发现场2-35烈性杀手", "重案六组_01大案", "大明王朝-1566-01", "亮剑 - 01"
  for (const m of stem.matchAll(/([\s._\-]+)(\d{1,4})(?=$|[\s._\-()（）[\]【】]|[\u4e00-\u9fff])/g)) {
    const idx = m.index ?? 0
    if (idx <= 0) continue
    const prefixRaw = stem.slice(0, idx)
    const numStr = m[2]
    const afterChar = stem.slice(idx + m[0].length, idx + m[0].length + 1)
    addCandidate(prefixRaw, "sep", numStr, afterChar)
  }

  // 2. Attached (no separator): "<prefix ending in non-digit><digits><boundary or CJK>"
  // e.g. "亮剑01", "西游记01猴王初问世", "狂飙01.1080p"
  for (const m of stem.matchAll(/([^\d\s._\-])(\d{1,4})(?=$|[\s._\-()（）[\]【】]|[\u4e00-\u9fff])/g)) {
    const idx = m.index ?? 0
    const prefixRaw = stem.slice(0, idx + 1)
    const numStr = m[2]
    const afterChar = stem.slice(idx + m[0].length, idx + m[0].length + 1)
    addCandidate(prefixRaw, "attached", numStr, afterChar)
  }

  return candidates
}

function selectBestPrefixEpisodeBucket(sliceVideos, hintTitle = "") {
  if (!Array.isArray(sliceVideos) || sliceVideos.length < 2) return null
  const buckets = new Map()

  for (const video of sliceVideos) {
    const name = String(video?.filename || video?.name || "")
    const stem = fileStem(name)
    const fileYear = extractBestYear(stem)
    const cands = extractPrefixEpisodeCandidatesForStem(stem)
    for (const c of cands) {
      let bucket = buckets.get(c.bucketKey)
      if (!bucket) {
        bucket = {
          prefix: c.prefix,
          sepKind: c.sepKind,
          entries: [],
          distinctEps: new Set(),
          fileYears: new Set(),
          hasZeroPadded: false,
          maxEp: 0,
        }
        buckets.set(c.bucketKey, bucket)
      }
      bucket.entries.push({ video, ep: c.ep })
      bucket.distinctEps.add(c.ep)
      if (fileYear > 0) bucket.fileYears.add(fileYear)
      if (c.isZeroPadded) bucket.hasZeroPadded = true
      if (c.ep > bucket.maxEp) bucket.maxEp = c.ep
    }
  }

  const seriesCue = isSeriesCue(hintTitle)
  const movieCollectionHint = !seriesCue && RE_EXPLICIT_MOVIE_COLLECTION_HINT.test(String(hintTitle || ""))
  let best = null

  for (const bucket of buckets.values()) {
    if (bucket.distinctEps.size < 2) continue
    if ([...bucket.distinctEps].every((ep) => RESOLUTION_NUMS.has(ep))) continue
    if (bucket.fileYears.size >= 2) continue
    if (bucket.entries.length * 2 < sliceVideos.length && bucket.entries.length < 4) continue
    if (movieCollectionHint && !bucket.hasZeroPadded) continue

    const confidentSeries =
      seriesCue ||
      bucket.hasZeroPadded ||
      bucket.distinctEps.size >= 5 ||
      (bucket.sepKind === "sep" && bucket.maxEp >= 5 && bucket.entries.length >= 2)
    if (!confidentSeries) continue

    if (
      !best ||
      bucket.distinctEps.size > best.distinctEps.size ||
      (bucket.distinctEps.size === best.distinctEps.size &&
        bucket.sepKind === "sep" &&
        best.sepKind !== "sep") ||
      (bucket.distinctEps.size === best.distinctEps.size &&
        bucket.sepKind === best.sepKind &&
        bucket.prefix.length > best.prefix.length)
    ) {
      best = bucket
    }
  }

  return best
}

export function inferGroupPrefixEpisodes(videos, hintTitle = "") {
  const matched = new Map()
  if (!Array.isArray(videos) || videos.length < 2) {
    return { matched, commonPrefix: "", count: 0 }
  }

  const hintSeason = extractSeasonFromText(hintTitle)
  const byDir = new Map()
  for (const v of videos) {
    const dirKey = String(v?.relDir || "").trim()
    if (!byDir.has(dirKey)) byDir.set(dirKey, [])
    byDir.get(dirKey).push(v)
  }

  let bestPrefix = ""
  let bestPrefixCount = 0

  const applyBucket = (bucket) => {
    if (!bucket) return
    if (bucket.entries.length > bestPrefixCount) {
      bestPrefix = bucket.prefix
      bestPrefixCount = bucket.entries.length
    }
    for (const { video, ep } of bucket.entries) {
      const season =
        extractSeasonFromText(video?.filename || video?.name || "") ||
        extractSeasonFromText(video?.relDir || "") ||
        hintSeason ||
        1
      matched.set(video, { season, episode: ep })
    }
  }

  for (const sliceVideos of byDir.values()) {
    if (sliceVideos.length >= 2) {
      applyBucket(selectBestPrefixEpisodeBucket(sliceVideos, hintTitle))
    }
  }

  if (matched.size === 0) {
    applyBucket(selectBestPrefixEpisodeBucket(videos, hintTitle))
  }

  return { matched, commonPrefix: bestPrefix, count: matched.size }
}

export function extractMovieIdentityForVideo(video) {
  const origName = String(video?.filename || video?.name || "").trim()
  const relDir = String(video?.relDir || "").trim()
  const stem = fileStem(origName)

  let sourceStem = stem
  if (([...stem].length < 4 || RE_DISGUISED.test(stem)) && relDir) {
    const dirParts = relDir.replace(/\/+$/, "").split("/").filter(Boolean)
    const dirBase = dirParts[dirParts.length - 1]
    if (dirBase && dirBase !== ".") {
      sourceStem = dirBase
    }
  }

  const cleaned = cleanMediaTitle(sourceStem)
  const title = cleaned.title.replace(RE_LEAD_INDEX_PREFIX, "").replace(RE_TRAILING_YEAR, "").trim()
  const year = cleaned.year || (relDir ? extractBestYear(relDir) : 0)
  return { title, year }
}

export function normalizeMovieSignature(title, year) {
  let t = String(title || "").replace(RE_NON_ALNUM_KEY, "").trim().toLowerCase()
  t = t.replace(RE_PART_SUFFIX_KEY, "").trim()
  if (!t || RE_DISGUISED.test(t)) return ""
  return year > 0 ? `${t}|${year}` : t
}

export function naturalCompare(a, b) {
  return String(a || "").localeCompare(String(b || ""), undefined, { numeric: true, sensitivity: "base" })
}

export function extractMovieVariantLabel(filename, relDir = "") {
  const stem = fileStem(String(filename || ""))
  const combined = relDir ? `${relDir} ${stem}` : stem
  const tokens = []

  const cdMatch = combined.match(/(?:^|[\s._\-()（）[\]【】])(cd|disc|part|pt)[\s._-]*(\d{1,2})(?:$|[\s._\-()（）[\]【】])/i)
  if (cdMatch) {
    const prefix = cdMatch[1].toUpperCase() === "PT" ? "Part" : cdMatch[1].toUpperCase() === "PART" ? "Part" : cdMatch[1].toUpperCase()
    tokens.push(prefix === "Part" ? `Part ${Number(cdMatch[2])}` : `${prefix}${Number(cdMatch[2])}`)
  } else {
    const cnPart = stem.match(/(?:[\s._\-()（）[\]【】]|^)([上中下]集?)(?:[\s._\-()（）[\]【】]|$)/)
    if (cnPart) {
      tokens.push(cnPart[1])
    }
  }

  const editionPatterns = [
    ["导演剪辑版", /导演剪辑版|director'?s[\s._-]*cut/i],
    ["加长版", /加长版|extended/i],
    ["未删减版", /未删减版?|uncut|unrated/i],
    ["重制版", /重制版|remastered/i],
    ["IMAX", /\bimax\b/i],
    ["国语", /(?:^|[^a-zA-Z])国语|国配/],
    ["粤语", /(?:^|[^a-zA-Z])粤语|粤配/],
    ["国粤双语", /国粤|双语/],
  ]
  for (const [label, re] of editionPatterns) {
    if (re.test(combined) && !tokens.includes(label)) {
      tokens.push(label)
      if (tokens.length >= 3) break
    }
  }

  const qualityPatterns = [
    ["4K", /\b(?:4k|2160p|uhd)\b/i],
    ["1080P", /\b1080p\b/i],
    ["720P", /\b720p\b/i],
    ["REMUX", /\bremux\b/i],
    ["DV", /\b(?:dv|dovi)\b|dolby[\s._-]*vision|杜比视界/i],
    ["HDR", /\bhdr(?:10\+?)?\b/i],
  ]
  for (const [label, re] of qualityPatterns) {
    if (re.test(combined)) {
      if (label === "HDR" && tokens.includes("DV")) continue
      if (!tokens.includes(label)) tokens.push(label)
      if (tokens.length >= 3) break
    }
  }

  return sanitizePathSegment(tokens.join(" "), 48)
}

export function allocateMovieVariantLabels(videos) {
  if (!Array.isArray(videos) || videos.length <= 1) {
    return Array.isArray(videos) ? videos.map(() => "") : []
  }

  const rawLabels = videos.map((v) =>
    extractMovieVariantLabel(v?.filename || v?.name || "", v?.relDir || "")
  )

  const counts = new Map()
  for (const lbl of rawLabels) {
    if (lbl) counts.set(lbl.toLowerCase(), (counts.get(lbl.toLowerCase()) || 0) + 1)
  }

  const used = new Set()
  return videos.map((v, idx) => {
    let candidate = rawLabels[idx]
    if (!candidate || (counts.get(candidate.toLowerCase()) || 0) > 1) {
      const stem = sanitizePathSegment(fileStem(v?.filename || v?.name || ""), 36)
      const dirLeaf = sanitizePathSegment(String(v?.relDir || "").split("/").filter(Boolean).pop() || "", 24)
      if (candidate && dirLeaf && !candidate.toLowerCase().includes(dirLeaf.toLowerCase())) {
        candidate = sanitizePathSegment(`${candidate} ${dirLeaf}`, 48)
      } else if (!candidate && dirLeaf) {
        candidate = dirLeaf
      } else if (!candidate && stem) {
        candidate = stem
      }
    }

    if (!candidate || used.has(candidate.toLowerCase())) {
      const base = candidate || `Part ${idx + 1}`
      let unique = base
      let seq = idx + 1
      if (used.has(unique.toLowerCase())) {
        unique = candidate ? `${candidate} (${idx + 1})` : `Part ${seq}`
        while (used.has(unique.toLowerCase())) {
          seq += 1
          unique = `Part ${seq}`
        }
      }
      candidate = sanitizePathSegment(unique, 48) || `Part ${idx + 1}`
    }

    used.add(candidate.toLowerCase())
    return candidate
  })
}

export function classifyTransferVideos(hintTitle, rawVideos) {
  const deduped = dedupDuplicateVideoCopies(rawVideos || []).filter(
    (v) => !isSpamAdFile(v?.filename, v?.relDir || "")
  )
  const mainOnly = deduped.filter((v) => !isBonusOrAdFile(v?.filename, v?.relDir || ""))
  const videos = mainOnly.length > 0 ? mainOnly : deduped
  const cleanedHintObj = cleanMediaTitle(hintTitle)
  const cleanedHint = isSynopsisLike(cleanedHintObj.title) ? "" : cleanedHintObj.title

  let strongEpisodes = 0
  let delimitedEpisodes = 0
  let bareEpisodes = 0
  let dateStampedFiles = 0
  let fileYear = 0
  let fallbackFileTitle = ""
  const distinctYears = new Set()
  const distinctMovieKeys = new Set()

  const scanned = videos.map((v) => {
    const epInfo = extractSeasonEpisodeClassified(v.filename, v.relDir || "")
    if (epInfo.episode > 0) {
      if (epInfo.kind === "strong") strongEpisodes += 1
      else if (epInfo.kind === "delimited") delimitedEpisodes += 1
      else if (epInfo.kind === "bare") bareEpisodes += 1
    }
    if (RE_DATE_STAMP_FILE.test(v.filename || "")) dateStampedFiles += 1
    const mv = extractMovieIdentityForVideo(v)
    const isBonus = isBonusOrAdFile(v.filename, v.relDir || "")

    if (mv.year > 0) {
      distinctYears.add(mv.year)
      if (fileYear === 0) fileYear = mv.year
    }
    if (!isBonus) {
      const sig = normalizeMovieSignature(mv.title, mv.year)
      if (sig) distinctMovieKeys.add(sig)
    }
    if (mv.title && !isSynopsisLike(mv.title) && !fallbackFileTitle && mv.title.toLowerCase() !== cleanedHint.toLowerCase()) {
      fallbackFileTitle = mv.title
    }
    return { video: v, epInfo, mv, isBonus }
  })

  // 1. Mixed Movie + Spin-off TV detection (e.g. Dune 1 + Dune 2 + Dune Prophecy S01E01..E06)
  if (strongEpisodes >= 2 && videos.length > strongEpisodes) {
    const tvDirs = new Set()
    for (const si of scanned) {
      if (si.epInfo.episode > 0) tvDirs.add(String(si.video.relDir || "").trim())
    }
    const tvVideos = []
    const movieVideos = []
    for (const si of scanned) {
      const relDir = String(si.video.relDir || "").trim()
      if (si.epInfo.episode > 0) {
        tvVideos.push(si.video)
      } else if (!si.isBonus && !tvDirs.has(relDir) && si.mv.year > 0) {
        movieVideos.push(si.video)
      } else {
        tvVideos.push(si.video)
      }
    }
    if (tvVideos.length >= 2 && movieVideos.length >= 1) {
      let tvHint = cleanedHint
      for (const tv of tvVideos) {
        const rd = String(tv.relDir || "").trim().replace(/\/+$/, "")
        if (rd) {
          const leaf = rd.split("/").pop()
          const c = cleanMediaTitle(leaf)
          if (c.title) {
            tvHint = c.year > 0 ? `${c.title} (${c.year})` : c.title
            break
          }
        }
      }
      return {
        mode: "mixed",
        cleanedHint,
        hintYear: cleanedHintObj.year,
        movieVideos,
        tvVideos,
        tvHint,
      }
    }
  }

  const nonBonusVideos = scanned.filter((s) => !s.isBonus).map((s) => s.video)
  const prefixSource = nonBonusVideos.length > 0 ? nonBonusVideos : videos
  const prefixMatch =
    strongEpisodes === 0 ? inferGroupPrefixEpisodes(prefixSource, hintTitle) : { matched: new Map(), commonPrefix: "", count: 0 }
  const prefixEpisodes = prefixMatch.count
  const episodeOverrides = prefixMatch.matched.size > 0 ? prefixMatch.matched : null

  // 2. Multi-movie collection detection: ONLY split into per-file movie folders when there is
  // positive evidence of a movie boxset (multiple distinct release years OR an explicit movie/collection
  // hint like "电影"/"合集"/"系列"/"部曲"). Never default unrecognized multi-file TV series into
  // one-folder-per-episode.
  let isMovieCollection = false
  if (
    strongEpisodes === 0 &&
    delimitedEpisodes < 2 &&
    prefixEpisodes < 2 &&
    dateStampedFiles < 2 &&
    videos.length >= 2 &&
    !isSeriesCue(hintTitle)
  ) {
    if (distinctYears.size >= 2) {
      isMovieCollection = true
    } else if (
      bareEpisodes === 0 &&
      distinctMovieKeys.size >= 2 &&
      RE_EXPLICIT_MOVIE_COLLECTION_HINT.test(String(hintTitle || ""))
    ) {
      isMovieCollection = true
    }
  }
  if (isMovieCollection) {
    return {
      mode: "movie_collection",
      cleanedHint,
      hintYear: cleanedHintObj.year,
      videos: nonBonusVideos.length > 0 ? nonBonusVideos : videos,
    }
  }

  // 3. TV series vs single movie:
  // Multi-file groups with distinct filenames that did NOT positively match a movie collection
  // fall back to TV mode (single show folder), matching v1 cloudbridge's safe fallback.
  const isTV =
    strongEpisodes > 0 ||
    delimitedEpisodes >= 2 ||
    prefixEpisodes >= 2 ||
    dateStampedFiles >= 2 ||
    bareEpisodes >= 2 ||
    (bareEpisodes > 0 && isSeriesCue(hintTitle)) ||
    (videos.length > 1 && isSeriesCue(hintTitle)) ||
    (videos.length >= 2 && distinctMovieKeys.size >= 2)

  let preferredYear = cleanedHintObj.year || fileYear
  if (!isTV && fileYear > 0 && distinctYears.size === 1) {
    preferredYear = fileYear
  }

  const effectiveVideos = nonBonusVideos.length > 0 ? nonBonusVideos : videos
  const prefixCleanedTitle = prefixMatch.commonPrefix
    ? cleanMediaTitle(prefixMatch.commonPrefix).title || prefixMatch.commonPrefix
    : ""
  let effectiveHint = cleanedHint
  if (isTV && prefixCleanedTitle && (!effectiveHint || RE_GENERIC_SERIES_HINT.test(effectiveHint))) {
    effectiveHint = prefixCleanedTitle
  }

  return {
    mode: isTV ? "tv" : "movie",
    cleanedHint: effectiveHint || fallbackFileTitle,
    fallbackFileTitle,
    preferredYear,
    videos: effectiveVideos,
    ...(episodeOverrides ? { episodeOverrides } : {}),
  }
}

export function pad2(n) {
  const v = Math.max(0, Math.floor(Number(n) || 0))
  return v < 10 ? `0${v}` : String(v)
}

export function buildStrmTarget({
  baseDir,
  provider = "",
  mediaType,
  title,
  year,
  season,
  episode,
  originalFilename,
  variantLabel = "",
}) {
  const safeBase = sanitizeRelDir(baseDir) || "云盘影视"
  const providerSegment =
    provider && isSupportedProvider(provider)
      ? sanitizePathSegment(providerLabel(provider), 48)
      : ""
  const effectiveBase = providerSegment ? `${safeBase}/${providerSegment}` : safeBase
  const safeTitle = sanitizePathSegment(title) || sanitizePathSegment(fileStem(originalFilename)) || "未命名影视"
  const yearSuffix = year > 0 ? ` (${year})` : ""
  const folderName = `${safeTitle}${yearSuffix}`
  const safeVariant = sanitizePathSegment(variantLabel, 48)
  const variantFileSuffix = safeVariant ? ` - ${safeVariant}` : ""
  const variantStreamDot = safeVariant ? `.${safeVariant.replace(/\s+/g, ".")}` : ""
  const ext = fileExt(originalFilename) || ".mp4"

  if (mediaType === "tv") {
    const sNum = Math.max(1, Number(season) || 1)
    const eNum = Math.max(1, Number(episode) || 1)
    const dir = `${effectiveBase}/${folderName}/Season ${pad2(sNum)}`
    const strmFilename = `${safeTitle} S${pad2(sNum)}E${pad2(eNum)}${variantFileSuffix}.strm`
    const streamSuffix = `${safeTitle}.S${pad2(sNum)}E${pad2(eNum)}${variantStreamDot}${ext}`
    return {
      dir,
      path: `${dir}/${strmFilename}`,
      streamSuffix,
    }
  }

  const dir = `${effectiveBase}/${folderName}`
  const strmFilename = `${safeTitle}${yearSuffix}${variantFileSuffix}.strm`
  const streamSuffix = `${safeTitle}${yearSuffix}${variantStreamDot}${ext}`
  return {
    dir,
    path: `${dir}/${strmFilename}`,
    streamSuffix,
  }
}

export function resolveAccountIdentity(provider, rawAccount) {
  if (!rawAccount || typeof rawAccount !== "object") return ""
  const loggedIn = Boolean(rawAccount.cookie || rawAccount.accessToken || rawAccount.refreshToken)
  if (!loggedIn) return ""
  const uid = String(rawAccount.userId || rawAccount.uid || "").trim()
  if (uid) return `${provider}:${uid}`
  const nick = String(rawAccount.nickname || "").trim()
  if (nick) return `${provider}:nick:${nick}`
  return ""
}

export function formatByteSize(bytes) {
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
  const decimals = v >= 100 ? 0 : v >= 10 ? 1 : 2
  return `${v.toFixed(decimals)}${units[idx]}`
}

export function formatCapacitySummary(usedBytes, totalBytes) {
  const total = Number(totalBytes || 0)
  if (!Number.isFinite(total) || total <= 0) return ""
  const used = Math.max(0, Number(usedBytes || 0))
  return `${formatByteSize(used)} / ${formatByteSize(total)}`
}

const QUOTA_MIN_TRANSFER_FREE_BYTES = 512 * 1024 * 1024

export function isSpaceErrorText(msg) {
  return /容量|空间|space|capacity|quota|storage.*full|insufficient|exceed/i.test(String(msg || ""))
}

export function checkDriveSpaceEnough(providerName, quota, requiredBytes = 0) {
  if (!quota || !(Number(quota.totalBytes) > 0)) return
  const total = Number(quota.totalBytes)
  const used = Math.max(0, Number(quota.usedBytes) || 0)
  const free =
    quota.freeBytes !== undefined && quota.freeBytes !== null && Number(quota.freeBytes) >= 0
      ? Number(quota.freeBytes)
      : Math.max(0, total - used)
  const req = Math.max(0, Number(requiredBytes) || 0)
  if (free < QUOTA_MIN_TRANSFER_FREE_BYTES) {
    throw new Error(
      `${providerName}剩余空间不足（已用 ${formatByteSize(used)} / ${formatByteSize(total)}，仅剩 ${formatByteSize(free)}），请先清理网盘空间并清空回收站，或切换其他网盘片源`
    )
  }
  if (req > 0 && req > free) {
    throw new Error(
      `${providerName}剩余空间不足：当前片源至少需要 ${formatByteSize(req)}，但仅剩 ${formatByteSize(free)}（已用 ${formatByteSize(used)} / ${formatByteSize(total)}），请先清理网盘空间并清空回收站，或切换其他网盘片源`
    )
  }
}

export function formatSpaceFailureError(providerName, quota, rawMsg = "") {
  if (quota && Number(quota.totalBytes) > 0) {
    const total = Number(quota.totalBytes)
    const used = Math.max(0, Number(quota.usedBytes) || 0)
    const free =
      quota.freeBytes !== undefined && quota.freeBytes !== null && Number(quota.freeBytes) >= 0
        ? Number(quota.freeBytes)
        : Math.max(0, total - used)
    return `${providerName}剩余空间不足（已用 ${formatByteSize(used)} / ${formatByteSize(total)}，仅剩 ${formatByteSize(free)}），请清理或扩容后再试`
  }
  return rawMsg && !/capacity\s*limit/i.test(rawMsg)
    ? `${providerName}剩余空间不足（${rawMsg}），请清理或扩容后再试`
    : `${providerName}剩余空间不足，请清理或扩容后再试`
}

const RE_MISMATCH_GENERIC_STEM =
  /^(?:\d{1,4}|ep?\d{1,4}|s\d{1,2}e\d{1,4}|第?\d{1,4}[集话期]?|正片|完整版|未删减版?|蓝光|原盘|高码|高清|超清|国语|粤语|中字|movie|video|film|feature|main|disc\s*\d*|part\s*\d*|cd\s*\d*)$/i
const RE_MISMATCH_EPISODE = /(?:^|[^a-z0-9])(?:s\d{1,2}e\d{1,4}|ep\d{1,4})(?:$|[^a-z0-9])|第\s*\d+\s*[集话]/i
const RE_MISMATCH_COLLECTION_OR_TV =
  /(?:合集|系列|部曲|全集|打包|\d+\s*[-~至+]\s*\d+|第\s*[一二三四五六七八九十两\d]+\s*[季集话期]|全\s*\d+\s*[集话季期]|Season\s*\d+|(?:^|[^A-Za-z0-9])S\d{1,2}(?:E\d{1,4}|[-~至]S?\d{1,2}|$|[^A-Za-z0-9])|电视剧|剧集|美剧|韩剧|日剧|国产剧|综艺|番剧)/i
const MISMATCH_LATIN_STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "into", "part", "movie", "film", "vol", "episode",
  "edition", "cut", "uncut", "remastered", "extended", "directors", "director", "bluray",
  "remux", "uhd", "hdr", "dovi", "web", "webrip", "hdtv", "x264", "x265", "hevc", "dts",
  "atmos", "truehd", "aac", "mp4", "mkv",
])

export function hasCJKChar(s) {
  return /[\u4e00-\u9fff]/.test(String(s || ""))
}

const RE_OBFUSCATED_CJK_SYMBOL = /[\u4e00-\u9fff][@*#$%^&+=~\\/|·•\-_]+[\u4e00-\u9fffA-Za-z]/
const RE_OBFUSCATED_CJK_PINYIN_SANDWICH = /[\u4e00-\u9fff][A-Za-z][\u4e00-\u9fff]/
const RE_OBFUSCATED_CJK_TRAILING_PINYIN = /^[\u4e00-\u9fff]{1,6}(?:[-_@*#·•]?[A-Za-z][-_@*#·•]?[\u4e00-\u9fff]?){2,}$/

export function isObfuscatedCjkTitle(raw) {
  const s = String(raw || "").trim()
  if (!s || !hasCJKChar(s)) return false
  return (
    RE_OBFUSCATED_CJK_SYMBOL.test(s) ||
    RE_OBFUSCATED_CJK_PINYIN_SANDWICH.test(s) ||
    RE_OBFUSCATED_CJK_TRAILING_PINYIN.test(s)
  )
}

export function deobfuscateCjkText(raw) {
  let s = String(raw || "").trim()
  if (!s || !hasCJKChar(s)) return s
  // Strip symbols & single-letter pinyin placeholders injected between CJK characters (e.g. "云@边有G小卖部" -> "云边有小卖部")
  for (let i = 0; i < 6; i++) {
    const next = s
      .replace(/([\u4e00-\u9fff])[@*#$%^&+=~\\/|·•\-_]+([\u4e00-\u9fffA-Za-z])/g, "$1$2")
      .replace(/([\u4e00-\u9fff])[A-Za-z]([\u4e00-\u9fff])/g, "$1$2")
    if (next === s) break
    s = next
  }
  return s.replace(/\s+/g, " ").trim()
}

function isOrderedSubsequence(sub, full) {
  if (!sub || !full || sub.length > full.length) return false
  let i = 0
  for (let j = 0; j < full.length && i < sub.length; j++) {
    if (sub[i] === full[j]) i += 1
  }
  return i === sub.length
}

// Detects anti-censorship obfuscated variants of a canonical CJK title,
// e.g. "云@边有G小卖部" -> "云边有个小卖部", "新-W-女-W" -> "新闻女王".
export function isObfuscatedVariantOf(candidateRaw, canonicalRaw) {
  const candClean = cleanMediaTitle(candidateRaw).title || String(candidateRaw || "").trim()
  const canonClean = cleanMediaTitle(canonicalRaw).title || String(canonicalRaw || "").trim()
  if (!candClean || !canonClean || candClean === canonClean) return false
  if (!isObfuscatedCjkTitle(candClean) || isObfuscatedCjkTitle(canonClean)) return false

  const candCjk = candClean.replace(/[^\u4e00-\u9fff]/g, "")
  const canonCjk = canonClean.replace(/[^\u4e00-\u9fff]/g, "")
  if (candCjk.length < 2 || canonCjk.length < 2) return false
  if (!isOrderedSubsequence(candCjk, canonCjk)) return false

  const coverage = candCjk.length / canonCjk.length
  const missing = canonCjk.length - candCjk.length
  return coverage >= 0.5 && missing <= Math.max(2, Math.floor(canonCjk.length / 2))
}

export function hasSharedCJKBigram(a, b) {
  const cjkA = String(a || "").replace(/[^\u4e00-\u9fff]/g, "")
  const cjkB = String(b || "").replace(/[^\u4e00-\u9fff]/g, "")
  if (cjkA.length < 2 || cjkB.length < 2) return false
  for (let i = 0; i <= cjkA.length - 2; i++) {
    if (cjkB.includes(cjkA.slice(i, i + 2))) return true
  }
  return false
}

function extractLatinWords(s) {
  const matches = String(s || "").toLowerCase().match(/[a-z]{2,}/g)
  if (!matches) return []
  const out = []
  for (const w of matches) {
    if (w.length >= 3 && !MISMATCH_LATIN_STOPWORDS.has(w) && !out.includes(w)) {
      out.push(w)
    }
  }
  return out
}

function extractLatinInitials(s) {
  const words = String(s || "").toLowerCase().match(/[a-z0-9]+/g)
  if (!words || words.length < 2) return []
  const full = words.map((w) => w[0]).join("")
  const noStop = words
    .filter((w) => w !== "the" && w !== "of" && w !== "and" && w !== "a" && w !== "an")
    .map((w) => w[0])
    .join("")
  const out = []
  if (full.length >= 3) out.push(full)
  if (noStop.length >= 3 && noStop !== full) out.push(noStop)
  return out
}

// Conservatively detects unmistakable bait-and-switch / wrong-movie files inside a single-movie share
// (e.g. "M.Butterfly.1993.mp4" inside "华尔街之狼 (2013)"), without rejecting obfuscated/episode/initialism files.
export function isVideoFilenameMismatch(fileName, expected) {
  if (!fileName || !expected) return false
  if (String(expected.mediaType || "").toLowerCase() === "tv") return false
  const rawShareTitle = String(expected.rawTitle || expected.title || "")
  if (RE_MISMATCH_COLLECTION_OR_TV.test(rawShareTitle)) return false

  const stem = fileStem(fileName)
  if (!stem || RE_MISMATCH_EPISODE.test(stem)) return false
  const { title: fClean, year: fYear } = cleanMediaTitle(stem)
  if (!fClean || RE_MISMATCH_GENERIC_STEM.test(fClean.trim())) return false

  const normFClean = fClean.toLowerCase().replace(/[\s._\-:：·]+/g, "")
  const normStem = stem.toLowerCase().replace(/[\s._\-:：·]+/g, "")
  if (normFClean.length < 2 || RE_MISMATCH_GENERIC_STEM.test(normFClean)) return false

  const expTitlePool = []
  const pushExp = (v) => {
    const s = String(v || "").trim()
    if (s && !expTitlePool.includes(s)) expTitlePool.push(s)
  }
  pushExp(expected.title)
  pushExp(expected.originalTitle)
  pushExp(expected.englishTitle)
  if (expected.rawTitle) pushExp(cleanMediaTitle(expected.rawTitle).title)
  if (Array.isArray(expected.aliasQueries)) {
    for (const a of expected.aliasQueries) pushExp(a)
  }
  if (expTitlePool.length === 0) return false

  const expYears = []
  const pushYear = (y) => {
    const n = Number(y || 0)
    if (n >= 1900 && !expYears.includes(n)) expYears.push(n)
  }
  pushYear(expected.year)
  if (expected.rawTitle) pushYear(extractBestYear(expected.rawTitle))

  const expLatinWords = []
  const expInitials = []
  let hasExpCJK = false
  for (const t of expTitlePool) {
    const normT = t.toLowerCase().replace(/[\s._\-:：·]+/g, "")
    if (normT.length >= 2 && (normStem.includes(normT) || normT.includes(normFClean))) {
      return false
    }
    if (hasCJKChar(t)) {
      hasExpCJK = true
      if (hasSharedCJKBigram(fClean, t)) return false
    }
    for (const w of extractLatinWords(t)) {
      if (!expLatinWords.includes(w)) expLatinWords.push(w)
    }
    for (const ini of extractLatinInitials(t)) {
      if (!expInitials.includes(ini)) expInitials.push(ini)
    }
  }

  const fileLatinWords = extractLatinWords(fClean)
  for (const w of fileLatinWords) {
    if (expLatinWords.includes(w)) return false
  }
  for (const ini of expInitials) {
    if (normFClean === ini || normFClean.startsWith(ini)) return false
  }

  // Rule A: Explicit release year contradiction (>= 3 years apart) with zero title/initialism overlap.
  if (fYear >= 1900 && expYears.length > 0 && expYears.every((ey) => Math.abs(fYear - ey) >= 3)) {
    return true
  }

  // Rule B1: Distinct CJK movie title in filename with zero 2-char CJK overlap against CJK target.
  const fileCJK = fClean.replace(/[^\u4e00-\u9fff]/g, "")
  if (hasExpCJK && fileCJK.length >= 2) {
    return true
  }

  // Rule B2: Distinct multi-token Latin movie title with zero overlap against known Latin originalTitle.
  if (!hasCJKChar(fClean) && expLatinWords.length > 0) {
    const fileTokens = fClean.toLowerCase().match(/[a-z]+/g) || []
    const hasSubstantialLatinWord = fileLatinWords.some((w) => w.length >= 4)
    const yearMatches = fYear >= 1900 && expYears.some((ey) => Math.abs(fYear - ey) <= 1)
    if (fileTokens.length >= 2 && hasSubstantialLatinWord && !yearMatches) {
      return true
    }
  }

  return false
}

const RE_CAPACITY_PAIR = /\d+(?:\.\d+)?\s*[KMGTPE]?B\s*\/\s*\d+(?:\.\d+)?\s*[KMGTPE]?B/i

export function toAccountStatus(provider, rawAccount) {
  const loggedIn = Boolean(rawAccount && (rawAccount.cookie || rawAccount.accessToken || rawAccount.refreshToken))
  const rawTs = loggedIn ? Number(rawAccount.updatedAt || 0) : 0
  // Normalize legacy seconds timestamps (< 1e11) to epoch milliseconds
  const updatedAt = rawTs > 0 && rawTs < 1e11 ? rawTs * 1000 : rawTs
  const totalBytes = loggedIn ? Math.max(0, Number(rawAccount.totalBytes || 0)) : 0
  const usedBytes = loggedIn ? Math.max(0, Number(rawAccount.usedBytes || 0)) : 0
  const freeBytes = totalBytes > 0 ? Math.max(0, totalBytes - usedBytes) : 0
  const usagePercent = totalBytes > 0 ? Math.min(100, Math.round((usedBytes / totalBytes) * 100)) : 0
  const lowSpace = totalBytes > 0 && (freeBytes < 10 * 1024 ** 3 || usagePercent >= 92)
  let detail = loggedIn ? String(rawAccount.detail || "").trim() : ""
  if (loggedIn && totalBytes > 0) {
    const capSummary = formatCapacitySummary(usedBytes, totalBytes)
    if (capSummary) {
      detail = RE_CAPACITY_PAIR.test(detail)
        ? detail.replace(RE_CAPACITY_PAIR, capSummary)
        : [detail, capSummary].filter(Boolean).join(" · ")
    }
  }
  return {
    provider,
    label: providerLabel(provider),
    loggedIn,
    accountId: loggedIn ? resolveAccountIdentity(provider, rawAccount) : "",
    nickname: loggedIn ? String(rawAccount.nickname || rawAccount.userId || "已登录") : "",
    detail,
    usedBytes,
    totalBytes,
    freeBytes,
    usagePercent,
    lowSpace,
    updatedAt,
  }
}

export function mergeCookieString(existing, setCookies) {
  const map = new Map()
  for (const part of String(existing || "").split(";")) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const eq = trimmed.indexOf("=")
    if (eq > 0) {
      map.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim())
    }
  }
  for (const raw of setCookies || []) {
    const first = String(raw || "").split(";")[0].trim()
    const eq = first.indexOf("=")
    if (eq > 0) {
      const k = first.slice(0, eq).trim()
      const v = first.slice(eq + 1).trim()
      if (k && v && v !== "deleted") {
        map.set(k, v)
      }
    }
  }
  return [...map.entries()].map(([k, v]) => `${k}=${v}`).join("; ")
}
