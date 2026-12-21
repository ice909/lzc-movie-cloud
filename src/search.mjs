import {
  DEFAULT_TG_CHANNELS,
  canonicalShareKey,
  cleanMediaTitle,
  isVideoFilename,
  parseShareLink,
  parseTelegramChannelList,
  providerLabel,
} from "./core.mjs"

export const KV_TG_UNREACHABLE = "search:tg_unreachable_until"
export const TG_UNREACHABLE_COOLDOWN_MS = 5 * 60 * 1000
export const TG_UNREACHABLE_COOLDOWN_SEC = 300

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
  /^(?:名称|片名|标题|资源名|剧名|影视|电影|剧集|电视剧|连续剧|网剧|短剧|动漫|动画|番剧|国漫|日漫|综艺|纪录片|美剧|韩剧|日剧|港剧|台剧|泰剧|英剧)\s*[:：]\s*/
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
const NON_VIDEO_ONLY_EXT_RE =
  /^(mp3|flac|wav|ape|aac|ogg|m4a|pdf|epub|mobi|txt|docx?|xlsx?|pptx?|py|js|apk|exe|dmg|jpe?g|png|gif|webp)$/i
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

function buildSearchHit({ rawLink, title, password = "", channel = "", datetime = "", detailText = "" }) {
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
    year: fallbackYear,
    link: parsed.rawUrl,
    password: resolvedPassword,
    driveType: parsed.provider,
    driveLabel: providerLabel(parsed.provider),
    channel: String(channel || ""),
    datetime: String(datetime || ""),
    size: extractReleaseSize(cleanDetail),
    tags: extractReleaseTags(`${displayTitle} ${cleanDetail}`),
    warning: detectReleaseWarning(cleanDetail),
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
    // Prefer the last message_text block in a wrap (when replying to an earlier message, the first block can be the reply preview)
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
  const deadline = Date.now() + 5000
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

    // If an entire batch fails at the network/timeout layer, t.me is unreachable: activate 5-min circuit breaker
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

function buildWpysRequest(keyword, timeoutMs = 2600) {
  return {
    url: `https://wpys.cc/s/${encodeURIComponent(keyword)}.html`,
    method: "GET",
    timeoutMs,
    headers: { "User-Agent": SEARCH_UA, Referer: "https://wpys.cc/" },
  }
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

function buildAipanSearchRequest(keyword, timeoutMs = 2600) {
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

function selectAipanMovieIds(payload, keyword) {
  const movies = Array.isArray(payload?.movies) ? payload.movies : []
  const kw = String(keyword || "").trim().toLowerCase()
  const out = []
  for (const mv of movies) {
    const id = String(mv?.id || "").trim()
    if (!id) continue
    if (Array.isArray(mv.panKinds) && !mv.panKinds.some((k) => ["quark", "115", "guangya"].includes(String(k || "").toLowerCase()))) {
      continue
    }
    const title = String(mv.title || "").trim().toLowerCase()
    const sub = String(mv.subtitle || "").trim().toLowerCase()
    if (!kw || title.includes(kw) || sub.includes(kw) || movies.length <= 2) {
      out.push(id)
      if (out.length >= 2) break
    }
  }
  return out
}

function parseAipanDetailPayload(detail) {
  const movie = detail?.movie || detail || {}
  const links = Array.isArray(movie?.panLinks)
    ? movie.panLinks
    : Array.isArray(detail?.panLinks)
      ? detail.panLinks
      : []
  const baseTitle = decodeHtmlText(movie?.title || "")
  const out = []
  const seen = new Set()
  for (const row of links) {
    const rawTitle = decodeHtmlText(row?.title || row?.name || baseTitle)
    const hit = buildSearchHit({
      rawLink: row?.url || row?.link || "",
      title: rawTitle || baseTitle,
      password: row?.pwd || row?.password || row?.code || "",
      channel: "爱盼",
      datetime: String(row?.updatedAt || row?.updateTime || ""),
      detailText: `${rawTitle}\n${baseTitle}\n${row?.size || ""}\n${row?.desc || ""}`,
    })
    if (hit && !seen.has(hit.shareKey)) {
      seen.add(hit.shareKey)
      out.push(hit)
    }
  }
  return out
}

function parseMelostPayload(payload, pageNum) {
  const rows = Array.isArray(payload?.data?.list) ? payload.data.list : []
  const items = []
  const seen = new Set()

  for (const row of rows) {
    const rawTitle = decodeHtmlText(row?.disk_name || row?.title || "")
    const filesText = decodeHtmlText(Array.isArray(row?.files) ? row.files.join("\n") : row?.files || "")
    const exts = Array.from(filesText.matchAll(/\.([a-z0-9]{2,5})\s*$/gim), (m) => m[1].toLowerCase())
    if (exts.length > 0 && exts.every((ext) => NON_VIDEO_ONLY_EXT_RE.test(ext))) {
      continue
    }

    const rawDate = String(row?.update_time || row?.shared_time || "").trim()
    const datetime = rawDate.replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})$/, "$1T$2+08:00")

    const firstVideoLine = filesText
      .split(/\r?\n/)
      .map((l) => l.trim().replace(/^file:\s*/i, ""))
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
  if (item.warning) score -= 35
  const bytes = parseSizeToBytes(item.size)
  if (bytes > 0) {
    score += Math.min(15, Math.round(bytes / (4 * 1024 ** 3)))
  }
  return score
}

function computeRelevanceScore(item, keyword) {
  const q = String(keyword || "").trim().toLowerCase()
  if (!q) return 0
  const t = String(item.cleanTitle || item.title || "").toLowerCase()
  let score = 0
  if (t === q) score += 60
  else if (t.startsWith(q)) score += 35
  else if (t.includes(q)) score += 20
  if (item.transferred) score += 25
  if (item.verified) score += 15
  if (!item.warning) score += 10
  return score + Math.round(computeQualityScore(item) * 0.4)
}

export function sortCloudSearchResults(items, sort = "default", keyword = "") {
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
      computeRelevanceScore(b, keyword) - computeRelevanceScore(a, keyword) ||
      String(b.datetime || "").localeCompare(String(a.datetime || ""))
  )
  return list
}

const MAX_BATCH_REQUESTS = 8
const EARLY_STOP_HIT_COUNT = 30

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
}) {
  const q = String(keyword || "").trim()
  const pageNum = Math.max(1, Number(page) || 1)
  if (!q) {
    return { items: [], hasMore: false, nextCursor: null }
  }

  const allByKey = new Map()
  const byKey = new Map()
  const sourceErrors = []
  let successes = 0
  let failures = 0
  let tgCooldownSkipped = false
  const nextCursor = { melost: false, tgBefore: Object.create(null) }
  const deadline = Date.now() + 5000

  const collect = (list) => {
    for (const rawItem of list || []) {
      if (!rawItem || !rawItem.shareKey) continue
      if (isNonVideoNoiseItem(rawItem, q)) continue
      if (typeof isDeadLink === "function" && isDeadLink(rawItem.driveType, rawItem.shareId)) {
        continue
      }
      const prevAll = allByKey.get(rawItem.shareKey)
      allByKey.set(rawItem.shareKey, prevAll ? mergeDuplicateHit(prevAll, rawItem) : { ...rawItem })

      if (driveFilter && driveFilter !== "all" && rawItem.driveType !== driveFilter) continue
      const existing = byKey.get(rawItem.shareKey)
      byKey.set(rawItem.shareKey, existing ? mergeDuplicateHit(existing, rawItem) : { ...rawItem })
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

  // Wave 1: combine PanSou + Melost + wpys.cc + aipan.me + top Telegram channels in one concurrent batch (<= 8).
  const wave1Entries = []
  if (usePansou) {
    wave1Entries.push({ kind: "pansou", req: buildPansouRequest(pansouUrl, q, 3800) })
  }
  if (useMelost) {
    wave1Entries.push({ kind: "melost", req: buildMelostRequest(q, pageNum, 3500) })
  }
  if (useSupplements) {
    wave1Entries.push({ kind: "wpys", req: buildWpysRequest(q, 2600) })
    wave1Entries.push({ kind: "aipan", req: buildAipanSearchRequest(q, 2600) })
  }
  const tgWave1Count = Math.max(0, MAX_BATCH_REQUESTS - wave1Entries.length)
  const tgWave1 = tgChannels.slice(0, tgWave1Count)
  for (const ch of tgWave1) {
    wave1Entries.push({
      kind: "tg",
      channel: ch,
      req: buildTelegramChannelRequest(ch, q, pageNum, tgBeforeIn, 3200),
    })
  }

  let tgTotalOk = 0
  let tgTotalFail = 0
  let tgLastErr = ""
  let tgTripped = false
  let aipanDetailIds = []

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
          try {
            const data = typeof res.json === "function" ? await res.json() : JSON.parse(res.body || "null")
            collect(parsePansouPayload(data))
            successes += 1
          } catch (err) {
            failures += 1
            const msg = String(err?.message || err)
            sourceErrors.push(`PanSou: ${msg}`)
            host?.log?.warn?.("pansou parse failed", { error: msg })
          }
        }
      } else if (entry.kind === "melost") {
        if (!res || !res.ok) {
          failures += 1
          const msg = res?.error || `Melost HTTP ${res?.status || 0}`
          sourceErrors.push(`Melost: ${msg}`)
          host?.log?.warn?.("melost search failed", { error: msg })
        } else {
          try {
            const payload = typeof res.json === "function" ? await res.json() : JSON.parse(res.body || "null")
            const melostRes = parseMelostPayload(payload, pageNum)
            collect(melostRes.items)
            nextCursor.melost = Boolean(melostRes.hasMore)
            successes += 1
          } catch (err) {
            failures += 1
            const msg = String(err?.message || err)
            sourceErrors.push(`Melost: ${msg}`)
            host?.log?.warn?.("melost parse failed", { error: msg })
          }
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
      } else if (entry.kind === "aipan") {
        if (res && res.ok) {
          try {
            const data = typeof res.json === "function" ? await res.json() : JSON.parse(res.body || "null")
            aipanDetailIds = selectAipanMovieIds(data, q)
          } catch {
            // supplement source is best-effort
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

  // Wave 2: fetch aipan detail pages (<= 2) + remaining TG channels if needed and time budget remains.
  if (aipanDetailIds.length > 0 && deadline - Date.now() >= 900) {
    try {
      const detailResps = await host.fetch(
        aipanDetailIds.map((id) => ({
          url: `https://www.aipan.me/api/movies/${encodeURIComponent(id)}`,
          method: "GET",
          timeoutMs: 2200,
          headers: {
            "User-Agent": SEARCH_UA,
            Referer: "https://www.aipan.me/",
            Accept: "application/json",
          },
        }))
      )
      for (const dRes of detailResps || []) {
        if (!dRes || !dRes.ok) continue
        try {
          const detail = typeof dRes.json === "function" ? await dRes.json() : JSON.parse(dRes.body || "null")
          const aHits = parseAipanDetailPayload(detail)
          if (aHits.length > 0) {
            collect(aHits)
            successes += 1
          }
        } catch {
          // ignore
        }
      }
    } catch {
      // best-effort supplement
    }
  }

  // Wave 2+: fetch remaining Telegram channels only if wave 1 did not yield enough hits and time budget remains.
  const remainingTg = !tgTripped && allByKey.size < EARLY_STOP_HIT_COUNT ? tgChannels.slice(tgWave1.length) : []
  for (let i = 0; i < remainingTg.length; i += MAX_BATCH_REQUESTS) {
    if (allByKey.size >= EARLY_STOP_HIT_COUNT) break
    const remainingMs = deadline - Date.now()
    if (remainingMs < 700) break
    const batch = remainingTg.slice(i, i + MAX_BATCH_REQUESTS)
    const batchesLeft = Math.max(1, Math.ceil((remainingTg.length - i) / MAX_BATCH_REQUESTS))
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

  const driveCounts = { all: allByKey.size, quark: 0, "115": 0, guangya: 0 }
  for (const hit of allByKey.values()) {
    if (hit.driveType && Object.prototype.hasOwnProperty.call(driveCounts, hit.driveType)) {
      driveCounts[hit.driveType] += 1
    }
  }

  let items = Array.from(byKey.values())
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

  const sorted = sortCloudSearchResults(items, sort, q)
  const hasMoreTg = Object.keys(nextCursor.tgBefore || {}).length > 0
  const hasMore = Boolean(nextCursor.melost || hasMoreTg)

  return {
    items: sorted.slice(0, 120),
    hasMore,
    nextCursor: hasMore ? nextCursor : null,
    tgCooldownSkipped,
    driveCounts,
  }
}

const VERIFY_ALIVE_TTL_SEC = 1800
const VERIFY_DEAD_TTL_SEC = 7200
const QUARK_DEAD_CODES = new Set([41004, 41008, 41010, 41011, 41012])

function parse115VerifyBody(body) {
  if (!body) return null
  let data
  try {
    data = typeof body === "string" ? JSON.parse(body) : body
  } catch {
    return null
  }
  if (data?.state) {
    const si = data?.data?.shareinfo || {}
    const shareState = Number(si.share_state ?? 0)
    const forbid = String(si.forbid_reason || "").trim()
    const vio = Number(si.have_vio_file || 0)
    const exp = Number(si.expire_time || 0)
    const nowSec = Math.floor(Date.now() / 1000)
    if ((shareState !== 0 && shareState !== 1) || forbid || vio !== 0 || (exp > 0 && exp < nowSec)) {
      return false
    }
    return true
  }
  const msg = String(data?.error || data?.message || data?.msg || "")
  if (/提取码|访问码|接收码|密码|频繁|限流|登录|超时|繁忙/i.test(msg)) return null
  if (/取消|失效|不存在|过期|删除|违规|禁止/i.test(msg)) return false
  return null
}

function parseQuarkVerifyBody(body) {
  if (!body) return null
  let data
  try {
    data = typeof body === "string" ? JSON.parse(body) : body
  } catch {
    return null
  }
  if (data?.code === 0 && data?.data?.stoken) return true
  const code = Number(data?.code || 0)
  const msg = String(data?.message || data?.msg || "")
  if (/提取码|访问码|密码|频繁|限流|超时|繁忙/i.test(msg)) return null
  if (QUARK_DEAD_CODES.has(code) || /取消|失效|不存在|过期|删除|违规|冻结/i.test(msg)) return false
  return null
}

function parseGuangyaVerifyBody(body) {
  if (!body) return null
  let data
  try {
    data = typeof body === "string" ? JSON.parse(body) : body
  } catch {
    return null
  }
  if (data?.data?.accessToken) return true
  const msg = String(data?.error || data?.msg || data?.message || "")
  if (!msg || /频繁|限流|超时|网络|繁忙|登录|token/i.test(msg)) return null
  if (/取消|失效|不存在|过期|删除|违规|not\s*found/i.test(msg)) return false
  return null
}

/**
 * Concurrently verifies up to `maxVerify` (<= 8) uncached top search hits in a single
 * host.fetch([...]) wave across 115, Quark, and Guangya. Confirmed dead links are removed
 * and cached for 2h; confirmed alive links are tagged `verified: true` and cached for 30m.
 * Network errors / timeouts / rate limits are treated as unknown and never dropped.
 */
export async function verifySearchHits(
  items,
  { getCache = null, putCache = null, onDeadLink = null, accounts = {}, maxVerify = 8, timeoutMs = 2200 } = {}
) {
  if (!Array.isArray(items) || items.length === 0) return []
  const limit = Math.max(0, Math.min(MAX_BATCH_REQUESTS, Number(maxVerify) || 8))
  const results = items.map((it) => ({ ...it }))
  const deadIndices = new Set()
  const pending = []

  for (let i = 0; i < results.length; i++) {
    const it = results[i]
    if (!it || !it.shareKey) continue
    const cacheKey = `cloud:verify:v1:${it.shareKey}|${it.password || ""}`
    const cached = typeof getCache === "function" ? getCache(cacheKey) : null
    if (cached && typeof cached === "object" && typeof cached.alive === "boolean") {
      if (!cached.alive) {
        deadIndices.add(i)
      } else {
        results[i].verified = true
      }
      continue
    }
    if (pending.length >= limit || it.warning || it.transferred) continue
    if (it.driveType === "115" && it.shareId) {
      pending.push({
        idx: i,
        cacheKey,
        kind: "115",
        req: {
          url: `https://webapi.115.com/share/snap?share_code=${encodeURIComponent(it.shareId)}&receive_code=${encodeURIComponent(it.password || "")}&cid=0&limit=10&offset=0`,
          method: "GET",
          timeoutMs,
          headers: { "User-Agent": SEARCH_UA, Referer: "https://115.com/" },
        },
      })
    } else if (it.driveType === "quark" && it.shareId) {
      const headers = {
        "Content-Type": "application/json",
        Accept: "application/json, text/plain, */*",
        Referer: "https://pan.quark.cn/",
        Origin: "https://pan.quark.cn",
        "User-Agent": SEARCH_UA,
      }
      if (accounts?.quark?.cookie) headers.Cookie = accounts.quark.cookie
      pending.push({
        idx: i,
        cacheKey,
        kind: "quark",
        req: {
          url: "https://drive-pc.quark.cn/1/clouddrive/share/sharepage/token?pr=ucpro&fr=pc",
          method: "POST",
          timeoutMs,
          headers,
          body: { pwd_id: it.shareId, passcode: it.password || "" },
        },
      })
    } else if (it.driveType === "guangya" && it.shareId) {
      const headers = {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": SEARCH_UA,
      }
      if (accounts?.guangya?.accessToken) {
        headers.Authorization = `Bearer ${accounts.guangya.accessToken}`
      }
      pending.push({
        idx: i,
        cacheKey,
        kind: "guangya",
        req: {
          url: "https://api.guangyapan.com/userres/v1/get_share_access_token",
          method: "POST",
          timeoutMs,
          headers,
          body: { shareId: it.shareId },
        },
      })
    }
  }

  if (pending.length > 0 && typeof host?.fetch === "function") {
    try {
      const resps = await host.fetch(pending.map((p) => p.req))
      for (let j = 0; j < pending.length; j++) {
        const entry = pending[j]
        const res = resps?.[j]
        if (!res || (!res.ok && !res.status)) continue
        let rawBody = ""
        try {
          rawBody = typeof res.text === "function" ? await res.text() : String(res.body || "")
        } catch {
          continue
        }
        let alive = null
        if (entry.kind === "115") alive = parse115VerifyBody(rawBody)
        else if (entry.kind === "quark") alive = parseQuarkVerifyBody(rawBody)
        else if (entry.kind === "guangya") alive = parseGuangyaVerifyBody(rawBody)

        if (alive === true) {
          results[entry.idx].verified = true
          if (typeof putCache === "function") {
            putCache(entry.cacheKey, { alive: true }, VERIFY_ALIVE_TTL_SEC)
          }
        } else if (alive === false) {
          deadIndices.add(entry.idx)
          if (typeof putCache === "function") {
            putCache(entry.cacheKey, { alive: false }, VERIFY_DEAD_TTL_SEC)
          }
          if (typeof onDeadLink === "function") {
            const it = results[entry.idx]
            onDeadLink(it.driveType, it.shareId, "search liveness check failed")
          }
        }
      }
    } catch {
      // verification is best-effort
    }
  }

  return results.filter((_, idx) => !deadIndices.has(idx))
}
