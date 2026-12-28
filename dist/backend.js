var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/backend.mjs
var backend_exports = {};
__export(backend_exports, {
  default: () => backend_default
});
module.exports = __toCommonJS(backend_exports);

// src/core.mjs
var PROVIDERS = ["quark", "115", "guangya"];
var PROVIDER_LABELS = {
  quark: "夸克网盘",
  "115": "115网盘",
  guangya: "光鸭云盘"
};
var DEFAULT_TG_CHANNELS = [
  "Lsp115",
  "Channel_Shares_115",
  "vip115hot",
  "regeng115",
  "gimy115iso",
  "regengguangya",
  "pan_guangya",
  "guangyapan_episode",
  "guangya_hdhive",
  "guangyapindao",
  "guangyaya2026",
  "dianying4k",
  "guoman4K",
  "SharePanFilms",
  "Netdisk_Movies",
  "tgsearchers7",
  "Aliyun_4K_Movies",
  "Quark_Movies",
  "yunpanquark",
  "FLMdongtianfudi",
  "QukanMovie",
  "movielover8888_film3",
  "seedhub_pro"
];
var DEFAULT_SETTINGS = {
  enableMelost: true,
  enableTelegram: true,
  telegramChannels: DEFAULT_TG_CHANNELS.join("\n"),
  pansouUrl: "",
  transferRootDir: "懒猫影视转存",
  cloudLibraryName: "云盘影视",
  strmBaseDir: "云盘影视",
  preferProxyStream: false
};
var VIDEO_EXTENSIONS = /* @__PURE__ */ new Set([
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
  ".m4v"
]);
function providerLabel(provider) {
  return PROVIDER_LABELS[provider] || String(provider || "");
}
function isSupportedProvider(provider) {
  return PROVIDERS.includes(provider);
}
var INVALID_CREDENTIAL_MESSAGE = "登录凭证无效或已过期，请重新获取";
var CREDENTIAL_NETWORK_ERROR_MESSAGE = "网络连接异常，请稍后重试";
function sanitizeManualCredential(provider, raw) {
  let cleaned = String(raw || "").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]+/g, "").replace(/[\r\n\t]+/g, " ").trim();
  if (!cleaned) return "";
  if (provider === "guangya") {
    cleaned = cleaned.replace(/^authorization\s*:\s*/i, "").replace(/^bearer\s+/i, "").trim();
    if (!cleaned || !/^[\x21-\x7e]{6,}$/.test(cleaned)) {
      return "";
    }
    return cleaned;
  }
  cleaned = cleaned.replace(/^cookie\s*:\s*/i, "").trim();
  if (!cleaned) return "";
  const hasAsciiCookiePair = cleaned.split(";").some((part) => /^[A-Za-z0-9_.$@-]+=\S+/.test(part.trim()));
  if (!hasAsciiCookiePair) {
    return "";
  }
  return cleaned;
}
function formatCredentialImportError(err) {
  const raw = String(err?.response?.data?.error || err?.message || err || "").trim();
  if (!raw) return INVALID_CREDENTIAL_MESSAGE;
  if (raw === INVALID_CREDENTIAL_MESSAGE || raw === CREDENTIAL_NETWORK_ERROR_MESSAGE) {
    return raw;
  }
  if (raw.startsWith("不支持的网盘类型")) {
    return raw;
  }
  if (/timeout|timed\s*out|deadline\s*exceeded|no\s*such\s*host|dial\s*tcp|connection\s*refused|network\s*error|网络连接异常|网络超时/i.test(
    raw
  )) {
    return CREDENTIAL_NETWORK_ERROR_MESSAGE;
  }
  return INVALID_CREDENTIAL_MESSAGE;
}
function parseTelegramChannelList(raw) {
  if (Array.isArray(raw)) {
    const list = [...new Set(raw.map((s) => String(s || "").trim()).filter((s) => /^[A-Za-z0-9_]{3,64}$/.test(s)))];
    return list.length > 0 ? list : [...DEFAULT_TG_CHANNELS];
  }
  const text = String(raw ?? "").trim();
  if (!text) return [...DEFAULT_TG_CHANNELS];
  const parsed = [
    ...new Set(
      text.split(/[\s,，;；]+/).map((s) => s.trim().replace(/^@/, "")).filter((s) => /^[A-Za-z0-9_]{3,64}$/.test(s))
    )
  ];
  return parsed.length > 0 ? parsed : [...DEFAULT_TG_CHANNELS];
}
function normalizeSettings(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  const enableMelost = s.enableMelost === void 0 ? DEFAULT_SETTINGS.enableMelost : Boolean(s.enableMelost);
  const enableTelegram = s.enableTelegram === void 0 ? DEFAULT_SETTINGS.enableTelegram : Boolean(s.enableTelegram);
  const telegramChannelList = parseTelegramChannelList(s.telegramChannels);
  return {
    enableMelost,
    enableTelegram,
    telegramChannels: telegramChannelList.join("\n"),
    telegramChannelList,
    pansouUrl: String(s.pansouUrl || "").trim().replace(/\/+$/, ""),
    transferRootDir: sanitizePathSegment(s.transferRootDir || DEFAULT_SETTINGS.transferRootDir) || "懒猫影视转存",
    cloudLibraryName: String(s.cloudLibraryName || DEFAULT_SETTINGS.cloudLibraryName).trim() || "云盘影视",
    strmBaseDir: sanitizeRelDir(s.strmBaseDir || DEFAULT_SETTINGS.strmBaseDir) || "云盘影视",
    preferProxyStream: Boolean(s.preferProxyStream)
  };
}
function utf8CharBytes(codePoint) {
  if (codePoint <= 127) return 1;
  if (codePoint <= 2047) return 2;
  if (codePoint <= 65535) return 3;
  return 4;
}
function truncateUtf8Bytes(str, maxBytes) {
  const text = String(str || "");
  const limit = Math.max(0, Math.floor(Number(maxBytes) || 0));
  if (limit === 0 || !text) return "";
  let used = 0;
  let out = "";
  for (const ch of text) {
    const bytes = utf8CharBytes(ch.codePointAt(0));
    if (used + bytes > limit) break;
    out += ch;
    used += bytes;
  }
  return out;
}
function sanitizePathSegment(name, maxBytes = 100) {
  const cleaned = String(name || "").replace(/[\\/:*?"<>|\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "");
  return truncateUtf8Bytes(cleaned, maxBytes).trim();
}
function sanitizeRelDir(relPath) {
  return String(relPath || "").split("/").map((seg) => sanitizePathSegment(seg)).filter((seg) => seg && seg !== "." && seg !== "..").join("/");
}
function fileExt(filename) {
  const name = String(filename || "").trim();
  const idx = name.lastIndexOf(".");
  if (idx < 0) return "";
  return name.slice(idx).toLowerCase();
}
function fileStem(filename) {
  const name = String(filename || "").trim();
  const idx = name.lastIndexOf(".");
  if (idx <= 0) return name;
  return name.slice(0, idx);
}
function isVideoFilename(filename) {
  return VIDEO_EXTENSIONS.has(fileExt(filename));
}
var RE_SPAM_AD = /(?:更多高清|更多电视剧|更多剧集|下载请访问|扫码关注|公众号|宣传片|片头广告|网址发布)/i;
var RE_BONUS_EXTRA = /(?:^|[/\\_\s.\-:：])(?:extras?|featurettes?|behind[\s._-]*the[\s._-]*scenes?|deleted[\s._-]*scenes?|bonus|trailers?|making[\s._-]*of|ncop|nced)(?:$|[/\\_\s.\-\d])|(?:幕后特辑|幕后纪录片|幕后花絮|花絮|预告片?|幕后|特辑|加更|彩蛋|采访|宣传片)/i;
var RE_DUP_COPY_SUFFIX = /\s*[（(]\s*\d{1,2}\s*[）)]\s*$/;
var RE_DISGUISED = /^(?:4k|2160p|1080p|\d+|[a-z0-9._-]{1,10})$/i;
var RE_DATE_STAMP_FILE = /^\s*(?:19|20)\d{2}[.\-_]\d{1,2}[.\-_]\d{1,2}/;
var RE_SERIES_CUE = /(?:第\s*[一二三四五六七八九十\d]+\s*[季集话期]|全\s*\d+\s*[集话季期]|更新至|更至|连载|剧集|电视剧|动漫|动画|综艺|纪录片|Season\s*\d+|\bS\d{1,2}\b|[一二三四五六七八九十两\d]+季合集)/i;
var RE_LEAD_INDEX_PREFIX = /^\s*\d{1,2}\s*[._、\-]\s*/;
var RE_TRAILING_YEAR = /[\s._-]+(?:19|20)\d{2}\s*$/;
var RE_ATTACHED_YEAR = /([\u4e00-\u9fff])((?:19[2-9]\d|20[0-3]\d))$/;
var RE_PART_SUFFIX_KEY = /(?:cd\d+|part\d+|disc\d+|pt\d+|[上中下]集?)$/i;
var RE_NON_ALNUM_KEY = /[\s._\-:：/\\()（）[\]【】'"?!？！,，·]+/g;
var RE_BRACKET_CONTENT = /[\[【]([^\]】]+)[\]】]/g;
var RE_BRACKET_NOISE = /^(?:\d{4}|\d+(?:\.\d+)?\s*[GMK]B?|(?:4K|2160P|1080P|720P|UHD|FHD|REMUX|HDR\d*\+?|DV|原盘|蓝光|高码|纯净版|未删减|国内电影|欧美电影|日韩电影|国语|粤语|国英|国粤|双语|多音轨|外挂|内封|中字|字幕|全\d+集).*)$/i;
var RE_SEASON_SUFFIX = /(?:\s*第\s*[一二三四五六七八九十两\d]+\s*[季期部].*|\s*Season\s*\d+.*|\s*[一二三四五六七八九十两\d]*季合集.*|\s*全\s*[一二三四五六七八九十两\d]+\s*季.*|\s*\d+\s*部合集.*|\s*真人版.*|\s*合集.*)$/i;
function isSpamAdFile(filename, relDir = "") {
  const name = String(filename || "");
  const dir = String(relDir || "");
  return RE_SPAM_AD.test(name) || (dir ? RE_SPAM_AD.test(dir) : false);
}
function isBonusOrAdFile(filename, relDir = "") {
  const name = String(filename || "");
  const dir = String(relDir || "");
  if (isSpamAdFile(name, dir)) return true;
  return RE_BONUS_EXTRA.test(name) || (dir ? RE_BONUS_EXTRA.test(dir) : false);
}
function isSeriesCue(text) {
  return RE_SERIES_CUE.test(String(text || ""));
}
function isSynopsisLike(text) {
  const s = String(text || "");
  if (!s) return false;
  if ([...s].length > 36) return true;
  return /[。，]/.test(s);
}
function hasISOFiles(files) {
  return (files || []).some((f) => fileExt(f?.filename || f?.name) === ".iso");
}
function hasArchiveFiles(files) {
  return (files || []).some((f) => {
    const ext = fileExt(f?.filename || f?.name);
    return ext === ".zip" || ext === ".rar" || ext === ".7z" || ext === ".tar" || ext === ".gz";
  });
}
function dedupDuplicateVideoCopies(files) {
  if (!Array.isArray(files) || files.length <= 1) return Array.isArray(files) ? files : [];
  const bestIdx = /* @__PURE__ */ new Map();
  const out = [];
  for (const f of files) {
    const name = String(f?.filename || f?.name || "");
    const ext = fileExt(name);
    const stem = fileStem(name);
    const baseStem = stem.replace(RE_DUP_COPY_SUFFIX, "").trim().toLowerCase();
    const size = Number(f?.size || 0);
    const key = `${baseStem}|${ext}|${size}`;
    if (bestIdx.has(key)) {
      const idx = bestIdx.get(key);
      const prevName = String(out[idx]?.filename || out[idx]?.name || "");
      if (name.length < prevName.length) {
        out[idx] = f;
      }
      continue;
    }
    bestIdx.set(key, out.length);
    out.push(f);
  }
  return out;
}
function filterVideoFiles(files) {
  const MIN_VIDEO_BYTES = 20 * 1024 * 1024;
  const MIN_FALLBACK_BYTES = 5 * 1024 * 1024;
  const MAX_SPAM_BYTES = 50 * 1024 * 1024;
  const primary = [];
  const fallback = [];
  for (const f of files || []) {
    const name = String(f?.filename || f?.name || "");
    if (!isVideoFilename(name)) continue;
    const size = Number(f?.size || 0);
    if (RE_SPAM_AD.test(name) && size > 0 && size < MAX_SPAM_BYTES) continue;
    if (size === 0 || size >= MIN_VIDEO_BYTES) {
      primary.push(f);
    } else if (size >= MIN_FALLBACK_BYTES) {
      fallback.push(f);
    }
  }
  return dedupDuplicateVideoCopies(primary.length > 0 ? primary : fallback);
}
function canonicalShareKey(provider, shareId) {
  const p = String(provider || "").trim().toLowerCase();
  const s = String(shareId || "").trim();
  return p && s ? `${p}:${s}` : "";
}
function parseShareLink(rawInput, explicitPassword = "") {
  const text = String(rawInput || "").trim();
  if (!text) return null;
  const urlMatch = text.match(/https?:\/\/[^\s<>"'，。]+/i);
  const rawUrl = (urlMatch ? urlMatch[0] : text).replace(/[.,;)\]}>]+$/, "");
  let pwd = String(explicitPassword || "").trim();
  if (!pwd) {
    const pwdMatch = text.match(/(?:提取码|访问码|密码|receive_code|password|pwd)\s*[:：=\s]\s*([A-Za-z0-9]{4})\b/i);
    if (pwdMatch) pwd = pwdMatch[1];
  }
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  const host2 = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname;
  if (!pwd) {
    pwd = parsed.searchParams.get("pwd") || parsed.searchParams.get("password") || parsed.searchParams.get("receive_code") || "";
  }
  if (host2.includes("quark.cn") || host2.includes("qoark.cn")) {
    const m = pathname.match(/\/s\/([A-Za-z0-9]+)/);
    if (!m) return null;
    const normalizedUrl = rawUrl.replace(/pan\.qoark\.cn/i, "pan.quark.cn");
    return { provider: "quark", shareId: m[1], password: pwd, rawUrl: normalizedUrl };
  }
  if (host2.includes("115.com") || host2.includes("115cdn.com") || host2.includes("anxia.com")) {
    const m = pathname.match(/\/s\/([A-Za-z0-9]+)/);
    if (!m) return null;
    return { provider: "115", shareId: m[1], password: pwd, rawUrl };
  }
  if (host2.includes("guangyapan.com")) {
    const m = pathname.match(/\/(?:s|share)\/([A-Za-z0-9_-]+)/);
    if (!m) return null;
    return { provider: "guangya", shareId: m[1], password: pwd, rawUrl };
  }
  return null;
}
function parseStrmSignedParams(content) {
  const line = String(content || "").split(/\r?\n/).map((s) => s.trim()).find((s) => s && !s.startsWith("#"));
  if (!line) return null;
  try {
    const u = new URL(line, "https://movie.local");
    const provider = String(u.searchParams.get("provider") || "").trim();
    const fid = String(u.searchParams.get("fid") || "").trim();
    return {
      url: line,
      provider,
      fid
    };
  } catch {
    return null;
  }
}
function extractBestYear(raw) {
  const text = String(raw || "");
  let best = 0;
  for (const m of text.matchAll(/[(\[（【]\s*((?:19|20)\d{2})(?:\D[^)\]）】]*)?[)\]）】]/g)) {
    const y = Number(m[1]);
    if (y >= 1920 && y <= 2035) best = y;
  }
  if (best > 0) return best;
  for (const m of text.matchAll(/[(\[（【\s.]?((?:19|20)\d{2})[)\]）】\s.]?/g)) {
    const y = Number(m[1]);
    if (y >= 1920 && y <= 2035) best = y;
  }
  return best;
}
var SYNOPSIS_CUT_RE = /(?:\s+简介(?:\s*[:：])?.*$|简介\s*[:：].*$|(?:剧情|内容)?(?:简介|介绍)\s*[:：].*$|\s+(?:剧情简介|内容简介|剧情介绍|内容介绍|故事梗概).*$)/s;
function collapseCjkDots(str) {
  let s = String(str || "");
  for (let i = 0; i < 6; i++) {
    const next = s.replace(/([\u4e00-\u9fff])\.+([\u4e00-\u9fff\d：:])/g, "$1$2");
    if (next === s) break;
    s = next;
  }
  return s;
}
var CIRCLED_NUM_MAP = {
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
  "⑳": "20"
};
var ROMAN_UNICODE_MAP = {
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
  "Ⅻ": "12"
};
function normalizeTitleSymbols(raw) {
  return String(raw || "").replace(/[①-⑳]/g, (ch) => ` ${CIRCLED_NUM_MAP[ch] || ch} `).replace(/[Ⅰ-Ⅻ]/g, (ch) => ` ${ROMAN_UNICODE_MAP[ch] || ch} `).replace(
    /[\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A]/g,
    (ch) => String.fromCharCode(ch.charCodeAt(0) - 65248)
  );
}
function cleanMediaTitle(raw) {
  if (!String(raw || "").trim()) return { title: "", year: 0 };
  const normalizedRaw = normalizeTitleSymbols(raw);
  const noUrl = normalizedRaw.replace(/https?:\/\/\S+/g, " ");
  const withoutSynopsis = noUrl.replace(SYNOPSIS_CUT_RE, " ");
  const year = extractBestYear(withoutSynopsis) || extractBestYear(noUrl);
  let bracketTitle = "";
  for (const bm of withoutSynopsis.matchAll(RE_BRACKET_CONTENT)) {
    const cand = String(bm[1] || "").trim();
    if (cand && !RE_BRACKET_NOISE.test(cand)) {
      bracketTitle = cand;
      break;
    }
  }
  let s = withoutSynopsis.replace(/[\u{10000}-\u{10FFFF}\u2600-\u27BF\uFE0F\u200D]/gu, " ").replace(/\([^)]*\)|（[^）]*）|\[.*?\]|【.*?】/g, " ").trim().replace(/^(?:\d+\s*_\s*|\d{5,}\s*[-._]\s*)/, "").replace(/^(?:(?:豆瓣\s*)?(?:TOP|NO\.?)\s*\d+\s*[-._、\s]*|\d{1,3}\s*[.、]\s*)/i, "").replace(/^[A-Za-z]\s*[丨|｜]\s*/, "").replace(/^[A-Za-z]\s+(?=[\u4e00-\u9fff])/, "").replace(/^(?:(?:资源|影片|影视|电影|剧集|动漫|动画|综艺|节目)?(?:名称|片名|标题|资源名|剧名)|电影|剧集|电视剧|动漫|动画|综艺|纪录片|4K电影|4K剧集|夸克|115|光鸭|资源|分享)\s*[:：丨|｜\-]\s*/i, "").replace(/^(?:(?:资源|影片|影视|电影|剧集|动漫|动画|综艺|节目)?(?:名称|片名|标题|资源名|剧名)|电影|剧集|电视剧|动漫|动画|综艺|纪录片|4K电影|4K剧集|夸克|115|光鸭|资源|分享)\s*[:：丨|｜\-]\s*/i, "");
  const bookGuillemet = /^[\u4e00-\u9fff]{2,6}《([^》]{2,40})》/.exec(s);
  if (bookGuillemet?.[1]) {
    s = bookGuillemet[1].trim();
  } else {
    const leadGuillemet = /^《([^》]{2,40})》(?:\s*(?:19|20)\d{2}\b.*)?$/.exec(s);
    if (leadGuillemet?.[1]) s = leadGuillemet[1].trim();
  }
  s = s.replace(/(?:\b(?:4K|2160P|1080P|720P|UHD|FHD|REMUX|BLURAY|BLU-RAY|WEB-DL|WEBRIP|HDTV|HDR10\+?|HDR|DV|DOVI|DOLBY\s*VISION|HEVC|H\.?265|H\.?264|X265|X264|AAC|ATMOS|TRUEHD|DTS-HD|60FPS|120FPS|S\d{1,2}E\d{1,4}|BD\d+P)\b.*$|(?:杜比视界|杜比全景声|高码率|高码|高帧率|内封.*|外挂.*|国粤.*|简繁.*|中英.*|双语.*|特效字幕.*|特效修复.*|中字.*|更新至\s*\d+\s*[集话期].*|更至\s*\d+.*|全\s*\d+\s*[集话季期].*|第\s*\d+\s*[-~至]\s*\d+\s*[集话].*|完结.*|未删减.*|导演剪辑版.*|加长版.*|正序版.*|重映版.*|原盘.*|蓝光.*|剧场版.*|劇場版.*|豆瓣\s*\d+(?:\.\d+)?.*|·\s*(?:链接[:：]?)?(?:夸克|115|光鸭|网盘).*)$)/i, "").replace(RE_SEASON_SUFFIX, "");
  const slashIdx = s.indexOf("/");
  if (slashIdx > 0) {
    const left = s.slice(0, slashIdx).trim();
    if ([...left].length >= 2) s = left;
  }
  s = collapseCjkDots(s);
  s = s.replace(/[._]+/g, " ").replace(RE_TRAILING_YEAR, "").replace(RE_ATTACHED_YEAR, "$1").replace(/\s+/g, " ").replace(/^[ #\-_·.|丨｜/\\:：《》「」『』【】\[\]]+|[ #\-_·.|丨｜/\\:：《》「」『』【】\[\]]+$/g, "").trim();
  if (!s && bracketTitle) {
    s = collapseCjkDots(bracketTitle).replace(/^[ #\-_·.|丨｜/\\:：《》「」『』【】\[\]]+|[ #\-_·.|丨｜/\\:：《》「」『』【】\[\]]+$/g, "").trim();
  }
  if (!s) {
    s = sanitizePathSegment(withoutSynopsis, 100) || sanitizePathSegment(noUrl, 100);
  }
  return { title: s, year };
}
function stripSeasonSuffix(title) {
  return String(title || "").replace(RE_SEASON_SUFFIX, "").trim();
}
var CN_NUM_MAP = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
function extractSeasonFromText(text) {
  const s = String(text || "");
  const cnSe = s.match(/第\s*(\d{1,2})\s*季|Season[\s._-]*(\d{1,2})|\b[Ss](\d{1,2})\b/i);
  if (cnSe) {
    const n = Number(cnSe[1] || cnSe[2] || cnSe[3] || 0);
    if (n > 0 && n < 100) return n;
  }
  const cnWord = s.match(/第\s*([一二两三四五六七八九十])\s*[季期]/);
  if (cnWord && CN_NUM_MAP[cnWord[1]]) {
    return CN_NUM_MAP[cnWord[1]];
  }
  return 0;
}
function extractSeasonEpisodeClassified(filename, relDir = "") {
  const name = String(filename || "");
  const dirSeason = extractSeasonFromText(relDir);
  const se = name.match(/[Ss](\d{1,2})[\s._-]*[Ee](\d{1,4})/);
  if (se) {
    return { season: Number(se[1]), episode: Number(se[2]), kind: "strong" };
  }
  const cnEp = name.match(/第\s*(\d{1,4})\s*[集话話期]/);
  if (cnEp) {
    const season = extractSeasonFromText(name) || dirSeason || 1;
    return { season, episode: Number(cnEp[1]), kind: "strong" };
  }
  const simpleEp = name.match(/(?:^|[\s.\-_\[（(])[Ee][Pp]?(\d{1,4})(?:$|[\s.\-_\]）)])/);
  if (simpleEp) {
    return { season: dirSeason || 1, episode: Number(simpleEp[1]), kind: "strong" };
  }
  const stem = fileStem(name);
  const delim = stem.match(
    /(?:_(\d{1,3})_|\s-\s*(\d{1,3})(?:[\s.\-_\[（(]|$)|\.(\d{2,3})\.(?:4K|2160p|1080p|720p|HD|WEB|BD|UHD|HEVC|H\.?265|H\.?264|国|粤|中))/i
  );
  if (delim) {
    const rawN = Number(delim[1] || delim[2] || delim[3] || 0);
    if (rawN > 0 && rawN <= 999 && rawN !== 360 && rawN !== 480 && rawN !== 720) {
      return { season: dirSeason || 1, episode: rawN, kind: "delimited" };
    }
  }
  const bare = stem.match(/^\s*(\d{1,4})(?:[\s.\-_（(\[]|$)/);
  if (bare && !RE_DATE_STAMP_FILE.test(name)) {
    const rawN = Number(bare[1]);
    if (rawN > 0 && rawN !== 720 && rawN !== 1080 && rawN !== 2160 && (rawN < 1900 || rawN > 2099)) {
      return { season: dirSeason || 1, episode: rawN, kind: "bare" };
    }
  }
  return { season: dirSeason || 1, episode: 0, kind: "none" };
}
function extractMovieIdentityForVideo(video) {
  const origName = String(video?.filename || video?.name || "").trim();
  const relDir = String(video?.relDir || "").trim();
  const stem = fileStem(origName);
  let sourceStem = stem;
  if (([...stem].length < 4 || RE_DISGUISED.test(stem)) && relDir) {
    const dirParts = relDir.replace(/\/+$/, "").split("/").filter(Boolean);
    const dirBase = dirParts[dirParts.length - 1];
    if (dirBase && dirBase !== ".") {
      sourceStem = dirBase;
    }
  }
  const cleaned = cleanMediaTitle(sourceStem);
  const title = cleaned.title.replace(RE_LEAD_INDEX_PREFIX, "").replace(RE_TRAILING_YEAR, "").trim();
  const year = cleaned.year || (relDir ? extractBestYear(relDir) : 0);
  return { title, year };
}
function normalizeMovieSignature(title, year) {
  let t = String(title || "").replace(RE_NON_ALNUM_KEY, "").trim().toLowerCase();
  t = t.replace(RE_PART_SUFFIX_KEY, "").trim();
  if (!t || RE_DISGUISED.test(t)) return "";
  return year > 0 ? `${t}|${year}` : t;
}
function naturalCompare(a, b) {
  return String(a || "").localeCompare(String(b || ""), void 0, { numeric: true, sensitivity: "base" });
}
function extractMovieVariantLabel(filename, relDir = "") {
  const stem = fileStem(String(filename || ""));
  const combined = relDir ? `${relDir} ${stem}` : stem;
  const tokens = [];
  const cdMatch = combined.match(/(?:^|[\s._\-()（）[\]【】])(cd|disc|part|pt)[\s._-]*(\d{1,2})(?:$|[\s._\-()（）[\]【】])/i);
  if (cdMatch) {
    const prefix = cdMatch[1].toUpperCase() === "PT" ? "Part" : cdMatch[1].toUpperCase() === "PART" ? "Part" : cdMatch[1].toUpperCase();
    tokens.push(prefix === "Part" ? `Part ${Number(cdMatch[2])}` : `${prefix}${Number(cdMatch[2])}`);
  } else {
    const cnPart = stem.match(/(?:[\s._\-()（）[\]【】]|^)([上中下]集?)(?:[\s._\-()（）[\]【】]|$)/);
    if (cnPart) {
      tokens.push(cnPart[1]);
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
    ["国粤双语", /国粤|双语/]
  ];
  for (const [label, re] of editionPatterns) {
    if (re.test(combined) && !tokens.includes(label)) {
      tokens.push(label);
      if (tokens.length >= 3) break;
    }
  }
  const qualityPatterns = [
    ["4K", /\b(?:4k|2160p|uhd)\b/i],
    ["1080P", /\b1080p\b/i],
    ["720P", /\b720p\b/i],
    ["REMUX", /\bremux\b/i],
    ["DV", /\b(?:dv|dovi)\b|dolby[\s._-]*vision|杜比视界/i],
    ["HDR", /\bhdr(?:10\+?)?\b/i]
  ];
  for (const [label, re] of qualityPatterns) {
    if (re.test(combined)) {
      if (label === "HDR" && tokens.includes("DV")) continue;
      if (!tokens.includes(label)) tokens.push(label);
      if (tokens.length >= 3) break;
    }
  }
  return sanitizePathSegment(tokens.join(" "), 48);
}
function allocateMovieVariantLabels(videos) {
  if (!Array.isArray(videos) || videos.length <= 1) {
    return Array.isArray(videos) ? videos.map(() => "") : [];
  }
  const rawLabels = videos.map(
    (v) => extractMovieVariantLabel(v?.filename || v?.name || "", v?.relDir || "")
  );
  const counts = /* @__PURE__ */ new Map();
  for (const lbl of rawLabels) {
    if (lbl) counts.set(lbl.toLowerCase(), (counts.get(lbl.toLowerCase()) || 0) + 1);
  }
  const used = /* @__PURE__ */ new Set();
  return videos.map((v, idx) => {
    let candidate = rawLabels[idx];
    if (!candidate || (counts.get(candidate.toLowerCase()) || 0) > 1) {
      const stem = sanitizePathSegment(fileStem(v?.filename || v?.name || ""), 36);
      const dirLeaf = sanitizePathSegment(String(v?.relDir || "").split("/").filter(Boolean).pop() || "", 24);
      if (candidate && dirLeaf && !candidate.toLowerCase().includes(dirLeaf.toLowerCase())) {
        candidate = sanitizePathSegment(`${candidate} ${dirLeaf}`, 48);
      } else if (!candidate && dirLeaf) {
        candidate = dirLeaf;
      } else if (!candidate && stem) {
        candidate = stem;
      }
    }
    if (!candidate || used.has(candidate.toLowerCase())) {
      const base = candidate || `Part ${idx + 1}`;
      let unique = base;
      let seq = idx + 1;
      if (used.has(unique.toLowerCase())) {
        unique = candidate ? `${candidate} (${idx + 1})` : `Part ${seq}`;
        while (used.has(unique.toLowerCase())) {
          seq += 1;
          unique = `Part ${seq}`;
        }
      }
      candidate = sanitizePathSegment(unique, 48) || `Part ${idx + 1}`;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
}
function classifyTransferVideos(hintTitle, rawVideos) {
  const deduped = dedupDuplicateVideoCopies(rawVideos || []).filter(
    (v) => !isSpamAdFile(v?.filename, v?.relDir || "")
  );
  const mainOnly = deduped.filter((v) => !isBonusOrAdFile(v?.filename, v?.relDir || ""));
  const videos = mainOnly.length > 0 ? mainOnly : deduped;
  const cleanedHintObj = cleanMediaTitle(hintTitle);
  const cleanedHint = isSynopsisLike(cleanedHintObj.title) ? "" : cleanedHintObj.title;
  let strongEpisodes = 0;
  let delimitedEpisodes = 0;
  let bareEpisodes = 0;
  let dateStampedFiles = 0;
  let fileYear = 0;
  let fallbackFileTitle = "";
  const distinctYears = /* @__PURE__ */ new Set();
  const distinctMovieKeys = /* @__PURE__ */ new Set();
  const scanned = videos.map((v) => {
    const epInfo = extractSeasonEpisodeClassified(v.filename, v.relDir || "");
    if (epInfo.episode > 0) {
      if (epInfo.kind === "strong") strongEpisodes += 1;
      else if (epInfo.kind === "delimited") delimitedEpisodes += 1;
      else if (epInfo.kind === "bare") bareEpisodes += 1;
    }
    if (RE_DATE_STAMP_FILE.test(v.filename || "")) dateStampedFiles += 1;
    const mv = extractMovieIdentityForVideo(v);
    const isBonus = isBonusOrAdFile(v.filename, v.relDir || "");
    if (mv.year > 0) {
      distinctYears.add(mv.year);
      if (fileYear === 0) fileYear = mv.year;
    }
    if (!isBonus) {
      const sig = normalizeMovieSignature(mv.title, mv.year);
      if (sig) distinctMovieKeys.add(sig);
    }
    if (mv.title && !isSynopsisLike(mv.title) && !fallbackFileTitle && mv.title.toLowerCase() !== cleanedHint.toLowerCase()) {
      fallbackFileTitle = mv.title;
    }
    return { video: v, epInfo, mv, isBonus };
  });
  if (strongEpisodes >= 2 && videos.length > strongEpisodes) {
    const tvDirs = /* @__PURE__ */ new Set();
    for (const si of scanned) {
      if (si.epInfo.episode > 0) tvDirs.add(String(si.video.relDir || "").trim());
    }
    const tvVideos = [];
    const movieVideos = [];
    for (const si of scanned) {
      const relDir = String(si.video.relDir || "").trim();
      if (si.epInfo.episode > 0) {
        tvVideos.push(si.video);
      } else if (!si.isBonus && !tvDirs.has(relDir) && si.mv.year > 0) {
        movieVideos.push(si.video);
      } else {
        tvVideos.push(si.video);
      }
    }
    if (tvVideos.length >= 2 && movieVideos.length >= 1) {
      let tvHint = cleanedHint;
      for (const tv of tvVideos) {
        const rd = String(tv.relDir || "").trim().replace(/\/+$/, "");
        if (rd) {
          const leaf = rd.split("/").pop();
          const c = cleanMediaTitle(leaf);
          if (c.title) {
            tvHint = c.year > 0 ? `${c.title} (${c.year})` : c.title;
            break;
          }
        }
      }
      return {
        mode: "mixed",
        cleanedHint,
        hintYear: cleanedHintObj.year,
        movieVideos,
        tvVideos,
        tvHint
      };
    }
  }
  let isMovieCollection = false;
  if (strongEpisodes === 0 && delimitedEpisodes < 2 && dateStampedFiles < 2 && videos.length >= 2) {
    if (distinctYears.size >= 2) {
      isMovieCollection = true;
    } else if (bareEpisodes === 0 && distinctMovieKeys.size >= 2 && !isSeriesCue(hintTitle)) {
      isMovieCollection = true;
    }
  }
  if (isMovieCollection) {
    const nonBonus2 = scanned.filter((s) => !s.isBonus).map((s) => s.video);
    return {
      mode: "movie_collection",
      cleanedHint,
      hintYear: cleanedHintObj.year,
      videos: nonBonus2.length > 0 ? nonBonus2 : videos
    };
  }
  const isTV = strongEpisodes > 0 || delimitedEpisodes >= 2 || dateStampedFiles >= 2 || bareEpisodes >= 2 || bareEpisodes > 0 && isSeriesCue(hintTitle) || videos.length > 1 && isSeriesCue(hintTitle);
  let preferredYear = cleanedHintObj.year || fileYear;
  if (!isTV && fileYear > 0 && distinctYears.size === 1) {
    preferredYear = fileYear;
  }
  const nonBonus = scanned.filter((s) => !s.isBonus).map((s) => s.video);
  const effectiveVideos = nonBonus.length > 0 ? nonBonus : videos;
  return {
    mode: isTV ? "tv" : "movie",
    cleanedHint: cleanedHint || fallbackFileTitle,
    fallbackFileTitle,
    preferredYear,
    videos: effectiveVideos
  };
}
function pad2(n) {
  const v = Math.max(0, Math.floor(Number(n) || 0));
  return v < 10 ? `0${v}` : String(v);
}
function buildStrmTarget({
  baseDir,
  provider = "",
  mediaType,
  title,
  year,
  season,
  episode,
  originalFilename,
  variantLabel = ""
}) {
  const safeBase = sanitizeRelDir(baseDir) || "云盘影视";
  const providerSegment = provider && isSupportedProvider(provider) ? sanitizePathSegment(providerLabel(provider), 48) : "";
  const effectiveBase = providerSegment ? `${safeBase}/${providerSegment}` : safeBase;
  const safeTitle = sanitizePathSegment(title) || sanitizePathSegment(fileStem(originalFilename)) || "未命名影视";
  const yearSuffix = year > 0 ? ` (${year})` : "";
  const folderName = `${safeTitle}${yearSuffix}`;
  const safeVariant = sanitizePathSegment(variantLabel, 48);
  const variantFileSuffix = safeVariant ? ` - ${safeVariant}` : "";
  const variantStreamDot = safeVariant ? `.${safeVariant.replace(/\s+/g, ".")}` : "";
  const ext = fileExt(originalFilename) || ".mp4";
  if (mediaType === "tv") {
    const sNum = Math.max(1, Number(season) || 1);
    const eNum = Math.max(1, Number(episode) || 1);
    const dir2 = `${effectiveBase}/${folderName}/Season ${pad2(sNum)}`;
    const strmFilename2 = `${safeTitle} S${pad2(sNum)}E${pad2(eNum)}${variantFileSuffix}.strm`;
    const streamSuffix2 = `${safeTitle}.S${pad2(sNum)}E${pad2(eNum)}${variantStreamDot}${ext}`;
    return {
      dir: dir2,
      path: `${dir2}/${strmFilename2}`,
      streamSuffix: streamSuffix2
    };
  }
  const dir = `${effectiveBase}/${folderName}`;
  const strmFilename = `${safeTitle}${yearSuffix}${variantFileSuffix}.strm`;
  const streamSuffix = `${safeTitle}${yearSuffix}${variantStreamDot}${ext}`;
  return {
    dir,
    path: `${dir}/${strmFilename}`,
    streamSuffix
  };
}
function resolveAccountIdentity(provider, rawAccount) {
  if (!rawAccount || typeof rawAccount !== "object") return "";
  const loggedIn = Boolean(rawAccount.cookie || rawAccount.accessToken || rawAccount.refreshToken);
  if (!loggedIn) return "";
  const uid = String(rawAccount.userId || rawAccount.uid || "").trim();
  if (uid) return `${provider}:${uid}`;
  const nick = String(rawAccount.nickname || "").trim();
  if (nick) return `${provider}:nick:${nick}`;
  return "";
}
function formatByteSize(bytes) {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return "0B";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  let v = n;
  let idx = 0;
  while (v >= 1024 && idx < units.length - 1) {
    v /= 1024;
    idx += 1;
  }
  if (idx === 0) return `${Math.round(v)}B`;
  const decimals = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  return `${v.toFixed(decimals)}${units[idx]}`;
}
function formatCapacitySummary(usedBytes, totalBytes) {
  const total = Number(totalBytes || 0);
  if (!Number.isFinite(total) || total <= 0) return "";
  const used = Math.max(0, Number(usedBytes || 0));
  return `${formatByteSize(used)} / ${formatByteSize(total)}`;
}
var RE_CAPACITY_PAIR = /\d+(?:\.\d+)?\s*[KMGTPE]?B\s*\/\s*\d+(?:\.\d+)?\s*[KMGTPE]?B/i;
function toAccountStatus(provider, rawAccount) {
  const loggedIn = Boolean(rawAccount && (rawAccount.cookie || rawAccount.accessToken || rawAccount.refreshToken));
  const rawTs = loggedIn ? Number(rawAccount.updatedAt || 0) : 0;
  const updatedAt = rawTs > 0 && rawTs < 1e11 ? rawTs * 1e3 : rawTs;
  const totalBytes = loggedIn ? Math.max(0, Number(rawAccount.totalBytes || 0)) : 0;
  const usedBytes = loggedIn ? Math.max(0, Number(rawAccount.usedBytes || 0)) : 0;
  const freeBytes = totalBytes > 0 ? Math.max(0, totalBytes - usedBytes) : 0;
  const usagePercent = totalBytes > 0 ? Math.min(100, Math.round(usedBytes / totalBytes * 100)) : 0;
  const lowSpace = totalBytes > 0 && (freeBytes < 10 * 1024 ** 3 || usagePercent >= 92);
  let detail = loggedIn ? String(rawAccount.detail || "").trim() : "";
  if (loggedIn && totalBytes > 0) {
    const capSummary = formatCapacitySummary(usedBytes, totalBytes);
    if (capSummary) {
      detail = RE_CAPACITY_PAIR.test(detail) ? detail.replace(RE_CAPACITY_PAIR, capSummary) : [detail, capSummary].filter(Boolean).join(" · ");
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
    updatedAt
  };
}
function mergeCookieString(existing, setCookies) {
  const map = /* @__PURE__ */ new Map();
  for (const part of String(existing || "").split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      map.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
    }
  }
  for (const raw of setCookies || []) {
    const first = String(raw || "").split(";")[0].trim();
    const eq = first.indexOf("=");
    if (eq > 0) {
      const k = first.slice(0, eq).trim();
      const v = first.slice(eq + 1).trim();
      if (k && v && v !== "deleted") {
        map.set(k, v);
      }
    }
  }
  return [...map.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

// src/qrcode.mjs
var QR_VERSION_M = [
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
  [24, [[5, 41], [5, 42]]]
];
var QR_ALIGNMENT = [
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
  [6, 26, 48, 70]
];
function encodeUtf8Bytes(str) {
  const s = String(str || "");
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(s);
  }
  const out = [];
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp <= 127) {
      out.push(cp);
    } else if (cp <= 2047) {
      out.push(192 | cp >> 6, 128 | cp & 63);
    } else if (cp <= 65535) {
      out.push(224 | cp >> 12, 128 | cp >> 6 & 63, 128 | cp & 63);
    } else {
      out.push(
        240 | cp >> 18,
        128 | cp >> 12 & 63,
        128 | cp >> 6 & 63,
        128 | cp & 63
      );
    }
  }
  return new Uint8Array(out);
}
function qrGfMul(a, b) {
  let x = a;
  let y = b;
  let res = 0;
  while (y > 0) {
    if (y & 1) res ^= x;
    x <<= 1;
    if (x & 256) x ^= 285;
    y >>= 1;
  }
  return res;
}
function qrRsGenerator(degree) {
  let poly = [1];
  let root = 1;
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= qrGfMul(poly[j], root);
    }
    poly = next;
    root = qrGfMul(root, 2);
  }
  return poly;
}
function qrRsRemainder(data, ecCount) {
  const gen = qrRsGenerator(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    for (let j = 0; j < ecCount; j++) {
      rem[j] ^= qrGfMul(gen[j + 1], factor);
    }
  }
  return rem;
}
function qrFormatBitsM(mask) {
  const data = 0 << 3 | mask & 7;
  let rem = data << 10;
  for (let i = 4; i >= 0; i--) {
    if (rem >> i + 10 & 1) {
      rem ^= 1335 << i;
    }
  }
  return (data << 10 | rem) ^ 21522;
}
function qrVersionBits(version) {
  let rem = version << 12;
  for (let i = 5; i >= 0; i--) {
    if (rem >> i + 12 & 1) {
      rem ^= 7973 << i;
    }
  }
  return version << 12 | rem;
}
function qrSelectVersion(byteLen) {
  for (let v = 1; v < QR_VERSION_M.length; v++) {
    const [, groups] = QR_VERSION_M[v];
    const totalData = groups.reduce((acc, [count, cw]) => acc + count * cw, 0);
    const headerBits = 4 + (v < 10 ? 8 : 16);
    const maxBytes = Math.floor((totalData * 8 - headerBits) / 8);
    if (byteLen <= maxBytes) return { version: v, totalData };
  }
  throw new Error(`QR content too long (${byteLen} bytes, max 412)`);
}
function qrBuildCodewords(bytes, version, totalData) {
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push(val >> i & 1);
    }
  };
  pushBits(4, 4);
  pushBits(bytes.length, version < 10 ? 8 : 16);
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8);
  }
  const maxBits = totalData * 8;
  const term = Math.min(4, maxBits - bits.length);
  pushBits(0, term);
  while (bits.length % 8 !== 0) bits.push(0);
  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = b << 1 | bits[i + j];
    dataBytes.push(b);
  }
  let padToggle = 0;
  while (dataBytes.length < totalData) {
    dataBytes.push(padToggle === 0 ? 236 : 17);
    padToggle ^= 1;
  }
  const [ecPerBlock, groups] = QR_VERSION_M[version];
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const [count, cw] of groups) {
    for (let i = 0; i < count; i++) {
      const slice = dataBytes.slice(offset, offset + cw);
      offset += cw;
      dataBlocks.push(slice);
      ecBlocks.push(qrRsRemainder(slice, ecPerBlock));
    }
  }
  const interleaved = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) interleaved.push(block[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const block of ecBlocks) {
      interleaved.push(block[i]);
    }
  }
  return interleaved;
}
function qrMaskBit(mask, r, c) {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return r * c % 2 + r * c % 3 === 0;
    case 6:
      return (r * c % 2 + r * c % 3) % 2 === 0;
    case 7:
      return ((r + c) % 2 + r * c % 3) % 2 === 0;
    default:
      return false;
  }
}
function qrFinderLikeLinePenalty(getBit, size) {
  let penalty = 0;
  for (let i = 0; i <= size - 11; i++) {
    if (getBit(i) && !getBit(i + 1) && getBit(i + 2) && getBit(i + 3) && getBit(i + 4) && !getBit(i + 5) && getBit(i + 6) && !getBit(i + 7) && !getBit(i + 8) && !getBit(i + 9) && !getBit(i + 10)) {
      penalty += 40;
    }
    if (!getBit(i) && !getBit(i + 1) && !getBit(i + 2) && !getBit(i + 3) && getBit(i + 4) && !getBit(i + 5) && getBit(i + 6) && getBit(i + 7) && getBit(i + 8) && !getBit(i + 9) && getBit(i + 10)) {
      penalty += 40;
    }
  }
  return penalty;
}
function qrPenaltyScore(modules, size) {
  let score = 0;
  for (let r = 0; r < size; r++) {
    let runVal = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runVal) {
        runLen += 1;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runVal = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runVal = modules[0][c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r][c] === runVal) {
        runLen += 1;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runVal = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = modules[r][c];
      if (v === modules[r][c + 1] && v === modules[r + 1][c] && v === modules[r + 1][c + 1]) {
        score += 3;
      }
    }
  }
  for (let r = 0; r < size; r++) {
    score += qrFinderLikeLinePenalty((c) => modules[r][c], size);
  }
  for (let c = 0; c < size; c++) {
    score += qrFinderLikeLinePenalty((r) => modules[r][c], size);
  }
  let dark = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) dark += 1;
    }
  }
  const pct = dark * 100 / (size * size);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}
function qrPlaceFormat(modules, size, mask) {
  const bits = qrFormatBitsM(mask);
  for (let i = 0; i < 15; i++) {
    const bit = (bits >> i & 1) === 1;
    if (i < 6) modules[i][8] = bit;
    else if (i < 8) modules[i + 1][8] = bit;
    else modules[size - 15 + i][8] = bit;
    if (i < 8) modules[8][size - 1 - i] = bit;
    else if (i < 9) modules[8][15 - i] = bit;
    else modules[8][14 - i] = bit;
  }
}
function encodeQrMatrix(text) {
  const bytes = encodeUtf8Bytes(text);
  const { version, totalData } = qrSelectVersion(bytes.length);
  const size = version * 4 + 17;
  const codewords = qrBuildCodewords(bytes, version, totalData);
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const isFunc = Array.from({ length: size }, () => new Array(size).fill(false));
  const setFunc = (r, c, val) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = Boolean(val);
    isFunc[r][c] = true;
  };
  const placeFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        setFunc(r, c, inBox && (inBorder || inCore));
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);
  const alignPos = QR_ALIGNMENT[version];
  for (const ar of alignPos) {
    for (const ac of alignPos) {
      const overlapsFinder = ar <= 8 && ac <= 8 || ar <= 8 && ac >= size - 8 || ar >= size - 8 && ac <= 8;
      if (overlapsFinder) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(ar + dr, ac + dc, dist !== 1);
        }
      }
    }
  }
  for (let i = 8; i < size - 8; i++) {
    if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
  }
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = size - 8; i < size; i++) {
    setFunc(8, i, false);
    setFunc(i, 8, false);
  }
  setFunc(4 * version + 9, 8, true);
  if (version >= 7) {
    const vbits = qrVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = (vbits >> i & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + i % 3;
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunc[r][c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          dark = (codewords[bitIdx >> 3] >> 7 - (bitIdx & 7) & 1) === 1;
        }
        modules[r][c] = dark;
        bitIdx += 1;
      }
    }
    upward = !upward;
  }
  let bestMask = 0;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = modules.map(
      (row, r) => row.map((val, c) => isFunc[r][c] ? val : val !== qrMaskBit(mask, r, c))
    );
    qrPlaceFormat(candidate, size, mask);
    const score = qrPenaltyScore(candidate, size);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
    }
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!isFunc[r][c] && qrMaskBit(bestMask, r, c)) {
        modules[r][c] = !modules[r][c];
      }
    }
  }
  qrPlaceFormat(modules, size, bestMask);
  return { version, size, modules };
}
function qrCodeToSvgDataUri(text, pixelSize = 240) {
  const { size, modules } = encodeQrMatrix(text);
  const quiet = 4;
  const total = size + quiet * 2;
  const paths = [];
  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (!modules[r][c]) {
        c += 1;
        continue;
      }
      let run = 1;
      while (c + run < size && modules[r][c + run]) run += 1;
      paths.push(`M${c + quiet} ${r + quiet}h${run}v1h-${run}z`);
      c += run;
    }
  }
  const px = Math.max(64, Number(pixelSize) || 240);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#fff"/><path d="${paths.join("")}" fill="#000"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// src/providers/guangya.mjs
var GUANGYA_CLIENT_ID = "aMe-8VSlkrbQXpUR";
var ACCOUNT_BASE = "https://account.guangyapan.com";
var API_BASE = "https://api.guangyapan.com";
var GUANGYA_UA = "Mozilla/5.0";
function gyHeaders(accessToken = "", clientId = GUANGYA_CLIENT_ID) {
  const h = {
    "User-Agent": GUANGYA_UA,
    Accept: "application/json",
    "X-Client-Id": clientId || GUANGYA_CLIENT_ID
  };
  if (accessToken) h.Authorization = `Bearer ${accessToken}`;
  return h;
}
async function guangyaFetch(url, options = {}, retries = 1) {
  const opts = { timeoutMs: 8e3, ...options };
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await host.fetch(url, opts);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}
function gyStr(v) {
  if (v === null || v === void 0) return "";
  return String(v).trim();
}
function gyInt(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
async function startGuangyaQRLogin() {
  const resp = await guangyaFetch(`${ACCOUNT_BASE}/v1/auth/device/code`, {
    method: "POST",
    headers: { ...gyHeaders(), "Content-Type": "application/json" },
    body: { client_id: GUANGYA_CLIENT_ID, scope: "user" }
  });
  const body = await resp.json();
  if (body?.error || !body?.device_code) {
    throw new Error(body?.error_description || body?.error || "获取光鸭二维码失败");
  }
  const qrContent = gyStr(body.verification_uri_complete) || gyStr(body.verification_url) || gyStr(body.verification_uri);
  if (!qrContent) {
    throw new Error("获取光鸭二维码链接失败");
  }
  const ttlSec = gyInt(body.expires_in) > 30 ? gyInt(body.expires_in) : 300;
  return {
    provider: "guangya",
    token: body.device_code,
    userCode: gyStr(body.user_code),
    clientId: GUANGYA_CLIENT_ID,
    expiresAt: Date.now() + ttlSec * 1e3,
    qrContent,
    qrImageDataUri: qrCodeToSvgDataUri(qrContent, 240),
    message: "请使用光鸭云盘 App 或微信扫码登录"
  };
}
async function refreshGuangyaTokens(refreshToken, clientId = GUANGYA_CLIENT_ID) {
  const rt = gyStr(refreshToken);
  if (!rt) throw new Error("光鸭 refresh_token 为空");
  const cid = clientId || GUANGYA_CLIENT_ID;
  const resp = await guangyaFetch(`${ACCOUNT_BASE}/v1/auth/token`, {
    method: "POST",
    headers: { ...gyHeaders("", cid), "Content-Type": "application/json" },
    body: {
      grant_type: "refresh_token",
      refresh_token: rt,
      client_id: cid
    }
  });
  const body = await resp.json();
  if (body?.error || !body?.access_token) {
    throw new Error(`光鸭 Token 刷新失败: ${body?.error_description || body?.error || "未知错误"}`);
  }
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token || rt
  };
}
async function fetchGuangyaProfile(accessToken, refreshToken = "", clientId = GUANGYA_CLIENT_ID) {
  let token = gyStr(accessToken);
  let rToken = gyStr(refreshToken);
  const cid = clientId || GUANGYA_CLIENT_ID;
  const doMe = async (tok) => guangyaFetch(`${ACCOUNT_BASE}/v1/user/me`, {
    headers: gyHeaders(tok, cid)
  });
  let resp = await doMe(token);
  if (resp.status === 401 && rToken) {
    const refreshed = await refreshGuangyaTokens(rToken, cid);
    token = refreshed.accessToken;
    rToken = refreshed.refreshToken;
    resp = await doMe(token);
  }
  if (!resp.ok) {
    throw new Error(`光鸭登录凭证校验失败 (HTTP ${resp.status})`);
  }
  const me = await resp.json();
  if (me?.error) {
    throw new Error(`光鸭用户信息获取失败: ${me.error}`);
  }
  const nickname = gyStr(me?.nickname) || gyStr(me?.name) || gyStr(me?.phone_number) || "光鸭用户";
  const userId = gyStr(me?.id) || gyStr(me?.sub);
  return {
    accessToken: token,
    refreshToken: rToken,
    clientId: cid,
    userId,
    nickname,
    detail: "已授权",
    updatedAt: Date.now()
  };
}
async function pollGuangyaQRLogin(session) {
  if (session?.expiresAt && Date.now() > Number(session.expiresAt)) {
    return { status: "expired", message: "二维码已过期，请点击刷新" };
  }
  const clientId = session.clientId || GUANGYA_CLIENT_ID;
  let resp;
  try {
    resp = await guangyaFetch(`${ACCOUNT_BASE}/v1/auth/token`, {
      method: "POST",
      headers: { ...gyHeaders("", clientId), "Content-Type": "application/json" },
      body: {
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        device_code: session.token,
        client_id: clientId
      }
    });
  } catch {
    return { status: "pending", message: "请使用光鸭云盘 App 或微信扫码登录" };
  }
  let body;
  try {
    body = await resp.json();
  } catch {
    return { status: "pending", message: "请使用光鸭云盘 App 或微信扫码登录" };
  }
  if (body?.error === "authorization_pending" || body?.error === "slow_down") {
    return { status: "pending", message: "请使用光鸭云盘 App 或微信扫码登录" };
  }
  if (body?.error === "expired_token" || body?.error === "access_denied") {
    return { status: "expired", message: body?.error_description || "授权已取消或过期" };
  }
  if (body?.error) {
    return { status: "error", message: body?.error_description || body.error };
  }
  if (!body?.access_token && !body?.refresh_token) {
    return { status: "pending", message: "请使用光鸭云盘 App 或微信扫码登录" };
  }
  try {
    const account = await fetchGuangyaProfile(body.access_token || "", body.refresh_token || "", clientId);
    return {
      status: "confirmed",
      message: "光鸭云盘登录成功",
      account
    };
  } catch (err) {
    return {
      status: "error",
      message: String(err?.message || err || "光鸭登录校验失败")
    };
  }
}
async function verifyGuangyaToken(credential, refreshToken = "") {
  let accessToken = gyStr(credential).replace(/^Bearer\s+/i, "");
  let rToken = gyStr(refreshToken);
  if (!accessToken && !rToken) {
    throw new Error("光鸭 Token 或 RefreshToken 不能为空");
  }
  if (accessToken && accessToken.length < 100 && !rToken) {
    rToken = accessToken;
    accessToken = "";
  }
  if (!accessToken && rToken) {
    const refreshed = await refreshGuangyaTokens(rToken, GUANGYA_CLIENT_ID);
    accessToken = refreshed.accessToken;
    rToken = refreshed.refreshToken;
  }
  return fetchGuangyaProfile(accessToken, rToken, GUANGYA_CLIENT_ID);
}
async function guangyaAuthPost(account, apiPath, payload) {
  const clientId = account.clientId || GUANGYA_CLIENT_ID;
  let token = gyStr(account.accessToken);
  let rToken = gyStr(account.refreshToken);
  let updated = false;
  if (!token && rToken) {
    const refreshed = await refreshGuangyaTokens(rToken, clientId);
    token = refreshed.accessToken;
    rToken = refreshed.refreshToken;
    account.accessToken = token;
    account.refreshToken = rToken;
    account.updatedAt = Date.now();
    updated = true;
  }
  if (!token) {
    throw new Error("尚未登录光鸭云盘，请先扫码登录");
  }
  const call = async (tok) => host.fetch(`${API_BASE}${apiPath}`, {
    method: "POST",
    headers: { ...gyHeaders(tok), "Content-Type": "application/json" },
    body: payload
  });
  let resp = await call(token);
  if (resp.status === 401 && rToken) {
    const refreshed = await refreshGuangyaTokens(rToken, clientId);
    token = refreshed.accessToken;
    rToken = refreshed.refreshToken;
    account.accessToken = token;
    account.refreshToken = rToken;
    account.updatedAt = Date.now();
    updated = true;
    resp = await call(token);
  }
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`光鸭接口错误 (HTTP ${resp.status}): ${errText.trim()}`);
  }
  const data = await resp.json();
  return { data, updated };
}
async function listGuangyaDir(account, parentId = "") {
  const out = [];
  for (let page = 0; page < 10; page++) {
    const { data } = await guangyaAuthPost(account, "/userres/v1/file/get_file_list", {
      parentId,
      page,
      pageSize: 200
    });
    const rawList = data?.data?.list?.length ? data.data.list : data?.data?.files || [];
    if (!Array.isArray(rawList) || rawList.length === 0) break;
    for (const it of rawList) {
      const id = gyStr(it.fileId) || gyStr(it.id) || gyStr(it.fid);
      const name = gyStr(it.fileName) || gyStr(it.name);
      const size = gyInt(it.fileSize) || gyInt(it.size);
      const resType = gyInt(it.resType);
      let isDir = false;
      if (typeof it.isDir === "boolean") {
        isDir = it.isDir;
      } else if (resType === 2) {
        isDir = true;
      } else if (resType === 0 && gyInt(it.fileType) === 0 && size === 0) {
        isDir = true;
      } else if (it.type === "dir" || it.type === "folder") {
        isDir = true;
      }
      if (id) {
        out.push({ fileId: id, fileName: name, size, isDir });
      }
    }
    if (rawList.length < 200) break;
  }
  return out;
}
async function listGuangyaFolders(account, parentId = "", preferredName = "") {
  const pid = gyStr(parentId);
  const entries = await listGuangyaDir(account, pid);
  const folders = entries.filter((e) => e.isDir && e.fileId && e.fileId !== pid && e.fileName).map((e) => ({ id: e.fileId, name: e.fileName }));
  folders.sort(
    (a, b) => Number(b.name === preferredName) - Number(a.name === preferredName) || naturalCompare(a.name, b.name)
  );
  return folders;
}
async function ensureGuangyaDir(account, parentId, dirName) {
  const cleanName = sanitizePathSegment(dirName, 80) || "懒猫影视转存";
  try {
    const entries2 = await listGuangyaDir(account, parentId);
    const hit2 = entries2.find((e) => e.isDir && e.fileName === cleanName);
    if (hit2) return hit2.fileId;
  } catch {
  }
  try {
    const { data } = await guangyaAuthPost(account, "/userres/v1/file/create_dir", {
      dirName: cleanName,
      parentId,
      failIfNameExist: true
    });
    const createdId = gyStr(data?.data?.fileId) || gyStr(data?.data?.id);
    if (createdId) return createdId;
  } catch {
  }
  const entries = await listGuangyaDir(account, parentId);
  const hit = entries.find((e) => e.isDir && e.fileName === cleanName);
  return hit ? hit.fileId : parentId;
}
async function listGuangyaFilesRecursive(account, parentId, relDir = "", depth = 0, maxDepth = 6) {
  if (depth > maxDepth) return [];
  const entries = await listGuangyaDir(account, parentId);
  const out = [];
  for (const e of entries) {
    if (e.isDir) {
      const subRel = relDir ? `${relDir}/${e.fileName}` : e.fileName;
      const sub = await listGuangyaFilesRecursive(account, e.fileId, subRel, depth + 1, maxDepth);
      out.push(...sub);
    } else {
      out.push({
        fid: e.fileId,
        filename: e.fileName,
        size: e.size,
        relDir
      });
    }
    if (out.length >= 2e3) break;
  }
  return out;
}
async function listGuangyaVideosRecursive(account, targetDirId, maxDepth = 6) {
  let allFiles = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    allFiles = await listGuangyaFilesRecursive(account, targetDirId, "", 0, maxDepth);
    if (allFiles.length > 0) break;
    if (attempt < 2) host.sleep(1e3);
  }
  const videos = filterVideoFiles(allFiles);
  if (videos.length === 0) {
    if (hasISOFiles(allFiles)) {
      throw new Error("该光鸭分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源");
    }
    if (hasArchiveFiles(allFiles)) {
      throw new Error("该光鸭分享为压缩包（.zip/.rar），无法直接播放，请切换其他非压缩包片源");
    }
  }
  return videos;
}
async function transferGuangyaShare(account, { shareId, password = "", rootDirName, title = "" }) {
  const desiredRootName = sanitizePathSegment(rootDirName || "懒猫影视转存", 80) || "懒猫影视转存";
  const pwd = gyStr(password);
  const tokenPayload = pwd ? { shareId, password: pwd, pwd } : { shareId };
  const { data: tokResp } = await guangyaAuthPost(account, "/userres/v1/get_share_access_token", tokenPayload);
  const shareToken = gyStr(tokResp?.data?.accessToken);
  if (!shareToken) {
    throw new Error(`光鸭分享已失效或无法访问: ${tokResp?.msg || "未知错误"}`);
  }
  const shareTitle = gyStr(tokResp?.data?.shareName) || gyStr(tokResp?.data?.title) || title || shareId;
  const rawList = [];
  for (let page = 0; page < 10; page++) {
    const { data: listResp } = await guangyaAuthPost(account, "/userres/v1/get_share_page_files_list", {
      accessToken: shareToken,
      parent_id: "",
      page,
      pageSize: 100
    });
    const pageItems = listResp?.data?.list?.length ? listResp.data.list : listResp?.data?.files || [];
    if (!Array.isArray(pageItems) || pageItems.length === 0) break;
    rawList.push(...pageItems);
    if (pageItems.length < 100) break;
  }
  const fileIds = rawList.map((it) => gyStr(it.fileId) || gyStr(it.id) || gyStr(it.fid)).filter(Boolean);
  if (fileIds.length === 0) {
    throw new Error("该分享已失效，文件已被分享者删除");
  }
  let rootId = account.transferRootName === desiredRootName ? gyStr(account.transferRootId) : "";
  if (rootId) {
    try {
      await listGuangyaDir(account, rootId);
    } catch {
      rootId = "";
    }
  }
  if (!rootId) {
    rootId = await ensureGuangyaDir(account, "", desiredRootName);
  }
  const shortId = String(shareId || "").slice(0, 6);
  const cleanBase = cleanMediaTitle(title || shareTitle).title || title || shareTitle || shareId;
  const subName = `${sanitizePathSegment(cleanBase, 60) || shortId}_${shortId}`;
  const targetDirId = await ensureGuangyaDir(account, rootId, subName);
  const isGyShareItemDir = (it) => {
    if (typeof it?.isDir === "boolean") return it.isDir;
    const rt = gyInt(it?.resType);
    const sz = gyInt(it?.fileSize) || gyInt(it?.size);
    return rt === 2 || rt === 0 && gyInt(it?.fileType) === 0 && sz === 0 || it?.type === "dir" || it?.type === "folder";
  };
  const hasShareSubdirs = rawList.some(isGyShareItemDir);
  const expectedRootVideos = rawList.filter(
    (it) => !isGyShareItemDir(it) && isVideoFilename(gyStr(it?.fileName) || gyStr(it?.name))
  ).length;
  let existingVideos = [];
  try {
    const existingFiles = await listGuangyaFilesRecursive(account, targetDirId);
    existingVideos = filterVideoFiles(existingFiles);
    if (existingVideos.length > 0) {
      let reusable = existingFiles.length >= fileIds.length || !hasShareSubdirs && existingVideos.length >= Math.max(1, expectedRootVideos);
      if (!reusable && hasShareSubdirs) {
        const topEntries = await listGuangyaDir(account, targetDirId);
        const topNames = new Set(topEntries.map((e) => e.fileName));
        reusable = rawList.filter((it) => isGyShareItemDir(it) || isVideoFilename(gyStr(it?.fileName) || gyStr(it?.name))).every((it) => topNames.has(gyStr(it?.fileName) || gyStr(it?.name)));
      }
      if (reusable) {
        return {
          rootId,
          rootDirName: desiredRootName,
          targetDirId,
          shareTitle,
          existingVideos
        };
      }
    }
  } catch {
  }
  const { data: restoreResp } = await guangyaAuthPost(account, "/userres/v1/restore_share", {
    accessToken: shareToken,
    fileIds,
    parentId: targetDirId
  });
  if (restoreResp?.error || restoreResp?.msg && restoreResp.msg !== "success") {
    if (existingVideos.length > 0) {
      return {
        rootId,
        rootDirName: desiredRootName,
        targetDirId,
        shareTitle,
        existingVideos
      };
    }
    throw new Error(`光鸭转存失败: ${restoreResp.error || restoreResp.msg}`);
  }
  host.sleep(600);
  return {
    rootId,
    rootDirName: desiredRootName,
    targetDirId,
    shareTitle
  };
}
async function getGuangyaDownloadUrl(account, fileId) {
  const { data, updated } = await guangyaAuthPost(account, "/userres/v1/get_res_download_url", {
    fileId
  });
  const dlUrl = gyStr(data?.data?.signedURL);
  if (!dlUrl) {
    throw new Error(`光鸭未返回有效下载地址: ${data?.msg || "未知错误"}`);
  }
  return {
    url: dlUrl,
    headers: { "User-Agent": GUANGYA_UA },
    updatedAccount: updated ? account : null
  };
}

// src/providers/pan115.mjs
var PAN115_UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 115Browser/27.0.5";
var PAN115_QRCODE_BASE = "https://qrcodeapi.115.com";
var PAN115_WEBAPI_BASE = "https://webapi.115.com";
var PAN115_PROAPI_BASE = "https://proapi.115.com";
var PAN115_MY_BASE = "https://my.115.com";
var P115_G_KTS = new Uint8Array([
  240,
  229,
  105,
  174,
  191,
  220,
  191,
  138,
  26,
  69,
  232,
  190,
  125,
  166,
  115,
  184,
  222,
  143,
  231,
  196,
  69,
  218,
  134,
  196,
  155,
  100,
  139,
  20,
  106,
  180,
  241,
  170,
  56,
  1,
  53,
  158,
  38,
  105,
  44,
  134,
  0,
  107,
  79,
  165,
  54,
  52,
  98,
  166,
  42,
  150,
  104,
  24,
  242,
  74,
  253,
  189,
  107,
  151,
  143,
  77,
  143,
  137,
  19,
  183,
  108,
  142,
  147,
  237,
  14,
  13,
  72,
  62,
  215,
  47,
  136,
  216,
  254,
  254,
  126,
  134,
  80,
  149,
  79,
  209,
  235,
  131,
  38,
  52,
  219,
  102,
  123,
  156,
  126,
  157,
  122,
  129,
  50,
  234,
  182,
  51,
  222,
  58,
  169,
  89,
  52,
  102,
  59,
  170,
  186,
  129,
  96,
  72,
  185,
  213,
  129,
  156,
  248,
  108,
  132,
  119,
  255,
  84,
  120,
  38,
  95,
  190,
  232,
  30,
  54,
  159,
  52,
  128,
  92,
  69,
  44,
  155,
  118,
  213,
  27,
  143,
  204,
  195,
  184,
  245
]);
var P115_G_KEY_L = new Uint8Array([120, 6, 173, 76, 51, 134, 93, 24, 76, 1, 63, 70]);
var P115_RSA_RAND_KEY = new Uint8Array(16);
var P115_RSA_KEY = new Uint8Array([141, 165, 165, 141]);
var P115_RSA_MODULUS_HEX = "8686980c0f5a24c4b9d43020cd2c22703ff3f450756529058b1cf88f09b8602136477198a6e2683149659bd122c33592fdb5ad47944ad1ea4d36c6b172aad6338c3bb6ac6227502d010993ac967d1aef00f0c8e038de2e4d3bc2ec368af2e9f10a6f1eda4f7262f136420c07c331b871bf139f74f3010e3c4fe57df3afb71683";
var P115_RSA_EXP_HEX = "10001";
var P115_RSA_BLOCK_SIZE = 128;
var P115_RSA_CHUNK_SIZE = P115_RSA_BLOCK_SIZE - 11;
function pan115Headers(cookie = "", extra = {}) {
  const headers = {
    "User-Agent": PAN115_UA,
    Accept: "application/json, text/plain, */*",
    ...extra
  };
  if (cookie) headers.Cookie = cookie;
  return headers;
}
function p115JsonTruthy(v) {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    return s === "true" || s === "1";
  }
  return false;
}
function p115JsonStr(v) {
  if (v === null || v === void 0) return "";
  const s = String(v).trim();
  return s === "<nil>" ? "" : s;
}
function parse115VipFlag(v) {
  if (typeof v === "number") return Math.trunc(v);
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v && typeof v === "object") {
    if (p115JsonTruthy(v.is_vip) || p115JsonTruthy(v.vip) || Number(v.mark || 0) > 0) {
      return 1;
    }
    return 0;
  }
  const n = Number(v || 0);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}
function extract115UIDFromCookie(cookie) {
  for (const part of String(cookie || "").split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (k.toLowerCase() === "uid") {
      const underscore = v.indexOf("_");
      return underscore >= 0 ? v.slice(0, underscore) : v;
    }
  }
  return "";
}
function pan115Sleep(ms) {
  const dur = Math.min(Math.max(0, Number(ms) || 0), 5e3);
  if (dur > 0 && typeof host !== "undefined" && typeof host.sleep === "function") {
    host.sleep(dur);
  }
}
async function pan115ReadJson(resp, label) {
  try {
    return await resp.json();
  } catch (err) {
    throw new Error(`${label}: ${String(err?.message || err)}`);
  }
}
function p115SanitizeFolderName(name, maxLen = 60) {
  return sanitizePathSegment(name).slice(0, maxLen).trim();
}
function p115BytesToBase64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}
function p115Base64ToBytes(b64) {
  const bin = atob(String(b64 || "").trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}
function p115BytesToHex(bytes) {
  if (!bytes || bytes.length === 0) return "0";
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}
function p115HexToBytes(hexStr, fixedLen = 0) {
  let clean = String(hexStr || "").trim().replace(/^0x/i, "").toLowerCase();
  if (fixedLen > 0) {
    clean = clean.padStart(fixedLen * 2, "0");
    if (clean.length > fixedLen * 2) {
      clean = clean.slice(clean.length - fixedLen * 2);
    }
    const out = new Uint8Array(fixedLen);
    for (let i = 0; i < fixedLen; i++) {
      out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
    }
    return out;
  }
  if (!clean || /^0+$/.test(clean)) return new Uint8Array(0);
  if (clean.length % 2 === 1) clean = "0" + clean;
  const raw = new Uint8Array(clean.length / 2);
  for (let i = 0; i < raw.length; i++) {
    raw[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  let start = 0;
  while (start < raw.length && raw[start] === 0) start++;
  return start === 0 ? raw : raw.subarray(start);
}
function p115NormalizeHexParam(v) {
  if (typeof v === "bigint") return v.toString(16);
  return String(v || "").trim().replace(/^0x/i, "");
}
function p115ModPowBigInt(baseHex, expHex, modHex) {
  let base = BigInt("0x" + (p115NormalizeHexParam(baseHex) || "0"));
  let exp = BigInt("0x" + (p115NormalizeHexParam(expHex) || "0"));
  const mod = BigInt("0x" + (p115NormalizeHexParam(modHex) || "1"));
  if (mod <= 0n) throw new Error("invalid modulus");
  let res = 1n % mod;
  base %= mod;
  while (exp > 0n) {
    if (exp & 1n) res = res * base % mod;
    base = base * base % mod;
    exp >>= 1n;
  }
  return res.toString(16);
}
function p115ModPowHex(baseHex, expHex, modHex) {
  const b = p115NormalizeHexParam(baseHex) || "0";
  const e = p115NormalizeHexParam(expHex) || "0";
  const m = p115NormalizeHexParam(modHex);
  if (typeof host !== "undefined" && host?.crypto && typeof host.crypto.modPow === "function") {
    return host.crypto.modPow(b, e, m);
  }
  return p115ModPowBigInt(b, e, m);
}
function p115RSAGenKey(randKey, skLen) {
  const xorKey = new Uint8Array(skLen);
  let length = skLen * (skLen - 1);
  let index = 0;
  for (let i = 0; i < skLen; i++) {
    const x = randKey[i] + P115_G_KTS[index] & 255;
    xorKey[i] = P115_G_KTS[length] ^ x;
    length -= skLen;
    index += skLen;
  }
  return xorKey;
}
function p115XOR(src, key) {
  const out = new Uint8Array(src.length);
  const mod = src.length & 3;
  for (let i = 0; i < mod; i++) {
    out[i] = src[i] ^ key[i % key.length];
  }
  for (let i = mod; i < src.length; i++) {
    out[i] = src[i] ^ key[(i - mod) % key.length];
  }
  return out;
}
function p115ReverseBytes(bytes) {
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[bytes.length - 1 - i] = bytes[i];
  }
  return out;
}
function p115PadPKCS1v15Deterministic(msg, blockSize = P115_RSA_BLOCK_SIZE) {
  const buf = new Uint8Array(blockSize);
  buf[0] = 0;
  const padLen = blockSize - 2 - msg.length;
  for (let i = 0; i < padLen; i++) {
    buf[1 + i] = 2;
  }
  buf[1 + padLen] = 0;
  buf.set(msg, 2 + padLen);
  return buf;
}
function p115RSAEncrypt(plainInput) {
  const plain = plainInput instanceof Uint8Array ? plainInput : new TextEncoder().encode(String(plainInput ?? ""));
  const tmp = p115ReverseBytes(p115XOR(plain, P115_RSA_KEY));
  const masked = p115XOR(tmp, P115_G_KEY_L);
  const xorData = new Uint8Array(P115_RSA_RAND_KEY.length + masked.length);
  xorData.set(P115_RSA_RAND_KEY, 0);
  xorData.set(masked, P115_RSA_RAND_KEY.length);
  const blocks = [];
  let totalLen = 0;
  for (let l = 0; l < xorData.length; l += P115_RSA_CHUNK_SIZE) {
    const r = Math.min(l + P115_RSA_CHUNK_SIZE, xorData.length);
    const padded = p115PadPKCS1v15Deterministic(xorData.subarray(l, r), P115_RSA_BLOCK_SIZE);
    const cHex = p115ModPowHex(p115BytesToHex(padded), P115_RSA_EXP_HEX, P115_RSA_MODULUS_HEX);
    const blk = p115HexToBytes(cHex, P115_RSA_BLOCK_SIZE);
    blocks.push(blk);
    totalLen += blk.length;
  }
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const blk of blocks) {
    out.set(blk, offset);
    offset += blk.length;
  }
  return p115BytesToBase64(out);
}
function p115RSADecryptWithKey(cipherB64, expHex = P115_RSA_EXP_HEX, modHex = P115_RSA_MODULUS_HEX) {
  let raw;
  try {
    raw = p115Base64ToBytes(cipherB64);
  } catch (err) {
    throw new Error(`base64 decode 115 data: ${String(err?.message || err)}`);
  }
  if (raw.length === 0 || raw.length % P115_RSA_BLOCK_SIZE !== 0) {
    throw new Error(`invalid 115 rsa ciphertext length: ${raw.length}`);
  }
  const eHex = p115NormalizeHexParam(expHex);
  const mHex = p115NormalizeHexParam(modHex);
  const parts = [];
  let totalLen = 0;
  for (let l = 0; l < raw.length; l += P115_RSA_BLOCK_SIZE) {
    const cHex = p115BytesToHex(raw.subarray(l, l + P115_RSA_BLOCK_SIZE));
    const pHex = p115ModPowHex(cHex, eHex, mHex);
    const b = p115HexToBytes(pHex, 0);
    const idx = b.indexOf(0);
    if (idx < 0) {
      throw new Error("invalid 115 rsa padding");
    }
    const chunk = b.subarray(idx + 1);
    parts.push(chunk);
    totalLen += chunk.length;
  }
  const dec = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of parts) {
    dec.set(chunk, offset);
    offset += chunk.length;
  }
  if (dec.length < 16) {
    throw new Error(`115 decrypted payload too short: ${dec.length}`);
  }
  const randKey = dec.subarray(0, 16);
  const keyL = p115RSAGenKey(randKey, 12);
  const tmp = p115ReverseBytes(p115XOR(dec.subarray(16), keyL));
  return p115XOR(tmp, P115_RSA_KEY);
}
function p115RSADecrypt(cipherB64) {
  return p115RSADecryptWithKey(cipherB64, P115_RSA_EXP_HEX, P115_RSA_MODULUS_HEX);
}
async function startPan115QRLogin() {
  const resp = await host.fetch(`${PAN115_QRCODE_BASE}/api/1.0/android/1.0/token/`, {
    headers: pan115Headers()
  });
  const body = await pan115ReadJson(resp, "解析 115 二维码响应失败");
  const uid = p115JsonStr(body?.data?.uid);
  if (!resp.ok || !p115JsonTruthy(body?.state) || !uid) {
    throw new Error(`获取 115 二维码失败: ${body?.message || "未知错误"}`);
  }
  const qrContent = p115JsonStr(body?.data?.qrcode) || `https://115.com/scan/dg-${uid}`;
  return {
    provider: "115",
    token: uid,
    extraTime: Number(body?.data?.time || 0),
    extraSign: p115JsonStr(body?.data?.sign),
    qrContent,
    qrImageDataUri: qrCodeToSvgDataUri(qrContent, 240),
    message: "请使用 115 App 扫码登录"
  };
}
async function completePan115QRLogin(uid) {
  const form = new URLSearchParams({ account: String(uid) }).toString();
  const resp = await host.fetch(`${PAN115_QRCODE_BASE}/app/1.0/android/1.0/login/qrcode/`, {
    method: "POST",
    headers: pan115Headers("", { "Content-Type": "application/x-www-form-urlencoded" }),
    body: form
  });
  const body = await pan115ReadJson(resp, "解析 115 登录结果失败");
  const cookieMap = body?.data?.cookie;
  if (!resp.ok || !p115JsonTruthy(body?.state) || !cookieMap || typeof cookieMap !== "object") {
    throw new Error(`115 登录确认失败: ${body?.message || "未知错误"}`);
  }
  const preferredKeys = ["UID", "CID", "SEID", "KID"];
  const parts = [];
  const seen = /* @__PURE__ */ new Set();
  for (const k of preferredKeys) {
    const val = p115JsonStr(cookieMap[k]);
    if (val) {
      parts.push(`${k}=${val}`);
      seen.add(k);
    }
  }
  for (const [k, rawVal] of Object.entries(cookieMap)) {
    if (seen.has(k)) continue;
    const val = p115JsonStr(rawVal);
    if (val) {
      parts.push(`${k}=${val}`);
    }
  }
  if (parts.length === 0) {
    throw new Error("115 登录确认失败: 未返回 Cookie");
  }
  const cookie = parts.join("; ");
  return verifyPan115Cookie(cookie, p115JsonStr(body?.data?.user_name));
}
async function pollPan115QRLogin(session) {
  const statusURL = `${PAN115_QRCODE_BASE}/get/status/?uid=${encodeURIComponent(session.token || "")}&time=${encodeURIComponent(String(session.extraTime || 0))}&sign=${encodeURIComponent(session.extraSign || "")}`;
  const resp = await host.fetch(statusURL, { headers: pan115Headers() });
  const body = await pan115ReadJson(resp, "解析 115 扫码状态失败");
  if (!resp.ok || !p115JsonTruthy(body?.state)) {
    return { status: "expired", message: "二维码已过期" };
  }
  const code = Number(body?.data?.status ?? -1);
  if (code === 0) {
    return { status: "pending", message: "请使用 115 App 扫码登录" };
  }
  if (code === 1) {
    return { status: "scanned", message: "已扫码，请在 115 App 上点击确认登录" };
  }
  if (code === 2) {
    try {
      const account = await completePan115QRLogin(session.token);
      return { status: "confirmed", message: "115 网盘登录成功", account };
    } catch (err) {
      return { status: "error", message: String(err?.message || err) };
    }
  }
  return {
    status: "expired",
    message: p115JsonStr(body?.data?.msg) || "二维码已取消或过期"
  };
}
async function verifyPan115Cookie(cookie, hintName = "") {
  const cleanCookie = String(cookie || "").trim();
  if (!cleanCookie) {
    throw new Error("115 Cookie 不能为空");
  }
  const resp = await host.fetch(`${PAN115_MY_BASE}/?ct=ajax&ac=get_user_aq`, {
    headers: pan115Headers(cleanCookie)
  });
  const info = await pan115ReadJson(resp, "解析 115 用户信息失败");
  if (!resp.ok || !p115JsonTruthy(info?.state)) {
    throw new Error("115 登录状态已失效，请重新扫码登录");
  }
  const data = info?.data || {};
  let userId = p115JsonStr(data.uid);
  if (!userId || userId === "0") {
    userId = extract115UIDFromCookie(cleanCookie);
  }
  const nickname = p115JsonStr(data.uname) || p115JsonStr(data.user_name) || p115JsonStr(hintName) || "115用户";
  const vipFlag = parse115VipFlag(data.vip);
  let usedBytes = 0;
  let totalBytes = 0;
  let capText = "";
  try {
    const spaceResp = await host.fetch(`${PAN115_WEBAPI_BASE}/files/index_info`, {
      headers: pan115Headers(cleanCookie),
      timeoutMs: 4e3
    });
    if (spaceResp.ok) {
      const spaceData = await spaceResp.json();
      const si = spaceData?.data?.space_info || {};
      const total = Number(si?.all_total?.size || 0);
      const used = Number(si?.all_use?.size || 0);
      if (total > 0) {
        totalBytes = total;
        usedBytes = Math.max(0, used);
        capText = formatCapacitySummary(usedBytes, totalBytes);
      }
    }
  } catch {
  }
  return {
    cookie: cleanCookie,
    userId,
    nickname,
    vipFlag,
    detail: [vipFlag > 0 ? "VIP 用户" : "普通用户", capText].filter(Boolean).join(" · "),
    usedBytes,
    totalBytes,
    updatedAt: Date.now()
  };
}
async function pan115ListDir(cookie, cid = "0") {
  const templates = [
    (c, offset) => `${PAN115_PROAPI_BASE}/android/2.0/ufile/files?cid=${encodeURIComponent(c)}&limit=200&offset=${offset}&show_dir=1&aid=1`,
    (c, offset) => `${PAN115_WEBAPI_BASE}/files?cid=${encodeURIComponent(c)}&limit=200&offset=${offset}&show_dir=1&aid=1`
  ];
  let lastErr = new Error("115 目录读取失败");
  for (const buildUrl of templates) {
    const allEntries = [];
    let okEndpoint = false;
    for (let offset = 0; offset < 2e3; offset += 200) {
      let body;
      try {
        const resp = await host.fetch(buildUrl(cid, offset), {
          headers: pan115Headers(cookie)
        });
        body = await pan115ReadJson(resp, "解析 115 目录响应失败");
        if (!resp.ok || !p115JsonTruthy(body?.state)) {
          lastErr = new Error(`115 list dir failed: ${body?.error || resp.status}`);
          okEndpoint = false;
          break;
        }
      } catch (err) {
        lastErr = err;
        okEndpoint = false;
        break;
      }
      okEndpoint = true;
      const dataItems = Array.isArray(body?.data) ? body.data : [];
      for (const m of dataItems) {
        if (!m || typeof m !== "object") continue;
        const fid = p115JsonStr(m.fid);
        let cidVal = p115JsonStr(m.cid);
        const fcStr = p115JsonStr(m.fc);
        const name = p115JsonStr(m.n) || p115JsonStr(m.fn);
        const pc = p115JsonStr(m.pc);
        const size = Number(m.s || m.fs || 0);
        if (cidVal === "0") cidVal = "";
        const isDir = fcStr === "0" || fcStr === "" && fid === "" && cidVal !== "";
        const dirCid = cidVal || fid;
        allEntries.push({
          fid,
          cid: dirCid,
          name,
          size: Number.isFinite(size) ? size : 0,
          pc,
          dir: isDir
        });
      }
      if (dataItems.length < 200) break;
    }
    if (okEndpoint) return allEntries;
  }
  throw lastErr;
}
async function listPan115Folders(account, parentCid = "0", preferredName = "") {
  const effectiveParent = String(parentCid || "0") || "0";
  const entries = await pan115ListDir(account.cookie, effectiveParent);
  const folders = entries.filter((e) => e.dir && e.cid && e.cid !== effectiveParent && e.cid !== "0" && e.name).map((e) => ({ id: e.cid, name: e.name }));
  folders.sort(
    (a, b) => Number(b.name === preferredName) - Number(a.name === preferredName) || naturalCompare(a.name, b.name)
  );
  return folders;
}
async function pan115EnsureDir(cookie, parentCid = "0", dirName) {
  const effectiveParent = String(parentCid || "0") || "0";
  const cleanName = p115SanitizeFolderName(dirName, 60);
  if (!cleanName) throw new Error("115 目录名不能为空");
  let listErr = null;
  try {
    const entries = await pan115ListDir(cookie, effectiveParent);
    const found = entries.find((e) => e.dir && e.name === cleanName && e.cid);
    if (found) return found.cid;
  } catch (err) {
    listErr = err;
  }
  const resp = await host.fetch(`${PAN115_WEBAPI_BASE}/files/add`, {
    method: "POST",
    headers: pan115Headers(cookie, { "Content-Type": "application/x-www-form-urlencoded" }),
    body: new URLSearchParams({ pid: effectiveParent, cname: cleanName }).toString()
  });
  const body = await pan115ReadJson(resp, "解析 115 创建目录响应失败");
  const createdCid = p115JsonStr(body?.cid);
  if (createdCid && createdCid !== "0") {
    return createdCid;
  }
  try {
    const entries = await pan115ListDir(cookie, effectiveParent);
    const found = entries.find((e) => e.dir && e.name === cleanName && e.cid);
    if (found) return found.cid;
  } catch {
  }
  if (listErr) throw listErr;
  if (!p115JsonTruthy(body?.state) && body?.error) {
    throw new Error(`创建 115 目录失败: ${body.error}`);
  }
  throw new Error("无法获取 115 目录 ID");
}
async function pan115SnapShareDir(cookie, shareCode, receiveCode = "", cid = "0") {
  const allItems = [];
  let shareTitle = "";
  for (let offset = 0; offset < 1e3; offset += 100) {
    const snapUrl = `${PAN115_WEBAPI_BASE}/share/snap?share_code=${encodeURIComponent(shareCode)}&receive_code=${encodeURIComponent(receiveCode)}&cid=${encodeURIComponent(cid)}&limit=100&offset=${offset}`;
    let lastErr = null;
    let pageItems = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) pan115Sleep(attempt * 450);
      try {
        const resp = await host.fetch(snapUrl, { headers: pan115Headers(cookie) });
        const snapBody = await pan115ReadJson(resp, "解析 115 分享信息失败");
        if (!p115JsonTruthy(snapBody?.state)) {
          const errStr = p115JsonStr(snapBody?.error);
          const errno = Number(snapBody?.errno || 0);
          if (errno === 4100012 || errStr.includes("访问码")) {
            throw Object.assign(new Error(`115 分享需要正确的提取码/访问码: ${errStr}`), { fatal: true });
          }
          lastErr = new Error(`115 分享不可用: ${errStr || "分享已失效"}`);
          if (errStr.includes("频繁") || errno === 99) {
            continue;
          }
          throw Object.assign(lastErr, { fatal: true });
        }
        if (offset === 0) {
          const si = snapBody?.data?.shareinfo || {};
          const shareState = Number(si.share_state ?? 0);
          const forbidReason = String(si.forbid_reason || "").trim();
          const haveVioFile = Number(si.have_vio_file ?? 0);
          const expireTime = Number(si.expire_time ?? 0);
          const nowSec = Math.floor(Date.now() / 1e3);
          if (shareState !== 0 && shareState !== 1 || forbidReason !== "" || haveVioFile !== 0 || expireTime > 0 && expireTime < nowSec) {
            throw Object.assign(
              new Error(`115 分享不可用: ${forbidReason || "分享链接已过期或已取消"}`),
              { fatal: true }
            );
          }
        }
        if (!shareTitle) {
          shareTitle = p115JsonStr(snapBody?.data?.shareinfo?.share_title);
        }
        pageItems = Array.isArray(snapBody?.data?.list) ? snapBody.data.list : [];
        lastErr = null;
        break;
      } catch (err) {
        if (err?.fatal) throw err;
        lastErr = err instanceof Error ? err : new Error(`请求 115 分享信息失败: ${String(err)}`);
      }
    }
    if (lastErr) {
      if (offset === 0) throw lastErr;
      break;
    }
    if (pageItems) {
      allItems.push(...pageItems);
      if (pageItems.length < 100) break;
    }
  }
  return { shareTitle, items: allItems };
}
function pan115InspectSnapWarning(list) {
  if (!Array.isArray(list) || list.length === 0) return "";
  let hasDir = false;
  let hasPlayable = false;
  let hasISO = false;
  let hasArchive = false;
  for (const it of list) {
    if (!it || typeof it !== "object") continue;
    const fc = p115JsonStr(it.fc);
    const fid = p115JsonStr(it.fid);
    const cid = p115JsonStr(it.cid);
    const isDir = fc === "0" || fid === "" && cid !== "" && cid !== "0" || p115JsonStr(it.isfolder) === "1";
    if (isDir) {
      hasDir = true;
      continue;
    }
    const name = (p115JsonStr(it.n) || p115JsonStr(it.fn)).toLowerCase();
    const ico = p115JsonStr(it.ico).toLowerCase();
    const ext = fileExt(name);
    if (isVideoFilename(name)) {
      hasPlayable = true;
    } else if (ext === ".iso" || ico === "iso") {
      hasISO = true;
    } else if (ext === ".zip" || ext === ".rar" || ext === ".7z" || ico === "zip" || ico === "rar") {
      hasArchive = true;
    }
  }
  if (!hasDir && !hasPlayable) {
    if (hasISO) return "ISO原盘镜像（不支持直连播放）";
    if (hasArchive) return "压缩包资源（不支持直连播放）";
  }
  return "";
}
function pan115ThrowSnapWarningError(warn) {
  if (!warn) return;
  if (warn.includes("ISO")) {
    throw new Error("该 115 分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源");
  }
  throw new Error("该 115 分享为压缩包（.zip/.rar），不支持直接播放，请选择非压缩包片源");
}
async function transferPan115Share(account, { shareId, password = "", rootDirName = "", title = "" }) {
  const cookie = account?.cookie;
  if (!cookie) throw new Error("115 未登录");
  const snapRoot = await pan115SnapShareDir(cookie, shareId, password || "", "0");
  const snapList = snapRoot.items;
  if (snapList.length === 0) {
    throw new Error("该分享已失效，文件已被分享者删除");
  }
  pan115ThrowSnapWarningError(pan115InspectSnapWarning(snapList));
  if (snapList.length === 1) {
    const only = snapList[0];
    const fc = p115JsonStr(only?.fc);
    const fid = p115JsonStr(only?.fid);
    let cid = p115JsonStr(only?.cid);
    if (cid === "0") cid = "";
    const isOnlyDir = fc === "0" || fid === "" && cid !== "" || p115JsonStr(only?.isfolder) === "1";
    const subCid = cid || fid;
    if (isOnlyDir && subCid && subCid !== "0") {
      try {
        const subSnap = await pan115SnapShareDir(cookie, shareId, password || "", subCid);
        pan115ThrowSnapWarningError(pan115InspectSnapWarning(subSnap.items));
      } catch (err) {
        if (String(err?.message || "").includes("ISO") || String(err?.message || "").includes("压缩包")) {
          throw err;
        }
      }
    }
  }
  const fileIds = [];
  for (const it of snapList) {
    const id = p115JsonStr(it?.fid) || p115JsonStr(it?.cid);
    if (id && id !== "0") fileIds.push(id);
  }
  if (fileIds.length === 0) {
    throw new Error("该分享已失效，文件已被分享者删除");
  }
  const shareTitle = snapRoot.shareTitle || title || shareId;
  const effectiveRootName = p115SanitizeFolderName(rootDirName || "懒猫影视转存", 60) || "懒猫影视转存";
  let rootCid = account.transferRootName === effectiveRootName ? String(account.transferRootCid || "") : "";
  if (rootCid) {
    try {
      await pan115ListDir(cookie, rootCid);
    } catch {
      rootCid = "";
    }
  }
  if (!rootCid) {
    rootCid = await pan115EnsureDir(cookie, "0", effectiveRootName);
  }
  const shortCode = shareId.length > 6 ? shareId.slice(0, 6) : shareId;
  const cleaned = cleanMediaTitle(title || shareTitle);
  const subBase = p115SanitizeFolderName(cleaned.title || title || shareTitle || shareId, 45) || shareId;
  const subName = `${subBase}_${shortCode}`;
  let targetCid = "";
  try {
    targetCid = await pan115EnsureDir(cookie, rootCid, subName);
  } catch {
    rootCid = await pan115EnsureDir(cookie, "0", effectiveRootName);
    targetCid = await pan115EnsureDir(cookie, rootCid, subName);
  }
  let existingFiles = [];
  try {
    existingFiles = await listPan115FilesRecursive(account, targetCid);
  } catch {
    existingFiles = [];
  }
  const existingVideos = filterVideoFiles(existingFiles);
  if (existingVideos.length > 0) {
    const isSnapDir = (it) => {
      const fc = p115JsonStr(it?.fc);
      const fid = p115JsonStr(it?.fid);
      const cid = p115JsonStr(it?.cid);
      return fc === "0" || fid === "" && cid !== "" && cid !== "0" || p115JsonStr(it?.isfolder) === "1";
    };
    const snapName = (it) => p115JsonStr(it?.n) || p115JsonStr(it?.fn);
    const hasShareSubdirs = snapList.some(isSnapDir);
    const expectedRootVideos = snapList.filter((it) => !isSnapDir(it) && isVideoFilename(snapName(it))).length;
    let reusable = !hasShareSubdirs && (existingFiles.length >= fileIds.length || existingVideos.length >= Math.max(1, expectedRootVideos));
    if (!reusable && hasShareSubdirs) {
      try {
        const topEntries = await pan115ListDir(cookie, targetCid);
        const topNames = new Set(topEntries.map((e) => e.name));
        reusable = snapList.filter((it) => isSnapDir(it) || isVideoFilename(snapName(it))).every((it) => topNames.has(snapName(it)));
      } catch {
        reusable = false;
      }
    }
    if (reusable) {
      return {
        rootCid,
        rootDirName: effectiveRootName,
        targetDirId: targetCid,
        shareTitle,
        existingVideos
      };
    }
  }
  for (let start = 0; start < fileIds.length; start += 100) {
    const batch = fileIds.slice(start, start + 100);
    const form = new URLSearchParams({
      share_code: shareId,
      receive_code: password || "",
      file_id: batch.join(","),
      cid: targetCid
    }).toString();
    let recvErr = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) pan115Sleep(attempt * 500);
      try {
        const resp = await host.fetch(`${PAN115_WEBAPI_BASE}/share/receive`, {
          method: "POST",
          headers: pan115Headers(cookie, { "Content-Type": "application/x-www-form-urlencoded" }),
          body: form
        });
        const recvBody = await pan115ReadJson(resp, "解析 115 转存响应失败");
        if (p115JsonTruthy(recvBody?.state)) {
          recvErr = null;
          break;
        }
        const errno = Number(recvBody?.errno || 0);
        const errText = p115JsonStr(recvBody?.error);
        if (errno === 20004 || errno === 4100024 || errText.includes("已接收") || errText.includes("重复") || errText.includes("已存在") || errText.includes("同名")) {
          recvErr = null;
          break;
        }
        if (errText.includes("空间不足") || errText.includes("容量")) {
          throw Object.assign(new Error(`115 网盘剩余空间不足: ${errText}`), { fatal: true });
        }
        recvErr = new Error(`115 转存失败: ${errText || `errno=${errno}`}`);
        if (errText.includes("频繁") || errno === 99) {
          continue;
        }
        break;
      } catch (err) {
        if (err?.fatal) throw err;
        recvErr = err instanceof Error ? err : new Error(`115 转存请求失败: ${String(err)}`);
      }
    }
    if (recvErr && !existingFiles.some((f) => isVideoFilename(f.filename))) {
      throw recvErr;
    }
  }
  return {
    rootCid,
    rootDirName: effectiveRootName,
    targetDirId: targetCid,
    shareTitle
  };
}
async function listPan115FilesRecursive(account, startCid = "0", maxDepth = 6) {
  const cookie = account?.cookie;
  if (!cookie) throw new Error("115 未登录");
  const files = [];
  const queue = [{ cid: String(startCid || "0"), relDir: "", depth: 0 }];
  while (queue.length > 0 && files.length < 500) {
    const current = queue.shift();
    const entries = await pan115ListDir(cookie, current.cid);
    for (const e of entries) {
      if (e.dir && e.cid) {
        if (current.depth < maxDepth) {
          queue.push({
            cid: e.cid,
            relDir: current.relDir ? `${current.relDir}/${e.name}` : e.name,
            depth: current.depth + 1
          });
        }
      } else if (!e.dir && e.pc) {
        files.push({
          fid: e.pc,
          pickcode: e.pc,
          filename: e.name,
          size: e.size,
          relDir: current.relDir
        });
        if (files.length >= 500) break;
      }
    }
  }
  return files;
}
function classifyPan115NonVideoError(allFiles) {
  const list = Array.isArray(allFiles) ? allFiles : [];
  if (list.some((f) => fileExt(f.filename) === ".iso")) {
    return "该 115 分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源";
  }
  if (list.some((f) => [".zip", ".rar", ".7z"].includes(fileExt(f.filename)))) {
    return "该 115 分享为压缩包（.zip/.rar），无法直接播放，请切换其他片源";
  }
  return "115 转存成功，但目录内未找到可播放的视频文件（可能为纯字幕或刮削附件）";
}
async function getPan115DownloadUrl(account, pickcode, clientUA = "") {
  const cookie = account?.cookie;
  if (!cookie) throw new Error("115 未登录");
  const pc = String(pickcode || "").trim();
  if (!pc) throw new Error("缺少 115 pickcode");
  const effectiveUA = String(clientUA || "").trim() || PAN115_UA;
  const uidStr = p115JsonStr(account.userId) || extract115UIDFromCookie(cookie);
  const payloadObj = { pickcode: pc };
  if (/^\d+$/.test(uidStr) && Number(uidStr) > 0) {
    payloadObj.user_id = Number(uidStr);
  }
  const encrypted = p115RSAEncrypt(JSON.stringify(payloadObj));
  const form = new URLSearchParams({ data: encrypted }).toString();
  let lastErr = new Error("115 获取直链失败");
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) pan115Sleep(attempt * 450);
    try {
      const resp = await host.fetch(`${PAN115_PROAPI_BASE}/app/chrome/downurl`, {
        method: "POST",
        headers: {
          Cookie: cookie,
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": effectiveUA,
          Accept: "application/json, text/plain, */*"
        },
        body: form
      });
      const body = await pan115ReadJson(resp, "解析 115 直链响应失败");
      if (!resp.ok || !p115JsonTruthy(body?.state) || !body?.data) {
        lastErr = new Error(`115 获取直链失败: ${body?.error || body?.msg || resp.status}`);
        continue;
      }
      const decryptedBytes = p115RSADecrypt(body.data);
      const decoded = JSON.parse(new TextDecoder().decode(decryptedBytes));
      let dlUrl = "";
      let fileName = "";
      let fileSize = 0;
      if (decoded && typeof decoded === "object") {
        for (const entry of Object.values(decoded)) {
          if (!entry || typeof entry !== "object") continue;
          if (entry.url && typeof entry.url === "object") {
            dlUrl = p115JsonStr(entry.url.url);
          } else if (typeof entry.url === "string") {
            dlUrl = entry.url.trim();
          }
          if (dlUrl) {
            fileName = p115JsonStr(entry.file_name);
            fileSize = Number(entry.file_size || entry.size || 0);
            break;
          }
        }
      }
      if (!dlUrl) {
        lastErr = new Error("115 未返回有效下载地址");
        continue;
      }
      return {
        url: dlUrl,
        headers: { "User-Agent": effectiveUA },
        size: Number.isFinite(fileSize) ? fileSize : 0,
        filename: fileName
      };
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastErr;
}

// src/providers/quark.mjs
var QUARK_PC_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) quark-cloud-drive/2.5.20 Chrome/100.0.4896.160 Electron/18.3.5.4-b478491100 Safari/537.36 Channel/pckk_other_ch";
var QUARK_REFERER = "https://pan.quark.cn/";
var QUARK_ORIGIN = "https://pan.quark.cn";
var DRIVE_BASE = "https://drive-pc.quark.cn/1/clouddrive";
var UOP_BASE = "https://uop.quark.cn";
var PAN_BASE = "https://pan.quark.cn";
var quarkCookieUpdater = null;
function setQuarkCookieUpdater(fn) {
  quarkCookieUpdater = typeof fn === "function" ? fn : null;
}
async function quarkFetch(url, options = {}, cookie = "") {
  const resp = await host.fetch(url, options);
  if (cookie && quarkCookieUpdater) {
    const setCookies = resp?.setCookies || resp?.headers?.setCookies?.() || [];
    if (Array.isArray(setCookies) && setCookies.length > 0) {
      const merged = mergeCookieString(cookie, setCookies);
      if (merged && merged !== cookie) {
        try {
          quarkCookieUpdater(merged);
        } catch {
        }
      }
    }
  }
  return resp;
}
function quarkHeaders(cookie = "") {
  const headers = {
    Referer: QUARK_REFERER,
    Origin: QUARK_ORIGIN,
    "User-Agent": QUARK_PC_UA,
    Accept: "application/json, text/plain, */*"
  };
  if (cookie) headers.Cookie = cookie;
  return headers;
}
function quarkRequestId() {
  let hex = "";
  if (typeof host !== "undefined" && typeof host?.crypto?.randomHex === "function") {
    hex = String(host.crypto.randomHex(16) || "").toLowerCase();
  }
  if (hex.length < 32) {
    hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  }
  const variant = (parseInt(hex[16], 16) & 3 | 8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
async function startQuarkQRLogin() {
  const reqId = quarkRequestId();
  const url = `${UOP_BASE}/cas/ajax/getTokenForQrcodeLogin?client_id=532&v=1.2&request_id=${encodeURIComponent(reqId)}`;
  const resp = await host.fetch(url, { headers: quarkHeaders() });
  const data = await resp.json();
  const token = data?.data?.members?.token;
  if (!resp.ok || data?.status !== 2e6 || !token) {
    throw new Error(data?.message || "获取夸克登录二维码失败");
  }
  const qrContent = `https://su.quark.cn/4_eMHBJ?token=${encodeURIComponent(token)}&client_id=532&ssb=weblogin&uc_param_str=&uc_biz_str=S%3Acustom%7COPT%3ASAREA%400%7COPT%3AIMMERSIVE%401%7COPT%3ABACK_BTN_STYLE%400`;
  return {
    provider: "quark",
    token,
    qrContent,
    qrImageDataUri: qrCodeToSvgDataUri(qrContent, 240),
    message: "请使用夸克 App 扫码登录"
  };
}
async function pollQuarkQRLogin(session) {
  const reqId = quarkRequestId();
  const url = `${UOP_BASE}/cas/ajax/getServiceTicketByQrcodeToken?client_id=532&v=1.2&token=${encodeURIComponent(session.token)}&request_id=${encodeURIComponent(reqId)}`;
  const resp = await host.fetch(url, { headers: quarkHeaders() });
  const data = await resp.json();
  if (data?.status === 50004001) {
    return { status: "pending", message: "请使用夸克 App 扫码登录" };
  }
  if (data?.status === 50004002) {
    return { status: "expired", message: "二维码已过期，请重新生成" };
  }
  if (data?.status !== 2e6) {
    const msg = String(data?.message || "").trim();
    if (msg.includes("过期")) {
      return { status: "expired", message: msg };
    }
    return { status: "scanned", message: msg || "已扫码，请在夸克 App 上点击确认" };
  }
  const st = data?.data?.members?.service_ticket;
  if (!st) {
    return { status: "error", message: "夸克登录票据为空，请刷新二维码重试" };
  }
  try {
    const loginResp = await host.fetch(
      `${PAN_BASE}/account/info?st=${encodeURIComponent(st)}&lw=scan`,
      { headers: quarkHeaders() }
    );
    const cookie = mergeCookieString("", loginResp.setCookies || loginResp.headers?.setCookies?.() || []);
    if (!cookie) {
      throw new Error("夸克登录成功但未返回有效 Cookie");
    }
    let hintNickname = "";
    try {
      const loginInfo = await loginResp.json();
      hintNickname = String(loginInfo?.data?.nickname || loginInfo?.data?.mobilekps || "").trim();
    } catch {
    }
    const account = await verifyQuarkCookie(cookie, hintNickname);
    return {
      status: "confirmed",
      message: "夸克网盘登录成功",
      account
    };
  } catch (err) {
    return {
      status: "error",
      message: String(err?.message || err || "夸克登录校验失败")
    };
  }
}
async function verifyQuarkCookie(cookie, hintNickname = "") {
  const cleanCookie = String(cookie || "").trim();
  if (!cleanCookie) throw new Error("夸克 Cookie 不能为空");
  let merged = cleanCookie;
  let infoOk = false;
  let infoNickname = "";
  let infoUserId = "";
  try {
    const resp = await host.fetch(`${PAN_BASE}/account/info?fr=pc&platform=pc`, {
      headers: quarkHeaders(merged)
    });
    merged = mergeCookieString(merged, resp.setCookies || resp.headers?.setCookies?.() || []);
    const info = await resp.json();
    const hasAccountObj = Boolean(info?.data && typeof info.data === "object" && !Array.isArray(info.data));
    infoOk = Boolean(resp.ok && info?.success && hasAccountObj);
    infoNickname = String(info?.data?.nickname || info?.data?.mobilekps || "").trim();
    infoUserId = String(info?.data?.uid || info?.data?.user_id || info?.data?.kps_wg_uid || info?.data?.mobilekps || "").trim();
  } catch {
  }
  let memberOk = false;
  let memberNickname = "";
  let memberUserId = "";
  let memberType = "";
  let usedBytes = 0;
  let totalBytes = 0;
  try {
    const memberResp = await host.fetch(`${DRIVE_BASE}/member?pr=ucpro&fr=pc&fetch_subscribe=true`, {
      headers: quarkHeaders(merged)
    });
    merged = mergeCookieString(merged, memberResp.setCookies || memberResp.headers?.setCookies?.() || []);
    const m = await memberResp.json();
    if (memberResp.ok && m?.code === 0) {
      memberOk = true;
      memberNickname = String(m?.data?.nickname || "").trim();
      memberUserId = String(m?.data?.uid || m?.data?.member_uid || m?.data?.user_id || "").trim();
      memberType = String(m?.data?.member_type || "").trim();
      const total = Number(m?.data?.total_capacity || 0);
      const used = Number(m?.data?.use_capacity || 0);
      if (total > 0) {
        totalBytes = total;
        usedBytes = Math.max(0, used);
      }
    }
  } catch {
  }
  if (!infoOk && !memberOk) {
    throw new Error("夸克 Cookie 无效或已过期");
  }
  try {
    const growthResp = await host.fetch(`${DRIVE_BASE}/capacity/growth/info?pr=ucpro&fr=pc&uc_param_str=`, {
      headers: quarkHeaders(merged)
    });
    merged = mergeCookieString(merged, growthResp.setCookies || growthResp.headers?.setCookies?.() || []);
    const g = await growthResp.json();
    const gType = String(g?.data?.member_type || "").trim();
    if (gType && (!memberType || memberType === "NORMAL")) {
      memberType = gType;
    }
  } catch {
  }
  const capText = totalBytes > 0 ? formatCapacitySummary(usedBytes, totalBytes) : "";
  const detail = [memberType, capText].filter(Boolean).join(" · ");
  const nickname = infoNickname || memberNickname || String(hintNickname || "").trim() || "夸克用户";
  const userId = infoUserId || memberUserId;
  return {
    cookie: merged,
    ...userId ? { userId } : {},
    nickname,
    detail,
    usedBytes,
    totalBytes,
    updatedAt: Date.now()
  };
}
async function listQuarkDirEntries(cookie, parentFid = "0") {
  const pdir = String(parentFid || "0") || "0";
  const out = [];
  for (let page = 1; page <= 10; page++) {
    const resp = await quarkFetch(
      `${DRIVE_BASE}/file/sort?pr=ucpro&fr=pc&pdir_fid=${encodeURIComponent(pdir)}&_page=${page}&_size=100&_sort=file_name:asc`,
      { headers: quarkHeaders(cookie) },
      cookie
    );
    const data = await resp.json();
    if (!resp.ok || data?.code !== void 0 && data.code !== 0) {
      throw new Error(data?.message || "读取夸克目录失败");
    }
    const list = data?.data?.list || [];
    if (list.length === 0) break;
    out.push(...list);
    if (list.length < 100) break;
  }
  return out;
}
async function listQuarkFolders(account, parentFid = "0", preferredName = "") {
  const pdir = String(parentFid || "0") || "0";
  const list = await listQuarkDirEntries(account.cookie, pdir);
  const folders = list.filter((item) => item?.dir && item.fid && item.fid !== pdir && item.file_name).map((item) => ({
    id: String(item.fid),
    name: String(item.file_name)
  }));
  folders.sort(
    (a, b) => Number(b.name === preferredName) - Number(a.name === preferredName) || naturalCompare(a.name, b.name)
  );
  return folders;
}
function normalizeQuarkWriteError(rawMessage, fallbackText, code = 0) {
  const msg = String(rawMessage || "").trim();
  if (Number(code) === 41020 || /capacity\s*limit|space\s*limit|quota|容量不足|空间不足|容量已满|空间已满|超出容量/i.test(msg)) {
    return "夸克网盘剩余空间不足，请清理或扩容后再试";
  }
  return msg || fallbackText;
}
async function ensureFolder(cookie, parentFid, dirName) {
  const cleanName = sanitizePathSegment(dirName, 80) || "懒猫影视转存";
  const listUrl = `${DRIVE_BASE}/file/sort?pr=ucpro&fr=pc&pdir_fid=${encodeURIComponent(parentFid)}&_page=1&_size=200&_sort=file_name:asc`;
  const listResp = await host.fetch(listUrl, { headers: quarkHeaders(cookie) });
  const listData = await listResp.json();
  const existing = (listData?.data?.list || []).find((f) => f.dir && f.file_name === cleanName);
  if (existing?.fid) return existing.fid;
  const createResp = await host.fetch(`${DRIVE_BASE}/file?pr=ucpro&fr=pc`, {
    method: "POST",
    headers: { ...quarkHeaders(cookie), "Content-Type": "application/json" },
    body: { pdir_fid: parentFid, file_name: cleanName, dir_path: "", dir_init_lock: false }
  });
  const createData = await createResp.json();
  if (createResp.ok && createData?.data?.fid) {
    return createData.data.fid;
  }
  const retryResp = await host.fetch(listUrl, { headers: quarkHeaders(cookie) });
  const retryData = await retryResp.json();
  const retryExisting = (retryData?.data?.list || []).find((f) => f.dir && f.file_name === cleanName);
  if (retryExisting?.fid) return retryExisting.fid;
  throw new Error(
    normalizeQuarkWriteError(createData?.message, `创建夸克目录 ${cleanName} 失败`, createData?.code)
  );
}
async function listQuarkFilesRecursive(account, rootDirFid, maxDepth = 6, maxFiles = 2e3) {
  const cookie = account.cookie;
  const files = [];
  const queue = [{ fid: rootDirFid, relDir: "", depth: 0 }];
  while (queue.length > 0 && files.length < maxFiles) {
    const current = queue.shift();
    const list = await listQuarkDirEntries(cookie, current.fid);
    for (const item of list) {
      if (item.dir) {
        if (current.depth < maxDepth) {
          const subRel = current.relDir ? `${current.relDir}/${item.file_name}` : item.file_name;
          queue.push({ fid: item.fid, relDir: subRel, depth: current.depth + 1 });
        }
      } else {
        files.push({
          fid: String(item.fid),
          filename: String(item.file_name || ""),
          size: Number(item.size || 0),
          relDir: current.relDir
        });
        if (files.length >= maxFiles) break;
      }
    }
  }
  return files;
}
async function listQuarkVideosRecursive(account, targetDirFid, maxDepth = 6) {
  const allFiles = await listQuarkFilesRecursive(account, targetDirFid, maxDepth);
  const videos = filterVideoFiles(allFiles);
  if (videos.length === 0) {
    if (hasISOFiles(allFiles)) {
      throw new Error("该夸克分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源");
    }
    if (hasArchiveFiles(allFiles)) {
      throw new Error("该夸克分享为压缩包（.zip/.rar），无法直接播放，请切换其他片源");
    }
  }
  return videos;
}
async function transferQuarkShare(account, { shareId, password, rootDirName, title = "" }) {
  const cookie = account.cookie;
  const desiredRootName = sanitizePathSegment(rootDirName || "懒猫影视转存", 80) || "懒猫影视转存";
  const stResp = await quarkFetch(
    `${DRIVE_BASE}/share/sharepage/token?pr=ucpro&fr=pc`,
    {
      method: "POST",
      headers: { ...quarkHeaders(cookie), "Content-Type": "application/json" },
      body: { pwd_id: shareId, passcode: password || "" }
    },
    cookie
  );
  const stData = await stResp.json();
  const stoken = stData?.data?.stoken;
  if (!stResp.ok || stData?.code !== 0 || !stoken) {
    if (Number(stData?.code) === 41038 || /没有被分享/.test(String(stData?.message || ""))) {
      throw new Error("该分享已失效，文件已被分享者删除");
    }
    throw new Error(stData?.message || "获取夸克分享令牌失败（可能已失效或密码错误）");
  }
  const shareTitle = stData?.data?.title || title || shareId;
  const shareItems = [];
  for (let page = 1; page <= 10; page++) {
    const detailResp = await host.fetch(
      `${DRIVE_BASE}/share/sharepage/detail?pr=ucpro&fr=pc&pwd_id=${encodeURIComponent(shareId)}&stoken=${encodeURIComponent(stoken)}&pdir_fid=0&_page=${page}&_size=100&_fetch_share=1`,
      { headers: quarkHeaders(cookie) }
    );
    const detailData = await detailResp.json();
    const list = detailData?.data?.list || [];
    shareItems.push(...list);
    if (list.length < 100) break;
  }
  if (shareItems.length === 0) {
    throw new Error("该分享已失效，文件已被分享者删除");
  }
  let hasDirOrPlayable = false;
  let hasOnlyISO = false;
  let hasOnlyArchive = false;
  for (const item of shareItems) {
    if (item.dir || isVideoFilename(item.file_name)) {
      hasDirOrPlayable = true;
      break;
    }
    const ext = fileExt(item.file_name);
    if (ext === ".iso") hasOnlyISO = true;
    else if (ext === ".zip" || ext === ".rar" || ext === ".7z") hasOnlyArchive = true;
  }
  if (!hasDirOrPlayable) {
    if (hasOnlyISO) {
      throw new Error("该夸克分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源");
    }
    if (hasOnlyArchive) {
      throw new Error("该夸克分享为压缩包（.zip/.rar），不支持直接播放，请选择非压缩包片源");
    }
  }
  let rootFid = account.transferRootName === desiredRootName ? account.transferRootFid || "" : "";
  if (rootFid) {
    try {
      const chkResp = await host.fetch(
        `${DRIVE_BASE}/file/sort?pr=ucpro&fr=pc&pdir_fid=${encodeURIComponent(rootFid)}&_page=1&_size=1`,
        { headers: quarkHeaders(cookie) }
      );
      const chkData = await chkResp.json();
      if (!chkResp.ok || chkData?.code !== 0) rootFid = "";
    } catch {
      rootFid = "";
    }
  }
  if (!rootFid) {
    rootFid = await ensureFolder(cookie, "0", desiredRootName);
  }
  const shortId = String(shareId || "").slice(0, 6);
  const cleanBase = cleanMediaTitle(title || shareTitle).title || title || shareTitle || shareId;
  const subName = `${sanitizePathSegment(cleanBase, 60) || shortId}_${shortId}`;
  const targetDirFid = await ensureFolder(cookie, rootFid, subName);
  const fidList = shareItems.map((i) => i.fid).filter(Boolean);
  const fidTokenList = shareItems.filter((i) => i.fid).map((i) => i.share_fid_token);
  const hasShareSubdirs = shareItems.some((i) => Boolean(i?.dir));
  const expectedRootVideos = shareItems.filter((i) => !i?.dir && isVideoFilename(i?.file_name)).length;
  let existingVideos = [];
  try {
    const existingFiles = await listQuarkFilesRecursive(account, targetDirFid);
    existingVideos = filterVideoFiles(existingFiles);
    if (existingVideos.length > 0) {
      let reusable = existingFiles.length >= fidList.length || !hasShareSubdirs && existingVideos.length >= Math.max(1, expectedRootVideos);
      if (!reusable && hasShareSubdirs) {
        const topEntries = await listQuarkDirEntries(cookie, targetDirFid);
        const topNames = new Set(topEntries.map((e) => String(e?.file_name || "")));
        reusable = shareItems.filter((i) => i?.dir || isVideoFilename(i?.file_name)).every((i) => topNames.has(String(i?.file_name || "")));
      }
      if (reusable) {
        return {
          rootFid,
          rootDirName: desiredRootName,
          targetDirFid,
          shareTitle,
          existingVideos
        };
      }
    }
  } catch {
  }
  const saveResp = await host.fetch(`${DRIVE_BASE}/share/sharepage/save?pr=ucpro&fr=pc`, {
    method: "POST",
    headers: { ...quarkHeaders(cookie), "Content-Type": "application/json" },
    body: {
      fid_list: fidList,
      fid_token_list: fidTokenList,
      to_pdir_fid: targetDirFid,
      pwd_id: shareId,
      stoken,
      pdir_fid: "0",
      scene: "link"
    }
  });
  const saveData = await saveResp.json();
  if (!saveResp.ok || saveData?.code !== 0) {
    if (existingVideos.length > 0) {
      return { rootFid, rootDirName: desiredRootName, targetDirFid, shareTitle, existingVideos };
    }
    throw new Error(normalizeQuarkWriteError(saveData?.message, "夸克转存提交失败", saveData?.code));
  }
  const taskId = saveData?.data?.task_id;
  if (taskId) {
    for (let i = 0; i < 30; i++) {
      const tResp = await host.fetch(
        `${DRIVE_BASE}/task?pr=ucpro&fr=pc&task_id=${encodeURIComponent(taskId)}&retry_index=${i}`,
        { headers: quarkHeaders(cookie) }
      );
      const tData = await tResp.json();
      if (tData?.data?.status === 2) break;
      if (tData?.data?.status === 3) {
        if (existingVideos.length > 0) {
          return { rootFid, rootDirName: desiredRootName, targetDirFid, shareTitle, existingVideos };
        }
        throw new Error(
          normalizeQuarkWriteError(
            tData?.data?.message || tData?.message,
            "夸克转存任务失败",
            tData?.code
          )
        );
      }
      host.sleep(600);
    }
  }
  return {
    rootFid,
    rootDirName: desiredRootName,
    targetDirFid,
    shareTitle
  };
}
async function requestQuarkDownload(cookie, fid) {
  const resp = await quarkFetch(
    `${DRIVE_BASE}/file/download?pr=ucpro&fr=pc`,
    {
      method: "POST",
      headers: { ...quarkHeaders(cookie), "Content-Type": "application/json" },
      body: { fids: [fid] }
    },
    cookie
  );
  const nextCookie = mergeCookieString(cookie, resp.setCookies || []);
  const data = await resp.json();
  return {
    resp,
    data,
    cookie: nextCookie,
    dlUrl: data?.data?.[0]?.download_url || ""
  };
}
async function getQuarkDownloadUrl(account, fid) {
  let cookie = account.cookie;
  let attempt = await requestQuarkDownload(cookie, fid);
  if (!attempt.resp.ok || !attempt.dlUrl) {
    try {
      const memberResp = await host.fetch(`${DRIVE_BASE}/member?pr=ucpro&fr=pc&fetch_subscribe=true`, {
        headers: quarkHeaders(attempt.cookie)
      });
      cookie = mergeCookieString(attempt.cookie, memberResp.setCookies || []);
      if (cookie !== attempt.cookie) {
        attempt = await requestQuarkDownload(cookie, fid);
      }
    } catch {
    }
  }
  if (!attempt.resp.ok || !attempt.dlUrl) {
    throw new Error(attempt.data?.message || "获取夸克直链失败");
  }
  return {
    url: attempt.dlUrl,
    headers: {
      Cookie: attempt.cookie,
      Referer: QUARK_REFERER,
      "User-Agent": QUARK_PC_UA
    },
    updatedCookie: attempt.cookie
  };
}

// src/search.mjs
var KV_TG_UNREACHABLE = "search:tg_unreachable_until";
var TG_UNREACHABLE_COOLDOWN_MS = 5 * 60 * 1e3;
var TG_UNREACHABLE_COOLDOWN_SEC = 300;
var RELEASE_TAGS = [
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
  ["全集", /全集|完结|全\s*\d+\s*[集话期]/]
];
var SIZE_VALUE_RE = /(\d+(?:\.\d+)?)\s*(TB|GB|MB|G|M)(?![a-z0-9]|\s*\/\s*s\b)/i;
var LABELED_SIZE_RE = new RegExp("(?:大小|体积|容量)\\s*[:：]?\\s*" + SIZE_VALUE_RE.source, "i");
var STANDALONE_SIZE_RE = new RegExp("(?:^|[^a-z0-9])" + SIZE_VALUE_RE.source, "i");
var PASSWORD_RE = /(?:提取码|访问码|密码|receive_code|password|pwd)\s*[:：=\s]\s*([A-Za-z0-9]{4})\b/i;
var TITLE_PREFIX_RE = /^(?:(?:资源|影片|影视|电影|剧集|动漫|动画|综艺|节目)?(?:名称|片名|标题|资源名|剧名)|影视|电影|剧集|电视剧|连续剧|网剧|短剧|动漫|动画|番剧|国漫|日漫|综艺|纪录片|美剧|韩剧|日剧|港剧|台剧|泰剧|英剧)\s*[:：]\s*/;
var LEADING_DECORATION_RE = /^[^\p{L}\p{N}《「【（(]+/u;
var SYNOPSIS_MARKER_RE = /(?:剧情简介|内容简介|故事简介|简介|剧情)\s*[:：]/;
var PROSE_RE = /[。！？!?]|[，,].*[，,]|讲述了|故事发生在|故事围绕|(?:本剧|该片|影片)讲述/;
var TG_DETAIL_PREFIX_RE = /^(?:(?:文件|资源)?(?:大小|体积|容量)|音轨|字幕|画质|规格|帧率|标签|格式)(?:\s*[:：]|\s+|(?=\d))/;
var TG_SPEC_LINE_RE = new RegExp(
  "^(?:" + [SIZE_VALUE_RE.source, ...RELEASE_TAGS.map(([, p]) => p.source)].join("|") + "|[\\s./|,+&、，：:【】()（）-])+$",
  "i"
);
var NON_VIDEO_ONLY_EXT_RE = /^(mp3|flac|wav|ape|aac|ogg|m4a|pdf|epub|mobi|txt|docx?|xlsx?|pptx?|py|js|apk|exe|dmg|jpe?g|png|gif|webp)$/i;
var MAX_SEARCH_TITLE_CHARS = 64;
var SEARCH_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var RE_SHORT_DRAMA_SPAM = /(?:(?:AI|Ai|微|竖屏|抖音|快手|爆款|爽文|逆袭)?短剧|(?:^|[^\d])7\d{16,19}(?:$|[^\d])|\b\d{15,20}\b)/i;
var RE_NON_VIDEO_TITLE_NOISE = /(?:小说|电子书|全本|精校版|Kindle|\b(?:EPUB|MOBI|AZW3|PDF|TXT)\b|\bBoxed\s*Set\b|\b\d+\s*-?\s*Book\b|共\s*\d+\s*册|套书|有声书|有声小说|广播剧|听书|喜马拉雅|原声带|原声大碟|无损音乐|\b(?:OST|FLAC|MP3)\b|漫画|画集|设定集|壁纸|头像|表情包|整合包|模组|\bMOD\b|材质包|光影|基岩版|手机版|国际版|Java版|网易版|启动器|存档|地图包|修改器|风灵月影|破解版|学习版|免安装|安装包|单机游戏|PC游戏|Switch|网课|教程|课件|PPT模板|物理学)/i;
var RE_STRONG_VIDEO_CUE = /(?:4K|2160P|1080P|720P|REMUX|BLU-?RAY|WEB-DL|MKV|MP4|杜比视界|HDR|全\s*\d+\s*集|第\s*[一二三四五六七八九十\d]+\s*[季集话]|S\d{1,2}|电影|剧集|电视剧|大电影|蓝光|原盘)/i;
var RE_MOCKBUSTER_SPAM = /(?:盗版|山寨|枪版|抢先版|最火.*资源|资源合集包)/i;
var ENGLISH_TITLE_MINOR_WORDS = /* @__PURE__ */ new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "by",
  "for",
  "from",
  "in",
  "into",
  "nor",
  "of",
  "on",
  "or",
  "per",
  "the",
  "to",
  "via",
  "with"
]);
function normalizeEnglishTitleCase(raw) {
  const s = String(raw || "").trim();
  if (!s || /[\u4e00-\u9fff]/.test(s)) return s;
  const tokens = s.match(/[A-Za-z]+(?:['’][A-Za-z]+)?/g);
  if (!tokens || !tokens.length) return s;
  const wholeIsAllUpper = s === s.toUpperCase() && /[A-Z]/.test(s);
  let idx = 0;
  const lastIdx = tokens.length - 1;
  return s.replace(/[A-Za-z]+(?:['’][A-Za-z]+)?/g, (word) => {
    const pos = idx++;
    const lower = word.toLowerCase();
    const isAllLower = word === lower;
    const isAllUpper = word === word.toUpperCase();
    if (!isAllLower && !isAllUpper) return word;
    if (pos > 0 && pos < lastIdx && ENGLISH_TITLE_MINOR_WORDS.has(lower)) return lower;
    if (isAllUpper && /^(?:II|III|IV|VI|VII|VIII|IX)$/.test(word)) return word;
    if (!wholeIsAllUpper && isAllUpper && word.length <= 3 && !ENGLISH_TITLE_MINOR_WORDS.has(lower)) return word;
    return lower[0].toUpperCase() + lower.slice(1);
  });
}
function isNonVideoNoiseItem(item, keyword = "") {
  const kw = String(keyword || "");
  const title = String(item?.title || "");
  const rawText = String(item?.rawText || "");
  if (!/短剧/.test(kw) && RE_SHORT_DRAMA_SPAM.test(title)) return true;
  if (RE_MOCKBUSTER_SPAM.test(title)) return true;
  if (RE_NON_VIDEO_TITLE_NOISE.test(kw)) return false;
  if (RE_STRONG_VIDEO_CUE.test(title) || RE_STRONG_VIDEO_CUE.test(rawText)) return false;
  return RE_NON_VIDEO_TITLE_NOISE.test(title);
}
function decodeHtmlText(html = "") {
  const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return String(html ?? "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&(amp|lt|gt|quot|apos|nbsp|#\d+|#x[\da-f]+);/gi, (full, key) => {
    if (key[0] !== "#") return entities[key.toLowerCase()] || full;
    const cp = key[1].toLowerCase() === "x" ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return Number.isFinite(cp) && cp > 0 && cp <= 1114111 ? String.fromCodePoint(cp) : full;
  }).trim();
}
function extractReleaseSize(text) {
  const s = String(text || "");
  const match = LABELED_SIZE_RE.exec(s) || STANDALONE_SIZE_RE.exec(s);
  if (!match) return "";
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return "";
  return `${amount} ${match[2][0].toUpperCase()}B`;
}
function parseSizeToBytes(sizeStr) {
  const m = /^(\d+(?:\.\d+)?)\s*([TGM])B$/i.exec(String(sizeStr || "").trim());
  if (!m) return 0;
  const val = Number(m[1]);
  const unit = m[2].toUpperCase();
  if (unit === "T") return val * 1024 ** 4;
  if (unit === "G") return val * 1024 ** 3;
  return val * 1024 ** 2;
}
function extractReleaseTags(text) {
  const words = String(text || "").replace(/[._-]+/g, " ");
  const tags = [];
  for (const [tag, pattern, suppressedBy] of RELEASE_TAGS) {
    if (pattern.test(words) && (!suppressedBy || !tags.includes(suppressedBy))) {
      tags.push(tag);
    }
    if (tags.length >= 4) break;
  }
  return tags;
}
function detectReleaseWarning(text) {
  const s = String(text || "");
  if (/(?:\.iso\b|\bBDISO\b|原盘\s*ISO|蓝光原盘[\s._-]*ISO)/i.test(s)) {
    return "ISO 原盘镜像";
  }
  if (/\.(?:zip|rar|7z)\b/i.test(s)) {
    return "压缩包";
  }
  return "";
}
function isPlausibleHeading(text) {
  return /[\p{L}\p{N}]/u.test(text) && !PROSE_RE.test(text) && Array.from(text).length <= MAX_SEARCH_TITLE_CHARS;
}
function extractHeadingCandidate(line) {
  const heading = String(line || "").split(SYNOPSIS_MARKER_RE, 1)[0].replace(LEADING_DECORATION_RE, "").replace(TITLE_PREFIX_RE, "").replace(LEADING_DECORATION_RE, "").replace(TITLE_PREFIX_RE, "").trim();
  if (isPlausibleHeading(heading) && !/^(?:https?:|magnet:|链接|下载|提取码|访问码|密码|标签|频道|描述|简介|夸克|115|光鸭|百度|阿里|迅雷|天翼|移动|UC|网盘|云盘)/i.test(heading)) {
    return heading.replace(/^《([^《》]+)》$/, "$1").replace(LEADING_DECORATION_RE, "").replace(TITLE_PREFIX_RE, "").trim();
  }
  const quoted = /《([^《》\n]+)》|「([^「」\n]+)」/.exec(line);
  const bracket = /^[【（(]([^【】（）()]+)[】）)]/.exec(heading);
  const title = (quoted?.[1] || quoted?.[2] || bracket?.[1] || "").trim();
  if (/^(?:(?:19|20)\d{2}|4K|2160P|1080P|HDR|REMUX|DV|电影|剧集|电视剧|动漫|剧情|资源)$/i.test(title)) {
    return "";
  }
  return isPlausibleHeading(title) ? title : "";
}
function pickSearchDisplayTitle(primaryText, fallbackText = "") {
  for (const src of [primaryText, fallbackText]) {
    for (const rawLine of String(src || "").split(/\r?\n/)) {
      const candidate = extractHeadingCandidate(rawLine.trim());
      if (candidate) return candidate;
    }
  }
  const firstLine = (String(primaryText || "").trim() || String(fallbackText || "").trim()).split(/\r?\n/, 1)[0];
  const cleaned = cleanMediaTitle(firstLine);
  if (cleaned.title) return cleaned.title;
  const chars = Array.from(firstLine);
  return chars.length > MAX_SEARCH_TITLE_CHARS ? `${chars.slice(0, MAX_SEARCH_TITLE_CHARS - 1).join("")}…` : chars.join("");
}
function buildSearchHit({ rawLink, title, password = "", channel = "", datetime = "", detailText = "" }) {
  const fixedLink = String(rawLink || "").replace(/pan\.qoark\.cn\//gi, "pan.quark.cn/");
  const parsed = parseShareLink(fixedLink, password);
  if (!parsed) return null;
  const cleanDetail = String(detailText || title || "").replace(/https?:\/\/[^\s<>"'，。]+/gi, " ");
  const resolvedPassword = parsed.password || PASSWORD_RE.exec(cleanDetail)?.[1] || "";
  const displayTitle = pickSearchDisplayTitle(title, cleanDetail) || `${providerLabel(parsed.provider)}资源`;
  const cleaned = cleanMediaTitle(displayTitle);
  const fallbackYear = cleaned.year || cleanMediaTitle(cleanDetail).year || 0;
  const shareKey = canonicalShareKey(parsed.provider, parsed.shareId);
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
    warning: detectReleaseWarning(cleanDetail)
  };
}
function extractBalancedMessageTextBlocks(segmentHtml) {
  const blocks = [];
  const openRe = /<div\b[^>]*class=["'][^"']*\btgme_widget_message_text\b[^"']*["'][^>]*>/gi;
  let openMatch;
  while ((openMatch = openRe.exec(segmentHtml)) !== null) {
    const contentStart = openMatch.index + openMatch[0].length;
    const divTagRe = /<\/?div\b[^>]*>/gi;
    divTagRe.lastIndex = contentStart;
    let depth = 1;
    let endIdx = -1;
    let tagMatch;
    while ((tagMatch = divTagRe.exec(segmentHtml)) !== null) {
      if (tagMatch[0].startsWith("</")) {
        depth -= 1;
        if (depth === 0) {
          endIdx = tagMatch.index;
          openRe.lastIndex = tagMatch.index + tagMatch[0].length;
          break;
        }
      } else if (!tagMatch[0].endsWith("/>")) {
        depth += 1;
      }
    }
    if (endIdx >= contentStart) {
      blocks.push(segmentHtml.slice(contentStart, endIdx));
    }
  }
  return blocks;
}
function extractTelegramBeforeCursor(channel, html) {
  let oldest = Infinity;
  const target = String(channel || "").toLowerCase();
  for (const match of String(html || "").matchAll(/\bdata-post=["']([A-Za-z0-9_]+)\/(\d+)["']/g)) {
    if (!target || match[1].toLowerCase() === target) {
      const id = Number(match[2]);
      if (Number.isSafeInteger(id) && id > 0) oldest = Math.min(oldest, id);
    }
  }
  return Number.isSafeInteger(oldest) && oldest > 1 ? oldest : 0;
}
function parseTelegramChannelHtml(channel, html) {
  const rawHtml = String(html || "");
  if (!rawHtml) return [];
  const hasWraps = rawHtml.includes("tgme_widget_message_wrap");
  const messageSegments = hasWraps ? rawHtml.split("tgme_widget_message_wrap").slice(1) : [rawHtml];
  const items = [];
  for (const segment of messageSegments) {
    const textBlocks = extractBalancedMessageTextBlocks(segment);
    if (textBlocks.length === 0) continue;
    const bodyHtml = hasWraps && textBlocks.length > 1 ? textBlocks[textBlocks.length - 1] : textBlocks.join("\n");
    const datetime = /<time\b[^>]*datetime=["']([^"']+)["']/i.exec(segment)?.[1] || "";
    const plainLines = decodeHtmlText(bodyHtml).split(/\n/).map((l) => l.trim()).filter(Boolean);
    const fallbackTitle = pickSearchDisplayTitle(
      plainLines.find((line) => !/https?:\/\//i.test(line)) || ""
    );
    const resources = [];
    let current = { title: "", lines: [], shares: [] };
    for (const rawLine of bodyHtml.split(/<br\s*\/?>|\n/i)) {
      const display = decodeHtmlText(rawLine);
      const beforeLink = decodeHtmlText(rawLine.split(/<a\b|https?:\/\//i, 1)[0]);
      const cleanedLead = beforeLink.replace(/^[^\p{L}\p{N}]+/u, "");
      const isSpecLine = TG_DETAIL_PREFIX_RE.test(cleanedLead) || TG_SPEC_LINE_RE.test(cleanedLead);
      const candidateTitle = !isSpecLine ? extractHeadingCandidate(beforeLink) : "";
      if (candidateTitle && (!current.title || current.shares.length > 0 || TITLE_PREFIX_RE.test(beforeLink))) {
        if (current.shares.length > 0) {
          resources.push(current);
          current = { title: "", lines: [], shares: [] };
        }
        current.title = candidateTitle;
      }
      if (display) current.lines.push(display);
      const lineUrls = /* @__PURE__ */ new Set([
        ...Array.from(rawLine.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi), (m) => decodeHtmlText(m[1])),
        ...display.match(/https?:\/\/[^\s<>"'，。]+/gi) || []
      ]);
      for (const u of lineUrls) {
        const parsed = parseShareLink(`${display} ${u}`);
        if (parsed) {
          current.shares.push({
            rawUrl: parsed.rawUrl,
            password: parsed.password || PASSWORD_RE.exec(display)?.[1] || ""
          });
        }
      }
    }
    if (current.shares.length > 0) {
      resources.push(current);
    } else if (resources.length > 0 && current.lines.length > 0) {
      resources[resources.length - 1].lines.push(...current.lines);
    }
    for (const entry of resources) {
      const blockText = entry.lines.join("\n");
      const blockPassword = PASSWORD_RE.exec(blockText)?.[1] || "";
      for (const share of entry.shares) {
        const hit = buildSearchHit({
          rawLink: share.rawUrl,
          title: entry.title || fallbackTitle,
          password: share.password || blockPassword,
          channel,
          datetime,
          detailText: blockText
        });
        if (hit) items.push(hit);
      }
    }
  }
  return items;
}
function readGlobalCooldown() {
  try {
    const res = host?.kv?.get?.(KV_TG_UNREACHABLE, { scope: "global" });
    if (res?.found) return Number(res.value || 0);
  } catch {
  }
  return 0;
}
function writeGlobalCooldown(untilMs) {
  try {
    if (untilMs > 0) {
      host?.kv?.set?.(KV_TG_UNREACHABLE, untilMs, {
        scope: "global",
        ttlSec: TG_UNREACHABLE_COOLDOWN_SEC
      });
    } else {
      host?.kv?.delete?.(KV_TG_UNREACHABLE, { scope: "global" });
    }
  } catch {
  }
}
function buildMelostRequest(keyword, pageNum, timeoutMs = 3500) {
  const q = normalizeEnglishTitleCase(keyword);
  return {
    url: "https://www.melost.cn/v1/search/disk",
    method: "POST",
    timeoutMs,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "Mozilla/5.0"
    },
    body: { q, page: pageNum, size: 40 }
  };
}
function buildWpysRequest(keyword, timeoutMs = 2600) {
  return {
    url: `https://wpys.cc/s/${encodeURIComponent(keyword)}.html`,
    method: "GET",
    timeoutMs,
    headers: { "User-Agent": SEARCH_UA, Referer: "https://wpys.cc/" }
  };
}
function parseWpysHtml(html) {
  const src = String(html || "");
  if (!src) return [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const chunks = src.split(/<div\s+class="item"[^>]*>/i);
  const reCopy = /copyText\(\s*\$event\s*,\s*'((?:\\'|[^'])*)'\s*,\s*'((?:\\'|[^'])*)'\s*,\s*'((?:\\'|[^'])*)'\s*\)/;
  const reTime = /<div\s+class="type\s+time"[^>]*>\s*(\d{4}-\d{2}-\d{2})\s*<\/div>/i;
  for (let i = 1; i < chunks.length; i++) {
    const chunk = chunks[i];
    const cm = chunk.match(reCopy);
    if (!cm) continue;
    const rawTitle = decodeHtmlText(cm[1].replace(/\\'/g, "'")).replace(
      /(?:-(?:夸克|百度|阿里|迅雷|UC|115|光鸭)(?:网盘资源)?)+$/i,
      ""
    );
    const rawLink = decodeHtmlText(cm[2].replace(/\\'/g, "'")).trim();
    const rawPwd = decodeHtmlText(cm[3].replace(/\\'/g, "'")).replace(/#+$/, "").trim();
    const tm = chunk.match(reTime);
    const datetime = tm ? `${tm[1]}T00:00:00+08:00` : "";
    const hit = buildSearchHit({
      rawLink,
      title: rawTitle,
      password: rawPwd,
      channel: "云搜",
      datetime,
      detailText: rawTitle
    });
    if (hit && !seen.has(hit.shareKey)) {
      seen.add(hit.shareKey);
      out.push(hit);
    }
  }
  return out;
}
function parseMelostPayload(payload, pageNum) {
  const rows = Array.isArray(payload?.data?.list) ? payload.data.list : [];
  const items = [];
  const seen = /* @__PURE__ */ new Set();
  for (const row of rows) {
    const rawTitle = decodeHtmlText(row?.disk_name || row?.title || "");
    const filesText = decodeHtmlText(Array.isArray(row?.files) ? row.files.join("\n") : row?.files || "");
    const exts = Array.from(filesText.matchAll(/\.([a-z0-9]{2,5})\s*$/gim), (m) => m[1].toLowerCase());
    if (exts.length > 0 && exts.every((ext) => NON_VIDEO_ONLY_EXT_RE.test(ext))) {
      continue;
    }
    const rawDate = String(row?.update_time || row?.shared_time || "").trim();
    const datetime = rawDate.replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})$/, "$1T$2+08:00");
    const firstVideoLine = filesText.split(/\r?\n/).map((l) => l.trim().replace(/^file:\s*/i, "")).find((l) => isVideoFilename(l));
    const videoHint = firstVideoLine ? firstVideoLine.split(/[/\\]/).pop().replace(/\.[a-z0-9]+$/i, "").replace(/[\s._-]+(?:S\d+E\d+|2160P|1080P|720P|4K)\b.*/i, "").replace(/[._]+/g, " ") : "";
    const hit = buildSearchHit({
      rawLink: row?.link || row?.url || "",
      title: pickSearchDisplayTitle(rawTitle, videoHint),
      password: row?.disk_pass || row?.password || "",
      channel: "Melost",
      datetime,
      detailText: `${rawTitle}
${filesText}`
    });
    if (hit && !seen.has(hit.shareKey)) {
      seen.add(hit.shareKey);
      items.push(hit);
    }
  }
  return {
    items,
    hasMore: rows.length >= 40 && pageNum < 10
  };
}
function buildPansouRequest(pansouUrl, keyword, timeoutMs = 3800) {
  const base = String(pansouUrl || "").trim().replace(/\/+$/, "");
  return {
    url: `${base}/api/search?kw=${encodeURIComponent(keyword)}&res=merge`,
    timeoutMs
  };
}
function parsePansouPayload(data) {
  const mergedObj = data?.data?.merged_by_type;
  const list = mergedObj && typeof mergedObj === "object" ? Object.values(mergedObj).flat() : Array.isArray(data?.data) ? data.data : Array.isArray(data?.items) ? data.items : [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const row of list) {
    const note = decodeHtmlText(row?.note || "");
    const title = decodeHtmlText(row?.title || "");
    const hit = buildSearchHit({
      rawLink: row?.url || row?.link || "",
      title: pickSearchDisplayTitle(title, note),
      password: row?.password || "",
      channel: row?.source || "PanSou",
      datetime: row?.datetime || "",
      detailText: `${title}
${note}`
    });
    if (hit && !seen.has(hit.shareKey)) {
      seen.add(hit.shareKey);
      out.push(hit);
    }
  }
  return out;
}
function mergeDuplicateHit(existing, incoming) {
  const next = { ...existing };
  if (!next.password && incoming.password) {
    next.password = incoming.password;
    next.link = incoming.link;
  } else if (incoming.link && /115\.com\//i.test(incoming.link) && !/115\.com\//i.test(next.link) && (!next.password || incoming.password)) {
    next.link = incoming.link;
  }
  if (!next.size && incoming.size) next.size = incoming.size;
  if (!next.warning && incoming.warning) next.warning = incoming.warning;
  if ((incoming.datetime || "") > (next.datetime || "")) next.datetime = incoming.datetime;
  if (incoming.tags?.length) {
    const mergedTags = [.../* @__PURE__ */ new Set([...next.tags || [], ...incoming.tags])].slice(0, 4);
    next.tags = mergedTags;
  }
  if ((!next.title || next.title.endsWith("资源")) && incoming.title) {
    next.title = incoming.title;
    next.cleanTitle = incoming.cleanTitle || incoming.title;
  }
  return next;
}
function computeQualityScore(item) {
  let score = 0;
  const tags = new Set(item.tags || []);
  if (tags.has("4K")) score += 40;
  else if (tags.has("1080P")) score += 20;
  if (tags.has("REMUX")) score += 25;
  if (tags.has("杜比视界")) score += 18;
  else if (tags.has("HDR")) score += 12;
  if (tags.has("全景声")) score += 10;
  if (tags.has("内封简繁") || tags.has("中字")) score += 8;
  if (tags.has("国粤双语")) score += 6;
  if (tags.has("60fps") || tags.has("高码")) score += 5;
  if (item.warning) score -= 35;
  const bytes = parseSizeToBytes(item.size);
  if (bytes > 0) {
    score += Math.min(15, Math.round(bytes / (4 * 1024 ** 3)));
  }
  return score;
}
function computeRelevanceScore(item, keyword) {
  const q = String(keyword || "").trim().toLowerCase();
  if (!q) return 0;
  const t = String(item.cleanTitle || item.title || "").toLowerCase();
  let score = 0;
  if (t === q) score += 60;
  else if (t.startsWith(q)) score += 35;
  else if (t.includes(q)) score += 20;
  if (item.verified) score += 15;
  if (!item.warning) score += 10;
  return score + Math.round(computeQualityScore(item) * 0.4);
}
function sortCloudSearchResults(items, sort = "default", keyword = "") {
  const list = [...items || []];
  if (sort === "latest") {
    list.sort((a, b) => String(b.datetime || "").localeCompare(String(a.datetime || "")));
    return list;
  }
  if (sort === "quality") {
    list.sort(
      (a, b) => computeQualityScore(b) - computeQualityScore(a) || parseSizeToBytes(b.size) - parseSizeToBytes(a.size) || String(b.datetime || "").localeCompare(String(a.datetime || ""))
    );
    return list;
  }
  list.sort(
    (a, b) => computeRelevanceScore(b, keyword) - computeRelevanceScore(a, keyword) || String(b.datetime || "").localeCompare(String(a.datetime || ""))
  );
  return list;
}
var MAX_BATCH_REQUESTS = 8;
var EARLY_STOP_HIT_COUNT = 30;
function buildTelegramChannelRequest(channel, keyword, pageNum, tgBeforeIn, timeoutMs) {
  const beforeParam = pageNum > 1 && tgBeforeIn?.[channel] ? `&before=${encodeURIComponent(String(tgBeforeIn[channel]))}` : "";
  return {
    url: `https://t.me/s/${encodeURIComponent(channel)}?q=${encodeURIComponent(keyword)}${beforeParam}`,
    timeoutMs,
    headers: { "User-Agent": "Mozilla/5.0" }
  };
}
async function searchCloudResources({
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
  transferredByShareKey = null
}) {
  const q = String(keyword || "").trim();
  const pageNum = Math.max(1, Number(page) || 1);
  if (!q) {
    return { items: [], hasMore: false, nextCursor: null };
  }
  const allByKey = /* @__PURE__ */ new Map();
  const byKey = /* @__PURE__ */ new Map();
  const sourceErrors = [];
  let successes = 0;
  let failures = 0;
  let tgCooldownSkipped = false;
  const nextCursor = { melost: false, tgBefore: /* @__PURE__ */ Object.create(null) };
  const deadline = Date.now() + 3500;
  const collect = (list) => {
    for (const rawItem of list || []) {
      if (!rawItem || !rawItem.shareKey) continue;
      if (isNonVideoNoiseItem(rawItem, q)) continue;
      if (typeof isDeadLink === "function" && isDeadLink(rawItem.driveType, rawItem.shareId)) {
        continue;
      }
      const prevAll = allByKey.get(rawItem.shareKey);
      allByKey.set(rawItem.shareKey, prevAll ? mergeDuplicateHit(prevAll, rawItem) : { ...rawItem });
      if (driveFilter && driveFilter !== "all" && rawItem.driveType !== driveFilter) continue;
      const existing = byKey.get(rawItem.shareKey);
      byKey.set(rawItem.shareKey, existing ? mergeDuplicateHit(existing, rawItem) : { ...rawItem });
    }
  };
  const usePansou = Boolean(String(pansouUrl || "").trim() && pageNum === 1);
  const useMelost = Boolean(enableMelost && pageNum <= 10 && (pageNum === 1 || cursor?.melost !== false));
  const useSupplements = Boolean(enableMelost && pageNum === 1);
  const tgBeforeIn = cursor?.tgBefore && typeof cursor.tgBefore === "object" ? cursor.tgBefore : {};
  let tgChannels = [];
  const cooldownUntil = enableTelegram ? readGlobalCooldown() : 0;
  if (enableTelegram && pageNum <= 5 && (pageNum === 1 || Object.keys(tgBeforeIn).length > 0)) {
    if (cooldownUntil > Date.now()) {
      tgCooldownSkipped = true;
    } else {
      tgChannels = parseTelegramChannelList(telegramChannels).filter(
        (ch) => pageNum === 1 || Number.isSafeInteger(Number(tgBeforeIn[ch])) && Number(tgBeforeIn[ch]) > 1
      );
    }
  }
  const wave1Entries = [];
  if (usePansou) {
    wave1Entries.push({ kind: "pansou", req: buildPansouRequest(pansouUrl, q, 2800) });
  }
  if (useMelost) {
    wave1Entries.push({ kind: "melost", req: buildMelostRequest(q, pageNum, 2500) });
  }
  if (useSupplements) {
    wave1Entries.push({ kind: "wpys", req: buildWpysRequest(q, 1800) });
  }
  const tgWave1Count = Math.max(0, MAX_BATCH_REQUESTS - wave1Entries.length);
  const tgWave1 = tgChannels.slice(0, tgWave1Count);
  for (const ch of tgWave1) {
    wave1Entries.push({
      kind: "tg",
      channel: ch,
      req: buildTelegramChannelRequest(ch, q, pageNum, tgBeforeIn, 2e3)
    });
  }
  let tgTotalOk = 0;
  let tgTotalFail = 0;
  let tgLastErr = "";
  let tgTripped = false;
  const processTgResponse = async (channel, res) => {
    if (!res || !res.ok) {
      tgTotalFail += 1;
      if (!tgLastErr) tgLastErr = res?.error || `HTTP ${res?.status || 0}`;
      return { ok: false, netFail: !res || !res.status };
    }
    const body = typeof res.text === "function" ? await res.text() : res.body || "";
    tgTotalOk += 1;
    if (body) {
      const beforeCursor = extractTelegramBeforeCursor(channel, body);
      if (pageNum < 5 && beforeCursor > 1 && (pageNum === 1 || beforeCursor < Number(tgBeforeIn[channel] || Infinity))) {
        nextCursor.tgBefore[channel] = beforeCursor;
      }
      collect(parseTelegramChannelHtml(channel, body));
    }
    return { ok: true, netFail: false };
  };
  if (wave1Entries.length > 0) {
    const wave1Responses = await host.fetch(wave1Entries.map((e) => e.req));
    let tgWave1Ok = 0;
    let tgWave1NetFail = 0;
    for (let i = 0; i < wave1Entries.length; i++) {
      const entry = wave1Entries[i];
      const res = wave1Responses?.[i];
      if (entry.kind === "pansou") {
        if (!res || !res.ok) {
          failures += 1;
          const rawMsg = res?.error || `PanSou HTTP ${res?.status || 0}`;
          const msg = /private\/local host|blocked by sandbox/i.test(rawMsg) ? "盘搜地址指向内网 IP，请填写公网 HTTPS/HTTP 域名地址" : rawMsg;
          sourceErrors.push(`PanSou: ${msg}`);
          host?.log?.warn?.("pansou search failed", { error: msg });
        } else {
          try {
            const data = typeof res.json === "function" ? await res.json() : JSON.parse(res.body || "null");
            collect(parsePansouPayload(data));
            successes += 1;
          } catch (err) {
            failures += 1;
            const msg = String(err?.message || err);
            sourceErrors.push(`PanSou: ${msg}`);
            host?.log?.warn?.("pansou parse failed", { error: msg });
          }
        }
      } else if (entry.kind === "melost") {
        if (!res || !res.ok) {
          failures += 1;
          const msg = res?.error || `Melost HTTP ${res?.status || 0}`;
          sourceErrors.push(`Melost: ${msg}`);
          host?.log?.warn?.("melost search failed", { error: msg });
        } else {
          try {
            const payload = typeof res.json === "function" ? await res.json() : JSON.parse(res.body || "null");
            const melostRes = parseMelostPayload(payload, pageNum);
            collect(melostRes.items);
            nextCursor.melost = Boolean(melostRes.hasMore);
            successes += 1;
          } catch (err) {
            failures += 1;
            const msg = String(err?.message || err);
            sourceErrors.push(`Melost: ${msg}`);
            host?.log?.warn?.("melost parse failed", { error: msg });
          }
        }
      } else if (entry.kind === "wpys") {
        if (res && res.ok) {
          try {
            const html = typeof res.text === "function" ? await res.text() : res.body || "";
            const wHits = parseWpysHtml(html);
            if (wHits.length > 0) {
              collect(wHits);
              successes += 1;
            }
          } catch {
          }
        }
      } else if (entry.kind === "tg") {
        const outcome = await processTgResponse(entry.channel, res);
        if (outcome.ok) tgWave1Ok += 1;
        if (outcome.netFail) tgWave1NetFail += 1;
      }
    }
    if (tgWave1.length > 0 && tgWave1Ok === 0 && tgWave1NetFail === tgWave1.length) {
      tgTripped = true;
      writeGlobalCooldown(Date.now() + TG_UNREACHABLE_COOLDOWN_MS);
      host?.log?.warn?.("Telegram 频道不可达，启用 5 分钟冷却熔断", {
        keyword: q,
        error: tgLastErr || "network unreachable"
      });
    }
  }
  const remainingTg = !tgTripped && allByKey.size < EARLY_STOP_HIT_COUNT ? tgChannels.slice(tgWave1.length) : [];
  for (let i = 0; i < remainingTg.length; i += MAX_BATCH_REQUESTS) {
    if (allByKey.size >= EARLY_STOP_HIT_COUNT) break;
    const remainingMs = deadline - Date.now();
    if (remainingMs < 700) break;
    const batch = remainingTg.slice(i, i + MAX_BATCH_REQUESTS);
    const batchesLeft = Math.max(1, Math.ceil((remainingTg.length - i) / MAX_BATCH_REQUESTS));
    const timeoutMs = Math.max(800, Math.min(2e3, Math.floor(remainingMs / batchesLeft)));
    const responses = await host.fetch(
      batch.map((ch) => buildTelegramChannelRequest(ch, q, pageNum, tgBeforeIn, timeoutMs))
    );
    let batchOk = 0;
    let batchNetFail = 0;
    for (let idx = 0; idx < batch.length; idx++) {
      const outcome = await processTgResponse(batch[idx], responses?.[idx]);
      if (outcome.ok) batchOk += 1;
      if (outcome.netFail) batchNetFail += 1;
    }
    if (batchOk === 0 && batchNetFail === batch.length) {
      tgTripped = true;
      writeGlobalCooldown(Date.now() + TG_UNREACHABLE_COOLDOWN_MS);
      host?.log?.warn?.("Telegram 频道不可达，启用 5 分钟冷却熔断", {
        keyword: q,
        error: tgLastErr || "network unreachable"
      });
      break;
    }
  }
  if (tgTotalOk > 0) {
    if (cooldownUntil > 0) writeGlobalCooldown(0);
    successes += 1;
  } else if (tgTotalFail > 0) {
    failures += 1;
    sourceErrors.push(`Telegram: ${tgLastErr || "连接超时"}`);
  }
  if (failures > 0 && successes === 0) {
    const detail = sourceErrors.join("；");
    throw new Error(detail ? `网盘搜索源暂时不可用（${detail}）` : "网盘搜索源暂时不可用");
  }
  const driveCounts = { all: allByKey.size, quark: 0, "115": 0, guangya: 0 };
  for (const hit of allByKey.values()) {
    if (hit.driveType && Object.prototype.hasOwnProperty.call(driveCounts, hit.driveType)) {
      driveCounts[hit.driveType] += 1;
    }
  }
  let items = Array.from(byKey.values());
  if (transferredByShareKey instanceof Map && transferredByShareKey.size > 0) {
    items = items.map((it) => {
      const matched = transferredByShareKey.get(it.shareKey);
      if (!matched) return it;
      return {
        ...it,
        transferred: true,
        transferredId: matched.id,
        mediaId: matched.mediaId || 0,
        mediaItemType: matched.mediaItemType || ""
      };
    });
  }
  const sorted = sortCloudSearchResults(items, sort, q);
  const hasMoreTg = Object.keys(nextCursor.tgBefore || {}).length > 0;
  const hasMore = Boolean(nextCursor.melost || hasMoreTg);
  return {
    items: sorted.slice(0, 120),
    hasMore,
    nextCursor: hasMore ? nextCursor : null,
    tgCooldownSkipped,
    driveCounts
  };
}

// src/backend.mjs
var KV_LEGACY_ACCOUNTS = "accounts:v2";
var KV_ACCOUNT_PREFIX = "account:v2:";
var KV_LEGACY_TRANSFERRED = "transferred:v2";
var KV_TRANSFERRED_INDEX = "transferred:index:v2";
var KV_TRANSFERRED_ITEM_PREFIX = "transferred:item:";
var KV_FID_REMAP_PREFIX = "fidremap:";
var KV_QR_PREFIX = "qr:";
var KV_DEADLINK_PREFIX = "deadlink:";
var DEADLINK_TTL_SEC = 86400;
var PROVIDER_DIR_NAMES = new Set(Object.values(PROVIDER_LABELS));
function isSameProviderAccount(provider, accA, accB) {
  if (!accA || !accB || typeof accA !== "object" || typeof accB !== "object") return false;
  const uidA = String(accA.userId || accA.uid || "").trim();
  const uidB = String(accB.userId || accB.uid || "").trim();
  if (uidA && uidB) return uidA === uidB;
  const nickA = String(accA.nickname || "").trim();
  const nickB = String(accB.nickname || "").trim();
  if (uidA || uidB) {
    if (nickA && nickB && nickA === nickB) return true;
    return false;
  }
  if (nickA && nickB) return nickA === nickB;
  const idA = resolveAccountIdentity(provider, accA);
  const idB = resolveAccountIdentity(provider, accB);
  return Boolean(idA && idB && idA === idB);
}
function isRecordOwnedByAccount(record, provider, account) {
  if (!record || !account) return false;
  if (String(record.provider || "") !== String(provider || "")) return false;
  const recAccId = String(record.accountId || "").trim();
  const curAccId = resolveAccountIdentity(provider, account);
  if (!recAccId) return true;
  if (curAccId && recAccId === curAccId) return true;
  const nick = String(account.nickname || "").trim();
  if (nick && recAccId === `${provider}:nick:${nick}`) return true;
  const uid = String(account.userId || account.uid || "").trim();
  if (uid && recAccId === `${provider}:${uid}`) return true;
  return false;
}
function readUserKv(key, fallback = null) {
  const res = host.kv.get(key, { scope: "user" });
  return res?.found ? res.value : fallback;
}
function writeUserKv(key, value, ttlSec) {
  host.kv.set(key, value, ttlSec ? { scope: "user", ttlSec } : { scope: "user" });
}
function deleteUserKv(key) {
  host.kv.delete(key, { scope: "user" });
}
function accountKvKey(provider) {
  return `${KV_ACCOUNT_PREFIX}${provider}`;
}
function getProviderAccount(provider) {
  if (!isSupportedProvider(provider)) return null;
  const direct = readUserKv(accountKvKey(provider), null);
  if (direct && typeof direct === "object") return direct;
  const legacyMap = readUserKv(KV_LEGACY_ACCOUNTS, null);
  if (legacyMap && typeof legacyMap === "object" && legacyMap[provider]) {
    const migrated = legacyMap[provider];
    writeUserKv(accountKvKey(provider), migrated);
    return migrated;
  }
  return null;
}
function mergeProviderAccountPreservedFields(provider, prev, accountData) {
  const next = { ...accountData };
  if (!prev || typeof prev !== "object") return next;
  const sameAccount = isSameProviderAccount(provider, prev, next);
  if (!sameAccount) return next;
  if (!next.userId && prev.userId) {
    next.userId = prev.userId;
  }
  if (provider === "115") {
    if (!next.transferRootCid && prev.transferRootCid) {
      next.transferRootCid = prev.transferRootCid;
      next.transferRootName = prev.transferRootName || "";
    }
  } else if (provider === "quark") {
    if (!next.transferRootFid && prev.transferRootFid) {
      next.transferRootFid = prev.transferRootFid;
      next.transferRootName = prev.transferRootName || "";
    }
  } else if (provider === "guangya") {
    if (!next.transferRootId && prev.transferRootId) {
      next.transferRootId = prev.transferRootId;
      next.transferRootName = prev.transferRootName || "";
    }
    if (!next.refreshToken && prev.refreshToken) {
      next.refreshToken = prev.refreshToken;
    }
  }
  return next;
}
function saveAccount(provider, accountData) {
  const prev = getProviderAccount(provider);
  const next = mergeProviderAccountPreservedFields(provider, prev, accountData);
  writeUserKv(accountKvKey(provider), next);
  const legacyMap = readUserKv(KV_LEGACY_ACCOUNTS, null);
  if (legacyMap && typeof legacyMap === "object" && provider in legacyMap) {
    delete legacyMap[provider];
    if (Object.keys(legacyMap).length === 0) deleteUserKv(KV_LEGACY_ACCOUNTS);
    else writeUserKv(KV_LEGACY_ACCOUNTS, legacyMap);
  }
  return toAccountStatus(provider, next);
}
function patchAccount(provider, patch) {
  const latest = getProviderAccount(provider);
  if (!latest) return null;
  return saveAccount(provider, { ...latest, ...patch });
}
setQuarkCookieUpdater((nextCookie) => {
  patchAccount("quark", { cookie: nextCookie });
});
function removeProviderAccount(provider) {
  deleteUserKv(accountKvKey(provider));
  const legacyMap = readUserKv(KV_LEGACY_ACCOUNTS, null);
  if (legacyMap && typeof legacyMap === "object" && provider in legacyMap) {
    delete legacyMap[provider];
    if (Object.keys(legacyMap).length === 0) deleteUserKv(KV_LEGACY_ACCOUNTS);
    else writeUserKv(KV_LEGACY_ACCOUNTS, legacyMap);
  }
}
function getAccountStatuses() {
  return PROVIDERS.map((p) => toAccountStatus(p, getProviderAccount(p)));
}
function deadLinkKey(provider, shareId) {
  const key = canonicalShareKey(provider, shareId);
  return key ? `${KV_DEADLINK_PREFIX}${key}` : "";
}
function isShareDeadLink(provider, shareId) {
  const key = deadLinkKey(provider, shareId);
  if (!key) return false;
  try {
    return Boolean(host.kv.get(key, { scope: "global" })?.found);
  } catch {
    return false;
  }
}
function markShareDeadLink(provider, shareId, reason = "") {
  const key = deadLinkKey(provider, shareId);
  if (!key) return;
  try {
    host.kv.set(key, { reason: String(reason || "dead"), at: Date.now() }, { scope: "global", ttlSec: DEADLINK_TTL_SEC });
  } catch {
  }
}
var RE_RETRYABLE_SHARE_ERROR = /密码|提取码|访问码|接收码|口令|登[录陆]|凭证|账号|权限|cookie|token|password|passcode|access\s*code|receive_code|原盘|ISO|压缩包|限流|频繁|网络|超时|临时|暂时|稍后|繁忙|维护|服务端|服务器|网关|timeout|timed\s*out|rate\s*limit|too\s*many\s*requests|temporar|service\s*unavailable|\b(?:401|403|408|429|5\d\d|5xx)\b/i;
var RE_DEAD_SHARE_ERROR = /已失效|不存在|已取消|已删除|已撤销|违规|无法访问|分享链接无效|分享内没有(?:可转存|可接收|文件)|没有可生成\s*STRM|未找到可播放的视频|expired|not\s*found|removed|revoked|cancelled/i;
function shouldMarkDeadLinkOnError(errMessage) {
  const msg = String(errMessage || "").trim();
  if (!msg || RE_RETRYABLE_SHARE_ERROR.test(msg)) return false;
  return RE_DEAD_SHARE_ERROR.test(msg);
}
function transferredItemKey(id) {
  return `${KV_TRANSFERRED_ITEM_PREFIX}${id}`;
}
function migrateLegacyTransferredOnce() {
  const legacy = readUserKv(KV_LEGACY_TRANSFERRED, null);
  if (!Array.isArray(legacy) || legacy.length === 0) {
    if (legacy !== null) deleteUserKv(KV_LEGACY_TRANSFERRED);
    return;
  }
  const ids = [];
  for (const item of legacy) {
    if (!item?.id) continue;
    writeUserKv(transferredItemKey(item.id), item);
    ids.push(String(item.id));
  }
  if (typeof host.kv.list !== "function") {
    const prevIdx = readUserKv(KV_TRANSFERRED_INDEX, []);
    writeUserKv(KV_TRANSFERRED_INDEX, [.../* @__PURE__ */ new Set([...ids, ...Array.isArray(prevIdx) ? prevIdx : []])]);
  }
  deleteUserKv(KV_LEGACY_TRANSFERRED);
}
function saveTransferredRecord(record) {
  if (!record?.id) return;
  migrateLegacyTransferredOnce();
  writeUserKv(transferredItemKey(record.id), record);
  if (typeof host.kv.list !== "function") {
    const idx = readUserKv(KV_TRANSFERRED_INDEX, []);
    const nextIdx = [String(record.id), ...(Array.isArray(idx) ? idx : []).filter((x) => x !== String(record.id))];
    writeUserKv(KV_TRANSFERRED_INDEX, nextIdx.slice(0, 500));
  }
}
function removeTransferredRecordKv(id) {
  deleteUserKv(transferredItemKey(id));
  if (typeof host.kv.list !== "function") {
    const idx = readUserKv(KV_TRANSFERRED_INDEX, []);
    if (Array.isArray(idx)) writeUserKv(KV_TRANSFERRED_INDEX, idx.filter((x) => x !== String(id)));
  }
}
function listRawTransferredRecords() {
  migrateLegacyTransferredOnce();
  if (typeof host.kv.list === "function") {
    const items = [];
    let cursor = "";
    for (let page = 0; page < 10; page++) {
      const res = host.kv.list({
        scope: "user",
        prefix: KV_TRANSFERRED_ITEM_PREFIX,
        limit: 100,
        ...cursor ? { cursor } : {}
      });
      for (const entry of res?.items || []) {
        if (entry?.value && typeof entry.value === "object") items.push(entry.value);
      }
      if (!res?.nextCursor) break;
      cursor = res.nextCursor;
    }
    items.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
    return items;
  }
  const idx = readUserKv(KV_TRANSFERRED_INDEX, []);
  if (!Array.isArray(idx)) return [];
  const out = [];
  for (const id of idx) {
    const rec = readUserKv(transferredItemKey(id), null);
    if (rec && typeof rec === "object") out.push(rec);
  }
  out.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
  return out;
}
function normalizeRelPath(p) {
  return String(p || "").replace(/^\/+/, "").replace(/\/+/g, "/").trim();
}
function extractTopFolderUnderBase(strmPath, baseDir) {
  const safeBase = normalizeRelPath(sanitizeRelDir(baseDir) || "云盘影视");
  const norm = normalizeRelPath(strmPath);
  if (!norm) return safeBase;
  if (norm.startsWith(`${safeBase}/`)) {
    const rest = norm.slice(safeBase.length + 1);
    const parts2 = rest.split("/").filter(Boolean);
    if (parts2.length >= 3 && PROVIDER_DIR_NAMES.has(parts2[0])) {
      return `${safeBase}/${parts2[0]}/${parts2[1]}`;
    }
    if (parts2.length >= 2) {
      return `${safeBase}/${parts2[0]}`;
    }
    return safeBase;
  }
  const parts = norm.split("/").filter(Boolean);
  return parts.length >= 2 ? parts.slice(0, -1).join("/") : norm;
}
function detectProviderFromRelPath(relPath, baseDir) {
  const safeBase = normalizeRelPath(sanitizeRelDir(baseDir) || "云盘影视");
  const norm = normalizeRelPath(relPath);
  if (!norm.startsWith(`${safeBase}/`)) return "";
  const firstSeg = norm.slice(safeBase.length + 1).split("/")[0] || "";
  for (const [prov, label] of Object.entries(PROVIDER_LABELS)) {
    if (label === firstSeg) return prov;
  }
  return "";
}
function scanDiskStrmInventory(baseDir) {
  if (typeof host.userHome?.list !== "function") return null;
  const safeBase = sanitizeRelDir(baseDir) || "云盘影视";
  let topEntries;
  try {
    topEntries = host.userHome.list(safeBase);
  } catch {
    return { strmFiles: /* @__PURE__ */ new Map(), folderGroups: /* @__PURE__ */ new Map() };
  }
  if (!Array.isArray(topEntries)) return { strmFiles: /* @__PURE__ */ new Map(), folderGroups: /* @__PURE__ */ new Map() };
  const strmFiles = /* @__PURE__ */ new Map();
  const folderGroups = /* @__PURE__ */ new Map();
  const MAX_SCAN_DEPTH = 5;
  const queue = [{ dir: safeBase, entries: topEntries, depth: 0 }];
  while (queue.length > 0) {
    const current = queue.shift();
    for (const entry of current.entries || []) {
      const name = String(entry?.name || "").trim();
      if (!name || name.startsWith(".")) continue;
      const entryPath = normalizeRelPath(entry?.path || `${current.dir}/${name}`);
      if (!entry.isDir) {
        if (name.toLowerCase().endsWith(".strm")) {
          const folderPath = extractTopFolderUnderBase(entryPath, safeBase);
          const info = {
            path: entryPath,
            name,
            folderPath,
            modifiedAt: Number(entry.modifiedAt || 0)
          };
          strmFiles.set(entryPath, info);
          if (!folderGroups.has(folderPath)) folderGroups.set(folderPath, []);
          folderGroups.get(folderPath).push(info);
        }
      } else if (current.depth < MAX_SCAN_DEPTH) {
        let children = [];
        try {
          children = host.userHome.list(entryPath) || [];
        } catch {
          children = [];
        }
        if (Array.isArray(children) && children.length > 0) {
          queue.push({ dir: entryPath, entries: children, depth: current.depth + 1 });
        }
      }
    }
  }
  return { strmFiles, folderGroups };
}
function parseFolderDisplayMeta(folderName) {
  const raw = String(folderName || "").trim();
  const tmdbMatch = raw.match(/\{tmdb-(\d+)\}/i);
  const tmdbId = tmdbMatch ? Number(tmdbMatch[1]) : 0;
  const withoutTmdb = raw.replace(/\s*\{tmdb-\d+\}\s*/gi, "").trim();
  const yearMatch = withoutTmdb.match(/\((\d{4})\)\s*$/);
  const year = yearMatch ? Number(yearMatch[1]) : 0;
  const title = withoutTmdb.replace(/\s*\(\d{4}\)\s*$/, "").trim() || raw;
  return { title, year, tmdbId };
}
function extractSeasonsFromFiles(files) {
  const seasons = /* @__PURE__ */ new Set();
  for (const f of files || []) {
    const p = String(f?.strmPath || "");
    const m1 = /\/Season\s+0*(\d+)\//i.exec(p);
    if (m1) {
      const n = Number(m1[1]);
      if (n > 0) seasons.add(n);
    }
    const m2 = /\bS0*(\d{1,2})E\d{1,3}\b/i.exec(p);
    if (m2) {
      const n = Number(m2[1]);
      if (n > 0) seasons.add(n);
    }
  }
  return [...seasons].sort((a, b) => a - b);
}
function computeRecordSubfolders(files, baseDir) {
  const safeBase = normalizeRelPath(sanitizeRelDir(baseDir) || "云盘影视");
  const groups = /* @__PURE__ */ new Map();
  for (const f of files || []) {
    if (!f?.strmPath) continue;
    const folderPath = extractTopFolderUnderBase(f.strmPath, safeBase);
    if (!groups.has(folderPath)) groups.set(folderPath, []);
    groups.get(folderPath).push(f);
  }
  const out = [];
  for (const [folderPath, list] of groups.entries()) {
    const leafName = folderPath === safeBase ? safeBase : folderPath.split("/").pop() || folderPath;
    const meta = parseFolderDisplayMeta(leafName);
    const seasons = extractSeasonsFromFiles(list);
    const isTv = seasons.length > 0 || list.some(
      (f) => /\/Season\s+\d+\//i.test(String(f.strmPath || "")) || /\bS\d{2}E\d{2}\b/i.test(String(f.strmPath || ""))
    );
    out.push({
      folderPath,
      folderName: leafName,
      title: meta.title,
      year: meta.year,
      tmdbId: meta.tmdbId,
      mediaType: isTv ? "tv" : "movie",
      seasons,
      sampleStrmPath: normalizeRelPath(list[0]?.strmPath || ""),
      fileCount: list.length
    });
  }
  return out;
}
function attachItemSubfolders(items, baseDir) {
  return (items || []).map((item) => ({
    ...item,
    subfolders: computeRecordSubfolders(item?.files, baseDir)
  }));
}
var HYDRATE_PATH_BATCH_SIZE = 95;
var MAX_HYDRATE_SAMPLE_PATHS = 475;
function hydrateItemsWithHostMedia(items, baseDir = "云盘影视") {
  const withSubfolders = attachItemSubfolders(items, baseDir);
  if (!Array.isArray(withSubfolders) || withSubfolders.length === 0 || typeof host.ext?.media?.list !== "function") {
    return withSubfolders;
  }
  const queryPathSet = /* @__PURE__ */ new Set();
  const queryPaths = [];
  const addSamplePath = (rawPath) => {
    const norm = normalizeRelPath(rawPath);
    if (!norm || queryPathSet.has(norm) || queryPaths.length >= MAX_HYDRATE_SAMPLE_PATHS) return;
    queryPathSet.add(norm);
    queryPaths.push(norm);
  };
  for (const item of withSubfolders) {
    if (item?.files?.[0]?.strmPath) addSamplePath(item.files[0].strmPath);
    for (const sub of item?.subfolders || []) {
      if (sub?.sampleStrmPath) addSamplePath(sub.sampleStrmPath);
    }
  }
  if (queryPaths.length === 0) return withSubfolders;
  const hitByPath = /* @__PURE__ */ new Map();
  for (let offset = 0; offset < queryPaths.length; offset += HYDRATE_PATH_BATCH_SIZE) {
    const batchPaths = queryPaths.slice(offset, offset + HYDRATE_PATH_BATCH_SIZE);
    let mediaPage;
    try {
      mediaPage = host.ext.media.list({ paths: batchPaths, limit: 100 });
    } catch {
      if (offset === 0) return withSubfolders;
      break;
    }
    for (const m of mediaPage?.items || []) {
      if (!m?.id) continue;
      const mPath = normalizeRelPath(m.path || "");
      if (!mPath || hitByPath.has(mPath)) continue;
      const isEpisode = String(m.itemType || "") === "Episode";
      const targetMediaId = isEpisode && Number(m.seriesId) > 0 ? Number(m.seriesId) : Number(m.id);
      const targetType = isEpisode && Number(m.seriesId) > 0 ? "Series" : String(m.itemType || "Movie");
      const hostTmdbId = Number(isEpisode ? m.topTmdbId || m.parentTmdbId || m.tmdbId || 0 : m.tmdbId || m.topTmdbId || m.parentTmdbId || 0) || 0;
      const hostTitle = isEpisode ? String(m.seriesTitle || "") : String(m.title || "");
      const hostOriginalTitle = isEpisode ? "" : String(m.originalTitle || "");
      const hostYear = Number(m.productionYear || 0) || 0;
      const hit = {
        mediaId: targetMediaId,
        episodeMediaId: isEpisode ? Number(m.id) : 0,
        mediaItemType: targetType,
        hostTmdbId,
        hostTitle,
        hostOriginalTitle,
        hostYear,
        poster: String(m.poster || "")
      };
      hitByPath.set(mPath, hit);
      hitByPath.set(`/${mPath}`, hit);
    }
  }
  return withSubfolders.map((item) => {
    const subfolders = (item.subfolders || []).map((sub) => {
      const sh = sub.sampleStrmPath ? hitByPath.get(sub.sampleStrmPath) : null;
      return sh ? {
        ...sub,
        mediaId: sh.mediaId,
        episodeMediaId: sh.episodeMediaId,
        mediaItemType: sh.mediaItemType,
        hostTmdbId: sh.hostTmdbId,
        hostTitle: sh.hostTitle,
        hostOriginalTitle: sh.hostOriginalTitle,
        hostYear: sh.hostYear,
        poster: sh.poster || ""
      } : sub;
    });
    const firstPath = normalizeRelPath(item?.files?.[0]?.strmPath || "");
    const hit = firstPath && hitByPath.get(firstPath) || subfolders.find((s) => Number(s.mediaId || 0) > 0) || null;
    return hit ? {
      ...item,
      subfolders,
      mediaId: hit.mediaId,
      episodeMediaId: hit.episodeMediaId || 0,
      mediaItemType: hit.mediaItemType,
      hostTmdbId: hit.hostTmdbId || 0,
      hostTitle: hit.hostTitle || "",
      hostOriginalTitle: hit.hostOriginalTitle || "",
      hostYear: hit.hostYear || 0,
      poster: hit.poster || item.poster || ""
    } : { ...item, subfolders };
  });
}
function buildImportedDriveMediaCatalog(reconciledList) {
  const byKey = /* @__PURE__ */ new Map();
  const addEntry = (provider, recId, entry) => {
    const mediaId = Number(entry?.mediaId || 0);
    if (!isSupportedProvider(provider) || mediaId <= 0) return;
    const key = `${provider}:${mediaId}`;
    let existing = byKey.get(key);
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
        poster: String(entry.poster || "")
      };
      byKey.set(key, existing);
    }
    if (!existing.tmdbId && (entry.hostTmdbId || entry.tmdbId)) {
      existing.tmdbId = Number(entry.hostTmdbId || entry.tmdbId) || 0;
    }
    if (!existing.year && (entry.hostYear || entry.year)) {
      existing.year = Number(entry.hostYear || entry.year) || 0;
    }
    if (!existing.poster && entry.poster) {
      existing.poster = String(entry.poster);
    }
    for (const rawTitle of [entry.hostTitle, entry.title, entry.hostOriginalTitle]) {
      const t = String(rawTitle || "").trim();
      if (t && !existing.titles.includes(t)) existing.titles.push(t);
    }
    for (const s of entry.seasons || []) {
      const n = Number(s);
      if (n > 0 && !existing.seasons.includes(n)) existing.seasons.push(n);
    }
  };
  for (const rec of reconciledList || []) {
    const provider = String(rec?.provider || "").trim();
    if (!isSupportedProvider(provider)) continue;
    const subs = Array.isArray(rec.subfolders) ? rec.subfolders : [];
    if (subs.length > 0) {
      for (const sub of subs) {
        const effectiveSub = subs.length === 1 && !sub.mediaId && rec.mediaId ? { ...sub, mediaId: rec.mediaId, mediaItemType: rec.mediaItemType, hostTmdbId: rec.hostTmdbId, hostTitle: rec.hostTitle, hostOriginalTitle: rec.hostOriginalTitle, hostYear: rec.hostYear, poster: rec.poster } : sub;
        addEntry(provider, rec.id, effectiveSub);
        if (subs.length === 1 && rec.title) {
          addEntry(provider, rec.id, { ...effectiveSub, title: rec.title });
        }
      }
    } else if (Number(rec.mediaId || 0) > 0) {
      addEntry(provider, rec.id, { ...rec, seasons: extractSeasonsFromFiles(rec.files) });
    }
  }
  return [...byKey.values()];
}
function isRecordVisibleForCurrentAccounts(rec, activeAccountsByProvider) {
  if (!rec || typeof rec !== "object") return false;
  if (rec.hiddenByAccountSwitch) return false;
  const prov = String(rec.provider || "").trim();
  if (!prov || !isSupportedProvider(prov)) return true;
  const recAccId = String(rec.accountId || "").trim();
  const curAcc = activeAccountsByProvider.get(prov) || null;
  if (!recAccId) {
    return true;
  }
  if (!curAcc) return false;
  return isRecordOwnedByAccount(rec, prov, curAcc);
}
function getReconciledTransferredList(settings) {
  const rawRecords = listRawTransferredRecords();
  const activeAccountsByProvider = new Map(
    PROVIDERS.map((p) => [p, getProviderAccount(p)])
  );
  const inventory = scanDiskStrmInventory(settings.strmBaseDir);
  if (!inventory) {
    if (typeof host.userHome?.stat === "function") {
      const kept = [];
      for (const rec of rawRecords) {
        if (!isRecordVisibleForCurrentAccounts(rec, activeAccountsByProvider)) {
          continue;
        }
        const liveFiles = (rec.files || []).filter((f) => {
          try {
            return Boolean(host.userHome.stat(f.strmPath));
          } catch {
            return false;
          }
        });
        if (liveFiles.length === 0) {
          removeTransferredRecordKv(rec.id);
          continue;
        }
        if (liveFiles.length !== (rec.files || []).length) {
          const updated = { ...rec, files: liveFiles, fileCount: liveFiles.length };
          saveTransferredRecord(updated);
          kept.push(updated);
        } else {
          kept.push(rec);
        }
      }
      return hydrateItemsWithHostMedia(kept, settings.strmBaseDir);
    }
    return hydrateItemsWithHostMedia(
      rawRecords.filter((rec) => isRecordVisibleForCurrentAccounts(rec, activeAccountsByProvider)),
      settings.strmBaseDir
    );
  }
  const coveredPaths = /* @__PURE__ */ new Set();
  const reconciled = [];
  for (const rec of rawRecords) {
    const recFiles = Array.isArray(rec.files) ? rec.files : [];
    if (!isRecordVisibleForCurrentAccounts(rec, activeAccountsByProvider)) {
      for (const f of recFiles) {
        if (f?.strmPath) coveredPaths.add(normalizeRelPath(f.strmPath));
      }
      continue;
    }
    const liveFiles = recFiles.filter((f) => inventory.strmFiles.has(normalizeRelPath(f?.strmPath)));
    if (liveFiles.length === 0) {
      removeTransferredRecordKv(rec.id);
      continue;
    }
    for (const f of liveFiles) coveredPaths.add(normalizeRelPath(f.strmPath));
    if (liveFiles.length !== recFiles.length) {
      const updated = { ...rec, files: liveFiles, fileCount: liveFiles.length };
      saveTransferredRecord(updated);
      reconciled.push(updated);
    } else {
      reconciled.push(rec);
    }
  }
  for (const [folderPath, strmList] of inventory.folderGroups.entries()) {
    const uncovered = strmList.filter((s) => !coveredPaths.has(s.path));
    if (uncovered.length === 0) continue;
    let detectedProvider = detectProviderFromRelPath(folderPath, settings.strmBaseDir);
    const diskFiles = uncovered.map((s) => {
      let fid = "";
      if (typeof host.userHome?.read === "function") {
        try {
          const parsed = parseStrmSignedParams(host.userHome.read(s.path));
          if (parsed?.provider && !detectedProvider) detectedProvider = parsed.provider;
          if (parsed?.fid) fid = parsed.fid;
        } catch {
        }
      }
      return { fid, filename: s.name, strmPath: s.path };
    });
    const leafName = folderPath.split("/").pop() || folderPath;
    const meta = parseFolderDisplayMeta(leafName);
    const isTv = uncovered.some((s) => /\/Season\s+\d+\//i.test(s.path) || /\bS\d{2}E\d{2}\b/i.test(s.name));
    const latestMod = uncovered.reduce((mx, s) => Math.max(mx, s.modifiedAt || 0), 0);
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
      fromDiskScan: true
    });
  }
  reconciled.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
  return hydrateItemsWithHostMedia(reconciled, settings.strmBaseDir);
}
function normalizeLibDirPath(raw) {
  const clean = sanitizeRelDir(raw);
  return clean ? `/${clean}` : "/";
}
function isSameOrAncestorPath(ancestorPath, childPath) {
  const anc = normalizeLibDirPath(ancestorPath);
  const ch = normalizeLibDirPath(childPath);
  return anc === "/" || anc === ch || ch.startsWith(`${anc}/`);
}
function ensureAndScanCloudLibrary(settings) {
  try {
    return host.ext.library.ensureAndScan({
      name: settings.cloudLibraryName,
      path: settings.strmBaseDir
    });
  } catch (err) {
    if (typeof host.ext?.library?.list === "function" && typeof host.ext?.library?.scan === "function") {
      try {
        const libs = host.ext.library.list() || [];
        const targetPath = normalizeLibDirPath(settings.strmBaseDir);
        const covering = libs.filter((l) => l?.id && isSameOrAncestorPath(l.path || "", targetPath)).sort((a, b) => String(b.path || "").length - String(a.path || "").length)[0];
        if (covering) {
          host.ext.library.scan(Number(covering.id));
          return covering;
        }
      } catch (fallbackErr) {
        host.log.warn("parent library scan fallback failed", {
          error: String(fallbackErr?.message || fallbackErr)
        });
      }
    }
    throw err;
  }
}
function findLiveLocalTransferredRecord(provider, shareId, settings, currentAccount = null) {
  const wantKey = canonicalShareKey(provider, shareId);
  if (!wantKey) return null;
  const activeAcc = currentAccount || getProviderAccount(provider);
  const rawRecords = listRawTransferredRecords();
  let inventory = null;
  for (const rec of rawRecords) {
    if (rec?.hiddenByAccountSwitch) continue;
    if (canonicalShareKey(rec?.provider, rec?.shareId) !== wantKey) continue;
    if (rec?.accountId && activeAcc && !isRecordOwnedByAccount(rec, provider, activeAcc)) continue;
    const files = Array.isArray(rec.files) ? rec.files : [];
    if (files.length === 0) continue;
    let liveFiles = [];
    if (typeof host.userHome?.stat === "function") {
      liveFiles = files.filter((f) => {
        const rel = normalizeRelPath(f?.strmPath);
        if (!rel) return false;
        try {
          return Boolean(host.userHome.stat(rel));
        } catch {
          return false;
        }
      });
    } else {
      if (!inventory) inventory = scanDiskStrmInventory(settings.strmBaseDir);
      if (inventory) {
        liveFiles = files.filter((f) => inventory.strmFiles.has(normalizeRelPath(f?.strmPath)));
      }
    }
    if (liveFiles.length > 0) {
      return { ...rec, files: liveFiles, fileCount: liveFiles.length };
    }
  }
  return null;
}
function waitForHydratedMedia(record, settings, checkCancelled, maxPolls = 10, pollIntervalMs = 350) {
  let hydrated = hydrateItemsWithHostMedia([record], settings.strmBaseDir)[0] || record;
  if (Number(hydrated?.mediaId || 0) > 0) return hydrated;
  if (typeof host.ext?.media?.list !== "function" || typeof host.sleep !== "function") {
    return hydrated;
  }
  for (let i = 0; i < maxPolls; i++) {
    checkCancelled?.();
    host.sleep(pollIntervalMs);
    hydrated = hydrateItemsWithHostMedia([record], settings.strmBaseDir)[0] || record;
    if (Number(hydrated?.mediaId || 0) > 0) return hydrated;
  }
  return hydrated;
}
function containsHan(s) {
  return /[\u4e00-\u9fff]/.test(String(s || ""));
}
function candidateYear(c) {
  const py = Number(c?.ProductionYear || c?.year || 0);
  if (py > 0) return py;
  const rd = String(c?.ReleaseDate || c?.releaseDate || "");
  if (rd.length >= 4) {
    const y = Number(rd.slice(0, 4));
    if (Number.isFinite(y) && y > 0) return y;
  }
  return 0;
}
function normalizeMatchTitle(s) {
  return normalizeTitleSymbols(String(s || "")).replace(/[^\p{L}\p{N}]+/gu, "").trim().toLowerCase();
}
function isExactTitleCandidate(c, normQuery) {
  if (!normQuery) return false;
  const t = normalizeMatchTitle(c?.Title || c?.title || "");
  const ot = normalizeMatchTitle(c?.OriginalTitle || c?.originalTitle || "");
  return t && t === normQuery || ot && ot === normQuery;
}
function pickBestTmdbCandidate(candidates, wantYear, rawTitle, queryTitle = "") {
  const wantsBonus = isBonusOrAdFile(rawTitle);
  const filtered = candidates.filter((c) => {
    if (wantsBonus) return true;
    const t = String(c?.Title || c?.title || "");
    const ot = String(c?.OriginalTitle || c?.originalTitle || "");
    return !isBonusOrAdFile(t) && !isBonusOrAdFile(ot);
  });
  if (filtered.length === 0) return null;
  const normQuery = normalizeMatchTitle(queryTitle);
  if (wantYear > 0) {
    if (normQuery) {
      const exactTitleAndYear = filtered.find(
        (c) => candidateYear(c) === wantYear && isExactTitleCandidate(c, normQuery)
      );
      if (exactTitleAndYear) return exactTitleAndYear;
    }
    const exact = filtered.find((c) => candidateYear(c) === wantYear);
    if (exact) return exact;
    if (normQuery) {
      const exactTitleNearYear = filtered.find((c) => {
        const y = candidateYear(c);
        return y > 0 && Math.abs(y - wantYear) <= 1 && isExactTitleCandidate(c, normQuery);
      });
      if (exactTitleNearYear) return exactTitleNearYear;
    }
    const near = filtered.find((c) => {
      const y = candidateYear(c);
      return y > 0 && Math.abs(y - wantYear) <= 1;
    });
    if (near) return near;
  }
  if (normQuery) {
    const exactTitle = filtered.find((c) => isExactTitleCandidate(c, normQuery));
    if (exactTitle) return exactTitle;
  }
  return filtered[0];
}
function resolveTmdbMetadata({ rawTitle, year = 0, kind = "movie", fallbackTitle = "" }) {
  const cleaned = cleanMediaTitle(rawTitle);
  const baseTitle = cleaned.title || String(rawTitle || "").trim();
  const baseYear = year || cleaned.year || 0;
  const queries = [];
  const addQuery = (q) => {
    const t = String(q || "").replace(/^[ \-_·.|丨｜/:：]+|[ \-_·.|丨｜/:：]+$/g, "").trim();
    if (t && !queries.some((ex) => ex.toLowerCase() === t.toLowerCase())) queries.push(t);
  };
  const seasonStripped = stripSeasonSuffix(baseTitle);
  const hasLaterSeason = kind === "tv" && (extractSeasonFromText(rawTitle) >= 2 || seasonStripped && seasonStripped !== baseTitle);
  if (kind === "tv" && seasonStripped && seasonStripped !== baseTitle) addQuery(seasonStripped);
  addQuery(baseTitle);
  if (seasonStripped) {
    const fields = seasonStripped.split(/\s+/).filter(Boolean);
    if (fields.length >= 2 && containsHan(fields[0]) && !containsHan(fields[1])) addQuery(fields[0]);
    if (kind === "tv") {
      const colonIdx = seasonStripped.search(/[:：]/);
      if (colonIdx > 0) {
        const prefix = seasonStripped.slice(0, colonIdx).trim();
        if ([...prefix].length >= 2) addQuery(prefix);
      }
    }
  }
  if (fallbackTitle) addQuery(cleanMediaTitle(fallbackTitle).title || fallbackTitle);
  const searchYear = kind === "tv" && hasLaterSeason ? 0 : baseYear;
  for (const q of queries) {
    const attemptYears = searchYear > 0 ? [searchYear, 0] : [0];
    for (const y of attemptYears) {
      try {
        const resolved = host.ext.media.resolveMetadata({ title: q, year: y > 0 ? y : void 0, kind });
        if (!Array.isArray(resolved) || resolved.length === 0) continue;
        const sameKind = resolved.filter((c) => {
          const ck = String(c?.Kind || c?.mediaType || "").toLowerCase();
          return !ck || ck === kind;
        });
        const picked = pickBestTmdbCandidate(sameKind, y, rawTitle, q);
        if (!picked) continue;
        return {
          title: String(picked.Title || picked.title || picked.OriginalTitle || q),
          year: candidateYear(picked) || baseYear,
          tmdbId: Number(picked.ID || picked.tmdbId || 0) || 0,
          mediaType: kind
        };
      } catch (err) {
        host.log.warn("resolveMetadata fallback", { query: q, error: String(err?.message || err) });
      }
    }
  }
  return { title: baseTitle, year: baseYear, tmdbId: 0, mediaType: kind };
}
function ensureUserHomeDir(relDir) {
  const parts = String(relDir || "").split("/").filter(Boolean);
  let acc = "";
  for (const part of parts) {
    acc = acc ? `${acc}/${part}` : part;
    host.userHome.mkdir(acc);
  }
}
function ensureUniqueVariantTarget(baseArgs, usedPaths) {
  let target = buildStrmTarget(baseArgs);
  if (!usedPaths || !usedPaths.has(target.path)) {
    usedPaths?.add(target.path);
    return target;
  }
  const stemHint = fileStem(baseArgs.originalFilename || "");
  for (let seq = 2; seq <= 999; seq++) {
    const nextVariant = baseArgs.variantLabel ? `${baseArgs.variantLabel} ${seq}` : stemHint && seq === 2 ? stemHint : `Part ${seq}`;
    target = buildStrmTarget({ ...baseArgs, variantLabel: nextVariant });
    if (!usedPaths.has(target.path)) {
      usedPaths.add(target.path);
      return target;
    }
  }
  usedPaths.add(target.path);
  return target;
}
function writeStrmEntry(provider, settings, {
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
  existingPathByFid = null
}) {
  const fidKey = String(video?.fid || "").trim();
  if (fidKey && skipExistingFids?.has(fidKey)) {
    const knownPath = existingPathByFid?.get(fidKey);
    if (knownPath) usedPaths?.add(knownPath);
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
      variantLabel
    });
    if (predicted?.path) usedPaths?.add(predicted.path);
    return null;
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
      variantLabel
    },
    usedPaths
  );
  const signedUrl = host.serve.signUrl(
    "stream",
    { provider, fid: video.fid },
    { pathSuffix: target.streamSuffix, permanent: true }
  );
  ensureUserHomeDir(target.dir);
  host.userHome.write(target.path, signedUrl + "\n");
  return {
    fid: video.fid,
    filename: video.filename,
    strmPath: target.path,
    streamSuffix: target.streamSuffix
  };
}
function writeMovieCollection(provider, settings, shareTitle, cleanedHint, videos, checkCancelled, usedPaths, onFileWritten, options = null) {
  const skipExistingFids = options?.skipExistingFids || null;
  const existingPathByFid = options?.existingPathByFid || null;
  const skipTmdbLookup = Boolean(options?.skipTmdbLookup);
  const entries = videos.map((v) => {
    const mv = extractMovieIdentityForVideo(v);
    return { video: v, primaryTitle: mv.title, year: mv.year };
  });
  entries.sort((a, b) => {
    if (a.year !== b.year) {
      if (a.year === 0) return 1;
      if (b.year === 0) return -1;
      return a.year - b.year;
    }
    return naturalCompare(a.video.filename, b.video.filename);
  });
  let activeLookupKeys = null;
  if (skipExistingFids && skipExistingFids.size > 0) {
    activeLookupKeys = /* @__PURE__ */ new Set();
    for (const entry of entries) {
      const fidKey = String(entry.video?.fid || "").trim();
      if (!fidKey || !skipExistingFids.has(fidKey)) {
        activeLookupKeys.add(`${entry.primaryTitle.toLowerCase()}|${entry.year}`);
      }
    }
  }
  const lookupCache = /* @__PURE__ */ new Map();
  const resolvedEntries = [];
  let firstMeta = null;
  for (const entry of entries) {
    checkCancelled();
    const key = `${entry.primaryTitle.toLowerCase()}|${entry.year}`;
    if (activeLookupKeys && !activeLookupKeys.has(key)) {
      continue;
    }
    let meta = lookupCache.get(key);
    if (!meta) {
      meta = skipTmdbLookup ? {
        title: entry.primaryTitle || cleanedHint || shareTitle,
        year: entry.year,
        tmdbId: 0,
        mediaType: "movie"
      } : resolveTmdbMetadata({
        rawTitle: entry.primaryTitle || cleanedHint || shareTitle,
        year: entry.year,
        kind: "movie"
      });
      lookupCache.set(key, meta);
    }
    if (!firstMeta) firstMeta = meta;
    const effectiveTitle = meta.title || entry.primaryTitle || cleanedHint || shareTitle;
    const movieGroupKey = `${effectiveTitle.toLowerCase()}|${meta.year || 0}|${meta.tmdbId || 0}`;
    resolvedEntries.push({ entry, meta, effectiveTitle, movieGroupKey });
  }
  const groupedIndices = /* @__PURE__ */ new Map();
  resolvedEntries.forEach((re, idx) => {
    if (!groupedIndices.has(re.movieGroupKey)) groupedIndices.set(re.movieGroupKey, []);
    groupedIndices.get(re.movieGroupKey).push(idx);
  });
  const variantByIdx = new Array(resolvedEntries.length).fill("");
  for (const indices of groupedIndices.values()) {
    if (indices.length > 1) {
      const labels = allocateMovieVariantLabels(indices.map((i) => resolvedEntries[i].entry.video));
      indices.forEach((entryIdx, k) => {
        variantByIdx[entryIdx] = labels[k];
      });
    }
  }
  const writtenFiles = [];
  for (let i = 0; i < resolvedEntries.length; i++) {
    checkCancelled();
    const { entry, meta, effectiveTitle } = resolvedEntries[i];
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
      existingPathByFid
    });
    if (written) {
      writtenFiles.push(written);
      onFileWritten?.(written);
    }
  }
  return {
    writtenFiles,
    title: cleanedHint || firstMeta?.title || shareTitle,
    year: firstMeta?.year || 0,
    tmdbId: firstMeta?.tmdbId || 0,
    mediaType: "movie"
  };
}
function writeSingleGroup(provider, settings, mode, hintTitle, fallbackFileTitle, preferredYear, videos, checkCancelled, usedPaths, onFileWritten, options = null) {
  const skipExistingFids = options?.skipExistingFids || null;
  const existingPathByFid = options?.existingPathByFid || null;
  const skipTmdbLookup = Boolean(options?.skipTmdbLookup);
  const meta = skipTmdbLookup ? (() => {
    const cleaned = cleanMediaTitle(hintTitle);
    return {
      title: cleaned.title || String(hintTitle || "").trim(),
      year: preferredYear || cleaned.year || 0,
      tmdbId: 0,
      mediaType: mode === "tv" ? "tv" : "movie"
    };
  })() : resolveTmdbMetadata({
    rawTitle: hintTitle,
    year: preferredYear,
    kind: mode === "tv" ? "tv" : "movie",
    fallbackTitle: fallbackFileTitle
  });
  const ordered = [...videos];
  if (mode === "tv") {
    ordered.sort((a, b) => {
      const ea = extractSeasonEpisodeClassified(a.filename, a.relDir || "");
      const eb = extractSeasonEpisodeClassified(b.filename, b.relDir || "");
      const sa = ea.season || 1;
      const sb = eb.season || 1;
      if (sa !== sb) return sa - sb;
      if (ea.episode !== eb.episode) {
        if (ea.episode <= 0) return 1;
        if (eb.episode <= 0) return -1;
        return ea.episode - eb.episode;
      }
      return naturalCompare(a.filename, b.filename);
    });
  } else {
    ordered.sort((a, b) => naturalCompare(a.filename, b.filename));
  }
  let variantLabels = new Array(ordered.length).fill("");
  const episodePlan = [];
  if (mode !== "tv") {
    variantLabels = allocateMovieVariantLabels(ordered);
  } else {
    const epBuckets = /* @__PURE__ */ new Map();
    for (let i = 0; i < ordered.length; i++) {
      const v = ordered[i];
      const se = extractSeasonEpisodeClassified(v.filename, v.relDir || "");
      const season = se.season || 1;
      const ep = se.episode <= 0 ? i + 1 : se.episode;
      episodePlan.push({ season, ep });
      const key = `${season}:${ep}`;
      if (!epBuckets.has(key)) epBuckets.set(key, []);
      epBuckets.get(key).push(i);
    }
    for (const indices of epBuckets.values()) {
      if (indices.length > 1) {
        const labels = allocateMovieVariantLabels(indices.map((idx) => ordered[idx]));
        indices.forEach((idx, k) => {
          variantLabels[idx] = labels[k];
        });
      }
    }
  }
  const writtenFiles = [];
  for (let i = 0; i < ordered.length; i++) {
    checkCancelled();
    const v = ordered[i];
    const season = mode === "tv" ? episodePlan[i].season : 1;
    const ep = mode === "tv" ? episodePlan[i].ep : 0;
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
      existingPathByFid
    });
    if (written) {
      writtenFiles.push(written);
      onFileWritten?.(written);
    }
  }
  return {
    writtenFiles,
    title: meta.title || hintTitle,
    year: meta.year,
    tmdbId: meta.tmdbId,
    mediaType: mode === "tv" ? "tv" : "movie"
  };
}
function writeClassifiedVideosGroup(provider, settings, shareTitle, videos, checkCancelled, usedPaths, onFileWritten, options = null) {
  const classified = classifyTransferVideos(shareTitle, videos);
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
    );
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
    );
    return {
      writtenFiles: [...mvOut.writtenFiles, ...tvOut.writtenFiles],
      title: classified.cleanedHint || mvOut.title || shareTitle,
      year: mvOut.year || tvOut.year,
      tmdbId: mvOut.tmdbId || tvOut.tmdbId,
      mediaType: "movie"
    };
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
    );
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
    options
  );
}
function stripShareHashSuffix(dirTitle) {
  const title = String(dirTitle || "").trim();
  const suffix = /_([a-z0-9-]+)$/i.exec(title);
  if (suffix && (/^[a-f0-9]{6,}$/i.test(suffix[1]) || /^[a-z]{6,8}$/i.test(suffix[1]) || /[a-z]/i.test(suffix[1]) && /\d/.test(suffix[1]) && suffix[1].length >= 5)) {
    return title.slice(0, suffix.index) || title;
  }
  return title;
}
var POSTER_CACHE_TTL_SEC = 86400;
var SEARCH_CACHE_TTL_SEC = 300;
var MAX_POSTER_LOOKUPS_PER_SEARCH = 15;
function readCacheJson(key) {
  if (typeof host.cache?.get !== "function") return null;
  try {
    const res = host.cache.get(key);
    if (!res || !res.found || !res.value) return null;
    return JSON.parse(res.value);
  } catch {
    return null;
  }
}
function writeCacheJson(key, value, ttlSec = POSTER_CACHE_TTL_SEC) {
  if (typeof host.cache?.put !== "function") return;
  try {
    host.cache.put(key, JSON.stringify(value), { ttlSec });
  } catch {
  }
}
var POSTER_TITLE_PREFIX_RE = /^(?:(?:资源|影片|影视|电影|剧集|动漫|动画|综艺|节目)?(?:名称|片名|标题|资源名|剧名)|影视|电影|剧集|电视剧|连续剧|网剧|短剧|动漫|动画|番剧|国漫|日漫|综艺|纪录片|美剧|韩剧|日剧|港剧|台剧|泰剧|英剧)\s*[:：]\s*/;
var LEADING_SYMBOL_RE = /^[^\p{L}\p{N}]+/u;
function stripTitleDecorAndPrefix(text) {
  return String(text || "").trim().replace(LEADING_SYMBOL_RE, "").replace(POSTER_TITLE_PREFIX_RE, "").replace(LEADING_SYMBOL_RE, "").replace(POSTER_TITLE_PREFIX_RE, "").trim();
}
function extractPosterQueryVariants(rawTitle, fallbackTitle = "") {
  const stripped = stripTitleDecorAndPrefix(rawTitle || fallbackTitle || "");
  const cleaned = cleanMediaTitle(stripped || fallbackTitle || "");
  const base = stripTitleDecorAndPrefix(cleaned.title || fallbackTitle || "").replace(/\s+/g, " ").trim();
  const variants = [];
  const push = (t) => {
    const s = String(t || "").trim();
    if (s && s.length >= 2 && !variants.includes(s)) variants.push(s);
  };
  push(base);
  const bilingualLead = /^([\u4e00-\u9fff0-9：:·\-]+)\s+[A-Za-z\u3040-\u30ff\uac00-\ud7af]/.exec(base);
  if (bilingualLead?.[1]) {
    push(bilingualLead[1]);
  }
  if (base.includes(" ")) {
    push(base.split(" ")[0]);
  }
  return { variants, year: Number(cleaned.year) || 0 };
}
var RE_MULTI_MOVIE_COLLECTION = /(?:合集|部曲|\d+\s*[-~至]\s*\d+\s*部)/i;
function posterCacheKey(title, year = 0) {
  const norm = String(title || "").trim().toLowerCase();
  return year > 0 ? `cloud:poster:v2:${norm}:${year}` : `cloud:poster:v2:${norm}`;
}
function readPosterCache(title, year = 0) {
  if (year > 0) {
    const exact = readCacheJson(posterCacheKey(title, year));
    if (exact && typeof exact === "object" && exact.poster) return exact;
  }
  const generic = readCacheJson(posterCacheKey(title, 0));
  if (generic && typeof generic === "object" && generic.poster) {
    if (!year || !generic.year || Number(generic.year) === Number(year)) return generic;
  }
  return null;
}
function resolvePosterMetaForTitle(rawTitle, year = 0, fallbackTitle = "") {
  const { variants, year: parsedYear } = extractPosterQueryVariants(rawTitle, fallbackTitle);
  const isCollection = RE_MULTI_MOVIE_COLLECTION.test(String(rawTitle || ""));
  const wantYear = isCollection ? 0 : Number(year || parsedYear) || 0;
  const primaryTitle = variants[0] || "";
  if (!primaryTitle) return { poster: "", displayTitle: "", year: wantYear, tmdbId: 0 };
  for (const queryTitle of variants) {
    const cached = readPosterCache(queryTitle, wantYear);
    if (cached) {
      return {
        poster: String(cached.poster || ""),
        displayTitle: String(cached.displayTitle || queryTitle),
        year: Number(cached.year || wantYear) || 0,
        tmdbId: Number(cached.tmdbId || 0) || 0
      };
    }
  }
  let poster = "";
  let displayTitle = primaryTitle;
  let resolvedYear = wantYear;
  let resolvedTmdbId = 0;
  const primaryHasHan = containsHan(primaryTitle);
  const normPrimary = normalizeMatchTitle(primaryTitle);
  if (typeof host.ext?.media?.resolveMetadata === "function") {
    for (const queryTitle of variants) {
      try {
        const candidates = host.ext.media.resolveMetadata({ title: queryTitle, year: wantYear || void 0 }) || [];
        const best = pickBestTmdbCandidate(candidates, wantYear, rawTitle || queryTitle, queryTitle);
        if (best) {
          const bestPoster = String(best.PosterURL || best.posterUrl || best.poster || "");
          if (bestPoster) {
            poster = bestPoster;
            resolvedTmdbId = Number(best.ID || best.tmdbId || 0) || 0;
            const candidateTitle = String(best.Title || best.title || "");
            if (candidateTitle) {
              if (!primaryHasHan || normalizeMatchTitle(candidateTitle) === normPrimary) {
                displayTitle = candidateTitle;
              }
            }
            const bestYear = candidateYear(best);
            if (bestYear) resolvedYear = bestYear;
            const cachedPayload = { poster, displayTitle, year: resolvedYear, tmdbId: resolvedTmdbId };
            writeCacheJson(posterCacheKey(queryTitle, wantYear), cachedPayload, POSTER_CACHE_TTL_SEC);
            if (wantYear > 0 && !readPosterCache(queryTitle, 0)) {
              writeCacheJson(posterCacheKey(queryTitle, 0), cachedPayload, POSTER_CACHE_TTL_SEC);
            }
            break;
          }
        }
      } catch {
      }
    }
  }
  const entry = { poster, displayTitle, year: resolvedYear, tmdbId: resolvedTmdbId };
  writeCacheJson(posterCacheKey(primaryTitle, wantYear), entry, poster ? POSTER_CACHE_TTL_SEC : 3600);
  return entry;
}
function enrichItemsFromPosterCacheOnly(items, fallbackKeyword = "") {
  if (!Array.isArray(items) || items.length === 0) return [];
  const memo = /* @__PURE__ */ new Map();
  return items.map((item) => {
    const rawTitle = String(item?.title || "").trim();
    const isCollection = RE_MULTI_MOVIE_COLLECTION.test(rawTitle);
    const { variants, year: parsedYear } = extractPosterQueryVariants(rawTitle, fallbackKeyword);
    const keyYear = isCollection ? 0 : Number(item?.year || parsedYear) || 0;
    const primaryTitle = variants[0] || rawTitle;
    const memoKey = `${primaryTitle.toLowerCase()}|${keyYear}`;
    let meta = null;
    for (const v of variants) {
      const hit = memo.get(`${v.toLowerCase()}|${keyYear}`);
      if (hit && hit.poster) {
        meta = hit;
        break;
      }
    }
    if (!meta) {
      meta = memo.get(memoKey) || null;
    }
    if (!meta) {
      for (const v of variants) {
        const cached = readPosterCache(v, keyYear);
        if (cached) {
          meta = {
            poster: String(cached.poster || ""),
            displayTitle: String(cached.displayTitle || v),
            year: Number(cached.year || keyYear) || 0,
            tmdbId: Number(cached.tmdbId || 0) || 0
          };
          break;
        }
      }
      if (!meta) {
        meta = { poster: "", displayTitle: primaryTitle, year: keyYear, tmdbId: 0 };
      }
      memo.set(memoKey, meta);
      if (meta.poster && meta.displayTitle) {
        memo.set(`${meta.displayTitle.toLowerCase()}|${keyYear}`, meta);
      }
    }
    return {
      ...item,
      poster: String(item.poster || meta.poster || ""),
      displayTitle: String((meta.poster ? meta.displayTitle : "") || item.displayTitle || meta.displayTitle || primaryTitle),
      year: Number((isCollection ? meta.year : item.year || meta.year) || 0) || 0,
      ...Number(item.tmdbId || meta.tmdbId || 0) > 0 ? { tmdbId: Number(item.tmdbId || meta.tmdbId || 0) } : {}
    };
  });
}
function enrichItemsWithPosters(items, fallbackKeyword = "") {
  if (!Array.isArray(items) || items.length === 0) return [];
  const memo = /* @__PURE__ */ new Map();
  let lookupBudget = MAX_POSTER_LOOKUPS_PER_SEARCH;
  const posterDeadline = Date.now() + 4500;
  return items.map((item) => {
    const rawTitle = String(item?.title || "").trim();
    const isCollection = RE_MULTI_MOVIE_COLLECTION.test(rawTitle);
    const { variants, year: parsedYear } = extractPosterQueryVariants(rawTitle, fallbackKeyword);
    const keyYear = isCollection ? 0 : Number(item?.year || parsedYear) || 0;
    const primaryTitle = variants[0] || rawTitle;
    const memoKey = `${primaryTitle.toLowerCase()}|${keyYear}`;
    let meta = null;
    for (const v of variants) {
      const hit = memo.get(`${v.toLowerCase()}|${keyYear}`);
      if (hit && hit.poster) {
        meta = hit;
        break;
      }
    }
    if (!meta) {
      meta = memo.get(memoKey) || null;
    }
    if (!meta) {
      for (const v of variants) {
        const cached = readPosterCache(v, keyYear);
        if (cached) {
          meta = {
            poster: String(cached.poster || ""),
            displayTitle: String(cached.displayTitle || v),
            year: Number(cached.year || keyYear) || 0,
            tmdbId: Number(cached.tmdbId || 0) || 0
          };
          break;
        }
      }
      if (!meta && lookupBudget > 0 && primaryTitle && Date.now() < posterDeadline) {
        lookupBudget -= 1;
        meta = resolvePosterMetaForTitle(rawTitle, keyYear, fallbackKeyword);
      }
      if (!meta) {
        meta = { poster: "", displayTitle: primaryTitle, year: keyYear, tmdbId: 0 };
      }
      memo.set(memoKey, meta);
      if (meta.poster && meta.displayTitle) {
        memo.set(`${meta.displayTitle.toLowerCase()}|${keyYear}`, meta);
      }
    }
    return {
      ...item,
      poster: String(item.poster || meta.poster || ""),
      displayTitle: String((meta.poster ? meta.displayTitle : "") || item.displayTitle || meta.displayTitle || primaryTitle),
      year: Number((isCollection ? meta.year : item.year || meta.year) || 0) || 0,
      ...Number(item.tmdbId || meta.tmdbId || 0) > 0 ? { tmdbId: Number(item.tmdbId || meta.tmdbId || 0) } : {}
    };
  });
}
function listActiveTransferJobs() {
  try {
    return (host.jobs.list({ jobId: "transfer", limit: 30 }) || []).filter(
      (j) => j.status === "queued" || j.status === "running"
    );
  } catch {
    return [];
  }
}
function listActiveSyncJobs() {
  try {
    return (host.jobs.list({ jobId: "syncFolder", limit: 20 }) || []).filter(
      (j) => j.status === "queued" || j.status === "running"
    );
  } catch {
    return [];
  }
}
function cancelProviderSyncJobs(provider) {
  if (!provider || typeof host.jobs?.cancel !== "function") return;
  for (const job of listActiveSyncJobs()) {
    if (String(job?.input?.provider || "") === provider && job?.id) {
      try {
        host.jobs.cancel(job.id);
      } catch {
      }
    }
  }
}
var SYNC_MAX_DEPTH = 5;
var SYNC_MAX_VIDEOS = 2e3;
function isProviderRootFolder(provider, folderId) {
  const id = String(folderId || "").trim();
  if (!id) return true;
  if ((provider === "quark" || provider === "115") && id === "0") return true;
  return false;
}
function requireLoggedInAccount(provider) {
  if (!isSupportedProvider(provider)) {
    throw new Error(`不支持的网盘类型: ${provider}`);
  }
  const account = getProviderAccount(provider);
  if (!account || !account.cookie && !account.accessToken && !account.refreshToken) {
    const err = new Error(`请先登录 ${providerLabel(provider)}`);
    err.code = "AUTH_REQUIRED";
    throw err;
  }
  return account;
}
function persistGuangyaTokenIfRefreshed(account, prevToken, prevRefresh) {
  if (account && (account.accessToken !== prevToken || account.refreshToken !== prevRefresh)) {
    patchAccount("guangya", {
      accessToken: account.accessToken,
      refreshToken: account.refreshToken,
      updatedAt: account.updatedAt || Date.now()
    });
  }
}
async function listProviderRemoteFolders(provider, account, parentId = "", preferredName = "") {
  const pid = String(parentId || "").trim();
  if (provider === "quark") {
    return listQuarkFolders(account, pid || "0", preferredName);
  }
  if (provider === "115") {
    return listPan115Folders(account, pid || "0", preferredName);
  }
  if (provider === "guangya") {
    const prevToken = account.accessToken;
    const prevRefresh = account.refreshToken;
    const folders = await listGuangyaFolders(account, pid, preferredName);
    persistGuangyaTokenIfRefreshed(account, prevToken, prevRefresh);
    return folders;
  }
  throw new Error(`不支持的网盘类型: ${provider}`);
}
async function listProviderDirectEntries(provider, account, folderId) {
  if (provider === "quark") {
    const rows = await listQuarkDirEntries(account.cookie, folderId);
    return rows.map((row) => ({
      dir: Boolean(row?.dir),
      id: String(row?.fid || ""),
      playId: String(row?.fid || ""),
      name: String(row?.file_name || ""),
      size: Number(row?.size || 0)
    }));
  }
  if (provider === "115") {
    const rows = await pan115ListDir(account.cookie, folderId);
    return rows.map((row) => ({
      dir: Boolean(row?.dir),
      id: String(row?.dir ? row.cid : row.fid || ""),
      playId: String(row?.pc || ""),
      name: String(row?.name || ""),
      size: Number(row?.size || 0)
    }));
  }
  if (provider === "guangya") {
    const prevToken = account.accessToken;
    const prevRefresh = account.refreshToken;
    const rows = await listGuangyaDir(account, folderId);
    persistGuangyaTokenIfRefreshed(account, prevToken, prevRefresh);
    return rows.map((row) => ({
      dir: Boolean(row?.isDir),
      id: String(row?.fileId || ""),
      playId: String(row?.fileId || ""),
      name: String(row?.fileName || ""),
      size: Number(row?.size || 0)
    }));
  }
  throw new Error(`不支持的网盘类型: ${provider}`);
}
function shortStableHash(text) {
  let h1 = 2166136261;
  let h2 = 2654435769;
  const s = String(text || "");
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 16777619);
    h2 = Math.imul(h2 ^ code + i, 2246822507);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}
function syncGroupRecordId(provider, folderId, groupKey) {
  return `sync:${provider}:${shortStableHash(`${folderId}|${groupKey}`)}`;
}
async function collectProviderSubtreeVideos(provider, account, startDirId, maxDepth, budget, seenFids, visitedDirs, checkCancelled) {
  const rawVideos = [];
  const queue = [{ id: startDirId, relDir: "", depth: 1 }];
  visitedDirs.add(startDirId);
  while (queue.length > 0 && budget.remaining > 0) {
    checkCancelled();
    const current = queue.shift();
    const latestAcc = getProviderAccount(provider) || account;
    const entries = await listProviderDirectEntries(provider, latestAcc, current.id);
    for (const entry of entries) {
      if (!entry.name) continue;
      if (entry.dir) {
        if (current.depth < maxDepth && entry.id && !visitedDirs.has(entry.id)) {
          visitedDirs.add(entry.id);
          queue.push({
            id: entry.id,
            relDir: current.relDir ? `${current.relDir}/${entry.name}` : entry.name,
            depth: current.depth + 1
          });
        }
      } else if (entry.playId && isVideoFilename(entry.name)) {
        if (seenFids.has(entry.playId)) continue;
        seenFids.add(entry.playId);
        rawVideos.push({
          fid: entry.playId,
          filename: entry.name,
          size: Number(entry.size || 0),
          relDir: current.relDir
        });
        budget.remaining -= 1;
        if (budget.remaining <= 0) break;
      }
    }
  }
  return filterVideoFiles(rawVideos);
}
async function scanSyncFolderGroups(provider, account, folderId, folderName, checkCancelled, report) {
  const rootEntries = await listProviderDirectEntries(provider, account, folderId);
  const dirs = rootEntries.filter((e) => e.dir && e.id && e.id !== folderId && e.name).sort((a, b) => naturalCompare(a.name, b.name));
  const directFiles = rootEntries.filter((e) => !e.dir && e.playId && isVideoFilename(e.name)).sort((a, b) => naturalCompare(a.name, b.name));
  const budget = { remaining: SYNC_MAX_VIDEOS };
  const seenFids = /* @__PURE__ */ new Set();
  const visitedDirs = /* @__PURE__ */ new Set([folderId]);
  const groups = [];
  for (let i = 0; i < dirs.length && budget.remaining > 0; i++) {
    checkCancelled();
    const dir = dirs[i];
    const scanPct = 8 + Math.round((i + 1) / Math.max(1, dirs.length) * 27);
    report(scanPct, `正在扫描目录 (${i + 1}/${dirs.length})：${dir.name}`, {
      stage: "scanning_remote",
      scannedDirs: i + 1,
      totalDirs: dirs.length
    });
    let videos = [];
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
      );
    } catch (err) {
      if (host.context?.isCancelled?.() || String(err?.message || "").includes("任务已取消")) {
        throw err;
      }
      host.log.warn("syncFolder: scan subdir failed", {
        provider,
        folderId: dir.id,
        name: dir.name,
        error: String(err?.message || err)
      });
      continue;
    }
    if (videos.length > 0) {
      groups.push({
        groupKey: `dir:${dir.id}`,
        title: stripShareHashSuffix(dir.name) || dir.name,
        videos
      });
    }
  }
  if (directFiles.length > 0 && budget.remaining > 0) {
    const directVideos = [];
    for (const file of directFiles) {
      if (seenFids.has(file.playId)) continue;
      seenFids.add(file.playId);
      directVideos.push({
        fid: file.playId,
        filename: file.name,
        size: Number(file.size || 0),
        relDir: ""
      });
      budget.remaining -= 1;
      if (budget.remaining <= 0) break;
    }
    const filteredDirect = filterVideoFiles(directVideos);
    if (filteredDirect.length > 0) {
      const singleIdentity = filteredDirect.length === 1 ? extractMovieIdentityForVideo(filteredDirect[0]) : null;
      const singleEp = filteredDirect.length === 1 ? extractSeasonEpisodeClassified(filteredDirect[0].filename, "") : null;
      const useSingleFileTitle = Boolean(
        singleIdentity?.title && !(singleEp && singleEp.episode > 0)
      );
      const fallbackTitle = useSingleFileTitle ? fileStem(filteredDirect[0].filename) : stripShareHashSuffix(folderName) || folderName || fileStem(filteredDirect[0].filename) || "未命名影片";
      groups.push({
        groupKey: `direct:${folderId}`,
        title: fallbackTitle,
        videos: filteredDirect
      });
    }
  }
  return { groups, truncated: budget.remaining <= 0 };
}
function collectExistingProviderSyncState(provider, settings) {
  const existingFids = /* @__PURE__ */ new Set();
  const existingPathByFid = /* @__PURE__ */ new Map();
  const usedPaths = /* @__PURE__ */ new Set();
  const recordsById = /* @__PURE__ */ new Map();
  const reconciled = getReconciledTransferredList(settings);
  for (const rec of reconciled) {
    if (rec?.id && String(rec.provider || "") === provider && !rec.fromDiskScan) {
      recordsById.set(String(rec.id), rec);
    }
    for (const f of Array.isArray(rec?.files) ? rec.files : []) {
      const rel = normalizeRelPath(f?.strmPath);
      if (rel) usedPaths.add(rel);
      if (String(rec?.provider || "") === provider) {
        const fid = String(f?.fid || "").trim();
        if (fid) {
          existingFids.add(fid);
          if (rel && !existingPathByFid.has(fid)) existingPathByFid.set(fid, rel);
        }
      }
    }
  }
  return { existingFids, existingPathByFid, usedPaths, recordsById };
}
function mergeSyncRecordFiles(existingFiles, newFiles) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const list of [existingFiles, newFiles]) {
    for (const f of Array.isArray(list) ? list : []) {
      if (!f) continue;
      const key = `${String(f.fid || "")}|${normalizeRelPath(f.strmPath)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(f);
    }
  }
  return out;
}
function resolveExternalSearchKeyword(rawKeyword) {
  const kw = String(rawKeyword || "").trim();
  const tmdbMatch = kw.match(/^(?:tmdb|themoviedb)\s*[:：#\-]\s*(\d+)$/i);
  if (tmdbMatch && typeof host.ext?.media?.list === "function") {
    try {
      const hit = host.ext.media.list({ tmdbId: tmdbMatch[1], limit: 1 })?.items?.[0];
      if (hit?.title) return String(hit.title);
    } catch {
    }
  }
  return kw;
}
function isPluginStrm(relPath) {
  try {
    const parsed = parseStrmSignedParams(host.userHome.read(relPath));
    return Boolean(parsed?.provider && parsed?.fid && parsed.url.includes("/plugins/cloud/stream/"));
  } catch {
    return false;
  }
}
function removeEmptyParents(relPath, baseDir) {
  const base = normalizeRelPath(baseDir);
  let dir = normalizeRelPath(relPath).split("/").slice(0, -1).join("/");
  while (dir && dir !== base && dir.startsWith(`${base}/`)) {
    try {
      const entries = host.userHome.list(dir);
      if (Array.isArray(entries) && entries.length > 0) return;
      host.userHome.delete(dir);
    } catch {
      return;
    }
    dir = dir.split("/").slice(0, -1).join("/");
  }
}
function findCoveringCloudLibrary(settings) {
  if (typeof host.ext?.library?.list !== "function") return null;
  const libs = host.ext.library.list() || [];
  const targetPath = normalizeLibDirPath(settings.strmBaseDir);
  return libs.filter((l) => l?.id && l.canManage !== false && isSameOrAncestorPath(l.path || "", targetPath)).sort((a, b) => String(b.path || "").length - String(a.path || "").length)[0] || null;
}
function scanCoveringLibrary(settings) {
  const covering = findCoveringCloudLibrary(settings);
  if (!covering) return null;
  host.ext.library.scan(Number(covering.id));
  return covering;
}
function triggerCloudLibraryRescan(settings, { createIfMissing = false } = {}) {
  try {
    const scanned = scanCoveringLibrary(settings);
    if (scanned) return true;
  } catch {
  }
  if (!createIfMissing) return false;
  try {
    return Boolean(ensureAndScanCloudLibrary(settings));
  } catch (err) {
    host.log.warn("cloud library rescan failed", { error: String(err?.message || err) });
    return false;
  }
}
function deriveStreamSuffixFromEntry(fileEntry) {
  if (fileEntry?.streamSuffix) return String(fileEntry.streamSuffix);
  const strmName = String(fileEntry?.strmPath || "").split("/").pop() || "video.strm";
  const stem = fileStem(strmName) || "video";
  const ext = fileExt(fileEntry?.filename || "") || ".mkv";
  return `${stem}${ext}`;
}
function readPluginStrmIfProviderMatches(relPath, wantProvider) {
  if (typeof host.userHome?.read !== "function") return { exists: true, matches: true, content: "" };
  try {
    const content = host.userHome.read(relPath);
    const parsed = parseStrmSignedParams(content);
    if (!parsed) return { exists: true, matches: false, content: "" };
    const isOurs = Boolean(parsed.url?.includes("/plugins/cloud/") && parsed.provider === wantProvider);
    return { exists: true, matches: isOurs, content: String(content || "") };
  } catch {
    return { exists: false, matches: false, content: "" };
  }
}
function reconcileProviderAccountVisibility(provider, prevAccount, nextAccount) {
  if (!isSupportedProvider(provider)) return { hiddenFiles: 0, restoredFiles: 0, scanned: false };
  const settings = normalizeSettings(host.settings.all());
  const base = normalizeRelPath(settings.strmBaseDir);
  const inBase = (rel) => rel.startsWith(`${base}/`) && rel.toLowerCase().endsWith(".strm") && !rel.includes("..");
  const hasPrev = Boolean(prevAccount && (prevAccount.cookie || prevAccount.accessToken || prevAccount.refreshToken));
  const hasNext = Boolean(nextAccount && (nextAccount.cookie || nextAccount.accessToken || nextAccount.refreshToken));
  const sameAcc = hasPrev && hasNext && isSameProviderAccount(provider, prevAccount, nextAccount);
  const prevId = hasPrev ? resolveAccountIdentity(provider, prevAccount) || `${provider}:legacy` : "";
  const nextId = hasNext ? resolveAccountIdentity(provider, nextAccount) : "";
  let hiddenFiles = 0;
  let restoredFiles = 0;
  const records = listRawTransferredRecords();
  const knownProviderPaths = /* @__PURE__ */ new Set();
  for (const rec of records) {
    if (String(rec?.provider || "") !== provider) continue;
    for (const f of Array.isArray(rec.files) ? rec.files : []) {
      const rel = normalizeRelPath(f?.strmPath);
      if (rel) knownProviderPaths.add(rel);
    }
  }
  if (!sameAcc && (hasPrev || !hasNext)) {
    for (const rec of records) {
      if (String(rec?.provider || "") !== provider) continue;
      let targetRec = rec;
      if (!targetRec.accountId && !targetRec.hiddenByAccountSwitch && prevId) {
        targetRec = { ...targetRec, accountId: prevId };
      }
      if (hasNext && isRecordOwnedByAccount(targetRec, provider, nextAccount)) {
        continue;
      }
      if (targetRec.hiddenByAccountSwitch) {
        if (targetRec !== rec) saveTransferredRecord(targetRec);
        continue;
      }
      const updatedFiles = [];
      for (const f of Array.isArray(targetRec.files) ? targetRec.files : []) {
        const rel = normalizeRelPath(f?.strmPath);
        let nextFile = { ...f };
        if (rel && inBase(rel)) {
          const check = readPluginStrmIfProviderMatches(rel, provider);
          if (check.exists && check.matches) {
            if (check.content && !nextFile.strmContent) nextFile.strmContent = check.content;
            try {
              host.userHome.delete(rel);
              removeEmptyParents(rel, settings.strmBaseDir);
              hiddenFiles += 1;
            } catch (err) {
              host.log.warn("account switch: hide .strm failed", { path: rel, error: String(err?.message || err) });
            }
          }
        }
        updatedFiles.push(nextFile);
      }
      saveTransferredRecord({
        ...targetRec,
        accountId: targetRec.accountId || prevId || `${provider}:legacy`,
        hiddenByAccountSwitch: true,
        files: updatedFiles
      });
    }
    const inventory = scanDiskStrmInventory(settings.strmBaseDir);
    if (inventory) {
      const orphanByFolder = /* @__PURE__ */ new Map();
      for (const [rel, info] of inventory.strmFiles.entries()) {
        if (knownProviderPaths.has(rel) || !inBase(rel)) continue;
        const check = readPluginStrmIfProviderMatches(rel, provider);
        if (!check.exists || !check.matches) continue;
        const parsed = check.content ? parseStrmSignedParams(check.content) : null;
        if (!orphanByFolder.has(info.folderPath)) orphanByFolder.set(info.folderPath, []);
        orphanByFolder.get(info.folderPath).push({
          fid: parsed?.fid || "",
          filename: info.name,
          strmPath: rel,
          strmContent: check.content || ""
        });
        try {
          host.userHome.delete(rel);
          removeEmptyParents(rel, settings.strmBaseDir);
          hiddenFiles += 1;
        } catch (err) {
          host.log.warn("account switch: hide orphan .strm failed", { path: rel, error: String(err?.message || err) });
        }
      }
      const archiveOwnerId = prevId || `${provider}:legacy`;
      for (const [folderPath, files] of orphanByFolder.entries()) {
        const leafName = folderPath.split("/").pop() || folderPath;
        const meta = parseFolderDisplayMeta(leafName);
        const orphanId = `orphan:${archiveOwnerId}:${folderPath}`;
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
          createdAt: Date.now()
        });
      }
    }
  }
  if (hasNext) {
    const latestRecords = listRawTransferredRecords();
    for (const rec of latestRecords) {
      if (String(rec?.provider || "") !== provider) continue;
      if (!isRecordOwnedByAccount(rec, provider, nextAccount)) continue;
      if (!rec.hiddenByAccountSwitch) {
        if (nextId && rec.accountId !== nextId) {
          saveTransferredRecord({ ...rec, accountId: nextId });
        }
        continue;
      }
      for (const f of Array.isArray(rec.files) ? rec.files : []) {
        const rel = normalizeRelPath(f?.strmPath);
        if (!rel || !inBase(rel)) continue;
        const dir = rel.split("/").slice(0, -1).join("/");
        let content = "";
        if (f.fid) {
          const suffix = deriveStreamSuffixFromEntry(f);
          content = host.serve.signUrl("stream", { provider, fid: f.fid }, { pathSuffix: suffix, permanent: true }) + "\n";
        } else if (f.strmContent) {
          content = String(f.strmContent).endsWith("\n") ? String(f.strmContent) : `${f.strmContent}
`;
        }
        if (!content) continue;
        try {
          if (dir) ensureUserHomeDir(dir);
          host.userHome.write(rel, content);
          restoredFiles += 1;
        } catch (err) {
          host.log.warn("account switch: restore .strm failed", { path: rel, error: String(err?.message || err) });
        }
      }
      saveTransferredRecord({
        ...rec,
        ...nextId ? { accountId: nextId } : {},
        hiddenByAccountSwitch: false
      });
    }
  }
  let scanned = false;
  if (hiddenFiles > 0 || restoredFiles > 0) {
    scanned = triggerCloudLibraryRescan(settings, { createIfMissing: restoredFiles > 0 });
  }
  return { hiddenFiles, restoredFiles, scanned };
}
function fidRemapKvKey(provider, accountId, oldFid) {
  return `${KV_FID_REMAP_PREFIX}${provider}:${accountId || "default"}:${oldFid}`;
}
function readFidRemap(provider, accountId, oldFid) {
  const val = readUserKv(fidRemapKvKey(provider, accountId, oldFid), null);
  return val && typeof val === "string" ? val : "";
}
function writeFidRemap(provider, accountId, oldFid, newFid) {
  if (!oldFid || !newFid || oldFid === newFid) return;
  writeUserKv(fidRemapKvKey(provider, accountId, oldFid), String(newFid));
}
function deleteFidRemap(provider, accountId, oldFid) {
  if (!oldFid) return;
  deleteUserKv(fidRemapKvKey(provider, accountId, oldFid));
}
function cleanupOnUninstall() {
  const settings = normalizeSettings(host.settings.all());
  const targets = /* @__PURE__ */ new Set();
  const base = normalizeRelPath(settings.strmBaseDir);
  const inBase = (rel) => rel.startsWith(`${base}/`) && rel.toLowerCase().endsWith(".strm") && !rel.includes("..");
  const records = listRawTransferredRecords();
  for (const rec of records) {
    for (const f of Array.isArray(rec?.files) ? rec.files : []) {
      const rel = normalizeRelPath(f?.strmPath);
      if (rel && inBase(rel)) targets.add(rel);
    }
  }
  const inventory = scanDiskStrmInventory(settings.strmBaseDir);
  if (inventory) {
    for (const rel of inventory.strmFiles.keys()) {
      if (!targets.has(rel) && inBase(rel) && isPluginStrm(rel)) targets.add(rel);
    }
  }
  let removed = 0;
  for (const rel of targets) {
    try {
      host.userHome.delete(rel);
      removed += 1;
      removeEmptyParents(rel, settings.strmBaseDir);
    } catch (err) {
      host.log.warn("uninstall: delete .strm failed", { path: rel, error: String(err?.message || err) });
    }
  }
  for (const rec of records) {
    if (rec?.id) removeTransferredRecordKv(rec.id);
  }
  if (typeof host.kv?.list === "function") {
    try {
      const remaps = host.kv.list({ scope: "user", prefix: KV_FID_REMAP_PREFIX, limit: 200 });
      for (const entry of remaps?.items || []) {
        if (entry?.key) deleteUserKv(entry.key);
      }
    } catch {
    }
  }
  let scanned = false;
  if (removed > 0) {
    try {
      scanned = Boolean(scanCoveringLibrary(settings));
    } catch (err) {
      host.log.warn("uninstall: library scan failed", { error: String(err?.message || err) });
    }
  }
  return { removed, scanned };
}
var backend_default = {
  hooks: {
    // Plain uninstall keeps every business record so a reinstall restores playback;
    // only "delete plugin data" (purge) removes the generated .strm files and records.
    async onUninstall(payload) {
      if (payload?.purge !== true) return { removed: 0, scanned: false, kept: true };
      return cleanupOnUninstall();
    }
  },
  actions: {
    async getAccounts() {
      return {
        accounts: getAccountStatuses(),
        activeJobs: listActiveTransferJobs(),
        activeSyncJobs: listActiveSyncJobs()
      };
    },
    async listRemoteFolders(payload) {
      const provider = String(payload?.provider || "").trim();
      const parentId = String(payload?.parentId || "").trim();
      const account = requireLoggedInAccount(provider);
      const settings = normalizeSettings(host.settings.all());
      const folders = await listProviderRemoteFolders(
        provider,
        account,
        parentId,
        settings.transferRootDir
      );
      return { folders };
    },
    async startFolderSync(payload) {
      const provider = String(payload?.provider || "").trim();
      const folderId = String(payload?.folderId || "").trim();
      const folderName = String(payload?.folderName || "").trim();
      requireLoggedInAccount(provider);
      if (isProviderRootFolder(provider, folderId)) {
        throw new Error("请选择要同步的文件夹");
      }
      return host.jobs.start({
        jobId: "syncFolder",
        dedupeKey: `sync:${provider}`,
        input: {
          mode: "sync",
          provider,
          folderId,
          folderName
        }
      });
    },
    async getSyncJob(payload) {
      const runId = String(payload?.runId || "").trim();
      const provider = String(payload?.provider || "").trim();
      const jobs = host.jobs.list({ jobId: "syncFolder", limit: 20 }) || [];
      let job = null;
      if (runId) {
        job = jobs.find((j) => j.id === runId) || null;
      } else if (provider) {
        job = jobs.find(
          (j) => String(j?.input?.provider || "") === provider && (j.status === "queued" || j.status === "running")
        ) || null;
      }
      return { job };
    },
    async cancelSyncJob(payload) {
      const runId = String(payload?.runId || "").trim();
      if (!runId) throw new Error("缺少 runId");
      return { status: host.jobs.cancel(runId) };
    },
    async startQRLogin(payload) {
      const provider = String(payload?.provider || "").trim();
      if (!isSupportedProvider(provider)) throw new Error(`不支持的网盘类型: ${provider}`);
      let qr;
      if (provider === "quark") qr = await startQuarkQRLogin();
      else if (provider === "115") qr = await startPan115QRLogin();
      else if (provider === "guangya") qr = await startGuangyaQRLogin();
      else throw new Error(`不支持的扫码网盘类型: ${provider}`);
      const sessionId = host.crypto.randomHex(12);
      writeUserKv(`${KV_QR_PREFIX}${sessionId}`, qr, 360);
      return {
        sessionId,
        provider,
        qrImageDataUri: qr.qrImageDataUri,
        qrContent: qr.qrContent,
        status: "pending",
        message: qr.message
      };
    },
    async pollQRLogin(payload) {
      const sessionId = String(payload?.sessionId || "").trim();
      if (!sessionId) throw new Error("缺少 sessionId");
      const session = readUserKv(`${KV_QR_PREFIX}${sessionId}`);
      if (!session) return { status: "expired", message: "二维码会话已过期" };
      let res;
      if (session.provider === "quark") res = await pollQuarkQRLogin(session);
      else if (session.provider === "115") res = await pollPan115QRLogin(session);
      else if (session.provider === "guangya") res = await pollGuangyaQRLogin(session);
      else return { status: "error", message: "不支持的扫码协议" };
      if (res.status === "confirmed" && res.account) {
        const prevAcc = getProviderAccount(session.provider);
        const status = saveAccount(session.provider, res.account);
        const nextAcc = getProviderAccount(session.provider);
        reconcileProviderAccountVisibility(session.provider, prevAcc, nextAcc);
        deleteUserKv(`${KV_QR_PREFIX}${sessionId}`);
        return { status: "confirmed", message: res.message, account: status, accounts: getAccountStatuses() };
      }
      if (res.status === "expired" || res.status === "cancelled" || res.status === "error") {
        deleteUserKv(`${KV_QR_PREFIX}${sessionId}`);
      }
      return res;
    },
    async importCookie(payload) {
      const provider = String(payload?.provider || "").trim();
      const credential = String(payload?.cookie || payload?.token || "").trim();
      const refreshToken = String(payload?.refreshToken || "").trim();
      if (!isSupportedProvider(provider)) {
        return { ok: false, error: `不支持的网盘类型: ${provider}` };
      }
      const cleanCred = sanitizeManualCredential(provider, credential);
      const cleanRefresh = refreshToken ? sanitizeManualCredential("guangya", refreshToken) : "";
      if (!cleanCred && !(provider === "guangya" && cleanRefresh)) {
        return { ok: false, error: INVALID_CREDENTIAL_MESSAGE };
      }
      const prevAcc = getProviderAccount(provider);
      try {
        let account;
        if (provider === "quark") account = await verifyQuarkCookie(cleanCred);
        else if (provider === "115") account = await verifyPan115Cookie(cleanCred);
        else account = await verifyGuangyaToken(cleanCred, cleanRefresh);
        const saved = saveAccount(provider, account);
        const nextAcc = getProviderAccount(provider);
        reconcileProviderAccountVisibility(provider, prevAcc, nextAcc);
        return { ok: true, ...saved, accounts: getAccountStatuses() };
      } catch (err) {
        return { ok: false, error: formatCredentialImportError(err) };
      }
    },
    async logoutAccount(payload) {
      const provider = String(payload?.provider || "").trim();
      const prevAcc = getProviderAccount(provider);
      cancelProviderSyncJobs(provider);
      removeProviderAccount(provider);
      reconcileProviderAccountVisibility(provider, prevAcc, null);
      return { ok: true, accounts: getAccountStatuses(), activeSyncJobs: listActiveSyncJobs() };
    },
    async refreshAccounts() {
      const quarkAcc = getProviderAccount("quark");
      if (quarkAcc?.cookie) {
        try {
          saveAccount("quark", await verifyQuarkCookie(quarkAcc.cookie));
        } catch {
        }
      }
      const pan115Acc = getProviderAccount("115");
      if (pan115Acc?.cookie) {
        try {
          saveAccount("115", await verifyPan115Cookie(pan115Acc.cookie, pan115Acc.nickname || ""));
        } catch {
        }
      }
      const guangyaAcc = getProviderAccount("guangya");
      if (guangyaAcc?.accessToken || guangyaAcc?.refreshToken) {
        try {
          saveAccount("guangya", await verifyGuangyaToken(guangyaAcc.accessToken || "", guangyaAcc.refreshToken || ""));
        } catch {
        }
      }
      return { accounts: getAccountStatuses() };
    },
    async search(payload) {
      const rawKeyword = String(payload?.keyword || "").trim();
      const driveFilter = String(payload?.driveType || "all").trim();
      const sort = String(payload?.sort || "default").trim();
      const page = Math.max(1, Number(payload?.page) || 1);
      const cursor = payload?.cursor && typeof payload.cursor === "object" ? payload.cursor : null;
      const accounts = getAccountStatuses();
      const activeJobs = listActiveTransferJobs();
      if (!rawKeyword) return { items: [], hasMore: false, nextCursor: null, accounts, activeJobs };
      const settings = normalizeSettings(host.settings.all());
      const reconciledList = getReconciledTransferredList(settings);
      const importedMedia = page <= 1 ? buildImportedDriveMediaCatalog(reconciledList) : void 0;
      const transferredByShareKey = /* @__PURE__ */ new Map();
      for (const rec of reconciledList) {
        if (rec.provider && rec.shareId) {
          const sk = canonicalShareKey(rec.provider, rec.shareId);
          if (sk && !transferredByShareKey.has(sk)) transferredByShareKey.set(sk, rec);
        }
      }
      const directShare = parseShareLink(rawKeyword);
      if (directShare) {
        const directDriveCounts = {
          all: 1,
          quark: directShare.provider === "quark" ? 1 : 0,
          "115": directShare.provider === "115" ? 1 : 0,
          guangya: directShare.provider === "guangya" ? 1 : 0
        };
        if (driveFilter !== "all" && driveFilter !== directShare.provider) {
          return {
            items: [],
            ...importedMedia !== void 0 ? { importedMedia } : {},
            total: 1,
            hasMore: false,
            nextCursor: null,
            driveCounts: directDriveCounts,
            accounts,
            activeJobs
          };
        }
        const sk = canonicalShareKey(directShare.provider, directShare.shareId);
        const existing = sk ? transferredByShareKey.get(sk) : null;
        const directItem = {
          shareKey: sk || `${directShare.provider}:${directShare.shareId}`,
          title: existing?.title || `${providerLabel(directShare.provider)}分享链接`,
          displayTitle: existing?.title || `${providerLabel(directShare.provider)}分享链接`,
          link: directShare.rawUrl,
          password: directShare.password || "",
          driveType: directShare.provider,
          driveLabel: providerLabel(directShare.provider),
          shareId: directShare.shareId,
          tags: ["分享链接"],
          channel: "直接链接",
          isDirectLink: true,
          transferred: existing ? { id: existing.id, title: existing.title, mediaId: Number(existing.mediaId || 0) } : null
        };
        const items = enrichItemsWithPosters([directItem], existing?.title || "");
        return {
          items,
          ...importedMedia !== void 0 ? { importedMedia } : {},
          total: items.length,
          hasMore: false,
          nextCursor: null,
          driveCounts: {
            all: 1,
            quark: directShare.provider === "quark" ? 1 : 0,
            "115": directShare.provider === "115" ? 1 : 0,
            guangya: directShare.provider === "guangya" ? 1 : 0
          },
          accounts,
          activeJobs
        };
      }
      const effectiveKeyword = resolveExternalSearchKeyword(rawKeyword);
      const settingsRev = Number(host?.context?.settingsRevision || 1);
      const searchCacheKey = `cloud:search:v5:${settingsRev}:${effectiveKeyword.toLowerCase()}:p${page}`;
      let baseResult = readCacheJson(searchCacheKey);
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
          isDeadLink: isShareDeadLink
        });
        const freshItems = Array.isArray(fresh.items) ? fresh.items : [];
        baseResult = {
          items: freshItems,
          hasMore: Boolean(fresh.hasMore),
          nextCursor: fresh.nextCursor || null,
          tgCooldownSkipped: Boolean(fresh.tgCooldownSkipped)
        };
        writeCacheJson(searchCacheKey, baseResult, SEARCH_CACHE_TTL_SEC);
      }
      const aliveItems = baseResult.items.filter(
        (it) => it && it.shareKey && !isShareDeadLink(it.driveType, it.shareId)
      );
      const driveCounts = { all: aliveItems.length, quark: 0, "115": 0, guangya: 0 };
      for (const hit of aliveItems) {
        if (hit.driveType && Object.prototype.hasOwnProperty.call(driveCounts, hit.driveType)) {
          driveCounts[hit.driveType] += 1;
        }
      }
      let filtered = driveFilter && driveFilter !== "all" ? aliveItems.filter((it) => it.driveType === driveFilter) : aliveItems;
      if (transferredByShareKey.size > 0) {
        filtered = filtered.map((it) => {
          const matched = transferredByShareKey.get(it.shareKey);
          if (!matched) return it;
          return {
            ...it,
            transferred: true,
            transferredId: matched.id,
            mediaId: matched.mediaId || 0,
            mediaItemType: matched.mediaItemType || ""
          };
        });
      }
      const sorted = sortCloudSearchResults(filtered, sort, effectiveKeyword).slice(0, 120);
      const enrichedItems = enrichItemsFromPosterCacheOnly(sorted, effectiveKeyword);
      return {
        items: enrichedItems,
        ...importedMedia !== void 0 ? { importedMedia } : {},
        hasMore: Boolean(baseResult.hasMore),
        nextCursor: baseResult.nextCursor || null,
        tgCooldownSkipped: Boolean(baseResult.tgCooldownSkipped),
        driveCounts,
        accounts,
        activeJobs,
        ...effectiveKeyword !== rawKeyword ? { resolvedKeyword: effectiveKeyword } : {}
      };
    },
    async resolvePosters(payload) {
      const rawItems = Array.isArray(payload?.items) ? payload.items.slice(0, MAX_POSTER_LOOKUPS_PER_SEARCH) : [];
      const fallbackKeyword = String(payload?.keyword || "").trim();
      if (rawItems.length === 0) return { posters: {} };
      const enriched = enrichItemsWithPosters(rawItems, fallbackKeyword);
      const posters = {};
      for (const item of enriched) {
        const key = String(item?.shareKey || "").trim();
        if (!key) continue;
        if (item.poster || item.displayTitle || item.year || item.tmdbId) {
          posters[key] = {
            poster: String(item.poster || ""),
            displayTitle: String(item.displayTitle || ""),
            year: Number(item.year || 0) || 0,
            ...Number(item.tmdbId || 0) > 0 ? { tmdbId: Number(item.tmdbId) } : {}
          };
        }
      }
      return { posters };
    },
    async startTransfer(payload) {
      const link = String(payload?.link || "").trim();
      const password = String(payload?.password || "").trim();
      const customTitle = String(payload?.title || "").trim();
      const parsed = parseShareLink(link, password);
      if (!parsed) throw new Error("无法识别的网盘分享链接（目前支持夸克、115、光鸭）");
      const account = getProviderAccount(parsed.provider);
      if (!account || !account.cookie && !account.accessToken && !account.refreshToken) {
        const err = new Error(`请先登录 ${providerLabel(parsed.provider)}`);
        err.code = "AUTH_REQUIRED";
        throw err;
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
          title: customTitle
        }
      });
    },
    async getTransferJob(payload) {
      const runId = String(payload?.runId || "").trim();
      const jobs = host.jobs.list({ jobId: "transfer", limit: 30 }) || [];
      const job = runId ? jobs.find((j) => j.id === runId) || null : null;
      if (job && job.status === "done" && job.result && !job.result.mediaId) {
        const settings = normalizeSettings(host.settings.all());
        const hydrated = hydrateItemsWithHostMedia([job.result], settings.strmBaseDir)[0];
        if (hydrated?.mediaId) {
          return { job: { ...job, result: { ...job.result, mediaId: hydrated.mediaId } } };
        }
      }
      return { job };
    },
    async cancelTransfer(payload) {
      const runId = String(payload?.runId || "").trim();
      if (!runId) throw new Error("缺少 runId");
      return { status: host.jobs.cancel(runId) };
    }
  },
  jobs: {
    transfer: {
      maxConcurrent: 2,
      maxDurationSec: 3600,
      async run({ jobRunId, input, resume }) {
        const checkCancelled = () => {
          if (host.context?.isCancelled?.()) throw new Error("任务已取消");
        };
        let currentCheckpoint = resume && typeof resume === "object" ? { ...resume } : { stage: "init" };
        const report = (progress, message, checkpointPatch = null) => {
          if (checkpointPatch && typeof checkpointPatch === "object") {
            currentCheckpoint = { ...currentCheckpoint, ...checkpointPatch };
          }
          host.jobs.reportProgress(jobRunId, { progress, message, checkpoint: currentCheckpoint });
        };
        const settings = normalizeSettings(host.settings.all());
        const account = getProviderAccount(input.provider);
        if (!account) throw new Error(`账号未登录: ${providerLabel(input.provider)}`);
        checkCancelled();
        let targetDirId = String(resume?.targetDirId || "");
        let shareTitle = String(input.title || resume?.shareTitle || "");
        let preloadedVideos = [];
        if (!targetDirId) {
          const existingLocal = findLiveLocalTransferredRecord(input.provider, input.shareId, settings, account);
          if (existingLocal) {
            report(80, "检测到本地已有片源，正在恢复云盘媒体库索引...", {
              stage: "scanning_library",
              fileCount: existingLocal.fileCount
            });
            let libraryId2 = 0;
            try {
              libraryId2 = Number(ensureAndScanCloudLibrary(settings)?.id || 0);
            } catch (err) {
              host.log.warn("ensureAndScan failed", { error: String(err?.message || err) });
            }
            const activeAccountId = resolveAccountIdentity(input.provider, getProviderAccount(input.provider) || account);
            const refreshedRecord = {
              ...existingLocal,
              ...activeAccountId ? { accountId: activeAccountId } : {},
              ...input.password && !existingLocal.password ? { password: String(input.password) } : {},
              ...input.rawUrl && !existingLocal.rawUrl ? { rawUrl: String(input.rawUrl) } : {},
              libraryId: libraryId2 || Number(existingLocal.libraryId || 0),
              createdAt: existingLocal.createdAt || Date.now()
            };
            saveTransferredRecord(refreshedRecord);
            report(95, "正在等待影视媒体库索引...", { stage: "indexing_media" });
            const hydratedLocal = waitForHydratedMedia(refreshedRecord, settings, checkCancelled, 15, 400);
            report(100, `完成：已恢复 ${refreshedRecord.fileCount} 个 .strm 媒体库索引`, {
              stage: "done",
              fileCount: refreshedRecord.fileCount
            });
            return hydratedLocal;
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
          report
        });
        targetDirId = transferOutcome.targetDirId;
        shareTitle = transferOutcome.shareTitle;
        const videos = transferOutcome.videos;
        checkCancelled();
        report(58, "正在校验网盘播放直链可用性...", { stage: "preflight_stream", videoCount: videos.length });
        await preflightVerifyTransferredVideos(input.provider, videos);
        checkCancelled();
        report(65, `找到 ${videos.length} 个视频，正在匹配元数据并生成 .strm...`, {
          stage: "writing_strm",
          videoCount: videos.length
        });
        const usedPaths = /* @__PURE__ */ new Set();
        let writtenCount = 0;
        const writeOutcome = writeClassifiedVideosGroup(input.provider, settings, shareTitle, videos, checkCancelled, usedPaths, () => {
          writtenCount += 1;
          if (writtenCount % 10 === 0) {
            const pct = Math.min(92, 65 + Math.round(writtenCount / Math.max(1, videos.length) * 27));
            report(pct, `已写入 ${writtenCount}/${videos.length} 个 .strm...`, { writtenCount });
          }
        });
        let libraryId = 0;
        try {
          libraryId = Number(ensureAndScanCloudLibrary(settings)?.id || 0);
        } catch (err) {
          host.log.warn("ensureAndScan failed", { error: String(err?.message || err) });
        }
        const latestAccount = getProviderAccount(input.provider) || account;
        const accountId = resolveAccountIdentity(input.provider, latestAccount);
        const record = {
          id: jobRunId,
          mode: "share",
          provider: input.provider,
          providerLabel: providerLabel(input.provider),
          ...accountId ? { accountId } : {},
          shareId: input.shareId,
          ...input.password ? { password: String(input.password) } : {},
          ...input.rawUrl ? { rawUrl: String(input.rawUrl) } : {},
          title: writeOutcome.title || shareTitle,
          year: writeOutcome.year,
          tmdbId: writeOutcome.tmdbId,
          mediaType: writeOutcome.mediaType,
          libraryId,
          fileCount: writeOutcome.writtenFiles.length,
          files: writeOutcome.writtenFiles,
          createdAt: Date.now()
        };
        saveTransferredRecord(record);
        report(95, "正在等待影视媒体库索引...", { stage: "indexing_media" });
        const hydratedRecord = waitForHydratedMedia(record, settings, checkCancelled, 10, 350);
        report(100, `完成：已生成 ${writeOutcome.writtenFiles.length} 个 .strm 并触发媒体库扫描`, {
          stage: "done",
          fileCount: writeOutcome.writtenFiles.length
        });
        return hydratedRecord;
      }
    },
    syncFolder: {
      maxConcurrent: 1,
      maxDurationSec: 3600,
      async run({ jobRunId, input, resume }) {
        const checkCancelled = () => {
          if (host.context?.isCancelled?.()) throw new Error("任务已取消");
        };
        let currentCheckpoint = resume && typeof resume === "object" ? { ...resume } : { stage: "init" };
        let lastProgress = 0;
        const report = (progress, message, checkpointPatch = null) => {
          const safeProgress = Math.max(lastProgress, Math.min(100, Math.round(Number(progress) || 0)));
          lastProgress = safeProgress;
          if (checkpointPatch && typeof checkpointPatch === "object") {
            currentCheckpoint = { ...currentCheckpoint, ...checkpointPatch };
          }
          host.jobs.reportProgress(jobRunId, {
            progress: safeProgress,
            message,
            checkpoint: currentCheckpoint
          });
        };
        const provider = String(input?.provider || "").trim();
        const folderId = String(input?.folderId || "").trim();
        const folderName = String(input?.folderName || "").trim();
        const settings = normalizeSettings(host.settings.all());
        const account = requireLoggedInAccount(provider);
        if (isProviderRootFolder(provider, folderId)) {
          throw new Error("请选择要同步的文件夹");
        }
        checkCancelled();
        report(5, `正在读取${providerLabel(provider)}目录…`, {
          stage: "scanning_remote",
          provider,
          folderId,
          folderName
        });
        const { existingFids, existingPathByFid, usedPaths, recordsById } = collectExistingProviderSyncState(provider, settings);
        const { groups, truncated } = await scanSyncFolderGroups(
          provider,
          account,
          folderId,
          folderName,
          checkCancelled,
          report
        );
        if (groups.length === 0) {
          const emptyResult = {
            provider,
            folderId,
            folderName,
            syncedGroups: 0,
            syncedFiles: 0,
            skippedGroups: 0,
            failedGroups: 0,
            truncated
          };
          report(100, "在所选目录中未找到可同步的视频文件", { stage: "done" });
          return emptyResult;
        }
        let syncedGroups = 0;
        let syncedFiles = 0;
        let skippedGroups = 0;
        let failedGroups = 0;
        let filesSinceLastScan = 0;
        let libraryEnsured = false;
        const hadCoveringLibrary = Boolean(findCoveringCloudLibrary(settings));
        const writeOptions = {
          skipExistingFids: existingFids,
          existingPathByFid,
          skipTmdbLookup: true
        };
        for (let i = 0; i < groups.length; i++) {
          checkCancelled();
          const group = groups[i];
          const hasNewVideo = group.videos.some((v) => !existingFids.has(String(v?.fid || "")));
          if (!hasNewVideo) {
            skippedGroups += 1;
            continue;
          }
          const pct = Math.min(92, 36 + Math.round((i + 1) / groups.length * 56));
          report(pct, `正在同步 (${i + 1}/${groups.length})：${group.title}`, {
            stage: "writing_strm",
            processedGroups: i,
            totalGroups: groups.length,
            syncedGroups,
            syncedFiles,
            skippedGroups
          });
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
            );
            if (writeOutcome.writtenFiles.length > 0) {
              syncedGroups += 1;
              syncedFiles += writeOutcome.writtenFiles.length;
              for (const wf of writeOutcome.writtenFiles) {
                if (wf?.fid) {
                  existingFids.add(String(wf.fid));
                  if (wf.strmPath) existingPathByFid.set(String(wf.fid), normalizeRelPath(wf.strmPath));
                }
              }
              const latestAccount = getProviderAccount(provider) || account;
              const accountId = resolveAccountIdentity(provider, latestAccount);
              const recId = syncGroupRecordId(provider, folderId, group.groupKey);
              const prevRec = recordsById.get(recId);
              const mergedFiles = mergeSyncRecordFiles(prevRec?.files, writeOutcome.writtenFiles);
              const savedRec = {
                id: recId,
                mode: "sync",
                provider,
                providerLabel: providerLabel(provider),
                ...accountId ? { accountId } : {},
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
                createdAt: Date.now()
              };
              saveTransferredRecord(savedRec);
              recordsById.set(recId, savedRec);
              filesSinceLastScan += writeOutcome.writtenFiles.length;
              const shouldCreateLibraryImmediately = !hadCoveringLibrary && !libraryEnsured;
              if (shouldCreateLibraryImmediately || filesSinceLastScan >= 25) {
                filesSinceLastScan = 0;
                try {
                  if (ensureAndScanCloudLibrary(settings)) {
                    libraryEnsured = true;
                    if (shouldCreateLibraryImmediately) {
                      report(pct, `正在同步 (${i + 1}/${groups.length})：${group.title}`, {
                        libraryEnsured: true
                      });
                    }
                  }
                } catch (err) {
                  host.log.warn("syncFolder: incremental ensureAndScan failed", {
                    error: String(err?.message || err)
                  });
                }
              }
            } else {
              skippedGroups += 1;
            }
          } catch (err) {
            if (host.context?.isCancelled?.() || String(err?.message || "").includes("任务已取消")) {
              throw err;
            }
            failedGroups += 1;
            host.log.warn("syncFolder: group write failed", {
              provider,
              folderId,
              title: group.title,
              error: String(err?.message || err)
            });
          }
        }
        const missingCoveringLibrary = skippedGroups > 0 && !findCoveringCloudLibrary(settings);
        if (filesSinceLastScan > 0 || missingCoveringLibrary) {
          report(95, "正在触发媒体库扫描入库…", {
            stage: "scanning_library",
            syncedGroups,
            syncedFiles,
            skippedGroups
          });
          try {
            if (ensureAndScanCloudLibrary(settings)) {
              libraryEnsured = true;
            }
          } catch (err) {
            host.log.warn("syncFolder: ensureAndScan failed", {
              error: String(err?.message || err)
            });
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
          truncated
        };
        const finalMsg = syncedFiles > 0 ? `已同步 ${syncedGroups} 部影片（${syncedFiles} 个文件），正在后台入库` : skippedGroups > 0 ? `所选目录中的 ${skippedGroups} 部影片均已同步` : "在所选目录中未找到可同步的视频文件";
        report(100, finalMsg, { stage: "done", ...summary });
        return summary;
      }
    }
  },
  serve: {
    async stream(req) {
      const provider = String(req.query?.provider || "").trim();
      const fid = String(req.query?.fid || "").trim();
      if (!provider || !fid) return { kind: "body", status: 400, contentType: "text/plain", body: "missing provider or fid" };
      if (!isSupportedProvider(provider)) {
        return { kind: "body", status: 400, contentType: "text/plain", body: "unsupported provider" };
      }
      const account = getProviderAccount(provider);
      if (!account) return { kind: "body", status: 401, contentType: "text/plain", body: "cloud account not logged in" };
      const clientUA = req.headers?.["user-agent"] || req.headers?.["User-Agent"] || "";
      const acctId = resolveAccountIdentity(provider, account);
      const remappedFid = readFidRemap(provider, acctId, fid);
      const candidateFid = remappedFid || fid;
      let streamInfo;
      try {
        streamInfo = await resolveProviderStreamInfo(provider, account, candidateFid, clientUA);
      } catch (err) {
        if (!isCloudFileMissingError(err)) {
          throw err;
        }
        if (remappedFid) {
          deleteFidRemap(provider, acctId, fid);
        }
        streamInfo = await healDeletedCloudStreamFile(provider, getProviderAccount(provider) || account, fid, clientUA);
      }
      const settings = normalizeSettings(host.settings.all());
      if (provider === "quark" || settings.preferProxyStream) {
        return { kind: "proxyStream", url: streamInfo.url, headers: streamInfo.headers, cacheTtlSec: 120 };
      }
      return { kind: "redirect", url: streamInfo.url };
    }
  }
};
var RE_CLOUD_FILE_MISSING = /file\s*not\s*found|文件不存在|资源不存在|目标不存在|目录不存在|已删除|已被删除|文件已失效|not\s*exist|invalid\s*pickcode/i;
var RE_CLOUD_NON_MISSING_GUARD = /cookie|token|未登录|登录|空间不足|容量|大小超过限制|开通会员|非会员|401|403|429|频繁|限流/i;
function isCloudFileMissingError(err) {
  const msg = String(err?.message || err || "").trim();
  if (!msg || RE_CLOUD_NON_MISSING_GUARD.test(msg)) return false;
  return RE_CLOUD_FILE_MISSING.test(msg);
}
async function resolveProviderStreamInfo(provider, account, fid, clientUA = "") {
  let streamInfo;
  if (provider === "quark") streamInfo = await getQuarkDownloadUrl(account, fid);
  else if (provider === "115") streamInfo = await getPan115DownloadUrl(account, fid, clientUA);
  else if (provider === "guangya") streamInfo = await getGuangyaDownloadUrl(account, fid);
  else throw new Error(`不支持的网盘类型: ${provider}`);
  if (streamInfo.updatedCookie && streamInfo.updatedCookie !== account.cookie) {
    patchAccount(provider, { cookie: streamInfo.updatedCookie, updatedAt: Date.now() });
  } else if (streamInfo.updatedAccount) {
    patchAccount(provider, {
      accessToken: streamInfo.updatedAccount.accessToken,
      refreshToken: streamInfo.updatedAccount.refreshToken,
      updatedAt: streamInfo.updatedAccount.updatedAt || Date.now()
    });
  }
  return streamInfo;
}
async function preflightVerifyTransferredVideos(provider, videos) {
  if (!Array.isArray(videos) || videos.length === 0) return;
  let probeVideo = videos[0];
  let maxSize = Number(probeVideo?.size || 0);
  for (const v of videos) {
    const sz = Number(v?.size || 0);
    if (sz > maxSize && v?.fid) {
      maxSize = sz;
      probeVideo = v;
    }
  }
  if (!probeVideo?.fid) return;
  const latestAcc = getProviderAccount(provider);
  if (!latestAcc) throw new Error(`账号未登录: ${providerLabel(provider)}`);
  await resolveProviderStreamInfo(provider, latestAcc, probeVideo.fid, "");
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
  checkCancelled = () => {
  },
  report = () => {
  }
}) {
  let targetDirId = String(resumeTargetDirId || "");
  let shareTitle = String(title || resumeShareTitle || "");
  let videos = Array.isArray(preloadedVideos) ? preloadedVideos : [];
  if (!targetDirId) {
    report(10, `正在转存到${providerLabel(provider)}...`, {
      stage: "transferring",
      provider,
      shareId
    });
    let transferRes;
    try {
      if (provider === "quark") {
        transferRes = await transferQuarkShare(account, {
          shareId,
          password,
          rootDirName: settings.transferRootDir,
          title
        });
        targetDirId = String(transferRes.targetDirFid || "");
        if (transferRes.rootFid && (account.transferRootFid !== transferRes.rootFid || account.transferRootName !== transferRes.rootDirName)) {
          patchAccount("quark", { transferRootFid: transferRes.rootFid, transferRootName: transferRes.rootDirName });
        }
      } else if (provider === "115") {
        transferRes = await transferPan115Share(account, {
          shareId,
          password,
          rootDirName: settings.transferRootDir,
          title
        });
        targetDirId = String(transferRes.targetDirId || "");
        if (transferRes.rootCid && (account.transferRootCid !== transferRes.rootCid || account.transferRootName !== transferRes.rootDirName)) {
          patchAccount("115", { transferRootCid: transferRes.rootCid, transferRootName: transferRes.rootDirName });
        }
      } else if (provider === "guangya") {
        const prevToken = account.accessToken;
        transferRes = await transferGuangyaShare(account, {
          shareId,
          password,
          rootDirName: settings.transferRootDir,
          title
        });
        targetDirId = String(transferRes.targetDirId || "");
        const patch = {};
        if (account.accessToken !== prevToken) {
          patch.accessToken = account.accessToken;
          patch.refreshToken = account.refreshToken;
          patch.updatedAt = account.updatedAt || Date.now();
        }
        if (transferRes.rootId && (account.transferRootId !== transferRes.rootId || account.transferRootName !== transferRes.rootDirName)) {
          patch.transferRootId = transferRes.rootId;
          patch.transferRootName = transferRes.rootDirName;
        }
        if (Object.keys(patch).length > 0) patchAccount("guangya", patch);
      } else {
        throw new Error("该网盘暂未启用转存协议");
      }
    } catch (err) {
      const msg = String(err?.message || err);
      if (shouldMarkDeadLinkOnError(msg)) markShareDeadLink(provider, shareId, msg);
      throw err;
    }
    shareTitle = title || transferRes.shareTitle || "";
    videos = Array.isArray(transferRes.existingVideos) ? transferRes.existingVideos : [];
  }
  checkCancelled();
  report(35, "网盘转存完成，正在扫描视频文件...", { stage: "transferred", targetDirId, shareTitle });
  const latestAcc = getProviderAccount(provider) || account;
  if (videos.length === 0) {
    if (typeof host.sleep === "function") host.sleep(provider === "115" ? 600 : 300);
    if (provider === "quark") {
      videos = await listQuarkVideosRecursive(latestAcc, targetDirId);
    } else if (provider === "115") {
      let allFiles = [];
      for (let attempt = 0; attempt <= 3; attempt++) {
        checkCancelled();
        allFiles = await listPan115FilesRecursive(latestAcc, targetDirId);
        videos = filterVideoFiles(allFiles);
        if (videos.length > 0) break;
        if (attempt < 3) {
          report(45 + attempt * 5, "正在等待 115 目录同步...");
          if (typeof host.sleep === "function") host.sleep(900 + attempt * 500);
        }
      }
      if (videos.length === 0) throw new Error(classifyPan115NonVideoError(allFiles));
    } else if (provider === "guangya") {
      videos = await listGuangyaVideosRecursive(latestAcc, targetDirId);
    }
  }
  if (videos.length === 0) throw new Error("转存目录中未找到可播放的视频文件");
  return { targetDirId, shareTitle, videos };
}
function matchTransferredFilesToFreshVideos(recFiles, freshVideos) {
  const pairs = [];
  const usedIdx = /* @__PURE__ */ new Set();
  const tryClaim = (predicate) => {
    for (let i = 0; i < freshVideos.length; i++) {
      if (usedIdx.has(i)) continue;
      if (predicate(freshVideos[i])) {
        usedIdx.add(i);
        return freshVideos[i];
      }
    }
    return null;
  };
  if (recFiles.length === 1 && freshVideos.length === 1) {
    return [{ fileEntry: recFiles[0], freshVideo: freshVideos[0] }];
  }
  const unmatched = [];
  for (const f of recFiles) {
    const wantName = String(f?.filename || "").trim().toLowerCase();
    const hit = wantName ? tryClaim((v) => String(v?.filename || "").trim().toLowerCase() === wantName) : null;
    if (hit) pairs.push({ fileEntry: f, freshVideo: hit });
    else unmatched.push(f);
  }
  for (const f of unmatched) {
    const wantStem = fileStem(f?.filename || "").trim().toLowerCase();
    let hit = wantStem ? tryClaim((v) => fileStem(v?.filename || "").trim().toLowerCase() === wantStem) : null;
    if (!hit) {
      const seWant = extractSeasonEpisodeClassified(f?.filename || f?.strmPath || "", "");
      if (seWant.episode > 0) {
        const sWant = seWant.season || 1;
        hit = tryClaim((v) => {
          const seCand = extractSeasonEpisodeClassified(v?.filename || "", v?.relDir || "");
          return seCand.episode === seWant.episode && (seCand.season || 1) === sWant;
        });
      }
    }
    if (hit) pairs.push({ fileEntry: f, freshVideo: hit });
  }
  return pairs;
}
async function healDeletedCloudStreamFile(provider, account, requestedFid, clientUA = "") {
  const settings = normalizeSettings(host.settings.all());
  const acctId = resolveAccountIdentity(provider, account);
  const records = listRawTransferredRecords();
  let matchedRecord = null;
  let matchedFileEntry = null;
  let matchedSyncOnly = false;
  for (const rec of records) {
    if (rec?.hiddenByAccountSwitch) continue;
    if (String(rec?.provider || "") !== provider) continue;
    if (rec?.accountId && !isRecordOwnedByAccount(rec, provider, account)) continue;
    const files = Array.isArray(rec.files) ? rec.files : [];
    const hit = files.find(
      (f) => String(f?.fid || "") === requestedFid || Array.isArray(f?.prevFids) && f.prevFids.includes(requestedFid)
    );
    if (hit) {
      if (!rec?.shareId) {
        if (rec?.mode === "sync") matchedSyncOnly = true;
        continue;
      }
      matchedRecord = rec;
      matchedFileEntry = hit;
      break;
    }
  }
  if (!matchedRecord || !matchedFileEntry) {
    if (matchedSyncOnly) {
      throw new Error(`${providerLabel(provider)}中的同步文件已被删除，请重新同步目录后再播放`);
    }
    throw new Error(`${providerLabel(provider)}中的转存文件已被删除且无分享源记录，请重新搜索转存后再播放`);
  }
  host.log.info("self-healing deleted cloud file via share re-transfer", {
    provider,
    shareId: matchedRecord.shareId,
    requestedFid
  });
  const { videos } = await executeProviderShareTransferAndList({
    provider,
    account,
    settings,
    shareId: matchedRecord.shareId,
    password: matchedRecord.password || "",
    title: matchedRecord.title || ""
  });
  const recFiles = Array.isArray(matchedRecord.files) ? matchedRecord.files : [];
  const pairs = matchTransferredFilesToFreshVideos(recFiles, videos);
  const newFidByEntry = /* @__PURE__ */ new Map();
  let targetNewFid = "";
  for (const { fileEntry, freshVideo } of pairs) {
    const newFid = String(freshVideo?.fid || "").trim();
    if (!newFid) continue;
    newFidByEntry.set(fileEntry, newFid);
    if (fileEntry.fid) writeFidRemap(provider, acctId, fileEntry.fid, newFid);
    for (const old of fileEntry.prevFids || []) {
      writeFidRemap(provider, acctId, old, newFid);
    }
    if (fileEntry === matchedFileEntry) {
      targetNewFid = newFid;
      writeFidRemap(provider, acctId, requestedFid, newFid);
    }
  }
  if (!targetNewFid) {
    throw new Error(`自动补转存完成，但未在分享中找到对应视频文件 (${matchedFileEntry.filename || requestedFid})`);
  }
  const updatedFiles = recFiles.map((f) => {
    const newFid = newFidByEntry.get(f);
    if (!newFid || newFid === f.fid) return f;
    const prevFids = [...new Set([...Array.isArray(f.prevFids) ? f.prevFids : [], f.fid].filter(Boolean))];
    const rel = normalizeRelPath(f.strmPath);
    if (rel) {
      try {
        const exists = typeof host.userHome?.stat === "function" ? Boolean(host.userHome.stat(rel)) : true;
        if (exists) {
          const suffix = deriveStreamSuffixFromEntry(f);
          const signedUrl = host.serve.signUrl(
            "stream",
            { provider, fid: newFid },
            { pathSuffix: suffix, permanent: true }
          );
          host.userHome.write(rel, signedUrl + "\n");
        }
      } catch {
      }
    }
    return { ...f, fid: newFid, prevFids };
  });
  const latestAcc = getProviderAccount(provider) || account;
  const latestAccId = resolveAccountIdentity(provider, latestAcc);
  saveTransferredRecord({
    ...matchedRecord,
    ...latestAccId ? { accountId: latestAccId } : {},
    files: updatedFiles
  });
  return resolveProviderStreamInfo(provider, latestAcc, targetNewFid, clientUA);
}
