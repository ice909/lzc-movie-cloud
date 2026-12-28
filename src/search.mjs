import {
  DEFAULT_TG_CHANNELS,
  canonicalShareKey,
  cleanMediaTitle,
  deobfuscateCjkText,
  extractBestYear,
  fileExt,
  hasCJKChar,
  hasSharedCJKBigram,
  isObfuscatedCjkTitle,
  isObfuscatedVariantOf,
  isSupportedProvider,
  isVideoFilename,
  isVideoFilenameMismatch,
  parseShareLink,
  parseTelegramChannelList,
  providerLabel,
} from "./core.mjs"
import { guangyaBatchCheckSharesAlive } from "./providers/guangya.mjs"
import { pan115BatchCheckSharesAlive } from "./providers/pan115.mjs"
import { quarkBatchCheckSharesAlive } from "./providers/quark.mjs"

export const KV_TG_UNREACHABLE = "search:tg_unreachable_until"
export const TG_UNREACHABLE_COOLDOWN_MS = 5 * 60 * 1000
export const TG_UNREACHABLE_COOLDOWN_SEC = 300
const VERIFY_CACHE_PREFIX = "cloud:verify:v1:"
const VERIFY_ALIVE_TTL_SEC = 1800
const VERIFY_DEAD_TTL_SEC = 7200

const RELEASE_TAGS = [
  ["4K", /\b4k\b|2160p|超高清/i],
  ["1080P", /\b1080p\b/i],
  ["REMUX", /\bremux\b/i],
  ["杜比视界", /dolby\s*vision|\b(?:DV|DoVi)\b|杜比视界/i],
  ["HDR", /\bHDR(?:10\+?)?\b/i, "杜比视界"],
  ["全景声", /全景[声聲]|\bAtmos\b/i],
  ["国粤双语", /[国國][粤粵]|[国國][语語]\s*[/、+&和与及 ]*\s*[粤粵][语語]/],
  ["内封简繁", /[内內]封\s*[简簡](?:体|體)?(?:中文|中)?\s*[/、&+和 ]*\s*繁/],
  ["中字", /中字|中[文英]字幕|[简簡]中|繁中/, "内封简繁"],
  ["60fps", /\b60\s*fps\b|60\s*[帧幀]/i],
  ["高码", /高码|高帧/i],
  ["全集", /全集|完结|全\s*\d+\s*[集话期]/],
]

const SIZE_VALUE_RE = /(\d+(?:\.\d+)?)\s*(TB|GB|MB|G|M)(?![a-z0-9]|\s*\/\s*s\b)/i
const LABELED_SIZE_RE = new RegExp("(?:大小|体积|容量)\\s*[:：]?\\s*" + SIZE_VALUE_RE.source, "i")
const STANDALONE_SIZE_RE = new RegExp("(?:^|[^a-z0-9])" + SIZE_VALUE_RE.source, "i")
const PASSWORD_RE = /(?:提取码|访问码|密码|receive_code|password|pwd)\s*[:：=\s]\s*([A-Za-z0-9]{4})\b/i
const TITLE_PREFIX_RE =
  /^(?:(?:资源|影片|影视|电影|剧集|动漫|动画|综艺|节目)?(?:名称|片名|标题|资源名|剧名)|影视|电影|剧集|电视剧|连续剧|网剧|短剧|动漫|动画|番剧|国漫|日漫|综艺|纪录片|美剧|韩剧|日剧|港剧|台剧|泰剧|英剧)\s*[:：]\s*/
const LEADING_DECORATION_RE = /^[^\p{L}\p{N}《「【（(]+/u
const SYNOPSIS_MARKER_RE = /(?:剧情简介|内容简介|故事简介|简介|剧情)\s*[:：]/
const PROSE_RE = /[。！？!?]|[，,].*[，,]|讲述了|故事发生在|故事围绕|(?:本剧|该片|影片)讲述/
const TG_DETAIL_PREFIX_RE =
  /^(?:(?:文件|资源)?(?:大小|体积|容量)|音轨|字幕|画质|规格|帧率|标签|格式)(?:\s*[:：]|\s+|(?=\d))/
const TG_SPEC_LINE_RE = new RegExp(
  "^(?:" +
    [SIZE_VALUE_RE.source, ...RELEASE_TAGS.map(([, p]) => p.source)].join("|") +
    "|[\\s./|,+&、，：:【】()（）-])+$",
  "i"
)
const NON_VIDEO_EXTENSIONS = new Set([
  ".mp3", ".flac", ".wav", ".ape", ".aac", ".ogg", ".m4a", ".wma",
  ".pdf", ".epub", ".mobi", ".azw3", ".txt", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
  ".py", ".js", ".apk", ".exe", ".dmg", ".msi", ".ipa", ".deb", ".rpm",
  ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".svg", ".psd",
])
const SIDECAR_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".nfo", ".srt", ".ass", ".ssa", ".sub", ".vtt", ".txt"])
const RE_TRAILING_SIZE_HINT = /\s*(?:[（(]\s*\d+(?:\.\d+)?\s*[KMGT]?B\s*[）)]|\d+(?:\.\d+)?\s*[KMGT]?B)\s*$/i
const MAX_SEARCH_TITLE_CHARS = 64
const SEARCH_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
const RE_SHORT_DRAMA_SPAM =
  /(?:(?:AI|Ai|微|竖屏|抖音|快手|爆款|爽文|逆袭)?短剧|(?:^|[^\d])7\d{16,19}(?:$|[^\d])|\b\d{15,20}\b)/i
const RE_NON_VIDEO_TITLE_NOISE =
  /(?:小说|电子书|全本|精校版|Kindle|\b(?:EPUB|MOBI|AZW3|PDF|TXT)\b|\bBoxed\s*Set\b|\b\d+\s*-?\s*Book\b|共\s*\d+\s*册|套书|有声书|有声小说|广播剧|听书|喜马拉雅|原声带|原声大碟|无损音乐|\b(?:OST|FLAC|MP3)\b|漫画|画集|设定集|壁纸|头像|表情包|整合包|模组|\bMOD\b|材质包|光影|基岩版|手机版|国际版|Java版|网易版|启动器|存档|地图包|修改器|风灵月影|破解版|学习版|免安装|安装包|单机游戏|PC游戏|Switch|网课|教程|课件|PPT模板|物理学)/i
const RE_STRONG_VIDEO_CUE =
  /(?:4K|2160P|1080P|720P|REMUX|BLU-?RAY|WEB-DL|MKV|MP4|杜比视界|HDR|全\s*\d+\s*集|第\s*[一二三四五六七八九十\d]+\s*[季集话]|S\d{1,2}|电影|剧集|电视剧|大电影|蓝光|原盘)/i
const RE_MOCKBUSTER_SPAM = /(?:盗版|山寨|枪版|抢先版|最火.*资源|资源合集包)/i
const RE_SEARCH_BONUS_NOISE = /(?:幕后特辑|幕后纪录片|幕后花絮|花絮|预告片?|宣传片|彩蛋|采访|特辑|制作特辑|Making\s+of|Behind\s+the\s+Scenes)/i
const RE_PURE_YEAR = /^(?:19|20)\d{2}$/
const RE_ISO_DATE = /\b(?:19|20)\d{2}[-./]\d{1,2}[-./]\d{1,2}\b/g
const RE_TRAILING_PART_CN = /第?([二三四五六七八九十])[部季期]?$/
const RE_TRAILING_ROMAN = /(?:part)?(iv|iii|ii)$/i
const RE_SEQUEL_RANGE = /(?:^|[^\d.])([1-9])\s*(?:[-~至+＋、&/和到]|部\s*[+和&]\s*第?)\s*([1-9]|10)(?:[^\d集话期.]|$)/g
const RE_PINYIN_LEAD_CJK = /^[A-Za-z](?:\s+)?[\u4e00-\u9fff]{3,}/
const RE_EMBED_SEQUEL_DIGIT = /^([\u4e00-\u9fff]{2,6})([2-9])(之[\u4e00-\u9fff]{2,})$/
const RE_SEARCH_TV_CUE =
  /(?:第\s*[一二三四五六七八九十两\d]+\s*[季集话期]|全\s*\d+\s*[集话季期]|更新至|更至|连载|电视剧|剧集|美剧|韩剧|日剧|国产剧|港剧|台剧|泰剧|英剧|番剧|综艺|Season\s*\d+|(?:^|[^A-Za-z0-9])S\d{1,2}(?:E\d{1,4}|[-~至]S?\d{1,2}|$|[^A-Za-z0-9]))/i
const RE_SEARCH_MOVIE_CUE = /(?:电影版|剧场版|劇場版|大电影|独立电影|电影\s*\d{4})/i
const RE_COLLECTION_CUE = /(?:合集|系列|部曲|全集|打包|\d+\s*[-~至+]\s*\d+)/i
const RE_LATIN_TECH_ONLY =
  /^(?:4K|2160P|1080P|720P|UHD|FHD|HDR10\+?|HDR|DV|REMUX|BLU-?RAY|WEB-DL|WEBRIP|HDTV|IMAX|DTS|ATMOS|HEVC|H\.?265|X265|AAC)+$/i
const ENGLISH_TITLE_MINOR_WORDS = new Set([
  "a", "an", "and", "as", "at", "by", "for", "from", "in", "into", "nor", "of", "on", "or", "per", "the", "to", "via", "with",
])

export function normalizeEnglishTitleCase(raw) {
  const s = String(raw || "").trim()
  if (!s || /[\u4e00-\u9fff]/.test(s)) return s
  const tokens = s.match(/[A-Za-z]+(?:['’][A-Za-z]+)?/g)
  if (!tokens || !tokens.length) return s
  const wholeIsAllUpper = s === s.toUpperCase() && /[A-Z]/.test(s)
  let idx = 0
  const lastIdx = tokens.length - 1
  return s.replace(/[A-Za-z]+(?:['’][A-Za-z]+)?/g, (word) => {
    const pos = idx++
    const lower = word.toLowerCase()
    const isAllLower = word === lower
    const isAllUpper = word === word.toUpperCase()
    if (!isAllLower && !isAllUpper) return word
    if (pos > 0 && pos < lastIdx && ENGLISH_TITLE_MINOR_WORDS.has(lower)) return lower
    if (isAllUpper && /^(?:II|III|IV|VI|VII|VIII|IX)$/.test(word)) return word
    if (!wholeIsAllUpper && isAllUpper && word.length <= 3 && !ENGLISH_TITLE_MINOR_WORDS.has(lower)) return word
    return lower[0].toUpperCase() + lower.slice(1)
  })
}

export function isNonVideoNoiseItem(item, keyword = "") {
  const kw = String(keyword || "")
  const title = String(item?.title || "")
  const rawText = String(item?.rawText || "")
  if (!/短剧/.test(kw) && RE_SHORT_DRAMA_SPAM.test(title)) return true
  if (RE_MOCKBUSTER_SPAM.test(title)) return true
  if (RE_NON_VIDEO_TITLE_NOISE.test(kw)) return false
  if (RE_STRONG_VIDEO_CUE.test(title) || RE_STRONG_VIDEO_CUE.test(rawText)) return false
  return RE_NON_VIDEO_TITLE_NOISE.test(title)
}

export function decodeHtmlText(html = "") {
  const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }
  return String(html ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#\d+|#x[\da-f]+);/gi, (full, key) => {
      if (key[0] !== "#") return entities[key.toLowerCase()] || full
      const cp = key[1].toLowerCase() === "x" ? parseInt(key.slice(2), 16) : Number(key.slice(1))
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : full
    })
    .trim()
}

export function extractReleaseSize(text) {
  const s = String(text || "")
  const match = LABELED_SIZE_RE.exec(s) || STANDALONE_SIZE_RE.exec(s)
  if (!match) return ""
  const amount = Number(match[1])
  if (!Number.isFinite(amount) || amount <= 0) return ""
  return `${amount} ${match[2][0].toUpperCase()}B`
}

export function parseSizeToBytes(sizeStr) {
  const m = /^(\d+(?:\.\d+)?)\s*([TGM])B$/i.exec(String(sizeStr || "").trim())
  if (!m) return 0
  const val = Number(m[1])
  const unit = m[2].toUpperCase()
  if (unit === "T") return val * 1024 ** 4
  if (unit === "G") return val * 1024 ** 3
  return val * 1024 ** 2
}

export function extractReleaseTags(text) {
  const words = String(text || "").replace(/[._-]+/g, " ")
  const tags = []
  for (const [tag, pattern, suppressedBy] of RELEASE_TAGS) {
    if (pattern.test(words) && (!suppressedBy || !tags.includes(suppressedBy))) {
      tags.push(tag)
    }
    if (tags.length >= 4) break
  }
  return tags
}

export function detectReleaseWarning(text) {
  const s = String(text || "")
  if (/(?:\.iso\b|\bBDISO\b|原盘\s*ISO|蓝光原盘[\s._-]*ISO)/i.test(s)) {
    return "ISO 原盘镜像"
  }
  if (/\.(?:zip|rar|7z)\b/i.test(s)) {
    return "压缩包"
  }
  return ""
}

function isPlausibleHeading(text) {
  return (
    /[\p{L}\p{N}]/u.test(text) &&
    !PROSE_RE.test(text) &&
    Array.from(text).length <= MAX_SEARCH_TITLE_CHARS
  )
}

function extractHeadingCandidate(line) {
  const heading = String(line || "")
    .split(SYNOPSIS_MARKER_RE, 1)[0]
    .replace(LEADING_DECORATION_RE, "")
    .replace(TITLE_PREFIX_RE, "")
    .replace(LEADING_DECORATION_RE, "")
    .replace(TITLE_PREFIX_RE, "")
    .trim()
  if (
    isPlausibleHeading(heading) &&
    !/^(?:https?:|magnet:|链接|下载|提取码|访问码|密码|标签|频道|描述|简介|夸克|115|光鸭|百度|阿里|迅雷|天翼|移动|UC|网盘|云盘)/i.test(heading)
  ) {
    return heading
      .replace(/^《([^《》]+)》$/, "$1")
      .replace(LEADING_DECORATION_RE, "")
      .replace(TITLE_PREFIX_RE, "")
      .trim()
  }
  const quoted = /《([^《》\n]+)》|「([^「」\n]+)」/.exec(line)
  const bracket = /^[【（(]([^【】（）()]+)[】）)]/.exec(heading)
  const title = (quoted?.[1] || quoted?.[2] || bracket?.[1] || "").trim()
  if (/^(?:(?:19|20)\d{2}|4K|2160P|1080P|HDR|REMUX|DV|电影|剧集|电视剧|动漫|剧情|资源)$/i.test(title)) {
    return ""
  }
  return isPlausibleHeading(title) ? title : ""
}

export function pickSearchDisplayTitle(primaryText, fallbackText = "") {
  for (const src of [primaryText, fallbackText]) {
    for (const rawLine of String(src || "").split(/\r?\n/)) {
      const candidate = extractHeadingCandidate(rawLine.trim())
      if (candidate) return candidate
    }
  }
  const firstLine = (String(primaryText || "").trim() || String(fallbackText || "").trim()).split(/\r?\n/, 1)[0]
  const cleaned = cleanMediaTitle(firstLine)
  if (cleaned.title) return cleaned.title
  const chars = Array.from(firstLine)
  return chars.length > MAX_SEARCH_TITLE_CHARS
    ? `${chars.slice(0, MAX_SEARCH_TITLE_CHARS - 1).join("")}…`
    : chars.join("")
}

function buildSearchHit({ rawLink, title, password = "", channel = "", datetime = "", detailText = "", matchText = "" }) {
  const fixedLink = String(rawLink || "").replace(/pan\.qoark\.cn\//gi, "pan.quark.cn/")
  const parsed = parseShareLink(fixedLink, password)
  if (!parsed) return null

  const cleanDetail = String(detailText || title || "").replace(/https?:\/\/[^\s<>"'，。]+/gi, " ")
  const resolvedPassword = parsed.password || PASSWORD_RE.exec(cleanDetail)?.[1] || ""
  const displayTitle = pickSearchDisplayTitle(title, cleanDetail) || `${providerLabel(parsed.provider)}资源`
  const cleaned = cleanMediaTitle(displayTitle)
  const fallbackYear = cleaned.year || cleanMediaTitle(cleanDetail).year || 0
  const shareKey = canonicalShareKey(parsed.provider, parsed.shareId)

  return {
    shareKey,
    shareId: parsed.shareId,
    title: displayTitle,
    cleanTitle: cleaned.title || displayTitle,
    rawText: cleanDetail.replace(/\s+/g, " ").trim().slice(0, 240),
    matchText: String(matchText || "").slice(0, 600),
    year: fallbackYear,
    link: parsed.rawUrl,
    password: resolvedPassword,
    driveType: parsed.provider,
    driveLabel: providerLabel(parsed.provider),
    channel: String(channel || ""),
    datetime: String(datetime || ""),
    size: extractReleaseSize(cleanDetail),
    tags: extractReleaseTags(`${displayTitle} ${cleanDetail}`),
    warning: detectReleaseWarning(`${displayTitle} ${cleanDetail}`),
    verified: false,
  }
}

/**
 * Extracts the inner HTML of `<div class="tgme_widget_message_text...">...</div>`
 * using balanced `<div>` tag depth so nested `<div>` elements never truncate early.
 */
function extractBalancedMessageTextBlocks(segmentHtml) {
  const blocks = []
  const openRe = /<div\b[^>]*class=["'][^"']*\btgme_widget_message_text\b[^"']*["'][^>]*>/gi
  let openMatch
  while ((openMatch = openRe.exec(segmentHtml)) !== null) {
    const contentStart = openMatch.index + openMatch[0].length
    const divTagRe = /<\/?div\b[^>]*>/gi
    divTagRe.lastIndex = contentStart
    let depth = 1
    let endIdx = -1
    let tagMatch
    while ((tagMatch = divTagRe.exec(segmentHtml)) !== null) {
      if (tagMatch[0].startsWith("</")) {
        depth -= 1
        if (depth === 0) {
          endIdx = tagMatch.index
          openRe.lastIndex = tagMatch.index + tagMatch[0].length
          break
        }
      } else if (!tagMatch[0].endsWith("/>")) {
        depth += 1
      }
    }
    if (endIdx >= contentStart) {
      blocks.push(segmentHtml.slice(contentStart, endIdx))
    }
  }
  return blocks
}

export function extractTelegramBeforeCursor(channel, html) {
  let oldest = Infinity
  const target = String(channel || "").toLowerCase()
  for (const match of String(html || "").matchAll(/\bdata-post=["']([A-Za-z0-9_]+)\/(\d+)["']/g)) {
    if (!target || match[1].toLowerCase() === target) {
      const id = Number(match[2])
      if (Number.isSafeInteger(id) && id > 0) oldest = Math.min(oldest, id)
    }
  }
  return Number.isSafeInteger(oldest) && oldest > 1 ? oldest : 0
}

export function parseTelegramChannelHtml(channel, html) {
  const rawHtml = String(html || "")
  if (!rawHtml) return []

  const hasWraps = rawHtml.includes("tgme_widget_message_wrap")
  const messageSegments = hasWraps ? rawHtml.split("tgme_widget_message_wrap").slice(1) : [rawHtml]
  const items = []

  for (const segment of messageSegments) {
    const textBlocks = extractBalancedMessageTextBlocks(segment)
    if (textBlocks.length === 0) continue
    const bodyHtml = hasWraps && textBlocks.length > 1 ? textBlocks[textBlocks.length - 1] : textBlocks.join("\n")
    const datetime = /<time\b[^>]*datetime=["']([^"']+)["']/i.exec(segment)?.[1] || ""

    const plainLines = decodeHtmlText(bodyHtml)
      .split(/\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    const fallbackTitle = pickSearchDisplayTitle(
      plainLines.find((line) => !/https?:\/\//i.test(line)) || ""
    )

    const resources = []
    let current = { title: "", lines: [], shares: [] }

    for (const rawLine of bodyHtml.split(/<br\s*\/?>|\n/i)) {
      const display = decodeHtmlText(rawLine)
      const beforeLink = decodeHtmlText(rawLine.split(/<a\b|https?:\/\//i, 1)[0])
      const cleanedLead = beforeLink.replace(/^[^\p{L}\p{N}]+/u, "")
      const isSpecLine = TG_DETAIL_PREFIX_RE.test(cleanedLead) || TG_SPEC_LINE_RE.test(cleanedLead)
      const candidateTitle = !isSpecLine ? extractHeadingCandidate(beforeLink) : ""

      if (candidateTitle && (!current.title || current.shares.length > 0 || TITLE_PREFIX_RE.test(beforeLink))) {
        if (current.shares.length > 0) {
          resources.push(current)
          current = { title: "", lines: [], shares: [] }
        }
        current.title = candidateTitle
      }

      if (display) current.lines.push(display)

      const lineUrls = new Set([
        ...Array.from(rawLine.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi), (m) => decodeHtmlText(m[1])),
        ...(display.match(/https?:\/\/[^\s<>"'，。]+/gi) || []),
      ])
      for (const u of lineUrls) {
        const parsed = parseShareLink(`${display} ${u}`)
        if (parsed) {
          current.shares.push({
            rawUrl: parsed.rawUrl,
            password: parsed.password || PASSWORD_RE.exec(display)?.[1] || "",
          })
        }
      }
    }

    if (current.shares.length > 0) {
      resources.push(current)
    } else if (resources.length > 0 && current.lines.length > 0) {
      resources[resources.length - 1].lines.push(...current.lines)
    }

    for (const entry of resources) {
      const blockText = entry.lines.join("\n")
      const blockPassword = PASSWORD_RE.exec(blockText)?.[1] || ""
      for (const share of entry.shares) {
        const hit = buildSearchHit({
          rawLink: share.rawUrl,
          title: entry.title || fallbackTitle,
          password: share.password || blockPassword,
          channel,
          datetime,
          detailText: blockText,
        })
        if (hit) items.push(hit)
      }
    }
  }

  return items
}

function readGlobalCooldown() {
  try {
    const res = host?.kv?.get?.(KV_TG_UNREACHABLE, { scope: "global" })
    if (res?.found) return Number(res.value || 0)
  } catch {
    // ignore if kv unavailable in minimal test stub
  }
  return 0
}

function writeGlobalCooldown(untilMs) {
  try {
    if (untilMs > 0) {
      host?.kv?.set?.(KV_TG_UNREACHABLE, untilMs, {
        scope: "global",
        ttlSec: TG_UNREACHABLE_COOLDOWN_SEC,
      })
    } else {
      host?.kv?.delete?.(KV_TG_UNREACHABLE, { scope: "global" })
    }
  } catch {
    // ignore if kv unavailable in minimal test stub
  }
}

export async function searchTelegramChannels(keyword, channels = DEFAULT_TG_CHANNELS, options = {}) {
  const q = String(keyword || "").trim()
  if (!q) return []

  const page = Math.max(1, Number(options.page) || 1)
  const tgBeforeIn = options.tgBefore && typeof options.tgBefore === "object" ? options.tgBefore : {}
  const nextTgBefore = Object.create(null)

  const cooldownUntil = options.ignoreCooldown ? 0 : readGlobalCooldown()
  if (cooldownUntil > Date.now()) {
    if (options.meta) {
      options.meta.skippedByCooldown = true
      options.meta.nextTgBefore = nextTgBefore
    }
    return []
  }

  const parsedChannels = parseTelegramChannelList(channels).filter(
    (ch) => page === 1 || (Number.isSafeInteger(Number(tgBeforeIn[ch])) && Number(tgBeforeIn[ch]) > 1)
  )
  if (parsedChannels.length === 0) return []

  const results = []
  const seen = new Set()
  const deadline = Date.now() + 3500
  let totalOk = 0
  let totalFail = 0
  let lastErrMsg = ""

  for (let i = 0; i < parsedChannels.length; i += 8) {
    const remainingMs = deadline - Date.now()
    if (remainingMs < 700) break
    const batch = parsedChannels.slice(i, i + 8)
    const batchesLeft = Math.max(1, Math.ceil((parsedChannels.length - i) / 8))
    const timeoutMs = Math.max(800, Math.min(2200, Math.floor(remainingMs / batchesLeft)))

    const requests = batch.map((ch) => {
      const beforeParam = page > 1 && tgBeforeIn[ch] ? `&before=${encodeURIComponent(String(tgBeforeIn[ch]))}` : ""
      return {
        url: `https://t.me/s/${encodeURIComponent(ch)}?q=${encodeURIComponent(q)}${beforeParam}`,
        timeoutMs,
        headers: { "User-Agent": "Mozilla/5.0" },
      }
    })

    const responses = await host.fetch(requests)
    let batchOk = 0
    let batchNetFailures = 0

    for (let idx = 0; idx < responses.length; idx++) {
      const res = responses[idx]
      const channel = batch[idx]
      if (!res || !res.ok) {
        totalFail += 1
        if (!res || !res.status) batchNetFailures += 1
        if (!lastErrMsg) lastErrMsg = res?.error || `HTTP ${res?.status || 0}`
        continue
      }
      const body = typeof res.text === "function" ? await res.text() : res.body || ""
      totalOk += 1
      batchOk += 1
      if (!body) continue

      const beforeCursor = extractTelegramBeforeCursor(channel, body)
      if (page < 5 && beforeCursor > 1 && (page === 1 || beforeCursor < Number(tgBeforeIn[channel] || Infinity))) {
        nextTgBefore[channel] = beforeCursor
      }

      for (const hit of parseTelegramChannelHtml(channel, body)) {
        if (!seen.has(hit.shareKey)) {
          seen.add(hit.shareKey)
          results.push(hit)
        }
      }
    }

    if (batchOk === 0 && batchNetFailures === batch.length) {
      writeGlobalCooldown(Date.now() + TG_UNREACHABLE_COOLDOWN_MS)
      host?.log?.warn?.("Telegram 频道不可达，启用 5 分钟冷却熔断", {
        keyword: q,
        error: lastErrMsg || "network unreachable",
      })
      if (options.meta) {
        options.meta.networkUnreachable = true
        options.meta.error = lastErrMsg || "Telegram 网络不可达"
      }
      break
    }
  }

  if (totalOk > 0 && cooldownUntil > 0) {
    writeGlobalCooldown(0)
  }

  if (options.meta) {
    options.meta.okCount = totalOk
    options.meta.failCount = totalFail
    options.meta.nextTgBefore = nextTgBefore
    if (totalOk === 0 && totalFail > 0 && !options.meta.error) {
      options.meta.error = lastErrMsg || "Telegram 请求失败"
    }
  }

  return results
}

function buildMelostRequest(keyword, pageNum, timeoutMs = 3500) {
  const q = normalizeEnglishTitleCase(keyword)
  return {
    url: "https://www.melost.cn/v1/search/disk",
    method: "POST",
    timeoutMs,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "Mozilla/5.0",
    },
    body: { q, page: pageNum, size: 40 },
  }
}

function buildWpysRequest(keyword, timeoutMs = 2200) {
  return {
    url: `https://wpys.cc/s/${encodeURIComponent(keyword)}.html`,
    method: "GET",
    timeoutMs,
    headers: { "User-Agent": SEARCH_UA, Referer: "https://wpys.cc/" },
  }
}

function buildAipanSearchRequest(keyword, timeoutMs = 2200) {
  return {
    url: `https://www.aipan.me/api/movies/search?q=${encodeURIComponent(keyword)}`,
    method: "GET",
    timeoutMs,
    headers: {
      "User-Agent": SEARCH_UA,
      Referer: "https://www.aipan.me/",
      Origin: "https://www.aipan.me",
      Accept: "application/json",
    },
  }
}

function buildAipanDetailRequest(movieId, timeoutMs = 2500) {
  const id = encodeURIComponent(String(movieId || ""))
  return {
    url: `https://www.aipan.me/api/movies/detail/${id}`,
    method: "GET",
    timeoutMs,
    headers: {
      "User-Agent": SEARCH_UA,
      Referer: `https://www.aipan.me/movie/${id}`,
      Origin: "https://www.aipan.me",
      Accept: "application/json",
    },
  }
}

export function normalizeMatchText(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[\s._\-–—:：·‧・,，、。!！?？'’"“”()（）[\]【】《》/\\|｜+＋]+/g, "")
}

function cnDigitValue(ch) {
  const map = { 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
  return map[ch] || 0
}

export function splitTrailingSequelNum(normKw) {
  if (!normKw || RE_PURE_YEAR.test(normKw)) return null
  const cnMatch = normKw.match(RE_TRAILING_PART_CN)
  if (cnMatch && cnMatch.index > 0) {
    const base = normKw.slice(0, cnMatch.index)
    const n = cnDigitValue(cnMatch[1])
    if (Array.from(base).length >= 2 && n >= 2) return { base, num: n }
  }
  const romMatch = normKw.match(RE_TRAILING_ROMAN)
  if (romMatch && romMatch.index > 0) {
    const base = normKw.slice(0, romMatch.index)
    const r = romMatch[1].toLowerCase()
    const n = r === "ii" ? 2 : r === "iii" ? 3 : r === "iv" ? 4 : 0
    if (Array.from(base).length >= 2 && n >= 2) return { base, num: n }
  }
  const base = normKw.replace(/\d+$/, "")
  if (!base || base === normKw || Array.from(base).length < 2) return null
  const n = parseInt(normKw.slice(base.length), 10)
  if (!Number.isFinite(n) || n < 1 || n > 20) return null
  return { base, num: n }
}

function matchesSequelRange(title, normKw) {
  const split = splitTrailingSequelNum(normKw)
  if (!split) return false
  const noDates = String(title || "").replace(RE_ISO_DATE, " ")
  const normTitle = normalizeMatchText(noDates)
  if (!normTitle.includes(split.base)) return false
  const { title: cleanTitle } = cleanMediaTitle(noDates)
  const normClean = normalizeMatchText(cleanTitle)
  const altClean = RE_PINYIN_LEAD_CJK.test(cleanTitle) ? normClean.slice(1) : normClean
  if (normClean && !normClean.startsWith(split.base) && !altClean.startsWith(split.base)) return false
  RE_SEQUEL_RANGE.lastIndex = 0
  let m
  while ((m = RE_SEQUEL_RANGE.exec(noDates)) !== null) {
    const lo = parseInt(m[1], 10)
    const hi = parseInt(m[2], 10)
    if (lo < hi && hi <= 10 && lo <= split.num && split.num <= hi) return true
  }
  return false
}

function hasExactSubtitleSegment(cleanTitle, normKw) {
  if (!cleanTitle || !normKw) return false
  const parts = String(cleanTitle).split(/[:：·\-－—/｜|]+/)
  if (parts.length < 2) return false
  for (let i = 1; i < parts.length; i++) {
    if (normalizeMatchText(parts[i]) === normKw) return true
  }
  return false
}

function matchTextHasCleanTitleMatch(matchText, normKw) {
  if (!matchText || !normKw || Array.from(normKw).length < 4) return false
  for (const line of String(matchText).split("\n")) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const entry = trimmed
      .replace(/^(?:file|dir|folder):/i, "")
      .replace(RE_TRAILING_SIZE_HINT, "")
      .trim()
    if (!entry) continue
    const cleaned = cleanMediaTitle(entry).title
    const normEntry = normalizeMatchText(cleaned)
    if (!normEntry) continue
    if (normEntry === normKw || (Array.from(normKw).length >= 6 && normEntry.startsWith(normKw))) {
      return true
    }
  }
  return false
}

function sanitizeLatinOriginal(raw) {
  const s = String(raw || "").trim()
  if (!s || hasCJKChar(s)) return ""
  const cleaned = s.replace(/[【】\[\]()（）]+/g, " ").replace(/\s+/g, " ").trim()
  if (cleaned.length < 3 || cleaned.length > 60) return ""
  if (!/[A-Za-z]{2,}/.test(cleaned)) return ""
  if (RE_LATIN_TECH_ONLY.test(cleaned.replace(/\s+/g, ""))) return ""
  return normalizeEnglishTitleCase(cleaned)
}

export function selectAipanMovies(searchPayload, keyword) {
  const movies = Array.isArray(searchPayload?.movies) ? searchPayload.movies : []
  if (movies.length === 0) return []
  const normKw = normalizeMatchText(keyword)
  const kwIsPureYear = RE_PURE_YEAR.test(normKw)
  const kwSplit = splitTrailingSequelNum(normKw)
  const scored = []
  for (const mv of movies) {
    const id = String(mv?.id || "").trim()
    if (!id) continue
    if (Array.isArray(mv.panKinds) && !mv.panKinds.some((k) => isSupportedProvider(String(k || "").toLowerCase()))) {
      continue
    }
    const rawTitle = String(mv.title || "").trim()
    const rawSub = String(mv.subtitle || "").trim()
    const normTitle = normalizeMatchText(rawTitle)
    const normSub = normalizeMatchText(rawSub)
    const normLead = normalizeMatchText(rawTitle.split(/\s+/)[0] || "")
    let score = 0
    if (kwIsPureYear) {
      if (normLead === normKw || normTitle === normKw) score = 100
      else if (normTitle.startsWith(normKw) || normSub.startsWith(normKw)) score = 80
      else continue
    } else if (normKw && (normTitle || normSub)) {
      if (normLead === normKw || normTitle === normKw || normSub === normKw) score = 100
      else if (normTitle.startsWith(normKw) || normSub.startsWith(normKw) || (normLead && normKw.startsWith(normLead))) {
        score = 85
      } else if (normTitle.includes(normKw) || normSub.includes(normKw)) {
        score = 72
      } else if (kwSplit && kwSplit.num >= 2 && (normTitle.startsWith(kwSplit.base) || normSub.startsWith(kwSplit.base))) {
        score = 70
      }
    }
    if (score > 0 || (!kwIsPureYear && movies.length <= 2)) {
      scored.push({ id, title: rawTitle, subtitle: rawSub, year: Number(mv.year || 0) || 0, score })
    }
  }
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, 2)
}

function extractExpandedMovieQuery(aipanMovies, keyword) {
  const normKw = normalizeMatchText(keyword)
  if (!normKw || RE_PURE_YEAR.test(normKw) || !Array.isArray(aipanMovies)) return ""
  const kwSplit = splitTrailingSequelNum(normKw)
  for (const mv of aipanMovies) {
    const rawTitle = String(mv.title || "").trim()
    const rawSub = String(mv.subtitle || "").trim()
    const firstToken = rawTitle.split(/\s+/)[0] || ""
    const cleaned = cleanMediaTitle(firstToken).title || firstToken
    const normCand = normalizeMatchText(cleaned)
    if (!normCand || normCand === normKw || cleaned.length > 24) continue
    const normFull = normalizeMatchText(rawTitle)
    const normSub = normalizeMatchText(rawSub)
    if (normCand.includes(normKw)) return cleaned
    if (normSub && normSub.includes(normKw)) return cleaned
    if (normFull.includes(normKw) && hasCJKChar(cleaned)) return cleaned
    if (kwSplit && kwSplit.num >= 2 && normCand.startsWith(kwSplit.base) && normCand !== kwSplit.base) {
      return cleaned
    }
  }
  return ""
}

function extractLatinTitleFromAipanMovies(aipanMovies) {
  if (!Array.isArray(aipanMovies)) return ""
  for (const mv of aipanMovies) {
    const rawTitle = String(mv?.title || "").trim()
    const m = rawTitle.match(/[A-Za-z][A-Za-z0-9\s:'’\-&.!]{2,55}/)
    if (m?.[0]) {
      const cand = sanitizeLatinOriginal(m[0])
      if (cand) return cand
    }
  }
  return ""
}

function deriveWave1AltQuery(keyword, resolved) {
  if (!resolved) return ""
  const normKw = normalizeMatchText(keyword)
  if (!normKw || RE_PURE_YEAR.test(normKw)) return ""
  const kwSplit = splitTrailingSequelNum(normKw)
  const hintTitle = String(resolved.title || "").trim()
  const hintOrig = String(resolved.originalTitle || "").trim()
  const hintMediaType = String(resolved.mediaType || "").toLowerCase()

  if (hintTitle && hasCJKChar(hintTitle) && hintTitle.length <= 24) {
    const normHint = normalizeMatchText(hintTitle)
    if (normHint && normHint !== normKw) {
      if (!hasCJKChar(keyword)) return hintTitle
      if (normHint.includes(normKw)) return hintTitle
      if (kwSplit && kwSplit.num >= 2 && normHint.startsWith(kwSplit.base) && normHint !== kwSplit.base) {
        return hintTitle
      }
    }
  }
  if (hasCJKChar(keyword) && hintMediaType === "tv") {
    const latinCand = sanitizeLatinOriginal(hintOrig)
    if (latinCand) return latinCand
  }
  return ""
}

export function parseAipanDetailPayload(detail) {
  if (!detail || !Array.isArray(detail.panLinks)) return []
  const baseTitle = pickSearchDisplayTitle(String(detail.title || ""))
  const year = Number(detail.year || 0) || 0
  const matchText = [detail.title, detail.aka].filter(Boolean).join(" ").trim()
  const rawDt = String(detail.updatedAt || detail.addedAt || "").trim()
  const dt = rawDt.replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})$/, "$1T$2+08:00")
  const leadToken = normalizeMatchText((baseTitle.split(/\s+/)[0] || "").replace(/\[[^\]]*\]/g, ""))
  const fallbackTitle = year > 0 && baseTitle && !baseTitle.includes(String(year)) ? `${baseTitle} (${year})` : baseTitle
  const out = []
  const seen = new Set()

  for (const p of detail.panLinks) {
    if (!p) continue
    const rawLink = String(p.url || p.link || "").replace(/pan\.qoark\.cn\//i, "pan.quark.cn/")
    const linkTitle = String(p.title || "").trim()
    let rawTitle = fallbackTitle
    if (linkTitle) {
      const normLinkTitle = normalizeMatchText(linkTitle)
      if (leadToken && Array.from(leadToken).length >= 2 && !normLinkTitle.includes(leadToken)) {
        rawTitle = fallbackTitle ? `${fallbackTitle} ${linkTitle}` : linkTitle
      } else {
        rawTitle = linkTitle
      }
    }
    const titleExt = fileExt(rawTitle)
    if (titleExt && NON_VIDEO_EXTENSIONS.has(titleExt)) continue
    const sizeLabel = String(p.sizeLabel || p.size || "").trim()
    const detailText = [rawTitle, sizeLabel, baseTitle].filter(Boolean).join(" ")
    const hit = buildSearchHit({
      rawLink,
      title: rawTitle,
      password: String(p.passcode || p.pwd || p.code || p.password || "").trim(),
      channel: "爱盘影视",
      datetime: dt,
      detailText,
      matchText,
    })
    if (hit && !seen.has(hit.shareKey)) {
      seen.add(hit.shareKey)
      out.push(hit)
    }
  }
  return out
}

export function parseWpysHtml(html) {
  const src = String(html || "")
  if (!src) return []
  const out = []
  const seen = new Set()
  const chunks = src.split(/<div\s+class="item"[^>]*>/i)
  const reCopy =
    /copyText\(\s*\$event\s*,\s*'((?:\\'|[^'])*)'\s*,\s*'((?:\\'|[^'])*)'\s*,\s*'((?:\\'|[^'])*)'\s*\)/
  const reTime = /<div\s+class="type\s+time"[^>]*>\s*(\d{4}-\d{2}-\d{2})\s*<\/div>/i

  for (let i = 1; i < chunks.length; i++) {
    const chunk = chunks[i]
    const cm = chunk.match(reCopy)
    if (!cm) continue
    const rawTitle = decodeHtmlText(cm[1].replace(/\\'/g, "'")).replace(
      /(?:-(?:夸克|百度|阿里|迅雷|UC|115|光鸭)(?:网盘资源)?)+$/i,
      ""
    )
    const titleExt = fileExt(rawTitle)
    if (titleExt && NON_VIDEO_EXTENSIONS.has(titleExt)) continue
    const rawLink = decodeHtmlText(cm[2].replace(/\\'/g, "'")).trim()
    const rawPwd = decodeHtmlText(cm[3].replace(/\\'/g, "'")).replace(/#+$/, "").trim()
    const tm = chunk.match(reTime)
    const datetime = tm ? `${tm[1]}T00:00:00+08:00` : ""
    const hit = buildSearchHit({
      rawLink,
      title: rawTitle,
      password: rawPwd,
      channel: "云搜",
      datetime,
      detailText: rawTitle,
    })
    if (hit && !seen.has(hit.shareKey)) {
      seen.add(hit.shareKey)
      out.push(hit)
    }
  }
  return out
}

function melostHasOnlyNonVideoFiles(filesText) {
  const text = String(filesText || "").trim()
  if (!text) return false
  let hasDir = false
  let hasVideo = false
  let fatalNonVideo = 0
  let totalFiles = 0

  for (const rawLine of text.split(/\r?\n/)) {
    const trimmed = rawLine.trim()
    if (!trimmed) continue
    if (/^(?:dir|folder):/i.test(trimmed)) {
      hasDir = true
      continue
    }
    const entry = trimmed
      .replace(/^file:/i, "")
      .replace(RE_TRAILING_SIZE_HINT, "")
      .trim()
    if (!entry) continue
    const leaf = entry.split(/[/\\]/).pop() || entry
    if (isVideoFilename(leaf)) {
      hasVideo = true
      return false
    }
    const ext = fileExt(leaf)
    if (!ext) continue
    totalFiles += 1
    if (NON_VIDEO_EXTENSIONS.has(ext) && !SIDECAR_EXTENSIONS.has(ext)) {
      fatalNonVideo += 1
    }
  }
  if (hasVideo) return false
  if (fatalNonVideo > 0 && !hasDir) return true
  if (totalFiles > 0 && !hasDir && fatalNonVideo === totalFiles) return true
  return false
}

function melostFilesAllMismatchExpected(matchText, title, expected) {
  if (!matchText || !expected) return false
  const mergedExp = { ...expected, rawTitle: title || expected.rawTitle || expected.title }
  let videoCount = 0
  let mismatchCount = 0
  for (const rawLine of String(matchText).split(/\r?\n/)) {
    const trimmed = rawLine.trim()
    if (!trimmed || /^(?:dir|folder):/i.test(trimmed)) continue
    const entry = trimmed
      .replace(/^file:/i, "")
      .replace(RE_TRAILING_SIZE_HINT, "")
      .trim()
    const leaf = entry.split(/[/\\]/).pop() || entry
    if (!isVideoFilename(leaf)) continue
    videoCount += 1
    if (isVideoFilenameMismatch(leaf, mergedExp)) {
      mismatchCount += 1
    }
  }
  return videoCount > 0 && mismatchCount === videoCount
}

function parseMelostPayload(payload, pageNum) {
  const rows = Array.isArray(payload?.data?.list) ? payload.data.list : []
  const items = []
  const seen = new Set()

  for (const row of rows) {
    const rawTitle = decodeHtmlText(row?.disk_name || row?.title || "")
    const filesText = decodeHtmlText(Array.isArray(row?.files) ? row.files.join("\n") : row?.files || "")
    if (melostHasOnlyNonVideoFiles(filesText)) {
      continue
    }

    const rawDate = String(row?.update_time || row?.shared_time || "").trim()
    const datetime = rawDate.replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})$/, "$1T$2+08:00")

    const firstVideoLine = filesText
      .split(/\r?\n/)
      .map((l) => l.trim().replace(/^file:\s*/i, "").replace(RE_TRAILING_SIZE_HINT, "").trim())
      .find((l) => isVideoFilename(l))
    const videoHint = firstVideoLine
      ? firstVideoLine
          .split(/[/\\]/)
          .pop()
          .replace(/\.[a-z0-9]+$/i, "")
          .replace(/[\s._-]+(?:S\d+E\d+|2160P|1080P|720P|4K)\b.*/i, "")
          .replace(/[._]+/g, " ")
      : ""

    const hit = buildSearchHit({
      rawLink: row?.link || row?.url || "",
      title: pickSearchDisplayTitle(rawTitle, videoHint),
      password: row?.disk_pass || row?.password || "",
      channel: "Melost",
      datetime,
      detailText: `${rawTitle}\n${filesText}`,
      matchText: filesText,
    })
    if (hit && !seen.has(hit.shareKey)) {
      seen.add(hit.shareKey)
      items.push(hit)
    }
  }

  return {
    items,
    hasMore: rows.length >= 40 && pageNum < 10,
  }
}

export async function searchMelostApi(keyword, page = 1) {
  const q = String(keyword || "").trim()
  const pageNum = Math.max(1, Number(page) || 1)
  if (!q || pageNum > 10) return { items: [], hasMore: false }

  const req = buildMelostRequest(q, pageNum, 4500)
  const resp = await host.fetch(req.url, req)
  if (!resp.ok) {
    throw new Error(`Melost HTTP ${resp.status}`)
  }

  const payload = await resp.json()
  return parseMelostPayload(payload, pageNum)
}

function buildPansouRequest(pansouUrl, keyword, timeoutMs = 3800) {
  const base = String(pansouUrl || "").trim().replace(/\/+$/, "")
  return {
    url: `${base}/api/search?kw=${encodeURIComponent(keyword)}&res=merge`,
    timeoutMs,
  }
}

function parsePansouPayload(data) {
  const mergedObj = data?.data?.merged_by_type
  const list =
    mergedObj && typeof mergedObj === "object"
      ? Object.values(mergedObj).flat()
      : Array.isArray(data?.data)
        ? data.data
        : Array.isArray(data?.items)
          ? data.items
          : []

  const out = []
  const seen = new Set()
  for (const row of list) {
    const note = decodeHtmlText(row?.note || "")
    const title = decodeHtmlText(row?.title || "")
    const hit = buildSearchHit({
      rawLink: row?.url || row?.link || "",
      title: pickSearchDisplayTitle(title, note),
      password: row?.password || "",
      channel: row?.source || "PanSou",
      datetime: row?.datetime || "",
      detailText: `${title}\n${note}`,
    })
    if (hit && !seen.has(hit.shareKey)) {
      seen.add(hit.shareKey)
      out.push(hit)
    }
  }
  return out
}

export async function searchPansouApi(pansouUrl, keyword) {
  const base = String(pansouUrl || "").trim().replace(/\/+$/, "")
  const q = String(keyword || "").trim()
  if (!base || !q) return []

  let resp
  try {
    const req = buildPansouRequest(base, q, 6000)
    resp = await host.fetch(req.url, { timeoutMs: req.timeoutMs })
  } catch (err) {
    const msg = String(err?.message || err)
    if (/private\/local host|blocked by sandbox/i.test(msg)) {
      throw new Error("盘搜地址指向内网 IP，请填写公网 HTTPS/HTTP 域名地址")
    }
    throw err
  }

  if (!resp.ok) {
    throw new Error(`PanSou HTTP ${resp.status}`)
  }
  const data = await resp.json()
  return parsePansouPayload(data)
}

function mergeDuplicateHit(existing, incoming) {
  const next = { ...existing }
  if (!next.password && incoming.password) {
    next.password = incoming.password
    next.link = incoming.link
  } else if (
    incoming.link &&
    /115\.com\//i.test(incoming.link) &&
    !/115\.com\//i.test(next.link) &&
    (!next.password || incoming.password)
  ) {
    next.link = incoming.link
  }
  if (!next.size && incoming.size) next.size = incoming.size
  if (!next.warning && incoming.warning) next.warning = incoming.warning
  if (!next.matchText && incoming.matchText) next.matchText = incoming.matchText
  if (incoming.verified) next.verified = true
  if ((incoming.datetime || "") > (next.datetime || "")) next.datetime = incoming.datetime
  if (incoming.tags?.length) {
    const mergedTags = [...new Set([...(next.tags || []), ...incoming.tags])].slice(0, 4)
    next.tags = mergedTags
  }
  if ((!next.title || next.title.endsWith("资源")) && incoming.title) {
    next.title = incoming.title
    next.cleanTitle = incoming.cleanTitle || incoming.title
  }
  return next
}

function computeQualityScore(item) {
  let score = 0
  const tags = new Set(item.tags || [])
  if (tags.has("4K")) score += 40
  else if (tags.has("1080P")) score += 20
  if (tags.has("REMUX")) score += 25
  if (tags.has("杜比视界")) score += 18
  else if (tags.has("HDR")) score += 12
  if (tags.has("全景声")) score += 10
  if (tags.has("内封简繁") || tags.has("中字")) score += 8
  if (tags.has("国粤双语")) score += 6
  if (tags.has("60fps") || tags.has("高码")) score += 5
  if (item.warning) score -= 600
  const bytes = parseSizeToBytes(item.size)
  if (bytes > 0) {
    score += Math.min(15, Math.round(bytes / (4 * 1024 ** 3)))
  }
  return score
}

function recencyScore(datetimeStr) {
  const s = String(datetimeStr || "").trim()
  if (!s) return 0
  const ms = Date.parse(s)
  if (!Number.isFinite(ms)) return 0
  const ageDays = Math.max(0, (Date.now() - ms) / 86400000)
  if (ageDays <= 14) return 75
  if (ageDays <= 60) return 50
  if (ageDays <= 180) return 28
  if (ageDays <= 365) return 12
  return 0
}

function scoreSingleKeyword(item, keyword, resolved = null) {
  const normKw = normalizeMatchText(keyword)
  if (!normKw) return 0
  const title = String(item.title || "")
  const matchText = String(item.matchText || "")
  const { title: cleanTitle } = cleanMediaTitle(title)
  const normClean = normalizeMatchText(cleanTitle)
  const normRaw = normalizeMatchText(title)

  const cleanNorms = []
  if (normClean) cleanNorms.push(normClean)
  if (RE_PINYIN_LEAD_CJK.test(cleanTitle) && normClean.length > 1) {
    cleanNorms.push(normClean.slice(1))
  }
  const embedM = normClean.match(RE_EMBED_SEQUEL_DIGIT)
  if (embedM) {
    cleanNorms.push(embedM[1] + embedM[2])
  }
  if (isObfuscatedCjkTitle(cleanTitle)) {
    const deob = normalizeMatchText(deobfuscateCjkText(cleanTitle))
    if (deob && !cleanNorms.includes(deob)) cleanNorms.push(deob)
  }
  const cjkLead = cleanTitle.split(/\s+/)[0] || ""
  if (cjkLead && cjkLead !== cleanTitle && hasCJKChar(cjkLead)) {
    const nl = normalizeMatchText(cjkLead)
    if (nl && !cleanNorms.includes(nl)) cleanNorms.push(nl)
  }

  let extraPenalty = 0
  if (RE_SEARCH_BONUS_NOISE.test(title) && !RE_SEARCH_BONUS_NOISE.test(keyword)) {
    extraPenalty -= 620
  }
  if (RE_MOCKBUSTER_SPAM.test(title) && !RE_MOCKBUSTER_SPAM.test(keyword)) {
    extraPenalty -= 420
  }

  let metaAdjust = 0
  if (resolved) {
    const resYear = Number(resolved.year || 0)
    if (resYear > 0) {
      const combined = `${title} ${matchText}`
      if (
        combined.includes(String(resYear)) ||
        combined.includes(String(resYear - 1)) ||
        combined.includes(String(resYear + 1))
      ) {
        metaAdjust += 180
      } else {
        const ty = extractBestYear(title)
        if (resolved.mediaType === "tv") {
          if (ty > 0 && ty < resYear - 1) metaAdjust -= 260
        } else if (ty > 0 && Math.abs(ty - resYear) >= 3) {
          metaAdjust -= 260
        }
      }
    }
    if (resolved.mediaType === "movie" && RE_SEARCH_TV_CUE.test(title) && !RE_SEARCH_MOVIE_CUE.test(title)) {
      metaAdjust -= 220
    } else if (resolved.mediaType === "tv" && RE_SEARCH_MOVIE_CUE.test(title) && !RE_SEARCH_TV_CUE.test(title)) {
      metaAdjust -= 220
    }
  }

  if (RE_PURE_YEAR.test(normKw)) {
    for (const cn of cleanNorms) {
      if (cn === normKw) return 900 + extraPenalty + metaAdjust
      if (cn.startsWith(normKw) && Array.from(cn).length <= Array.from(normKw).length + 6) {
        return 760 + extraPenalty + metaAdjust
      }
    }
    return -900 + metaAdjust
  }

  const kwSplit = splitTrailingSequelNum(normKw)
  for (const cn of cleanNorms) {
    if (cn === normKw) return 900 + extraPenalty + metaAdjust
  }
  if (matchesSequelRange(title, normKw)) return 760 + extraPenalty + metaAdjust

  if (kwSplit) {
    for (const cn of cleanNorms) {
      const itSplit = splitTrailingSequelNum(cn)
      if (itSplit && itSplit.base === kwSplit.base) {
        if (itSplit.num === kwSplit.num) return 890 + extraPenalty + metaAdjust
        return -240 + extraPenalty + metaAdjust
      }
      if (cn === kwSplit.base) {
        return -200 + extraPenalty + metaAdjust
      }
    }
  }

  if (hasExactSubtitleSegment(cleanTitle, normKw)) {
    return 820 + extraPenalty + metaAdjust
  }

  const kwEndsDigit = /\d$/.test(normKw)
  for (const cn of cleanNorms) {
    if (cn.startsWith(normKw)) {
      const rest = cn.slice(normKw.length)
      if (kwEndsDigit && /^\d/.test(rest)) continue
      if (rest.startsWith("20岁") || rest.includes("综艺")) return 260 + extraPenalty + metaAdjust
      if (!kwSplit && /^\d/.test(rest)) return 460 + extraPenalty + metaAdjust
      return 640 + extraPenalty + metaAdjust
    }
  }

  if (cleanNorms.some((cn) => cn.includes(normKw)) || normRaw.includes(normKw)) {
    return 240 + extraPenalty + metaAdjust
  }
  if (
    isObfuscatedCjkTitle(cleanTitle) &&
    (isObfuscatedVariantOf(cleanTitle, keyword) || (resolved?.title && isObfuscatedVariantOf(cleanTitle, resolved.title)))
  ) {
    return 620 + extraPenalty + metaAdjust
  }
  if (matchText && matchTextHasCleanTitleMatch(matchText, normKw)) {
    return 520 + extraPenalty + metaAdjust
  }
  if (matchText && normalizeMatchText(matchText).includes(normKw)) {
    return 220 + extraPenalty + metaAdjust
  }
  if (resolved?.originalTitle) {
    const normOrig = normalizeMatchText(resolved.originalTitle)
    if (
      Array.from(normOrig).length >= 3 &&
      (normRaw.includes(normOrig) || (matchText && normalizeMatchText(matchText).includes(normOrig)))
    ) {
      return 320 + extraPenalty + metaAdjust
    }
  }
  if (kwSplit && Array.from(kwSplit.base).length >= 2) {
    for (const cn of cleanNorms) {
      if (cn.startsWith(kwSplit.base) && cn !== kwSplit.base) {
        return 140 + extraPenalty + metaAdjust
      }
    }
  }
  return -900 + metaAdjust
}

export function keywordRelevanceScore(item, keyword, resolved = null, aliasQueries = []) {
  let best = scoreSingleKeyword(item, keyword, resolved)
  if (Array.isArray(aliasQueries)) {
    for (const alias of aliasQueries) {
      if (!alias || alias === keyword) continue
      const s = scoreSingleKeyword(item, alias, resolved)
      if (s > best) best = s
    }
  }
  return best
}

export function filterRelevantSearchItems(items, keyword, resolved = null, aliasQueries = []) {
  const normKw = normalizeMatchText(keyword)
  if (!normKw || !Array.isArray(items) || items.length === 0) return items || []

  const videoCandidates = items.filter((it) => !isNonVideoNoiseItem(it, keyword))
  const pool = videoCandidates.length > 0 ? videoCandidates : items

  if (resolved) {
    const normOrig = normalizeMatchText(resolved.originalTitle || "")
    const strict = []
    for (const it of pool) {
      const { title: cleanTitle } = cleanMediaTitle(it.title)
      const normClean = normalizeMatchText(cleanTitle)
      const normRaw = normalizeMatchText(it.title)
      const normFiles = normalizeMatchText(it.matchText || "")
      const relScore = keywordRelevanceScore(it, keyword, resolved, aliasQueries)
      const titleMatch =
        relScore >= 100 ||
        (Array.from(normOrig).length >= 3 &&
          (normRaw.includes(normOrig) || (normFiles && normFiles.includes(normOrig)))) ||
        (normClean && normClean === normKw)
      if (!titleMatch) continue

      const isCollection = RE_COLLECTION_CUE.test(it.title)
      if (resolved.strictType !== false && !isCollection) {
        if (resolved.mediaType === "movie" && RE_SEARCH_TV_CUE.test(it.title) && !RE_SEARCH_MOVIE_CUE.test(it.title)) {
          continue
        }
        if (resolved.mediaType === "tv" && RE_SEARCH_MOVIE_CUE.test(it.title) && !RE_SEARCH_TV_CUE.test(it.title)) {
          continue
        }
      }
      const resYear = Number(resolved.year || 0)
      if (resolved.strictYear !== false && resYear > 0 && !isCollection) {
        const combined = `${it.title} ${it.matchText || ""}`
        const hasNearYear =
          combined.includes(String(resYear)) ||
          combined.includes(String(resYear - 1)) ||
          combined.includes(String(resYear + 1))
        if (!hasNearYear) {
          const ty = extractBestYear(it.title)
          if (resolved.mediaType === "tv") {
            if (ty > 0 && ty < resYear - 1) continue
          } else if (ty > 0 && Math.abs(ty - resYear) >= 3) {
            continue
          }
        }
      }
      if (relScore > 0) strict.push(it)
    }
    if (strict.length > 0 || RE_PURE_YEAR.test(normKw)) return strict
  }

  const scored = pool.map((it) => ({
    it,
    score: keywordRelevanceScore(it, keyword, resolved, aliasQueries),
  }))
  const hasStrong = scored.some((s) => s.score >= 640)
  if (hasStrong) {
    const strongFiltered = scored.filter((s) => s.score >= 240).map((s) => s.it)
    if (strongFiltered.length > 0) return strongFiltered
  }
  const relevant = scored.filter((s) => s.score >= 100).map((s) => s.it)
  return relevant.length > 0 ? relevant : RE_PURE_YEAR.test(normKw) ? [] : pool
}

export function annotateObfuscatedTitles(items, query, resolved = null, aliasQueries = []) {
  const displayTarget = pickSearchDisplayTitle(String(resolved?.title || query || ""))
  const normTarget = normalizeMatchText(displayTarget)
  const hasUsableTarget = Boolean(displayTarget && normTarget && !RE_PURE_YEAR.test(normTarget))

  const normQuery = normalizeMatchText(query)
  const knownNorms = []
  const addNorm = (s) => {
    const n = normalizeMatchText(s)
    if (n && Array.from(n).length >= 2 && !knownNorms.includes(n)) knownNorms.push(n)
  }
  if (hasUsableTarget) addNorm(displayTarget)
  addNorm(query)
  if (resolved?.originalTitle) addNorm(resolved.originalTitle)
  if (Array.isArray(resolved?.altTitles)) {
    for (const a of resolved.altTitles) addNorm(a)
  }
  if (Array.isArray(aliasQueries)) {
    for (const a of aliasQueries) addNorm(a)
  }

  // Collect clean non-obfuscated CJK titles from peer items in the same search batch
  // so substring queries (e.g. "小卖部") can still normalize "云@边有G小卖部" -> "云边有个小卖部".
  const cleanPeerTitles = []
  const seenPeers = new Set()
  const pushPeer = (t) => {
    const c = cleanMediaTitle(t).title || String(t || "").trim()
    if (!c || !hasCJKChar(c) || isObfuscatedCjkTitle(c)) return
    const key = normalizeMatchText(c)
    if (key.length >= 2 && !seenPeers.has(key)) {
      seenPeers.add(key)
      cleanPeerTitles.push(c)
    }
  }
  if (resolved?.title) pushPeer(resolved.title)
  for (const a of aliasQueries || []) pushPeer(a)
  for (const it of items || []) {
    if (!it) continue
    pushPeer(it.cleanTitle || it.title)
  }

  for (const it of items || []) {
    if (!it || !it.title) continue
    const rawClean = cleanMediaTitle(it.cleanTitle || it.title).title || String(it.cleanTitle || it.title)

    // Pass 1: Semi-obfuscated CJK title (e.g. "云@边有G小卖部" -> "云边有个小卖部")
    if (isObfuscatedCjkTitle(rawClean)) {
      const matchedCanonical =
        (hasUsableTarget && isObfuscatedVariantOf(rawClean, displayTarget) ? displayTarget : "") ||
        cleanPeerTitles.find((peer) => isObfuscatedVariantOf(rawClean, peer)) ||
        ""
      if (matchedCanonical) {
        it.cleanTitle = matchedCanonical
        it.displayTitle = matchedCanonical
        if (!normalizeMatchText(it.title).includes(normalizeMatchText(matchedCanonical))) {
          it.title = `${matchedCanonical} (${it.title})`
        }
        continue
      }
    }

    // Pass 2: Fully homophone/pinyin obfuscated title (e.g. "X 新吻钕旺.2160p" -> "新闻女王 (X 新吻钕旺.2160p)")
    if (!hasUsableTarget) continue
    const normTitle = normalizeMatchText(it.title)
    if (!normTitle) continue
    if (knownNorms.some((kn) => normTitle.includes(kn))) continue
    if (normQuery && matchesSequelRange(it.title, normQuery)) continue
    if (hasCJKChar(displayTarget) && hasSharedCJKBigram(it.title, displayTarget)) continue
    it.title = `${displayTarget} (${it.title})`
    it.cleanTitle = displayTarget
    it.displayTitle = displayTarget
  }
}

function computeRelevanceScore(item, keyword, resolved = null, aliasQueries = []) {
  const rel = keywordRelevanceScore(item, keyword, resolved, aliasQueries)
  const verifiedBonus = item.verified ? 120 : 0
  const quality = computeQualityScore(item)
  const recency = recencyScore(item.datetime)
  return rel + verifiedBonus + quality + recency
}

export function sortCloudSearchResults(items, sort = "default", keyword = "", resolved = null, aliasQueries = []) {
  const list = [...(items || [])]
  if (sort === "latest") {
    list.sort((a, b) => String(b.datetime || "").localeCompare(String(a.datetime || "")))
    return list
  }
  if (sort === "quality") {
    list.sort(
      (a, b) =>
        computeQualityScore(b) - computeQualityScore(a) ||
        parseSizeToBytes(b.size) - parseSizeToBytes(a.size) ||
        String(b.datetime || "").localeCompare(String(a.datetime || ""))
    )
    return list
  }
  list.sort(
    (a, b) =>
      computeRelevanceScore(b, keyword, resolved, aliasQueries) -
        computeRelevanceScore(a, keyword, resolved, aliasQueries) ||
      String(b.datetime || "").localeCompare(String(a.datetime || ""))
  )
  return list
}

function readVerifyCache(vKey) {
  if (typeof host === "undefined" || typeof host?.cache?.get !== "function") return null
  try {
    const res = host.cache.get(`${VERIFY_CACHE_PREFIX}${vKey}`)
    if (!res || !res.found || !res.value) return null
    return JSON.parse(res.value)
  } catch {
    return null
  }
}

function writeVerifyCache(vKey, entry, ttlSec) {
  if (typeof host === "undefined" || typeof host?.cache?.put !== "function") return
  try {
    host.cache.put(`${VERIFY_CACHE_PREFIX}${vKey}`, JSON.stringify(entry), { ttlSec })
  } catch {
    // best-effort verify cache
  }
}

export async function verifySearchCandidates(items, { expected = null, accounts = null, deadlineMs = 0 } = {}) {
  if (!Array.isArray(items) || items.length === 0) return []
  const verifyDeadline = deadlineMs > 0 ? deadlineMs : Date.now() + 4500

  const states = items.map((it) => {
    const vKey = `${it.shareKey}|${it.password || ""}`
    const cached = readVerifyCache(vKey)
    if (cached && typeof cached === "object" && typeof cached.alive === "boolean") {
      if (cached.alive === true && cached.sampleMeta) {
        const mergedTags = extractReleaseTags(`${it.title} ${cached.sampleMeta}`)
        if (mergedTags.length > (it.tags || []).length) it.tags = mergedTags
      }
      return {
        vKey,
        checked: true,
        alive: cached.alive,
        warning: String(cached.warning || ""),
        sampleMeta: String(cached.sampleMeta || ""),
      }
    }
    return { vKey, checked: false, alive: null, warning: "", sampleMeta: "" }
  })

  // 1. Batch-verify up to 16 uncached non-warning 115 shares concurrently (chunks of 8)
  const pending115 = []
  for (let i = 0; i < items.length && pending115.length < 16; i++) {
    if (items[i].driveType === "115" && !states[i].checked && !items[i].warning) {
      pending115.push({ idx: i, link: items[i].link, password: items[i].password || "" })
    }
  }
  if (pending115.length > 0 && Date.now() < verifyDeadline) {
    const p115Cookie = String(accounts?.["115"]?.cookie || "")
    const res115 = await pan115BatchCheckSharesAlive(pending115, p115Cookie)
    for (let j = 0; j < pending115.length; j++) {
      const st = states[pending115[j].idx]
      const r = res115[j]
      st.checked = true
      if (r && r.alive !== null) {
        st.alive = r.alive
        st.warning = r.warning || ""
        writeVerifyCache(
          st.vKey,
          { alive: r.alive, warning: st.warning, sampleMeta: "" },
          r.alive ? VERIFY_ALIVE_TTL_SEC : VERIFY_DEAD_TTL_SEC
        )
      }
    }
  }

  // 2. Parallel Quark liveness + deep empty-shell/wrong-movie verification (up to 3 waves x 8 = 24)
  const quarkCookie = String(accounts?.quark?.cookie || "")
  const runQuarkVerifyWave = async (maxCount) => {
    if (Date.now() >= verifyDeadline) return 0
    const batch = []
    for (let i = 0; i < items.length && batch.length < maxCount; i++) {
      if (states[i].checked || items[i].warning) continue
      if (items[i].driveType === "quark") {
        batch.push({
          idx: i,
          link: items[i].link,
          password: items[i].password || "",
          expected: expected ? { ...expected, rawTitle: items[i].title } : null,
        })
      }
    }
    if (batch.length === 0) return 0
    const qResults = await quarkBatchCheckSharesAlive(batch, quarkCookie, (slotIdx, shareTitle, videoFileName) => {
      const itemIdx = batch[slotIdx]?.idx
      const targetItem = items[itemIdx]
      if (!targetItem) return
      const sampleMeta = [shareTitle, videoFileName].filter(Boolean).join(" ").trim()
      if (sampleMeta && states[itemIdx]) states[itemIdx].sampleMeta = sampleMeta
      const mergedTags = extractReleaseTags([targetItem.title, shareTitle, videoFileName].filter(Boolean).join(" "))
      if (mergedTags.length > (targetItem.tags || []).length) targetItem.tags = mergedTags
      if (!targetItem.warning) {
        const warn = detectReleaseWarning(shareTitle || videoFileName || "")
        if (warn) targetItem.warning = warn
      }
    })
    let aliveCount = 0
    for (let j = 0; j < batch.length; j++) {
      const st = states[batch[j].idx]
      const res = qResults[j]
      st.checked = true
      if (res === "mismatch") {
        // Drop wrong-movie bait for this query without poisoning global verify cache.
        st.alive = false
        continue
      }
      st.alive = res
      if (res === true) aliveCount += 1
      if (res !== null) {
        writeVerifyCache(
          st.vKey,
          {
            alive: res,
            warning: String(items[batch[j].idx]?.warning || ""),
            sampleMeta: res === true ? st.sampleMeta || "" : "",
          },
          res ? VERIFY_ALIVE_TTL_SEC : VERIFY_DEAD_TTL_SEC
        )
      }
    }
    return aliveCount
  }

  let aliveQuark = 0
  for (let i = 0; i < items.length; i++) {
    if (items[i].driveType === "quark" && states[i].checked && states[i].alive === true) {
      aliveQuark += 1
    }
  }
  aliveQuark += await runQuarkVerifyWave(8)
  if (aliveQuark < 4) aliveQuark += await runQuarkVerifyWave(8)
  if (aliveQuark === 0) await runQuarkVerifyWave(8)

  // 3. Batch-verify up to 4 uncached non-warning Guangya shares
  const pendingGuangya = []
  for (let i = 0; i < items.length && pendingGuangya.length < 4; i++) {
    if (!states[i].checked && !items[i].warning && items[i].driveType === "guangya") {
      pendingGuangya.push({ idx: i, link: items[i].link, password: items[i].password || "" })
    }
  }
  if (pendingGuangya.length > 0 && Date.now() < verifyDeadline) {
    const gyResults = await guangyaBatchCheckSharesAlive(pendingGuangya, accounts?.guangya || null)
    for (let j = 0; j < pendingGuangya.length; j++) {
      const st = states[pendingGuangya[j].idx]
      const alive = gyResults[j]
      st.checked = true
      st.alive = alive
      if (alive !== null) {
        writeVerifyCache(
          st.vKey,
          { alive, warning: "", sampleMeta: "" },
          alive ? VERIFY_ALIVE_TTL_SEC : VERIFY_DEAD_TTL_SEC
        )
      }
    }
  }

  const out = []
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    const st = states[i]
    if (st.checked && st.alive === false) continue
    const effectiveWarning = String(it.warning || st.warning || "")
    if (effectiveWarning) continue
    if (st.checked && st.alive === true) {
      it.verified = true
    }
    out.push(it)
  }
  return out
}

const MAX_BATCH_REQUESTS = 8
const EARLY_STOP_TOTAL_HITS = 36
const EARLY_STOP_MIN_PER_DRIVE = 6

function hasEnoughBalancedHits(allByKey, driveFilter = "all") {
  if (driveFilter && driveFilter !== "all") {
    let count = 0
    for (const hit of allByKey.values()) {
      if (hit.driveType === driveFilter) count += 1
    }
    return count >= 18
  }
  if (allByKey.size < EARLY_STOP_TOTAL_HITS) return false
  let quark = 0
  let p115 = 0
  let guangya = 0
  for (const hit of allByKey.values()) {
    if (hit.driveType === "quark") quark += 1
    else if (hit.driveType === "115") p115 += 1
    else if (hit.driveType === "guangya") guangya += 1
  }
  return quark >= EARLY_STOP_MIN_PER_DRIVE && p115 >= EARLY_STOP_MIN_PER_DRIVE && guangya >= EARLY_STOP_MIN_PER_DRIVE
}

function buildTelegramChannelRequest(channel, keyword, pageNum, tgBeforeIn, timeoutMs) {
  const beforeParam =
    pageNum > 1 && tgBeforeIn?.[channel] ? `&before=${encodeURIComponent(String(tgBeforeIn[channel]))}` : ""
  return {
    url: `https://t.me/s/${encodeURIComponent(channel)}?q=${encodeURIComponent(keyword)}${beforeParam}`,
    timeoutMs,
    headers: { "User-Agent": "Mozilla/5.0" },
  }
}

export async function searchCloudResources({
  keyword,
  pansouUrl = "",
  enableMelost = true,
  enableTelegram = true,
  telegramChannels = DEFAULT_TG_CHANNELS,
  driveFilter = "all",
  sort = "default",
  page = 1,
  cursor = null,
  isDeadLink = null,
  transferredByShareKey = null,
  resolvedMedia = null,
  verifyShares = false,
  verifyAccounts = null,
}) {
  const q = String(keyword || "").trim()
  const pageNum = Math.max(1, Number(page) || 1)
  if (!q) {
    return { items: [], hasMore: false, nextCursor: null }
  }

  const allByKey = new Map()
  const sourceErrors = []
  let successes = 0
  let failures = 0
  let tgCooldownSkipped = false
  let melostOk = false
  const nextCursor = { melost: false, tgBefore: Object.create(null) }
  const deadline = Date.now() + 4500

  const aliasQueries = []
  const addAlias = (alias) => {
    const a = String(alias || "").trim()
    if (a && a !== q && !aliasQueries.includes(a)) aliasQueries.push(a)
  }
  if (resolvedMedia?.title) addAlias(resolvedMedia.title)
  if (resolvedMedia?.originalTitle) addAlias(resolvedMedia.originalTitle)
  if (Array.isArray(resolvedMedia?.altTitles)) {
    for (const a of resolvedMedia.altTitles.slice(0, 4)) addAlias(a)
  }

  let latinTitle = sanitizeLatinOriginal(resolvedMedia?.originalTitle || "")
  let latinQueried = false
  let matchedMovies = []
  let aipanDetailFetched = false
  let expandedQuery = ""

  const collect = (list) => {
    for (const rawItem of list || []) {
      if (!rawItem || !rawItem.shareKey) continue
      if (rawItem.warning) continue
      if (isNonVideoNoiseItem(rawItem, q)) continue
      if (typeof isDeadLink === "function" && isDeadLink(rawItem.driveType, rawItem.shareId)) {
        continue
      }
      const prevAll = allByKey.get(rawItem.shareKey)
      allByKey.set(rawItem.shareKey, prevAll ? mergeDuplicateHit(prevAll, rawItem) : { ...rawItem })
    }
  }

  const usePansou = Boolean(String(pansouUrl || "").trim() && pageNum === 1)
  const useMelost = Boolean(enableMelost && pageNum <= 10 && (pageNum === 1 || cursor?.melost !== false))
  const useSupplements = Boolean(enableMelost && pageNum === 1)
  const tgBeforeIn = cursor?.tgBefore && typeof cursor.tgBefore === "object" ? cursor.tgBefore : {}

  let tgChannels = []
  const cooldownUntil = enableTelegram ? readGlobalCooldown() : 0
  if (enableTelegram && pageNum <= 5 && (pageNum === 1 || Object.keys(tgBeforeIn).length > 0)) {
    if (cooldownUntil > Date.now()) {
      tgCooldownSkipped = true
    } else {
      tgChannels = parseTelegramChannelList(telegramChannels).filter(
        (ch) => pageNum === 1 || (Number.isSafeInteger(Number(tgBeforeIn[ch])) && Number(tgBeforeIn[ch]) > 1)
      )
    }
  }

  const normQ = normalizeMatchText(q)
  const wave1MelostQuery =
    RE_PURE_YEAR.test(normQ) && Number(resolvedMedia?.year || 0) > 0 && String(resolvedMedia.year) !== normQ
      ? `${q} ${resolvedMedia.year}`
      : q
  const wave1AltQuery = useMelost && pageNum === 1 ? deriveWave1AltQuery(q, resolvedMedia) : ""
  if (wave1AltQuery) {
    addAlias(wave1AltQuery)
    if (latinTitle && wave1AltQuery.toLowerCase() === latinTitle.toLowerCase()) latinQueried = true
  }

  // Wave 1: combine PanSou + Melost (+ optional Wave-1 altQuery) + wpys.cc + aipan.me + interleaved TG channels (<= 8).
  const wave1Entries = []
  if (usePansou) {
    wave1Entries.push({ kind: "pansou", req: buildPansouRequest(pansouUrl, q, 2800) })
  }
  if (useMelost) {
    wave1Entries.push({ kind: "melost", req: buildMelostRequest(wave1MelostQuery, pageNum, 2600) })
  }
  if (wave1AltQuery && wave1Entries.length < MAX_BATCH_REQUESTS - 3) {
    wave1Entries.push({ kind: "melost_alt", req: buildMelostRequest(wave1AltQuery, 1, 2400) })
  }
  if (useSupplements) {
    wave1Entries.push({ kind: "wpys", req: buildWpysRequest(q, 2000) })
    wave1Entries.push({ kind: "aipan_search", req: buildAipanSearchRequest(q, 2000) })
  }
  const tgWave1Count = Math.max(0, MAX_BATCH_REQUESTS - wave1Entries.length)
  const tgWave1 = tgChannels.slice(0, tgWave1Count)
  for (const ch of tgWave1) {
    wave1Entries.push({
      kind: "tg",
      channel: ch,
      req: buildTelegramChannelRequest(ch, q, pageNum, tgBeforeIn, 2000),
    })
  }

  let tgTotalOk = 0
  let tgTotalFail = 0
  let tgLastErr = ""
  let tgTripped = false

  const processTgResponse = async (channel, res) => {
    if (!res || !res.ok) {
      tgTotalFail += 1
      if (!tgLastErr) tgLastErr = res?.error || `HTTP ${res?.status || 0}`
      return { ok: false, netFail: !res || !res.status }
    }
    const body = typeof res.text === "function" ? await res.text() : res.body || ""
    tgTotalOk += 1
    if (body) {
      const beforeCursor = extractTelegramBeforeCursor(channel, body)
      if (pageNum < 5 && beforeCursor > 1 && (pageNum === 1 || beforeCursor < Number(tgBeforeIn[channel] || Infinity))) {
        nextCursor.tgBefore[channel] = beforeCursor
      }
      collect(parseTelegramChannelHtml(channel, body))
    }
    return { ok: true, netFail: false }
  }

  const parseJsonRes = async (res) => {
    if (!res || !res.ok) return null
    try {
      return typeof res.json === "function" ? await res.json() : JSON.parse(res.body || "null")
    } catch {
      return null
    }
  }

  if (wave1Entries.length > 0) {
    const wave1Responses = await host.fetch(wave1Entries.map((e) => e.req))
    let tgWave1Ok = 0
    let tgWave1NetFail = 0

    for (let i = 0; i < wave1Entries.length; i++) {
      const entry = wave1Entries[i]
      const res = wave1Responses?.[i]

      if (entry.kind === "pansou") {
        if (!res || !res.ok) {
          failures += 1
          const rawMsg = res?.error || `PanSou HTTP ${res?.status || 0}`
          const msg = /private\/local host|blocked by sandbox/i.test(rawMsg)
            ? "盘搜地址指向内网 IP，请填写公网 HTTPS/HTTP 域名地址"
            : rawMsg
          sourceErrors.push(`PanSou: ${msg}`)
          host?.log?.warn?.("pansou search failed", { error: msg })
        } else {
          const data = await parseJsonRes(res)
          if (data) {
            collect(parsePansouPayload(data))
            successes += 1
          } else {
            failures += 1
            sourceErrors.push("PanSou: 响应解析失败")
          }
        }
      } else if (entry.kind === "melost") {
        const payload = await parseJsonRes(res)
        if (!payload) {
          failures += 1
          const msg = res?.error || `Melost HTTP ${res?.status || 0}`
          sourceErrors.push(`Melost: ${msg}`)
          host?.log?.warn?.("melost search failed", { error: msg })
        } else {
          const melostRes = parseMelostPayload(payload, pageNum)
          collect(melostRes.items)
          nextCursor.melost = Boolean(melostRes.hasMore)
          melostOk = true
          successes += 1
        }
      } else if (entry.kind === "melost_alt") {
        const payload = await parseJsonRes(res)
        if (payload) {
          collect(parseMelostPayload(payload, 1).items)
          successes += 1
        }
      } else if (entry.kind === "wpys") {
        if (res && res.ok) {
          try {
            const html = typeof res.text === "function" ? await res.text() : res.body || ""
            const wHits = parseWpysHtml(html)
            if (wHits.length > 0) {
              collect(wHits)
              successes += 1
            }
          } catch {
            // supplement source is best-effort
          }
        }
      } else if (entry.kind === "aipan_search") {
        const payload = await parseJsonRes(res)
        if (payload) {
          matchedMovies = selectAipanMovies(payload, q)
          const exp = extractExpandedMovieQuery(matchedMovies, q)
          if (exp) {
            expandedQuery = exp
            addAlias(exp)
          }
          if (!latinTitle) {
            latinTitle = extractLatinTitleFromAipanMovies(matchedMovies)
            if (latinTitle) addAlias(latinTitle)
          }
        }
      } else if (entry.kind === "tg") {
        const outcome = await processTgResponse(entry.channel, res)
        if (outcome.ok) tgWave1Ok += 1
        if (outcome.netFail) tgWave1NetFail += 1
      }
    }

    if (tgWave1.length > 0 && tgWave1Ok === 0 && tgWave1NetFail === tgWave1.length) {
      tgTripped = true
      writeGlobalCooldown(Date.now() + TG_UNREACHABLE_COOLDOWN_MS)
      host?.log?.warn?.("Telegram 频道不可达，启用 5 分钟冷却熔断", {
        keyword: q,
        error: tgLastErr || "network unreachable",
      })
    }
  }

  // Wave 2: combine Melost retry / aipan.me detail / expanded alias / latin fallback + remaining TG channels
  const wave2Entries = []
  if (pageNum === 1 && useMelost && !melostOk) {
    wave2Entries.push({ kind: "melost_retry", req: buildMelostRequest(wave1MelostQuery, 1, 2600) })
  }
  const exactMelostHits = Array.from(allByKey.values()).filter(
    (it) => it.channel === "Melost" && keywordRelevanceScore(it, q, resolvedMedia, aliasQueries) >= 640
  ).length
  const shouldFetchAipanDetails =
    pageNum === 1 && matchedMovies.length > 0 && (exactMelostHits < 3 || !melostOk)
  if (shouldFetchAipanDetails) {
    aipanDetailFetched = true
    for (const mv of matchedMovies) {
      wave2Entries.push({ kind: "aipan_detail", req: buildAipanDetailRequest(mv.id, 2200) })
    }
  }
  if (pageNum === 1 && useMelost && expandedQuery && expandedQuery !== wave1AltQuery) {
    wave2Entries.push({ kind: "melost_alt", req: buildMelostRequest(expandedQuery, 1, 2200) })
    wave2Entries.push({ kind: "wpys", req: buildWpysRequest(expandedQuery, 1800) })
  }
  if (
    pageNum === 1 &&
    useMelost &&
    latinTitle &&
    !latinQueried &&
    hasCJKChar(q) &&
    allByKey.size < 6 &&
    wave2Entries.length < MAX_BATCH_REQUESTS
  ) {
    latinQueried = true
    wave2Entries.push({ kind: "melost_alt", req: buildMelostRequest(latinTitle, 1, 2200) })
  }

  let tgOffset = tgWave1.length
  if (!tgTripped && !hasEnoughBalancedHits(allByKey, driveFilter)) {
    const freeSlots = Math.max(0, MAX_BATCH_REQUESTS - wave2Entries.length)
    const tgWave2 = tgChannels.slice(tgOffset, tgOffset + freeSlots)
    tgOffset += tgWave2.length
    for (const ch of tgWave2) {
      wave2Entries.push({
        kind: "tg",
        channel: ch,
        req: buildTelegramChannelRequest(ch, q, pageNum, tgBeforeIn, 1800),
      })
    }
  }

  if (wave2Entries.length > 0 && Date.now() < deadline) {
    const wave2Responses = await host.fetch(wave2Entries.map((e) => e.req))
    let tgBatchOk = 0
    let tgBatchNetFail = 0
    let tgBatchTotal = 0

    for (let i = 0; i < wave2Entries.length; i++) {
      const entry = wave2Entries[i]
      const res = wave2Responses?.[i]
      if (entry.kind === "melost_retry") {
        const payload = await parseJsonRes(res)
        if (payload) {
          const melostRes = parseMelostPayload(payload, 1)
          collect(melostRes.items)
          nextCursor.melost = Boolean(melostRes.hasMore)
          melostOk = true
          successes += 1
        }
      } else if (entry.kind === "melost_alt") {
        const payload = await parseJsonRes(res)
        if (payload) {
          collect(parseMelostPayload(payload, 1).items)
          successes += 1
        }
      } else if (entry.kind === "wpys") {
        if (res && res.ok) {
          try {
            const html = typeof res.text === "function" ? await res.text() : res.body || ""
            const wHits = parseWpysHtml(html)
            if (wHits.length > 0) {
              collect(wHits)
              successes += 1
            }
          } catch {
            // ignore
          }
        }
      } else if (entry.kind === "aipan_detail") {
        const detail = await parseJsonRes(res)
        if (detail) {
          const parsed = parseAipanDetailPayload(detail)
          if (parsed.length > 0) {
            collect(parsed)
            successes += 1
          }
        }
      } else if (entry.kind === "tg") {
        tgBatchTotal += 1
        const outcome = await processTgResponse(entry.channel, res)
        if (outcome.ok) tgBatchOk += 1
        if (outcome.netFail) tgBatchNetFail += 1
      }
    }

    if (tgBatchTotal > 0 && tgBatchOk === 0 && tgBatchNetFail === tgBatchTotal) {
      tgTripped = true
      writeGlobalCooldown(Date.now() + TG_UNREACHABLE_COOLDOWN_MS)
    }
  }

  // Wave 3+: fetch remaining Telegram channels if drive balance is still not satisfied and time budget remains.
  while (!tgTripped && tgOffset < tgChannels.length && !hasEnoughBalancedHits(allByKey, driveFilter)) {
    const remainingMs = deadline - Date.now()
    if (remainingMs < 700) break
    const batch = tgChannels.slice(tgOffset, tgOffset + MAX_BATCH_REQUESTS)
    tgOffset += batch.length
    const batchesLeft = Math.max(1, Math.ceil((tgChannels.length - tgOffset + batch.length) / MAX_BATCH_REQUESTS))
    const timeoutMs = Math.max(800, Math.min(2000, Math.floor(remainingMs / batchesLeft)))

    const responses = await host.fetch(
      batch.map((ch) => buildTelegramChannelRequest(ch, q, pageNum, tgBeforeIn, timeoutMs))
    )
    let batchOk = 0
    let batchNetFail = 0
    for (let idx = 0; idx < batch.length; idx++) {
      const outcome = await processTgResponse(batch[idx], responses?.[idx])
      if (outcome.ok) batchOk += 1
      if (outcome.netFail) batchNetFail += 1
    }
    if (batchOk === 0 && batchNetFail === batch.length) {
      tgTripped = true
      writeGlobalCooldown(Date.now() + TG_UNREACHABLE_COOLDOWN_MS)
      host?.log?.warn?.("Telegram 频道不可达，启用 5 分钟冷却熔断", {
        keyword: q,
        error: tgLastErr || "network unreachable",
      })
      break
    }
  }

  if (tgTotalOk > 0) {
    if (cooldownUntil > 0) writeGlobalCooldown(0)
    successes += 1
  } else if (tgTotalFail > 0) {
    failures += 1
    sourceErrors.push(`Telegram: ${tgLastErr || "连接超时"}`)
  }

  if (failures > 0 && successes === 0) {
    const detail = sourceErrors.join("；")
    throw new Error(detail ? `网盘搜索源暂时不可用（${detail}）` : "网盘搜索源暂时不可用")
  }

  const expectedMedia = {
    title: String(resolvedMedia?.title || q),
    originalTitle: String(resolvedMedia?.originalTitle || latinTitle || ""),
    mediaType: String(resolvedMedia?.mediaType || "").toLowerCase(),
    year: Number(resolvedMedia?.year || 0) || 0,
    aliasQueries,
  }

  let allItems = Array.from(allByKey.values()).filter(
    (it) => !melostFilesAllMismatchExpected(it.matchText, it.title, expectedMedia)
  )
  allItems = filterRelevantSearchItems(allItems, q, resolvedMedia, aliasQueries)
  allItems = sortCloudSearchResults(allItems, "default", q, resolvedMedia, aliasQueries)

  if (verifyShares) {
    const verifyBudgetEnd = Date.now() + 4500
    allItems = await verifySearchCandidates(allItems, {
      expected: expectedMedia,
      accounts: verifyAccounts,
      deadlineMs: verifyBudgetEnd,
    })

    // Post-verify 0-alive rescue:
    // 0) Fetch previously skipped curated aipan.me detail pages if all Melost hits turned out dead/empty
    if (
      pageNum === 1 &&
      !allItems.some((it) => it.verified) &&
      matchedMovies.length > 0 &&
      !aipanDetailFetched
    ) {
      aipanDetailFetched = true
      let aipanRaw = []
      try {
        const dSlots = await host.fetch(matchedMovies.map((mv) => buildAipanDetailRequest(mv.id, 2500)))
        for (const dSlot of dSlots || []) {
          const detail = await parseJsonRes(dSlot)
          if (detail) aipanRaw.push(...parseAipanDetailPayload(detail))
        }
      } catch {
        // best-effort rescue
      }
      if (aipanRaw.length > 0) {
        const seenKeys = new Set(allItems.map((it) => it.shareKey))
        let extra = aipanRaw
          .filter((it) => !it.warning && !seenKeys.has(it.shareKey))
          .filter((it) => !(typeof isDeadLink === "function" && isDeadLink(it.driveType, it.shareId)))
          .filter((it) => !melostFilesAllMismatchExpected(it.matchText, it.title, expectedMedia))
        extra = filterRelevantSearchItems(extra, q, resolvedMedia, aliasQueries)
        extra = sortCloudSearchResults(extra, "default", q, resolvedMedia, aliasQueries)
        extra = await verifySearchCandidates(extra, {
          expected: expectedMedia,
          accounts: verifyAccounts,
          deadlineMs: Date.now() + 3000,
        })
        if (extra.length > 0) {
          for (const it of extra) {
            if (!seenKeys.has(it.shareKey)) {
              seenKeys.add(it.shareKey)
              allItems.push(it)
            }
          }
        }
      }
    }

    // 1) If still 0 verified hits on page 1 and we have an unqueried Latin original title
    //    (e.g. harmonized Chinese title "权力的游戏" -> "Game of Thrones", "华尔街之狼" -> "The Wolf of Wall Street")
    //    or Wave-1 Melost failed, rescue with Melost + verify.
    if (pageNum === 1 && useMelost && !allItems.some((it) => it.verified)) {
      const rescueQuery = !melostOk
        ? wave1MelostQuery
        : latinTitle && !latinQueried
          ? latinTitle
          : ""
      if (rescueQuery) {
        if (rescueQuery === latinTitle) latinQueried = true
        let rescueItems = []
        try {
          const req = buildMelostRequest(rescueQuery, 1, 3000)
          const resp = await host.fetch(req.url, req)
          const payload = await parseJsonRes(resp)
          if (payload) rescueItems = parseMelostPayload(payload, 1).items
        } catch {
          // best-effort rescue
        }
        if (rescueItems.length > 0) {
          const seenKeys = new Set(allItems.map((it) => it.shareKey))
          let extra = rescueItems
            .filter((it) => !it.warning && !seenKeys.has(it.shareKey))
            .filter((it) => !isNonVideoNoiseItem(it, q))
            .filter((it) => !(typeof isDeadLink === "function" && isDeadLink(it.driveType, it.shareId)))
            .filter((it) => !melostFilesAllMismatchExpected(it.matchText, it.title, expectedMedia))
          extra = filterRelevantSearchItems(extra, q, resolvedMedia, aliasQueries)
          extra = sortCloudSearchResults(extra, "default", q, resolvedMedia, aliasQueries)
          extra = await verifySearchCandidates(extra, {
            expected: expectedMedia,
            accounts: verifyAccounts,
            deadlineMs: Date.now() + 3000,
          })
          if (extra.length > 0) {
            for (const it of extra) {
              if (!seenKeys.has(it.shareKey)) {
                seenKeys.add(it.shareKey)
                allItems.push(it)
              }
            }
          }
        }
      }
    }
  }

  annotateObfuscatedTitles(allItems, q, resolvedMedia, aliasQueries)

  const driveCounts = { all: allItems.length, quark: 0, "115": 0, guangya: 0 }
  for (const hit of allItems) {
    if (hit.driveType && Object.prototype.hasOwnProperty.call(driveCounts, hit.driveType)) {
      driveCounts[hit.driveType] += 1
    }
  }

  let items =
    driveFilter && driveFilter !== "all"
      ? allItems.filter((it) => it.driveType === driveFilter)
      : allItems

  if (transferredByShareKey instanceof Map && transferredByShareKey.size > 0) {
    items = items.map((it) => {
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

  const sorted = sortCloudSearchResults(items, sort, q, resolvedMedia, aliasQueries)
  const hasMoreTg = Object.keys(nextCursor.tgBefore || {}).length > 0
  const hasMore = Boolean(nextCursor.melost || hasMoreTg)

  return {
    items: sorted.slice(0, 120),
    hasMore,
    nextCursor: hasMore ? nextCursor : null,
    tgCooldownSkipped,
    driveCounts,
    aliasQueries,
  }
}
