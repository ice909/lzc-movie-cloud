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
    if (cleaned.startsWith("{") && cleaned.endsWith("}")) {
      try {
        const parsed = JSON.parse(cleaned);
        const at = String(parsed?.accessToken || parsed?.access_token || "").trim();
        const rt = String(parsed?.refreshToken || parsed?.refresh_token || "").trim();
        if (at && /^[\x21-\x7e]{6,}$/.test(at) || rt && /^[\x21-\x7e]{6,}$/.test(rt)) {
          return cleaned;
        }
      } catch {
        return "";
      }
      return "";
    }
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
var RE_MULTI_DISC_PREFIX_END = /(?:^|[\s._\-])(?:cd|disc|part|pt)$/i;
var RE_CODEC_OR_SEASON_PREFIX_END = /(?:^|[\s._\-])(?:h|x|s|season|ep?|第)$/i;
var RE_EXPLICIT_MOVIE_COLLECTION_HINT = /(?:电影|合集|系列|部曲|打包|大合集|全系列|多部|影集|片单|全?\d+\s*部(?:合集|电影)?)/i;
var RE_GENERIC_SERIES_HINT = /^(?:(?:夸克|115|光鸭)?(?:网盘)?(?:分享链接?|转存|资源|合集|文件)|懒猫影视转存|云盘影视|影视|电影|剧集|电视剧|连续剧|网剧|短剧|国产剧|港剧|台剧|韩剧|日剧|美剧|英剧|泰剧|动漫|动画|番剧|综艺|纪录片|视频|新建文件夹)$/i;
var RESOLUTION_NUMS = /* @__PURE__ */ new Set([360, 480, 720, 1080, 2160]);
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
  let title = "";
  const quotedTitleMatch = text.match(/「([^」]{1,80})」/);
  if (quotedTitleMatch) {
    title = String(quotedTitleMatch[1] || "").trim();
  } else {
    const labeledTitleMatch = text.match(/(?:文件|名称|片名|标题)\s*[:：]\s*([^\n\r链]{1,80})/);
    if (labeledTitleMatch) {
      title = String(labeledTitleMatch[1] || "").replace(/https?:\/\/\S+/gi, "").trim();
    }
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
  if (!pwd && parsed.hash) {
    const hashPwd = parsed.hash.match(/(?:提取码|访问码|密码|receive_code|password|pwd)\s*[:：=\s]\s*([A-Za-z0-9]{4})\b/i);
    if (hashPwd) pwd = hashPwd[1];
  }
  const cleanUrl = rawUrl.replace(/#.*$/, "");
  if (host2.includes("quark.cn") || host2.includes("qoark.cn")) {
    const m = pathname.match(/\/s\/([A-Za-z0-9]+)/);
    if (!m) return null;
    const normalizedUrl = cleanUrl.replace(/pan\.qoark\.cn/i, "pan.quark.cn");
    return { provider: "quark", shareId: m[1], password: pwd, rawUrl: normalizedUrl, ...title ? { title } : {} };
  }
  if (host2.includes("115.com") || host2.includes("115cdn.com") || host2.includes("anxia.com")) {
    const m = pathname.match(/\/s\/([A-Za-z0-9]+)/);
    if (!m) return null;
    return { provider: "115", shareId: m[1], password: pwd, rawUrl: cleanUrl, ...title ? { title } : {} };
  }
  if (host2.includes("guangyapan.com")) {
    const m = pathname.match(/\/(?:s|share)\/([A-Za-z0-9_-]+)/);
    if (!m) return null;
    return { provider: "guangya", shareId: m[1], password: pwd, rawUrl: cleanUrl, ...title ? { title } : {} };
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
var CN_NUM_MAP = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
function parseCnInteger(raw) {
  const s = String(raw || "").trim();
  if (!s) return 0;
  if (/^\d+$/.test(s)) return Number(s);
  let total = 0;
  let current = 0;
  for (const ch of s) {
    if (ch === "百") {
      total += (current || 1) * 100;
      current = 0;
    } else if (ch === "十") {
      total += (current || 1) * 10;
      current = 0;
    } else if (Object.prototype.hasOwnProperty.call(CN_NUM_MAP, ch)) {
      current = CN_NUM_MAP[ch];
    } else {
      return 0;
    }
  }
  return total + current;
}
function extractSeasonFromText(text) {
  const s = String(text || "");
  const cnSe = s.match(/第\s*(\d{1,2})\s*季|Season[\s._-]*(\d{1,2})|\b[Ss](\d{1,2})\b/i);
  if (cnSe) {
    const n = Number(cnSe[1] || cnSe[2] || cnSe[3] || 0);
    if (n > 0 && n < 100) return n;
  }
  const cnWord = s.match(/第\s*([一二两三四五六七八九十]{1,3})\s*[季期]/);
  if (cnWord) {
    const n = parseCnInteger(cnWord[1]);
    if (n > 0 && n < 100) return n;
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
  const cnWordEp = name.match(/第\s*([一二两三四五六七八九十百零]{1,5})\s*[集话話期]/);
  if (cnWordEp) {
    const ep = parseCnInteger(cnWordEp[1]);
    if (ep > 0) {
      const season = extractSeasonFromText(name) || dirSeason || 1;
      return { season, episode: ep, kind: "strong" };
    }
  }
  const simpleEp = name.match(/(?:^|[\s.\-_\[（(])[Ee][Pp]?(\d{1,4})(?:$|[\s.\-_\]）)])/);
  if (simpleEp) {
    return { season: dirSeason || 1, episode: Number(simpleEp[1]), kind: "strong" };
  }
  const stem = fileStem(name);
  const bracketEp = stem.match(/[\[【]\s*(\d{1,3})\s*[\]】]/);
  if (bracketEp) {
    const rawN = Number(bracketEp[1]);
    if (rawN > 0 && rawN <= 999 && rawN !== 360 && rawN !== 480 && rawN !== 720) {
      return { season: dirSeason || 1, episode: rawN, kind: "delimited" };
    }
  }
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
function extractPrefixEpisodeCandidatesForStem(rawStem) {
  const stem = String(rawStem || "").trim();
  if (!stem || RE_DATE_STAMP_FILE.test(stem)) return [];
  const candidates = [];
  const seenKeys = /* @__PURE__ */ new Set();
  const addCandidate = (prefixRaw, sepKind, numStr, afterChar) => {
    const prefix = String(prefixRaw || "").replace(/[\s._\-]+$/g, "").trim();
    if (!prefix || [...prefix].length < 2) return;
    if (RE_MULTI_DISC_PREFIX_END.test(prefix) || RE_CODEC_OR_SEASON_PREFIX_END.test(prefix)) return;
    if (afterChar && /^[pPkKfFgGmMbBxXiI\d]/.test(afterChar)) return;
    const ep = Number(numStr);
    if (!Number.isInteger(ep) || ep <= 0 || ep > 2e3) return;
    if (ep >= 1900 && ep <= 2099) return;
    const isZeroPadded = numStr.length >= 2 && numStr.startsWith("0");
    const normPrefix = prefix.toLowerCase().replace(/[\s._\-]+/g, " ");
    const bucketKey = `${sepKind}|${normPrefix}`;
    if (seenKeys.has(bucketKey)) return;
    seenKeys.add(bucketKey);
    candidates.push({ bucketKey, prefix, sepKind, ep, isZeroPadded });
  };
  for (const m of stem.matchAll(/([\s._\-]+)(\d{1,4})(?=$|[\s._\-()（）[\]【】]|[\u4e00-\u9fff])/g)) {
    const idx = m.index ?? 0;
    if (idx <= 0) continue;
    const prefixRaw = stem.slice(0, idx);
    const numStr = m[2];
    const afterChar = stem.slice(idx + m[0].length, idx + m[0].length + 1);
    addCandidate(prefixRaw, "sep", numStr, afterChar);
  }
  for (const m of stem.matchAll(/([^\d\s._\-])(\d{1,4})(?=$|[\s._\-()（）[\]【】]|[\u4e00-\u9fff])/g)) {
    const idx = m.index ?? 0;
    const prefixRaw = stem.slice(0, idx + 1);
    const numStr = m[2];
    const afterChar = stem.slice(idx + m[0].length, idx + m[0].length + 1);
    addCandidate(prefixRaw, "attached", numStr, afterChar);
  }
  return candidates;
}
function selectBestPrefixEpisodeBucket(sliceVideos, hintTitle = "") {
  if (!Array.isArray(sliceVideos) || sliceVideos.length < 2) return null;
  const buckets = /* @__PURE__ */ new Map();
  for (const video of sliceVideos) {
    const name = String(video?.filename || video?.name || "");
    const stem = fileStem(name);
    const fileYear = extractBestYear(stem);
    const cands = extractPrefixEpisodeCandidatesForStem(stem);
    for (const c of cands) {
      let bucket = buckets.get(c.bucketKey);
      if (!bucket) {
        bucket = {
          prefix: c.prefix,
          sepKind: c.sepKind,
          entries: [],
          distinctEps: /* @__PURE__ */ new Set(),
          fileYears: /* @__PURE__ */ new Set(),
          hasZeroPadded: false,
          maxEp: 0
        };
        buckets.set(c.bucketKey, bucket);
      }
      bucket.entries.push({ video, ep: c.ep });
      bucket.distinctEps.add(c.ep);
      if (fileYear > 0) bucket.fileYears.add(fileYear);
      if (c.isZeroPadded) bucket.hasZeroPadded = true;
      if (c.ep > bucket.maxEp) bucket.maxEp = c.ep;
    }
  }
  const seriesCue = isSeriesCue(hintTitle);
  const movieCollectionHint = !seriesCue && RE_EXPLICIT_MOVIE_COLLECTION_HINT.test(String(hintTitle || ""));
  let best = null;
  for (const bucket of buckets.values()) {
    if (bucket.distinctEps.size < 2) continue;
    if ([...bucket.distinctEps].every((ep) => RESOLUTION_NUMS.has(ep))) continue;
    if (bucket.fileYears.size >= 2) continue;
    if (bucket.entries.length * 2 < sliceVideos.length && bucket.entries.length < 4) continue;
    if (movieCollectionHint && !bucket.hasZeroPadded) continue;
    const confidentSeries = seriesCue || bucket.hasZeroPadded || bucket.distinctEps.size >= 5 || bucket.sepKind === "sep" && bucket.maxEp >= 5 && bucket.entries.length >= 2;
    if (!confidentSeries) continue;
    if (!best || bucket.distinctEps.size > best.distinctEps.size || bucket.distinctEps.size === best.distinctEps.size && bucket.sepKind === "sep" && best.sepKind !== "sep" || bucket.distinctEps.size === best.distinctEps.size && bucket.sepKind === best.sepKind && bucket.prefix.length > best.prefix.length) {
      best = bucket;
    }
  }
  return best;
}
function inferGroupPrefixEpisodes(videos, hintTitle = "") {
  const matched = /* @__PURE__ */ new Map();
  if (!Array.isArray(videos) || videos.length < 2) {
    return { matched, commonPrefix: "", count: 0 };
  }
  const hintSeason = extractSeasonFromText(hintTitle);
  const byDir = /* @__PURE__ */ new Map();
  for (const v of videos) {
    const dirKey = String(v?.relDir || "").trim();
    if (!byDir.has(dirKey)) byDir.set(dirKey, []);
    byDir.get(dirKey).push(v);
  }
  let bestPrefix = "";
  let bestPrefixCount = 0;
  const applyBucket = (bucket) => {
    if (!bucket) return;
    if (bucket.entries.length > bestPrefixCount) {
      bestPrefix = bucket.prefix;
      bestPrefixCount = bucket.entries.length;
    }
    for (const { video, ep } of bucket.entries) {
      const season = extractSeasonFromText(video?.filename || video?.name || "") || extractSeasonFromText(video?.relDir || "") || hintSeason || 1;
      matched.set(video, { season, episode: ep });
    }
  };
  for (const sliceVideos of byDir.values()) {
    if (sliceVideos.length >= 2) {
      applyBucket(selectBestPrefixEpisodeBucket(sliceVideos, hintTitle));
    }
  }
  if (matched.size === 0) {
    applyBucket(selectBestPrefixEpisodeBucket(videos, hintTitle));
  }
  return { matched, commonPrefix: bestPrefix, count: matched.size };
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
  const nonBonusVideos = scanned.filter((s) => !s.isBonus).map((s) => s.video);
  const prefixSource = nonBonusVideos.length > 0 ? nonBonusVideos : videos;
  const prefixMatch = strongEpisodes === 0 ? inferGroupPrefixEpisodes(prefixSource, hintTitle) : { matched: /* @__PURE__ */ new Map(), commonPrefix: "", count: 0 };
  const prefixEpisodes = prefixMatch.count;
  const episodeOverrides = prefixMatch.matched.size > 0 ? prefixMatch.matched : null;
  let isMovieCollection = false;
  if (strongEpisodes === 0 && delimitedEpisodes < 2 && prefixEpisodes < 2 && dateStampedFiles < 2 && videos.length >= 2 && !isSeriesCue(hintTitle)) {
    if (distinctYears.size >= 2) {
      isMovieCollection = true;
    } else if (bareEpisodes === 0 && distinctMovieKeys.size >= 2 && RE_EXPLICIT_MOVIE_COLLECTION_HINT.test(String(hintTitle || ""))) {
      isMovieCollection = true;
    }
  }
  if (isMovieCollection) {
    return {
      mode: "movie_collection",
      cleanedHint,
      hintYear: cleanedHintObj.year,
      videos: nonBonusVideos.length > 0 ? nonBonusVideos : videos
    };
  }
  const isTV = strongEpisodes > 0 || delimitedEpisodes >= 2 || prefixEpisodes >= 2 || dateStampedFiles >= 2 || bareEpisodes >= 2 || bareEpisodes > 0 && isSeriesCue(hintTitle) || videos.length > 1 && isSeriesCue(hintTitle) || videos.length >= 2 && distinctMovieKeys.size >= 2;
  let preferredYear = cleanedHintObj.year || fileYear;
  if (!isTV && fileYear > 0 && distinctYears.size === 1) {
    preferredYear = fileYear;
  }
  const effectiveVideos = nonBonusVideos.length > 0 ? nonBonusVideos : videos;
  const prefixCleanedTitle = prefixMatch.commonPrefix ? cleanMediaTitle(prefixMatch.commonPrefix).title || prefixMatch.commonPrefix : "";
  let effectiveHint = cleanedHint;
  if (isTV && prefixCleanedTitle && (!effectiveHint || RE_GENERIC_SERIES_HINT.test(effectiveHint))) {
    effectiveHint = prefixCleanedTitle;
  }
  return {
    mode: isTV ? "tv" : "movie",
    cleanedHint: effectiveHint || fallbackFileTitle,
    fallbackFileTitle,
    preferredYear,
    videos: effectiveVideos,
    ...episodeOverrides ? { episodeOverrides } : {}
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
var QUOTA_MIN_TRANSFER_FREE_BYTES = 512 * 1024 * 1024;
function isSpaceErrorText(msg) {
  return /容量|空间|space|capacity|quota|storage.*full|insufficient|exceed/i.test(String(msg || ""));
}
function checkDriveSpaceEnough(providerName, quota, requiredBytes = 0) {
  if (!quota || !(Number(quota.totalBytes) > 0)) return;
  const total = Number(quota.totalBytes);
  const used = Math.max(0, Number(quota.usedBytes) || 0);
  const free = quota.freeBytes !== void 0 && quota.freeBytes !== null && Number(quota.freeBytes) >= 0 ? Number(quota.freeBytes) : Math.max(0, total - used);
  const req = Math.max(0, Number(requiredBytes) || 0);
  if (free < QUOTA_MIN_TRANSFER_FREE_BYTES) {
    throw new Error(
      `${providerName}剩余空间不足（已用 ${formatByteSize(used)} / ${formatByteSize(total)}，仅剩 ${formatByteSize(free)}），请先清理网盘空间并清空回收站，或切换其他网盘片源`
    );
  }
  if (req > 0 && req > free) {
    throw new Error(
      `${providerName}剩余空间不足：当前片源至少需要 ${formatByteSize(req)}，但仅剩 ${formatByteSize(free)}（已用 ${formatByteSize(used)} / ${formatByteSize(total)}），请先清理网盘空间并清空回收站，或切换其他网盘片源`
    );
  }
}
function formatSpaceFailureError(providerName, quota, rawMsg = "") {
  if (quota && Number(quota.totalBytes) > 0) {
    const total = Number(quota.totalBytes);
    const used = Math.max(0, Number(quota.usedBytes) || 0);
    const free = quota.freeBytes !== void 0 && quota.freeBytes !== null && Number(quota.freeBytes) >= 0 ? Number(quota.freeBytes) : Math.max(0, total - used);
    return `${providerName}剩余空间不足（已用 ${formatByteSize(used)} / ${formatByteSize(total)}，仅剩 ${formatByteSize(free)}），请清理或扩容后再试`;
  }
  return rawMsg && !/capacity\s*limit/i.test(rawMsg) ? `${providerName}剩余空间不足（${rawMsg}），请清理或扩容后再试` : `${providerName}剩余空间不足，请清理或扩容后再试`;
}
var RE_MISMATCH_GENERIC_STEM = /^(?:\d{1,4}|ep?\d{1,4}|s\d{1,2}e\d{1,4}|第?\d{1,4}[集话期]?|正片|完整版|未删减版?|蓝光|原盘|高码|高清|超清|国语|粤语|中字|movie|video|film|feature|main|disc\s*\d*|part\s*\d*|cd\s*\d*)$/i;
var RE_MISMATCH_EPISODE = /(?:^|[^a-z0-9])(?:s\d{1,2}e\d{1,4}|ep\d{1,4})(?:$|[^a-z0-9])|第\s*\d+\s*[集话]/i;
var RE_MISMATCH_COLLECTION_OR_TV = /(?:合集|系列|部曲|全集|打包|\d+\s*[-~至+]\s*\d+|第\s*[一二三四五六七八九十两\d]+\s*[季集话期]|全\s*\d+\s*[集话季期]|Season\s*\d+|(?:^|[^A-Za-z0-9])S\d{1,2}(?:E\d{1,4}|[-~至]S?\d{1,2}|$|[^A-Za-z0-9])|电视剧|剧集|美剧|韩剧|日剧|国产剧|综艺|番剧)/i;
var MISMATCH_LATIN_STOPWORDS = /* @__PURE__ */ new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "into",
  "part",
  "movie",
  "film",
  "vol",
  "episode",
  "edition",
  "cut",
  "uncut",
  "remastered",
  "extended",
  "directors",
  "director",
  "bluray",
  "remux",
  "uhd",
  "hdr",
  "dovi",
  "web",
  "webrip",
  "hdtv",
  "x264",
  "x265",
  "hevc",
  "dts",
  "atmos",
  "truehd",
  "aac",
  "mp4",
  "mkv"
]);
function hasCJKChar(s) {
  return /[\u4e00-\u9fff]/.test(String(s || ""));
}
var RE_OBFUSCATED_CJK_SYMBOL = /[\u4e00-\u9fff][@*#$%^&+=~\\/|·•\-_]+[\u4e00-\u9fffA-Za-z]/;
var RE_OBFUSCATED_CJK_PINYIN_SANDWICH = /[\u4e00-\u9fff][A-Za-z][\u4e00-\u9fff]/;
var RE_OBFUSCATED_CJK_TRAILING_PINYIN = /^[\u4e00-\u9fff]{1,6}(?:[-_@*#·•]?[A-Za-z][-_@*#·•]?[\u4e00-\u9fff]?){2,}$/;
function isObfuscatedCjkTitle(raw) {
  const s = String(raw || "").trim();
  if (!s || !hasCJKChar(s)) return false;
  return RE_OBFUSCATED_CJK_SYMBOL.test(s) || RE_OBFUSCATED_CJK_PINYIN_SANDWICH.test(s) || RE_OBFUSCATED_CJK_TRAILING_PINYIN.test(s);
}
function deobfuscateCjkText(raw) {
  let s = String(raw || "").trim();
  if (!s || !hasCJKChar(s)) return s;
  for (let i = 0; i < 6; i++) {
    const next = s.replace(/([\u4e00-\u9fff])[@*#$%^&+=~\\/|·•\-_]+([\u4e00-\u9fffA-Za-z])/g, "$1$2").replace(/([\u4e00-\u9fff])[A-Za-z]([\u4e00-\u9fff])/g, "$1$2");
    if (next === s) break;
    s = next;
  }
  return s.replace(/\s+/g, " ").trim();
}
function isOrderedSubsequence(sub, full) {
  if (!sub || !full || sub.length > full.length) return false;
  let i = 0;
  for (let j = 0; j < full.length && i < sub.length; j++) {
    if (sub[i] === full[j]) i += 1;
  }
  return i === sub.length;
}
function isObfuscatedVariantOf(candidateRaw, canonicalRaw) {
  const candClean = cleanMediaTitle(candidateRaw).title || String(candidateRaw || "").trim();
  const canonClean = cleanMediaTitle(canonicalRaw).title || String(canonicalRaw || "").trim();
  if (!candClean || !canonClean || candClean === canonClean) return false;
  if (!isObfuscatedCjkTitle(candClean) || isObfuscatedCjkTitle(canonClean)) return false;
  const candCjk = candClean.replace(/[^\u4e00-\u9fff]/g, "");
  const canonCjk = canonClean.replace(/[^\u4e00-\u9fff]/g, "");
  if (candCjk.length < 2 || canonCjk.length < 2) return false;
  if (!isOrderedSubsequence(candCjk, canonCjk)) return false;
  const coverage = candCjk.length / canonCjk.length;
  const missing = canonCjk.length - candCjk.length;
  return coverage >= 0.5 && missing <= Math.max(2, Math.floor(canonCjk.length / 2));
}
function hasSharedCJKBigram(a, b) {
  const cjkA = String(a || "").replace(/[^\u4e00-\u9fff]/g, "");
  const cjkB = String(b || "").replace(/[^\u4e00-\u9fff]/g, "");
  if (cjkA.length < 2 || cjkB.length < 2) return false;
  for (let i = 0; i <= cjkA.length - 2; i++) {
    if (cjkB.includes(cjkA.slice(i, i + 2))) return true;
  }
  return false;
}
function extractLatinWords(s) {
  const matches = String(s || "").toLowerCase().match(/[a-z]{2,}/g);
  if (!matches) return [];
  const out = [];
  for (const w of matches) {
    if (w.length >= 3 && !MISMATCH_LATIN_STOPWORDS.has(w) && !out.includes(w)) {
      out.push(w);
    }
  }
  return out;
}
function extractLatinInitials(s) {
  const words = String(s || "").toLowerCase().match(/[a-z0-9]+/g);
  if (!words || words.length < 2) return [];
  const full = words.map((w) => w[0]).join("");
  const noStop = words.filter((w) => w !== "the" && w !== "of" && w !== "and" && w !== "a" && w !== "an").map((w) => w[0]).join("");
  const out = [];
  if (full.length >= 3) out.push(full);
  if (noStop.length >= 3 && noStop !== full) out.push(noStop);
  return out;
}
function isVideoFilenameMismatch(fileName, expected) {
  if (!fileName || !expected) return false;
  if (String(expected.mediaType || "").toLowerCase() === "tv") return false;
  const rawShareTitle = String(expected.rawTitle || expected.title || "");
  if (RE_MISMATCH_COLLECTION_OR_TV.test(rawShareTitle)) return false;
  const stem = fileStem(fileName);
  if (!stem || RE_MISMATCH_EPISODE.test(stem)) return false;
  const { title: fClean, year: fYear } = cleanMediaTitle(stem);
  if (!fClean || RE_MISMATCH_GENERIC_STEM.test(fClean.trim())) return false;
  const normFClean = fClean.toLowerCase().replace(/[\s._\-:：·]+/g, "");
  const normStem = stem.toLowerCase().replace(/[\s._\-:：·]+/g, "");
  if (normFClean.length < 2 || RE_MISMATCH_GENERIC_STEM.test(normFClean)) return false;
  const expTitlePool = [];
  const pushExp = (v) => {
    const s = String(v || "").trim();
    if (s && !expTitlePool.includes(s)) expTitlePool.push(s);
  };
  pushExp(expected.title);
  pushExp(expected.originalTitle);
  pushExp(expected.englishTitle);
  if (expected.rawTitle) pushExp(cleanMediaTitle(expected.rawTitle).title);
  if (Array.isArray(expected.aliasQueries)) {
    for (const a of expected.aliasQueries) pushExp(a);
  }
  if (expTitlePool.length === 0) return false;
  const expYears = [];
  const pushYear = (y) => {
    const n = Number(y || 0);
    if (n >= 1900 && !expYears.includes(n)) expYears.push(n);
  };
  pushYear(expected.year);
  if (expected.rawTitle) pushYear(extractBestYear(expected.rawTitle));
  const expLatinWords = [];
  const expInitials = [];
  let hasExpCJK = false;
  for (const t of expTitlePool) {
    const normT = t.toLowerCase().replace(/[\s._\-:：·]+/g, "");
    if (normT.length >= 2 && (normStem.includes(normT) || normT.includes(normFClean))) {
      return false;
    }
    if (hasCJKChar(t)) {
      hasExpCJK = true;
      if (hasSharedCJKBigram(fClean, t)) return false;
    }
    for (const w of extractLatinWords(t)) {
      if (!expLatinWords.includes(w)) expLatinWords.push(w);
    }
    for (const ini of extractLatinInitials(t)) {
      if (!expInitials.includes(ini)) expInitials.push(ini);
    }
  }
  const fileLatinWords = extractLatinWords(fClean);
  for (const w of fileLatinWords) {
    if (expLatinWords.includes(w)) return false;
  }
  for (const ini of expInitials) {
    if (normFClean === ini || normFClean.startsWith(ini)) return false;
  }
  if (fYear >= 1900 && expYears.length > 0 && expYears.every((ey) => Math.abs(fYear - ey) >= 3)) {
    return true;
  }
  const fileCJK = fClean.replace(/[^\u4e00-\u9fff]/g, "");
  if (hasExpCJK && fileCJK.length >= 2) {
    return true;
  }
  if (!hasCJKChar(fClean) && expLatinWords.length > 0) {
    const fileTokens = fClean.toLowerCase().match(/[a-z]+/g) || [];
    const hasSubstantialLatinWord = fileLatinWords.some((w) => w.length >= 4);
    const yearMatches = fYear >= 1900 && expYears.some((ey) => Math.abs(fYear - ey) <= 1);
    if (fileTokens.length >= 2 && hasSubstantialLatinWord && !yearMatches) {
      return true;
    }
  }
  return false;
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
  const totalBytes = Math.max(
    0,
    gyInt(me?.totalCapacity) || gyInt(me?.total_capacity) || gyInt(me?.space_total) || 0
  );
  const usedBytes = Math.max(
    0,
    gyInt(me?.useCapacity) || gyInt(me?.used_capacity) || gyInt(me?.space_used) || 0
  );
  const capText = totalBytes > 0 ? formatCapacitySummary(usedBytes, totalBytes) : "";
  return {
    accessToken: token,
    refreshToken: rToken,
    clientId: cid,
    userId,
    nickname,
    detail: capText || "已授权",
    ...totalBytes > 0 ? { usedBytes, totalBytes } : {},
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
  let rawCred = gyStr(credential);
  let accessToken = "";
  let rToken = gyStr(refreshToken);
  let clientId = GUANGYA_CLIENT_ID;
  if (rawCred.startsWith("{") && rawCred.endsWith("}")) {
    try {
      const parsed = JSON.parse(rawCred);
      accessToken = gyStr(parsed?.accessToken || parsed?.access_token).replace(/^Bearer\s+/i, "");
      if (!rToken) rToken = gyStr(parsed?.refreshToken || parsed?.refresh_token);
      if (parsed?.clientId || parsed?.client_id) {
        clientId = gyStr(parsed.clientId || parsed.client_id) || GUANGYA_CLIENT_ID;
      }
    } catch {
    }
  } else {
    accessToken = rawCred.replace(/^Bearer\s+/i, "");
  }
  if (!accessToken && !rToken) {
    throw new Error("光鸭 Token 或 RefreshToken 不能为空");
  }
  if (accessToken && accessToken.length < 100 && !rToken) {
    rToken = accessToken;
    accessToken = "";
  }
  if (!accessToken && rToken) {
    const refreshed = await refreshGuangyaTokens(rToken, clientId);
    accessToken = refreshed.accessToken;
    rToken = refreshed.refreshToken;
  }
  return fetchGuangyaProfile(accessToken, rToken, clientId);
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
  let entries = [];
  try {
    entries = await listGuangyaDir(account, parentId);
  } catch (err) {
    if (depth === 0) throw err;
    return [];
  }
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
  const gyQuota = Number(account?.totalBytes || 0) > 0 ? {
    totalBytes: Number(account.totalBytes),
    usedBytes: Math.max(0, Number(account.usedBytes || 0)),
    freeBytes: Math.max(0, Number(account.totalBytes) - Number(account.usedBytes || 0))
  } : null;
  let restoreResp;
  try {
    const out = await guangyaAuthPost(account, "/userres/v1/restore_share", {
      accessToken: shareToken,
      fileIds,
      parentId: targetDirId
    });
    restoreResp = out.data;
  } catch (err) {
    const rawMsg = String(err?.message || err || "");
    if (isSpaceErrorText(rawMsg)) {
      throw new Error(formatSpaceFailureError("光鸭云盘", gyQuota, rawMsg));
    }
    throw err;
  }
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
    const rawMsg = String(restoreResp.error || restoreResp.msg || "");
    if (isSpaceErrorText(rawMsg)) {
      throw new Error(formatSpaceFailureError("光鸭云盘", gyQuota, rawMsg));
    }
    throw new Error(`光鸭转存失败: ${rawMsg}`);
  }
  host.sleep(600);
  return {
    rootId,
    rootDirName: desiredRootName,
    targetDirId,
    shareTitle
  };
}
async function guangyaBatchCheckSharesAlive(entries, account = null) {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const results = entries.map(() => null);
  const valid = [];
  for (let i = 0; i < entries.length; i++) {
    const parsed = parseShareLink(entries[i]?.link || "", entries[i]?.password || "");
    if (!parsed || parsed.provider !== "guangya" || !parsed.shareId) {
      results[i] = false;
      continue;
    }
    valid.push({ idx: i, shareId: parsed.shareId, password: parsed.password || "" });
  }
  if (valid.length === 0) return results;
  const headers = {
    ...gyHeaders(gyStr(account?.accessToken), gyStr(account?.clientId) || GUANGYA_CLIENT_ID),
    "Content-Type": "application/json"
  };
  for (let start = 0; start < valid.length; start += 8) {
    const slice = valid.slice(start, start + 8);
    let slots = [];
    try {
      slots = await host.fetch(
        slice.map((x) => ({
          url: `${API_BASE}/userres/v1/get_share_access_token`,
          method: "POST",
          headers,
          body: x.password ? { shareId: x.shareId, password: x.password, pwd: x.password } : { shareId: x.shareId },
          timeoutMs: 2500
        }))
      );
    } catch {
      continue;
    }
    if (!Array.isArray(slots)) continue;
    for (let j = 0; j < slice.length; j++) {
      const slot = slots[j];
      if (!slot || slot.error) continue;
      if (slot.status === 404) {
        results[slice[j].idx] = false;
        continue;
      }
      try {
        const body = typeof slot.json === "function" ? await slot.json() : slot.body ? JSON.parse(slot.body) : null;
        if (body?.data?.accessToken) {
          results[slice[j].idx] = true;
        } else if (body && (body.error || body.msg && body.msg !== "success")) {
          results[slice[j].idx] = false;
        }
      } catch {
      }
    }
  }
  return results;
}
async function getGuangyaDownloadUrl(account, fileId) {
  let primaryErr = "";
  let tokenUpdated = false;
  try {
    const { data, updated } = await guangyaAuthPost(account, "/userres/v1/get_res_download_url", {
      fileId
    });
    if (updated) tokenUpdated = true;
    const dlUrl = gyStr(data?.data?.signedURL);
    if (dlUrl) {
      return {
        url: dlUrl,
        headers: { "User-Agent": GUANGYA_UA },
        updatedAccount: tokenUpdated ? account : null
      };
    }
    primaryErr = gyStr(data?.msg) || gyStr(data?.error);
  } catch (err) {
    primaryErr = String(err?.message || err || "");
  }
  try {
    const { data: detail, updated: dUpd } = await guangyaAuthPost(
      account,
      "/userres/v1/file/get_file_detail",
      { fileId }
    );
    if (dUpd) tokenUpdated = true;
    const info = detail?.data?.fileInfo || detail?.data || {};
    const gcid = gyStr(info?.gcid);
    if (gcid) {
      const { data: vodResp, updated: vUpd } = await guangyaAuthPost(
        account,
        "/userres/v1/file/get_vod_download_url",
        { fileId, gcid }
      );
      if (vUpd) tokenUpdated = true;
      const vodUrl = gyStr(vodResp?.data?.signedURL);
      if (vodUrl) {
        return {
          url: vodUrl,
          headers: { "User-Agent": GUANGYA_UA },
          updatedAccount: tokenUpdated ? account : null
        };
      }
    }
  } catch {
  }
  throw new Error(`光鸭未返回有效下载地址: ${primaryErr || "未知错误"}`);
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
async function fetchPan115Quota(cookie) {
  const cleanCookie = String(cookie || "").trim();
  if (!cleanCookie) return null;
  try {
    const spaceResp = await host.fetch(`${PAN115_WEBAPI_BASE}/files/index_info?count_space_nums=0`, {
      headers: pan115Headers(cleanCookie),
      timeoutMs: 4e3
    });
    if (!spaceResp?.ok) return null;
    const spaceData = await spaceResp.json();
    const si = spaceData?.data?.space_info || {};
    const total = Number(si?.all_total?.size || 0);
    const used = Math.max(0, Number(si?.all_use?.size || 0));
    const freeRaw = Number(si?.all_remain?.size);
    if (!(total > 0)) return null;
    return {
      totalBytes: total,
      usedBytes: used,
      freeBytes: Number.isFinite(freeRaw) && freeRaw >= 0 ? freeRaw : Math.max(0, total - used)
    };
  } catch {
    return null;
  }
}
function parsePan115SnapCheckPayload(rawBody) {
  if (!rawBody) return { alive: null, warning: "" };
  let body;
  try {
    body = typeof rawBody === "string" ? JSON.parse(rawBody) : rawBody;
  } catch {
    return { alive: null, warning: "" };
  }
  if (p115JsonTruthy(body?.state)) {
    const si = body?.data?.shareinfo || {};
    const shareState = Number(si.share_state ?? 0);
    const forbidReason = String(si.forbid_reason || "").trim();
    const haveVio = Number(si.have_vio_file ?? 0);
    const expireTime = Number(si.expire_time ?? 0);
    const nowSec = Math.floor(Date.now() / 1e3);
    if (shareState !== 0 && shareState !== 1 || forbidReason !== "" || haveVio !== 0 || expireTime > 0 && expireTime < nowSec) {
      return { alive: false, warning: "" };
    }
    let warning = pan115InspectSnapWarning(body?.data?.list);
    if (!warning) {
      const shareTitle = p115JsonStr(si.share_title);
      if (/(?:\.iso\b|\bBDISO\b|原盘\s*ISO)/i.test(shareTitle)) warning = "ISO原盘镜像（不支持直连播放）";
      else if (/\.(?:zip|rar|7z)\b/i.test(shareTitle)) warning = "压缩包资源（不支持直连播放）";
    }
    return { alive: true, warning };
  }
  const errno = Number(body?.errno || 0);
  const errStr = p115JsonStr(body?.error);
  if (errno === 4100008 || errno === 4100010 || errno === 4100012 || errno === 4100018 || errno === 4100026 || /失效|取消|过期|不存在|违规|访问码|提取码|关闭/.test(errStr)) {
    return { alive: false, warning: "" };
  }
  return { alive: null, warning: "" };
}
async function pan115BatchCheckSharesAlive(entries, cookie = "") {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const results = entries.map(() => ({ alive: null, warning: "" }));
  const pending = [];
  for (let i = 0; i < entries.length; i++) {
    const parsed = parseShareLink(entries[i]?.link || "", entries[i]?.password || "");
    if (!parsed || parsed.provider !== "115" || !parsed.shareId) {
      results[i] = { alive: false, warning: "" };
      continue;
    }
    const url = `${PAN115_WEBAPI_BASE}/share/snap?share_code=${encodeURIComponent(parsed.shareId)}&receive_code=${encodeURIComponent(parsed.password || "")}&cid=0&limit=20&offset=0`;
    pending.push({ idx: i, url });
  }
  const headers = pan115Headers(cookie);
  for (let start = 0; start < pending.length; start += 8) {
    const slice = pending.slice(start, start + 8);
    let slots = [];
    try {
      slots = await host.fetch(
        slice.map((x) => ({
          url: x.url,
          method: "GET",
          headers,
          timeoutMs: 2500
        }))
      );
    } catch {
      continue;
    }
    if (!Array.isArray(slots)) continue;
    for (let j = 0; j < slice.length; j++) {
      const slot = slots[j];
      if (!slot || slot.error) continue;
      try {
        const raw = typeof slot.text === "function" ? await slot.text() : slot.body || "";
        if (raw) {
          results[slice[j].idx] = parsePan115SnapCheckPayload(raw);
        }
      } catch {
      }
    }
  }
  return results;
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
  let estimatedBytes = 0;
  for (const it of snapList) {
    const sz = Number(it?.s || it?.size || 0);
    if (sz > 0) estimatedBytes += sz;
  }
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
        for (const sit of subSnap.items || []) {
          const sz = Number(sit?.s || sit?.size || 0);
          if (sz > 0) estimatedBytes += sz;
        }
        pan115ThrowSnapWarningError(pan115InspectSnapWarning(subSnap.items));
      } catch (err) {
        if (String(err?.message || "").includes("ISO") || String(err?.message || "").includes("压缩包")) {
          throw err;
        }
      }
    }
  }
  const preQuota = await fetchPan115Quota(cookie);
  checkDriveSpaceEnough("115 网盘", preQuota, estimatedBytes);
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
        if (isSpaceErrorText(errText) || errno === 20019 || errno === 20013) {
          const freshQuota = await fetchPan115Quota(cookie);
          throw Object.assign(
            new Error(formatSpaceFailureError("115 网盘", freshQuota, errText)),
            { fatal: true }
          );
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
async function listPan115FilesRecursive(account, startCid = "0", maxDepth = 6, maxFiles = 2e3) {
  const cookie = account?.cookie;
  if (!cookie) throw new Error("115 未登录");
  const files = [];
  const queue = [{ cid: String(startCid || "0"), relDir: "", depth: 0 }];
  while (queue.length > 0 && files.length < maxFiles) {
    const current = queue.shift();
    let entries = [];
    try {
      entries = await pan115ListDir(cookie, current.cid);
    } catch (err) {
      if (current.depth === 0) throw err;
      continue;
    }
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
        if (files.length >= maxFiles) break;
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
  if (cookie) {
    const setCookies = resp?.setCookies || resp?.headers?.setCookies?.() || [];
    if (Array.isArray(setCookies) && setCookies.length > 0) {
      const merged = mergeCookieString(cookie, setCookies);
      if (merged && merged !== cookie) {
        resp._mergedCookie = merged;
        if (quarkCookieUpdater) {
          try {
            quarkCookieUpdater(merged);
          } catch {
          }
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
function normalizeQuarkWriteError(rawMessage, fallbackText, code = 0, quota = null) {
  const msg = String(rawMessage || "").trim();
  if (Number(code) === 41020 || isSpaceErrorText(msg)) {
    return formatSpaceFailureError("夸克网盘", quota, msg);
  }
  return msg || fallbackText;
}
var RE_LOW_PRIORITY_SUBDIR = /(?:字幕|sub|subtitle|海报|poster|花絮|extra|bonus|壁纸|预告|trailer|特典)/i;
function quarkShareDetailUrl(pwdId, stoken, pdirFid = "0", page = 1) {
  return `${DRIVE_BASE}/share/sharepage/detail?pr=ucpro&fr=pc&pwd_id=${encodeURIComponent(pwdId)}&stoken=${encodeURIComponent(stoken)}&pdir_fid=${encodeURIComponent(pdirFid || "0")}&_page=${page}&_size=100&_fetch_share=1`;
}
function quarkClassifyTokenFailure(out) {
  const code = Number(out?.code || 0);
  if (code === 41004 || code === 41008 || code === 41010 || code === 41011 || code === 41038) {
    return false;
  }
  const msg = String(out?.message || "");
  for (const kw of ["失效", "不存在", "删除", "取消", "违规", "过期", "提取码", "没有被分享"]) {
    if (msg.includes(kw)) return false;
  }
  return null;
}
async function fetchQuarkQuota(cookie) {
  const cleanCookie = String(cookie || "").trim();
  if (!cleanCookie) return null;
  try {
    const resp = await quarkFetch(
      `${DRIVE_BASE}/member?pr=ucpro&fr=pc&fetch_subscribe=true`,
      { headers: quarkHeaders(cleanCookie), timeoutMs: 4e3 },
      cleanCookie
    );
    if (!resp?.ok) return null;
    const data = await resp.json();
    if (data?.code !== 0) return null;
    const total = Number(data?.data?.total_capacity || 0);
    const used = Math.max(0, Number(data?.data?.use_capacity || 0));
    if (!(total > 0)) return null;
    return {
      totalBytes: total,
      usedBytes: used,
      freeBytes: Math.max(0, total - used)
    };
  } catch {
    return null;
  }
}
async function deleteQuarkFiles(cookie, fids) {
  const list = (Array.isArray(fids) ? fids : []).map((x) => String(x || "").trim()).filter((x) => x && x !== "0");
  if (!cookie || list.length === 0) return false;
  try {
    await quarkFetch(
      `${DRIVE_BASE}/file/delete?pr=ucpro&fr=pc`,
      {
        method: "POST",
        headers: { ...quarkHeaders(cookie), "Content-Type": "application/json" },
        body: { action_type: 2, filelist: list, exclude_fids: [] },
        timeoutMs: 4e3
      },
      cookie
    );
    return true;
  } catch {
    return false;
  }
}
async function readBatchSlotJson(slot) {
  if (!slot || slot.error || !slot.ok) return null;
  try {
    if (typeof slot.json === "function") return await slot.json();
    if (typeof slot.text === "function") {
      const txt = await slot.text();
      return txt ? JSON.parse(txt) : null;
    }
    if (slot.body) return JSON.parse(slot.body);
  } catch {
    return null;
  }
  return null;
}
async function quarkProbeShareVideos(pwdId, stoken, cookie, initialRootItems = null, maxDirChecks = 24, timeoutMs = 3e3, expected = null) {
  const limit = Math.max(1, maxDirChecks || 12);
  let foundISO = false;
  let foundArchive = false;
  let mismatchedFile = "";
  let estimatedBytes = 0;
  let checksDone = 0;
  let networkErr = false;
  const queue = [];
  const inspectList = (list) => {
    let foundPlayable = false;
    const normalDirs = [];
    const lowPrioDirs = [];
    for (const e of list || []) {
      if (!e) continue;
      if (e.dir) {
        if (e.fid) {
          if (RE_LOW_PRIORITY_SUBDIR.test(String(e.file_name || ""))) lowPrioDirs.push(String(e.fid));
          else normalDirs.push(String(e.fid));
        }
        continue;
      }
      const sz = Number(e.size || 0);
      if (sz > 0) estimatedBytes += sz;
      const name = String(e.file_name || "");
      if (isVideoFilename(name)) {
        if (expected && isVideoFilenameMismatch(name, expected)) {
          if (!mismatchedFile) mismatchedFile = name;
          continue;
        }
        foundPlayable = true;
      } else {
        const ext = fileExt(name);
        if (ext === ".iso") foundISO = true;
        else if (ext === ".zip" || ext === ".rar" || ext === ".7z") foundArchive = true;
      }
    }
    for (const fid of normalDirs) queue.push(fid);
    for (const fid of lowPrioDirs) queue.push(fid);
    return foundPlayable;
  };
  if (Array.isArray(initialRootItems)) {
    if (inspectList(initialRootItems)) {
      return { status: "playable", foundISO, foundArchive, mismatchedFile: "", estimatedBytes };
    }
  } else {
    queue.push("0");
  }
  const headers = quarkHeaders(cookie);
  while (queue.length > 0 && checksDone < limit) {
    if (queue.length > 1) {
      const batchSize = Math.min(8, queue.length, limit - checksDone);
      const dirFids = queue.splice(0, batchSize);
      checksDone += dirFids.length;
      let slots = null;
      try {
        slots = await host.fetch(
          dirFids.map((fid) => ({
            url: quarkShareDetailUrl(pwdId, stoken, fid),
            method: "GET",
            headers,
            timeoutMs
          }))
        );
      } catch {
        networkErr = true;
        break;
      }
      if (!Array.isArray(slots) || slots.length !== dirFids.length) {
        networkErr = true;
        break;
      }
      for (const slot of slots) {
        const detResp = await readBatchSlotJson(slot);
        if (!detResp || detResp.code !== 0) {
          networkErr = true;
          continue;
        }
        const list = detResp?.data?.list || [];
        if (inspectList(list)) {
          return { status: "playable", foundISO, foundArchive, mismatchedFile: "", estimatedBytes };
        }
      }
      continue;
    }
    const dirFid = queue.shift();
    checksDone += 1;
    try {
      const resp = await quarkFetch(
        quarkShareDetailUrl(pwdId, stoken, dirFid),
        { headers, timeoutMs },
        cookie
      );
      const detResp = await resp.json();
      if (!resp.ok || !detResp || detResp.code !== 0) {
        networkErr = true;
        break;
      }
      const list = detResp?.data?.list || [];
      if (inspectList(list)) {
        return { status: "playable", foundISO, foundArchive, mismatchedFile: "", estimatedBytes };
      }
    } catch {
      networkErr = true;
      break;
    }
  }
  if (!networkErr && queue.length === 0) {
    if (mismatchedFile) {
      return { status: "mismatch", foundISO, foundArchive, mismatchedFile, estimatedBytes };
    }
    return { status: "empty", foundISO, foundArchive, mismatchedFile: "", estimatedBytes };
  }
  return { status: "unknown", foundISO, foundArchive, mismatchedFile, estimatedBytes };
}
async function quarkBatchCheckSharesAlive(entries, cookie = "", onShareMeta = null) {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const results = entries.map(() => null);
  const tokenHeaders = { ...quarkHeaders(cookie), "Content-Type": "application/json" };
  const detailHeaders = quarkHeaders(cookie);
  const parsedEntries = [];
  for (let i = 0; i < entries.length; i++) {
    const parsed = parseShareLink(entries[i]?.link || "", entries[i]?.password || "");
    if (!parsed || parsed.provider !== "quark" || !parsed.shareId) {
      results[i] = false;
      continue;
    }
    parsedEntries.push({
      idx: i,
      pwdId: parsed.shareId,
      pwd: parsed.password || "",
      expected: entries[i]?.expected || null
    });
  }
  if (parsedEntries.length === 0) return results;
  const active = [];
  for (let start = 0; start < parsedEntries.length; start += 8) {
    const slice = parsedEntries.slice(start, start + 8);
    let slots = [];
    try {
      slots = await host.fetch(
        slice.map((item) => ({
          url: `${DRIVE_BASE}/share/sharepage/token?pr=ucpro&fr=pc`,
          method: "POST",
          headers: tokenHeaders,
          body: { pwd_id: item.pwdId, passcode: item.pwd },
          timeoutMs: 2e3
        }))
      );
    } catch {
      continue;
    }
    if (!Array.isArray(slots)) continue;
    for (let j = 0; j < slice.length; j++) {
      const item = slice[j];
      const out = await readBatchSlotJson(slots[j]);
      if (!out) continue;
      if (out.code === 0 && out?.data?.stoken) {
        const shareTitleStr = String(out?.data?.title || "");
        if (typeof onShareMeta === "function" && shareTitleStr) {
          try {
            onShareMeta(item.idx, shareTitleStr, "");
          } catch {
          }
        }
        active.push({
          idx: item.idx,
          pwdId: item.pwdId,
          stoken: out.data.stoken,
          shareTitle: shareTitleStr,
          expected: item.expected,
          queue: ["0"],
          checksDone: 0,
          netErr: false,
          sawMismatch: false,
          done: false
        });
      } else {
        results[item.idx] = quarkClassifyTokenFailure(out);
      }
    }
  }
  const maxDirChecksPerShare = 14;
  const maxWaves = 6;
  for (let wave = 0; wave < maxWaves; wave++) {
    const jobs = [];
    let progressed = true;
    while (jobs.length < 8 && progressed) {
      progressed = false;
      for (const sh of active) {
        if (jobs.length >= 8) break;
        if (sh.done || sh.queue.length === 0 || sh.checksDone >= maxDirChecksPerShare) continue;
        const fid = sh.queue.shift();
        sh.checksDone += 1;
        jobs.push({ sh, fid });
        progressed = true;
      }
    }
    if (jobs.length === 0) break;
    let slots = [];
    try {
      slots = await host.fetch(
        jobs.map((job) => ({
          url: quarkShareDetailUrl(job.sh.pwdId, job.sh.stoken, job.fid),
          method: "GET",
          headers: detailHeaders,
          timeoutMs: 2e3
        }))
      );
    } catch {
      break;
    }
    if (!Array.isArray(slots)) break;
    for (let j = 0; j < jobs.length; j++) {
      const sh = jobs[j].sh;
      if (sh.done) continue;
      const detResp = await readBatchSlotJson(slots[j]);
      if (!detResp || detResp.code !== 0) {
        sh.netErr = true;
        continue;
      }
      const list = detResp?.data?.list || [];
      let foundPlayable = false;
      let foundVideoName = "";
      const normalDirs = [];
      const lowPrioDirs = [];
      for (const e of list) {
        if (!e) continue;
        if (e.dir) {
          if (e.fid) {
            if (RE_LOW_PRIORITY_SUBDIR.test(String(e.file_name || ""))) lowPrioDirs.push(String(e.fid));
            else normalDirs.push(String(e.fid));
          }
        } else {
          const fname = String(e.file_name || "");
          if (isVideoFilename(fname)) {
            if (sh.expected && isVideoFilenameMismatch(fname, sh.expected)) {
              sh.sawMismatch = true;
              continue;
            }
            foundPlayable = true;
            foundVideoName = fname;
            break;
          }
        }
      }
      if (foundPlayable) {
        results[sh.idx] = true;
        sh.done = true;
        sh.queue = [];
        if (typeof onShareMeta === "function" && foundVideoName) {
          try {
            onShareMeta(sh.idx, sh.shareTitle || "", foundVideoName);
          } catch {
          }
        }
      } else {
        for (let k = normalDirs.length - 1; k >= 0; k--) sh.queue.unshift(normalDirs[k]);
        for (const fid of lowPrioDirs) sh.queue.push(fid);
      }
    }
    for (const sh of active) {
      if (!sh.done && !sh.netErr && sh.queue.length === 0) {
        results[sh.idx] = sh.sawMismatch ? "mismatch" : false;
        sh.done = true;
      }
    }
  }
  return results;
}
async function ensureFolder(cookie, parentFid, dirName) {
  const cleanName = sanitizePathSegment(dirName, 80) || "懒猫影视转存";
  const listUrl = `${DRIVE_BASE}/file/sort?pr=ucpro&fr=pc&pdir_fid=${encodeURIComponent(parentFid)}&_page=1&_size=200&_sort=file_name:asc`;
  const listResp = await quarkFetch(listUrl, { headers: quarkHeaders(cookie) }, cookie);
  const listData = await listResp.json();
  const existing = (listData?.data?.list || []).find((f) => f.dir && f.file_name === cleanName);
  if (existing?.fid) return existing.fid;
  const createResp = await quarkFetch(
    `${DRIVE_BASE}/file?pr=ucpro&fr=pc`,
    {
      method: "POST",
      headers: { ...quarkHeaders(cookie), "Content-Type": "application/json" },
      body: { pdir_fid: parentFid, file_name: cleanName, dir_path: "", dir_init_lock: false }
    },
    cookie
  );
  const createData = await createResp.json();
  if (createResp.ok && createData?.data?.fid) {
    return createData.data.fid;
  }
  const retryResp = await quarkFetch(listUrl, { headers: quarkHeaders(cookie) }, cookie);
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
  let cookie = account.cookie;
  const trackCookie = (resp) => {
    if (resp?._mergedCookie) {
      cookie = resp._mergedCookie;
      account.cookie = cookie;
    }
    return resp;
  };
  const desiredRootName = sanitizePathSegment(rootDirName || "懒猫影视转存", 80) || "懒猫影视转存";
  const stResp = trackCookie(
    await quarkFetch(
      `${DRIVE_BASE}/share/sharepage/token?pr=ucpro&fr=pc`,
      {
        method: "POST",
        headers: { ...quarkHeaders(cookie), "Content-Type": "application/json" },
        body: { pwd_id: shareId, passcode: password || "" }
      },
      cookie
    )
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
    const detailResp = trackCookie(
      await quarkFetch(
        quarkShareDetailUrl(shareId, stoken, "0", page),
        { headers: quarkHeaders(cookie) },
        cookie
      )
    );
    const detailData = await detailResp.json();
    const list = detailData?.data?.list || [];
    shareItems.push(...list);
    if (list.length < 100) break;
  }
  if (shareItems.length === 0) {
    throw new Error("该分享已失效，文件已被分享者删除");
  }
  const explicitTitle = String(title || "").trim();
  const hasExplicitTitle = Boolean(
    explicitTitle && !/(?:分享链接|网盘资源|网盘分享)$/i.test(explicitTitle)
  );
  const expectedCleaned = hasExplicitTitle ? cleanMediaTitle(explicitTitle) : { title: "", year: 0 };
  const transferExpected = expectedCleaned.title ? { title: expectedCleaned.title, rawTitle: explicitTitle, year: expectedCleaned.year } : null;
  const preProbe = await quarkProbeShareVideos(
    shareId,
    stoken,
    cookie,
    shareItems,
    24,
    3500,
    transferExpected
  );
  if (preProbe.status === "mismatch") {
    throw new Error(
      `该夸克分享内的视频文件（${preProbe.mismatchedFile}）与目标影片不匹配，已自动拦截，请选择其他片源`
    );
  }
  if (preProbe.status === "empty") {
    if (preProbe.foundISO) {
      throw new Error("该夸克分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源");
    }
    if (preProbe.foundArchive) {
      throw new Error("该夸克分享为压缩包（.zip/.rar），不支持直接播放，请选择非压缩包片源");
    }
    throw new Error("该夸克分享内没有可转存的视频文件（可能已被清理为空目录）");
  }
  let rootFileBytes = 0;
  for (const item of shareItems) {
    if (!item?.dir && Number(item?.size || 0) > 0) rootFileBytes += Number(item.size);
  }
  const estimatedShareBytes = Math.max(rootFileBytes, Number(preProbe?.estimatedBytes || 0));
  const preQuota = await fetchQuarkQuota(cookie);
  checkDriveSpaceEnough("夸克网盘", preQuota, estimatedShareBytes);
  let rootFid = account.transferRootName === desiredRootName ? account.transferRootFid || "" : "";
  if (rootFid) {
    try {
      const chkResp = await quarkFetch(
        `${DRIVE_BASE}/file/sort?pr=ucpro&fr=pc&pdir_fid=${encodeURIComponent(rootFid)}&_page=1&_size=1`,
        { headers: quarkHeaders(cookie) },
        cookie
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
  let targetDirWasEmpty = true;
  try {
    const existingFiles = await listQuarkFilesRecursive(account, targetDirFid);
    if (existingFiles.length > 0) targetDirWasEmpty = false;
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
          existingVideos,
          targetDirWasEmpty: false
        };
      }
    }
  } catch {
  }
  const cleanupEmptyTargetDir = async () => {
    if (!targetDirWasEmpty || !targetDirFid || targetDirFid === rootFid || targetDirFid === "0") return;
    await deleteQuarkFiles(cookie, [targetDirFid]);
  };
  const diagnoseQuarkTransferError = async (rawMsg, fallbackText, code = 0) => {
    const msg = String(rawMsg || "").trim();
    const isSpace = Number(code) === 41020 || isSpaceErrorText(msg);
    if (!msg || msg === "未知错误" || isSpace) {
      const freshQuota = await fetchQuarkQuota(cookie);
      if (freshQuota && freshQuota.totalBytes > 0) {
        if (isSpace || freshQuota.freeBytes < 300 * 1024 * 1024 * 1024) {
          return formatSpaceFailureError("夸克网盘", freshQuota, msg);
        }
      }
      if (isSpace) {
        return formatSpaceFailureError("夸克网盘", null, msg);
      }
    }
    return normalizeQuarkWriteError(msg, fallbackText, code);
  };
  const saveResp = await quarkFetch(
    `${DRIVE_BASE}/share/sharepage/save?pr=ucpro&fr=pc`,
    {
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
    },
    cookie
  );
  const saveData = await saveResp.json();
  if (!saveResp.ok || saveData?.code !== 0) {
    if (existingVideos.length > 0) {
      return {
        rootFid,
        rootDirName: desiredRootName,
        targetDirFid,
        shareTitle,
        existingVideos,
        targetDirWasEmpty: false
      };
    }
    await cleanupEmptyTargetDir();
    throw new Error(await diagnoseQuarkTransferError(saveData?.message, "夸克转存提交失败", saveData?.code));
  }
  const taskId = saveData?.data?.task_id;
  let taskDone = !taskId;
  if (taskId) {
    for (let i = 0; i < 45; i++) {
      let fatalTaskErr = null;
      try {
        const tResp = trackCookie(
          await quarkFetch(
            `${DRIVE_BASE}/task?pr=ucpro&fr=pc&task_id=${encodeURIComponent(taskId)}&retry_index=${i}`,
            { headers: quarkHeaders(cookie), timeoutMs: 4e3 },
            cookie
          )
        );
        const tData = await tResp.json();
        const td = tData?.data || null;
        if (td?.status === 2) {
          taskDone = true;
        } else if (td?.status === 3) {
          if (existingVideos.length > 0) {
            return {
              rootFid,
              rootDirName: desiredRootName,
              targetDirFid,
              shareTitle,
              existingVideos,
              targetDirWasEmpty: false,
              taskDone: true
            };
          }
          const rawErr = td?.message || td?.error_msg || td?.save_as?.message || tData?.message || (td?.code ? `code=${td.code}` : "");
          await cleanupEmptyTargetDir();
          fatalTaskErr = new Error(
            await diagnoseQuarkTransferError(rawErr, "夸克转存任务失败", td?.code || tData?.code)
          );
        }
      } catch {
      }
      if (fatalTaskErr) throw fatalTaskErr;
      if (taskDone) break;
      host.sleep(600);
    }
  }
  return {
    rootFid,
    rootDirName: desiredRootName,
    targetDirFid,
    shareTitle,
    targetDirWasEmpty,
    taskDone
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
var VERIFY_CACHE_PREFIX = "cloud:verify:v1:";
var VERIFY_ALIVE_TTL_SEC = 1800;
var VERIFY_DEAD_TTL_SEC = 7200;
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
var NON_VIDEO_EXTENSIONS = /* @__PURE__ */ new Set([
  ".mp3",
  ".flac",
  ".wav",
  ".ape",
  ".aac",
  ".ogg",
  ".m4a",
  ".wma",
  ".pdf",
  ".epub",
  ".mobi",
  ".azw3",
  ".txt",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".py",
  ".js",
  ".apk",
  ".exe",
  ".dmg",
  ".msi",
  ".ipa",
  ".deb",
  ".rpm",
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp",
  ".bmp",
  ".svg",
  ".psd"
]);
var SIDECAR_EXTENSIONS = /* @__PURE__ */ new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".nfo", ".srt", ".ass", ".ssa", ".sub", ".vtt", ".txt"]);
var RE_TRAILING_SIZE_HINT = /\s*(?:[（(]\s*\d+(?:\.\d+)?\s*[KMGT]?B\s*[）)]|\d+(?:\.\d+)?\s*[KMGT]?B)\s*$/i;
var MAX_SEARCH_TITLE_CHARS = 64;
var SEARCH_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
var RE_SHORT_DRAMA_SPAM = /(?:(?:AI|Ai|微|竖屏|抖音|快手|爆款|爽文|逆袭)?短剧|(?:^|[^\d])7\d{16,19}(?:$|[^\d])|\b\d{15,20}\b)/i;
var RE_NON_VIDEO_TITLE_NOISE = /(?:小说|电子书|全本|精校版|Kindle|\b(?:EPUB|MOBI|AZW3|PDF|TXT)\b|\bBoxed\s*Set\b|\b\d+\s*-?\s*Book\b|共\s*\d+\s*册|套书|有声书|有声小说|广播剧|听书|喜马拉雅|原声带|原声大碟|无损音乐|\b(?:OST|FLAC|MP3)\b|漫画|画集|设定集|壁纸|头像|表情包|整合包|模组|\bMOD\b|材质包|光影|基岩版|手机版|国际版|Java版|网易版|启动器|存档|地图包|修改器|风灵月影|破解版|学习版|免安装|安装包|单机游戏|PC游戏|Switch|网课|教程|课件|PPT模板|物理学)/i;
var RE_STRONG_VIDEO_CUE = /(?:4K|2160P|1080P|720P|REMUX|BLU-?RAY|WEB-DL|MKV|MP4|杜比视界|HDR|全\s*\d+\s*集|第\s*[一二三四五六七八九十\d]+\s*[季集话]|S\d{1,2}|电影|剧集|电视剧|大电影|蓝光|原盘)/i;
var RE_MOCKBUSTER_SPAM = /(?:盗版|山寨|枪版|抢先版|最火.*资源|资源合集包)/i;
var RE_SEARCH_BONUS_NOISE = /(?:幕后特辑|幕后纪录片|幕后花絮|花絮|预告片?|宣传片|彩蛋|采访|特辑|制作特辑|Making\s+of|Behind\s+the\s+Scenes)/i;
var RE_PURE_YEAR = /^(?:19|20)\d{2}$/;
var RE_ISO_DATE = /\b(?:19|20)\d{2}[-./]\d{1,2}[-./]\d{1,2}\b/g;
var RE_TRAILING_PART_CN = /第?([二三四五六七八九十])[部季期]?$/;
var RE_TRAILING_ROMAN = /(?:part)?(iv|iii|ii)$/i;
var RE_SEQUEL_RANGE = /(?:^|[^\d.])([1-9])\s*(?:[-~至+＋、&/和到]|部\s*[+和&]\s*第?)\s*([1-9]|10)(?:[^\d集话期.]|$)/g;
var RE_PINYIN_LEAD_CJK = /^[A-Za-z](?:\s+)?[\u4e00-\u9fff]{3,}/;
var RE_EMBED_SEQUEL_DIGIT = /^([\u4e00-\u9fff]{2,6})([2-9])(之[\u4e00-\u9fff]{2,})$/;
var RE_SEARCH_TV_CUE = /(?:第\s*[一二三四五六七八九十两\d]+\s*[季集话期]|全\s*\d+\s*[集话季期]|更新至|更至|连载|电视剧|剧集|美剧|韩剧|日剧|国产剧|港剧|台剧|泰剧|英剧|番剧|综艺|Season\s*\d+|(?:^|[^A-Za-z0-9])S\d{1,2}(?:E\d{1,4}|[-~至]S?\d{1,2}|$|[^A-Za-z0-9]))/i;
var RE_SEARCH_MOVIE_CUE = /(?:电影版|剧场版|劇場版|大电影|独立电影|电影\s*\d{4})/i;
var RE_COLLECTION_CUE = /(?:合集|系列|部曲|全集|打包|\d+\s*[-~至+]\s*\d+)/i;
var RE_LATIN_TECH_ONLY = /^(?:4K|2160P|1080P|720P|UHD|FHD|HDR10\+?|HDR|DV|REMUX|BLU-?RAY|WEB-DL|WEBRIP|HDTV|IMAX|DTS|ATMOS|HEVC|H\.?265|X265|AAC)+$/i;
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
function buildSearchHit({ rawLink, title, password = "", channel = "", datetime = "", detailText = "", matchText = "" }) {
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
    verified: false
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
function buildWpysRequest(keyword, timeoutMs = 2200) {
  return {
    url: `https://wpys.cc/s/${encodeURIComponent(keyword)}.html`,
    method: "GET",
    timeoutMs,
    headers: { "User-Agent": SEARCH_UA, Referer: "https://wpys.cc/" }
  };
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
      Accept: "application/json"
    }
  };
}
function buildAipanDetailRequest(movieId, timeoutMs = 2500) {
  const id = encodeURIComponent(String(movieId || ""));
  return {
    url: `https://www.aipan.me/api/movies/detail/${id}`,
    method: "GET",
    timeoutMs,
    headers: {
      "User-Agent": SEARCH_UA,
      Referer: `https://www.aipan.me/movie/${id}`,
      Origin: "https://www.aipan.me",
      Accept: "application/json"
    }
  };
}
function normalizeMatchText(s) {
  return String(s || "").toLowerCase().replace(/[\s._\-–—:：·‧・,，、。!！?？'’"“”()（）[\]【】《》/\\|｜+＋]+/g, "");
}
function cnDigitValue(ch) {
  const map = { 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
  return map[ch] || 0;
}
function splitTrailingSequelNum(normKw) {
  if (!normKw || RE_PURE_YEAR.test(normKw)) return null;
  const cnMatch = normKw.match(RE_TRAILING_PART_CN);
  if (cnMatch && cnMatch.index > 0) {
    const base2 = normKw.slice(0, cnMatch.index);
    const n2 = cnDigitValue(cnMatch[1]);
    if (Array.from(base2).length >= 2 && n2 >= 2) return { base: base2, num: n2 };
  }
  const romMatch = normKw.match(RE_TRAILING_ROMAN);
  if (romMatch && romMatch.index > 0) {
    const base2 = normKw.slice(0, romMatch.index);
    const r = romMatch[1].toLowerCase();
    const n2 = r === "ii" ? 2 : r === "iii" ? 3 : r === "iv" ? 4 : 0;
    if (Array.from(base2).length >= 2 && n2 >= 2) return { base: base2, num: n2 };
  }
  const base = normKw.replace(/\d+$/, "");
  if (!base || base === normKw || Array.from(base).length < 2) return null;
  const n = parseInt(normKw.slice(base.length), 10);
  if (!Number.isFinite(n) || n < 1 || n > 20) return null;
  return { base, num: n };
}
function matchesSequelRange(title, normKw) {
  const split = splitTrailingSequelNum(normKw);
  if (!split) return false;
  const noDates = String(title || "").replace(RE_ISO_DATE, " ");
  const normTitle = normalizeMatchText(noDates);
  if (!normTitle.includes(split.base)) return false;
  const { title: cleanTitle } = cleanMediaTitle(noDates);
  const normClean = normalizeMatchText(cleanTitle);
  const altClean = RE_PINYIN_LEAD_CJK.test(cleanTitle) ? normClean.slice(1) : normClean;
  if (normClean && !normClean.startsWith(split.base) && !altClean.startsWith(split.base)) return false;
  RE_SEQUEL_RANGE.lastIndex = 0;
  let m;
  while ((m = RE_SEQUEL_RANGE.exec(noDates)) !== null) {
    const lo = parseInt(m[1], 10);
    const hi = parseInt(m[2], 10);
    if (lo < hi && hi <= 10 && lo <= split.num && split.num <= hi) return true;
  }
  return false;
}
function hasExactSubtitleSegment(cleanTitle, normKw) {
  if (!cleanTitle || !normKw) return false;
  const parts = String(cleanTitle).split(/[:：·\-－—/｜|]+/);
  if (parts.length < 2) return false;
  for (let i = 1; i < parts.length; i++) {
    if (normalizeMatchText(parts[i]) === normKw) return true;
  }
  return false;
}
function matchTextHasCleanTitleMatch(matchText, normKw) {
  if (!matchText || !normKw || Array.from(normKw).length < 4) return false;
  for (const line of String(matchText).split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const entry = trimmed.replace(/^(?:file|dir|folder):/i, "").replace(RE_TRAILING_SIZE_HINT, "").trim();
    if (!entry) continue;
    const cleaned = cleanMediaTitle(entry).title;
    const normEntry = normalizeMatchText(cleaned);
    if (!normEntry) continue;
    if (normEntry === normKw || Array.from(normKw).length >= 6 && normEntry.startsWith(normKw)) {
      return true;
    }
  }
  return false;
}
function sanitizeLatinOriginal(raw) {
  const s = String(raw || "").trim();
  if (!s || hasCJKChar(s)) return "";
  const cleaned = s.replace(/[【】\[\]()（）]+/g, " ").replace(/\s+/g, " ").trim();
  if (cleaned.length < 3 || cleaned.length > 60) return "";
  if (!/[A-Za-z]{2,}/.test(cleaned)) return "";
  if (RE_LATIN_TECH_ONLY.test(cleaned.replace(/\s+/g, ""))) return "";
  return normalizeEnglishTitleCase(cleaned);
}
function selectAipanMovies(searchPayload, keyword) {
  const movies = Array.isArray(searchPayload?.movies) ? searchPayload.movies : [];
  if (movies.length === 0) return [];
  const normKw = normalizeMatchText(keyword);
  const kwIsPureYear = RE_PURE_YEAR.test(normKw);
  const kwSplit = splitTrailingSequelNum(normKw);
  const scored = [];
  for (const mv of movies) {
    const id = String(mv?.id || "").trim();
    if (!id) continue;
    if (Array.isArray(mv.panKinds) && !mv.panKinds.some((k) => isSupportedProvider(String(k || "").toLowerCase()))) {
      continue;
    }
    const rawTitle = String(mv.title || "").trim();
    const rawSub = String(mv.subtitle || "").trim();
    const normTitle = normalizeMatchText(rawTitle);
    const normSub = normalizeMatchText(rawSub);
    const normLead = normalizeMatchText(rawTitle.split(/\s+/)[0] || "");
    let score = 0;
    if (kwIsPureYear) {
      if (normLead === normKw || normTitle === normKw) score = 100;
      else if (normTitle.startsWith(normKw) || normSub.startsWith(normKw)) score = 80;
      else continue;
    } else if (normKw && (normTitle || normSub)) {
      if (normLead === normKw || normTitle === normKw || normSub === normKw) score = 100;
      else if (normTitle.startsWith(normKw) || normSub.startsWith(normKw) || normLead && normKw.startsWith(normLead)) {
        score = 85;
      } else if (normTitle.includes(normKw) || normSub.includes(normKw)) {
        score = 72;
      } else if (kwSplit && kwSplit.num >= 2 && (normTitle.startsWith(kwSplit.base) || normSub.startsWith(kwSplit.base))) {
        score = 70;
      }
    }
    if (score > 0 || !kwIsPureYear && movies.length <= 2) {
      scored.push({ id, title: rawTitle, subtitle: rawSub, year: Number(mv.year || 0) || 0, score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 2);
}
function extractExpandedMovieQuery(aipanMovies, keyword) {
  const normKw = normalizeMatchText(keyword);
  if (!normKw || RE_PURE_YEAR.test(normKw) || !Array.isArray(aipanMovies)) return "";
  const kwSplit = splitTrailingSequelNum(normKw);
  for (const mv of aipanMovies) {
    const rawTitle = String(mv.title || "").trim();
    const rawSub = String(mv.subtitle || "").trim();
    const firstToken = rawTitle.split(/\s+/)[0] || "";
    const cleaned = cleanMediaTitle(firstToken).title || firstToken;
    const normCand = normalizeMatchText(cleaned);
    if (!normCand || normCand === normKw || cleaned.length > 24) continue;
    const normFull = normalizeMatchText(rawTitle);
    const normSub = normalizeMatchText(rawSub);
    if (normCand.includes(normKw)) return cleaned;
    if (normSub && normSub.includes(normKw)) return cleaned;
    if (normFull.includes(normKw) && hasCJKChar(cleaned)) return cleaned;
    if (kwSplit && kwSplit.num >= 2 && normCand.startsWith(kwSplit.base) && normCand !== kwSplit.base) {
      return cleaned;
    }
  }
  return "";
}
function extractLatinTitleFromAipanMovies(aipanMovies) {
  if (!Array.isArray(aipanMovies)) return "";
  for (const mv of aipanMovies) {
    const rawTitle = String(mv?.title || "").trim();
    const m = rawTitle.match(/[A-Za-z][A-Za-z0-9\s:'’\-&.!]{2,55}/);
    if (m?.[0]) {
      const cand = sanitizeLatinOriginal(m[0]);
      if (cand) return cand;
    }
  }
  return "";
}
function deriveWave1AltQuery(keyword, resolved) {
  if (!resolved) return "";
  const normKw = normalizeMatchText(keyword);
  if (!normKw || RE_PURE_YEAR.test(normKw)) return "";
  const kwSplit = splitTrailingSequelNum(normKw);
  const hintTitle = String(resolved.title || "").trim();
  const hintOrig = String(resolved.originalTitle || "").trim();
  const hintMediaType = String(resolved.mediaType || "").toLowerCase();
  if (hintTitle && hasCJKChar(hintTitle) && hintTitle.length <= 24) {
    const normHint = normalizeMatchText(hintTitle);
    if (normHint && normHint !== normKw) {
      if (!hasCJKChar(keyword)) return hintTitle;
      if (normHint.includes(normKw)) return hintTitle;
      if (kwSplit && kwSplit.num >= 2 && normHint.startsWith(kwSplit.base) && normHint !== kwSplit.base) {
        return hintTitle;
      }
    }
  }
  if (hasCJKChar(keyword) && hintMediaType === "tv") {
    const latinCand = sanitizeLatinOriginal(hintOrig);
    if (latinCand) return latinCand;
  }
  return "";
}
function parseAipanDetailPayload(detail) {
  if (!detail || !Array.isArray(detail.panLinks)) return [];
  const baseTitle = pickSearchDisplayTitle(String(detail.title || ""));
  const year = Number(detail.year || 0) || 0;
  const matchText = [detail.title, detail.aka].filter(Boolean).join(" ").trim();
  const rawDt = String(detail.updatedAt || detail.addedAt || "").trim();
  const dt = rawDt.replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})$/, "$1T$2+08:00");
  const leadToken = normalizeMatchText((baseTitle.split(/\s+/)[0] || "").replace(/\[[^\]]*\]/g, ""));
  const fallbackTitle = year > 0 && baseTitle && !baseTitle.includes(String(year)) ? `${baseTitle} (${year})` : baseTitle;
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const p of detail.panLinks) {
    if (!p) continue;
    const rawLink = String(p.url || p.link || "").replace(/pan\.qoark\.cn\//i, "pan.quark.cn/");
    const linkTitle = String(p.title || "").trim();
    let rawTitle = fallbackTitle;
    if (linkTitle) {
      const normLinkTitle = normalizeMatchText(linkTitle);
      if (leadToken && Array.from(leadToken).length >= 2 && !normLinkTitle.includes(leadToken)) {
        rawTitle = fallbackTitle ? `${fallbackTitle} ${linkTitle}` : linkTitle;
      } else {
        rawTitle = linkTitle;
      }
    }
    const titleExt = fileExt(rawTitle);
    if (titleExt && NON_VIDEO_EXTENSIONS.has(titleExt)) continue;
    const sizeLabel = String(p.sizeLabel || p.size || "").trim();
    const detailText = [rawTitle, sizeLabel, baseTitle].filter(Boolean).join(" ");
    const hit = buildSearchHit({
      rawLink,
      title: rawTitle,
      password: String(p.passcode || p.pwd || p.code || p.password || "").trim(),
      channel: "爱盘影视",
      datetime: dt,
      detailText,
      matchText
    });
    if (hit && !seen.has(hit.shareKey)) {
      seen.add(hit.shareKey);
      out.push(hit);
    }
  }
  return out;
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
    const titleExt = fileExt(rawTitle);
    if (titleExt && NON_VIDEO_EXTENSIONS.has(titleExt)) continue;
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
function melostHasOnlyNonVideoFiles(filesText) {
  const text = String(filesText || "").trim();
  if (!text) return false;
  let hasDir = false;
  let hasVideo = false;
  let fatalNonVideo = 0;
  let totalFiles = 0;
  for (const rawLine of text.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (/^(?:dir|folder):/i.test(trimmed)) {
      hasDir = true;
      continue;
    }
    const entry = trimmed.replace(/^file:/i, "").replace(RE_TRAILING_SIZE_HINT, "").trim();
    if (!entry) continue;
    const leaf = entry.split(/[/\\]/).pop() || entry;
    if (isVideoFilename(leaf)) {
      hasVideo = true;
      return false;
    }
    const ext = fileExt(leaf);
    if (!ext) continue;
    totalFiles += 1;
    if (NON_VIDEO_EXTENSIONS.has(ext) && !SIDECAR_EXTENSIONS.has(ext)) {
      fatalNonVideo += 1;
    }
  }
  if (hasVideo) return false;
  if (fatalNonVideo > 0 && !hasDir) return true;
  if (totalFiles > 0 && !hasDir && fatalNonVideo === totalFiles) return true;
  return false;
}
function melostFilesAllMismatchExpected(matchText, title, expected) {
  if (!matchText || !expected) return false;
  const mergedExp = { ...expected, rawTitle: title || expected.rawTitle || expected.title };
  let videoCount = 0;
  let mismatchCount = 0;
  for (const rawLine of String(matchText).split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || /^(?:dir|folder):/i.test(trimmed)) continue;
    const entry = trimmed.replace(/^file:/i, "").replace(RE_TRAILING_SIZE_HINT, "").trim();
    const leaf = entry.split(/[/\\]/).pop() || entry;
    if (!isVideoFilename(leaf)) continue;
    videoCount += 1;
    if (isVideoFilenameMismatch(leaf, mergedExp)) {
      mismatchCount += 1;
    }
  }
  return videoCount > 0 && mismatchCount === videoCount;
}
function parseMelostPayload(payload, pageNum) {
  const rows = Array.isArray(payload?.data?.list) ? payload.data.list : [];
  const items = [];
  const seen = /* @__PURE__ */ new Set();
  for (const row of rows) {
    const rawTitle = decodeHtmlText(row?.disk_name || row?.title || "");
    const filesText = decodeHtmlText(Array.isArray(row?.files) ? row.files.join("\n") : row?.files || "");
    if (melostHasOnlyNonVideoFiles(filesText)) {
      continue;
    }
    const rawDate = String(row?.update_time || row?.shared_time || "").trim();
    const datetime = rawDate.replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})$/, "$1T$2+08:00");
    const firstVideoLine = filesText.split(/\r?\n/).map((l) => l.trim().replace(/^file:\s*/i, "").replace(RE_TRAILING_SIZE_HINT, "").trim()).find((l) => isVideoFilename(l));
    const videoHint = firstVideoLine ? firstVideoLine.split(/[/\\]/).pop().replace(/\.[a-z0-9]+$/i, "").replace(/[\s._-]+(?:S\d+E\d+|2160P|1080P|720P|4K)\b.*/i, "").replace(/[._]+/g, " ") : "";
    const hit = buildSearchHit({
      rawLink: row?.link || row?.url || "",
      title: pickSearchDisplayTitle(rawTitle, videoHint),
      password: row?.disk_pass || row?.password || "",
      channel: "Melost",
      datetime,
      detailText: `${rawTitle}
${filesText}`,
      matchText: filesText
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
  if (!next.matchText && incoming.matchText) next.matchText = incoming.matchText;
  if (incoming.verified) next.verified = true;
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
  if (item.warning) score -= 600;
  const bytes = parseSizeToBytes(item.size);
  if (bytes > 0) {
    score += Math.min(15, Math.round(bytes / (4 * 1024 ** 3)));
  }
  return score;
}
function recencyScore(datetimeStr) {
  const s = String(datetimeStr || "").trim();
  if (!s) return 0;
  const ms = Date.parse(s);
  if (!Number.isFinite(ms)) return 0;
  const ageDays = Math.max(0, (Date.now() - ms) / 864e5);
  if (ageDays <= 14) return 75;
  if (ageDays <= 60) return 50;
  if (ageDays <= 180) return 28;
  if (ageDays <= 365) return 12;
  return 0;
}
function scoreSingleKeyword(item, keyword, resolved = null) {
  const normKw = normalizeMatchText(keyword);
  if (!normKw) return 0;
  const title = String(item.title || "");
  const matchText = String(item.matchText || "");
  const { title: cleanTitle } = cleanMediaTitle(title);
  const normClean = normalizeMatchText(cleanTitle);
  const normRaw = normalizeMatchText(title);
  const cleanNorms = [];
  if (normClean) cleanNorms.push(normClean);
  if (RE_PINYIN_LEAD_CJK.test(cleanTitle) && normClean.length > 1) {
    cleanNorms.push(normClean.slice(1));
  }
  const embedM = normClean.match(RE_EMBED_SEQUEL_DIGIT);
  if (embedM) {
    cleanNorms.push(embedM[1] + embedM[2]);
  }
  if (isObfuscatedCjkTitle(cleanTitle)) {
    const deob = normalizeMatchText(deobfuscateCjkText(cleanTitle));
    if (deob && !cleanNorms.includes(deob)) cleanNorms.push(deob);
  }
  const cjkLead = cleanTitle.split(/\s+/)[0] || "";
  if (cjkLead && cjkLead !== cleanTitle && hasCJKChar(cjkLead)) {
    const nl = normalizeMatchText(cjkLead);
    if (nl && !cleanNorms.includes(nl)) cleanNorms.push(nl);
  }
  let extraPenalty = 0;
  if (RE_SEARCH_BONUS_NOISE.test(title) && !RE_SEARCH_BONUS_NOISE.test(keyword)) {
    extraPenalty -= 620;
  }
  if (RE_MOCKBUSTER_SPAM.test(title) && !RE_MOCKBUSTER_SPAM.test(keyword)) {
    extraPenalty -= 420;
  }
  let metaAdjust = 0;
  if (resolved) {
    const resYear = Number(resolved.year || 0);
    if (resYear > 0) {
      const combined = `${title} ${matchText}`;
      if (combined.includes(String(resYear)) || combined.includes(String(resYear - 1)) || combined.includes(String(resYear + 1))) {
        metaAdjust += 180;
      } else {
        const ty = extractBestYear(title);
        if (resolved.mediaType === "tv") {
          if (ty > 0 && ty < resYear - 1) metaAdjust -= 260;
        } else if (ty > 0 && Math.abs(ty - resYear) >= 3) {
          metaAdjust -= 260;
        }
      }
    }
    if (resolved.mediaType === "movie" && RE_SEARCH_TV_CUE.test(title) && !RE_SEARCH_MOVIE_CUE.test(title)) {
      metaAdjust -= 220;
    } else if (resolved.mediaType === "tv" && RE_SEARCH_MOVIE_CUE.test(title) && !RE_SEARCH_TV_CUE.test(title)) {
      metaAdjust -= 220;
    }
  }
  if (RE_PURE_YEAR.test(normKw)) {
    for (const cn of cleanNorms) {
      if (cn === normKw) return 900 + extraPenalty + metaAdjust;
      if (cn.startsWith(normKw) && Array.from(cn).length <= Array.from(normKw).length + 6) {
        return 760 + extraPenalty + metaAdjust;
      }
    }
    return -900 + metaAdjust;
  }
  const kwSplit = splitTrailingSequelNum(normKw);
  for (const cn of cleanNorms) {
    if (cn === normKw) return 900 + extraPenalty + metaAdjust;
  }
  if (matchesSequelRange(title, normKw)) return 760 + extraPenalty + metaAdjust;
  if (kwSplit) {
    for (const cn of cleanNorms) {
      const itSplit = splitTrailingSequelNum(cn);
      if (itSplit && itSplit.base === kwSplit.base) {
        if (itSplit.num === kwSplit.num) return 890 + extraPenalty + metaAdjust;
        return -240 + extraPenalty + metaAdjust;
      }
      if (cn === kwSplit.base) {
        return -200 + extraPenalty + metaAdjust;
      }
    }
  }
  if (hasExactSubtitleSegment(cleanTitle, normKw)) {
    return 820 + extraPenalty + metaAdjust;
  }
  const kwEndsDigit = /\d$/.test(normKw);
  for (const cn of cleanNorms) {
    if (cn.startsWith(normKw)) {
      const rest = cn.slice(normKw.length);
      if (kwEndsDigit && /^\d/.test(rest)) continue;
      if (rest.startsWith("20岁") || rest.includes("综艺")) return 260 + extraPenalty + metaAdjust;
      if (!kwSplit && /^\d/.test(rest)) return 460 + extraPenalty + metaAdjust;
      return 640 + extraPenalty + metaAdjust;
    }
  }
  if (cleanNorms.some((cn) => cn.includes(normKw)) || normRaw.includes(normKw)) {
    return 240 + extraPenalty + metaAdjust;
  }
  if (isObfuscatedCjkTitle(cleanTitle) && (isObfuscatedVariantOf(cleanTitle, keyword) || resolved?.title && isObfuscatedVariantOf(cleanTitle, resolved.title))) {
    return 620 + extraPenalty + metaAdjust;
  }
  if (matchText && matchTextHasCleanTitleMatch(matchText, normKw)) {
    return 520 + extraPenalty + metaAdjust;
  }
  if (matchText && normalizeMatchText(matchText).includes(normKw)) {
    return 220 + extraPenalty + metaAdjust;
  }
  if (resolved?.originalTitle) {
    const normOrig = normalizeMatchText(resolved.originalTitle);
    if (Array.from(normOrig).length >= 3 && (normRaw.includes(normOrig) || matchText && normalizeMatchText(matchText).includes(normOrig))) {
      return 320 + extraPenalty + metaAdjust;
    }
  }
  if (kwSplit && Array.from(kwSplit.base).length >= 2) {
    for (const cn of cleanNorms) {
      if (cn.startsWith(kwSplit.base) && cn !== kwSplit.base) {
        return 140 + extraPenalty + metaAdjust;
      }
    }
  }
  return -900 + metaAdjust;
}
function keywordRelevanceScore(item, keyword, resolved = null, aliasQueries = []) {
  let best = scoreSingleKeyword(item, keyword, resolved);
  if (Array.isArray(aliasQueries)) {
    for (const alias of aliasQueries) {
      if (!alias || alias === keyword) continue;
      const s = scoreSingleKeyword(item, alias, resolved);
      if (s > best) best = s;
    }
  }
  return best;
}
function filterRelevantSearchItems(items, keyword, resolved = null, aliasQueries = []) {
  const normKw = normalizeMatchText(keyword);
  if (!normKw || !Array.isArray(items) || items.length === 0) return items || [];
  const videoCandidates = items.filter((it) => !isNonVideoNoiseItem(it, keyword));
  const pool = videoCandidates.length > 0 ? videoCandidates : items;
  if (resolved) {
    const normOrig = normalizeMatchText(resolved.originalTitle || "");
    const strict = [];
    for (const it of pool) {
      const { title: cleanTitle } = cleanMediaTitle(it.title);
      const normClean = normalizeMatchText(cleanTitle);
      const normRaw = normalizeMatchText(it.title);
      const normFiles = normalizeMatchText(it.matchText || "");
      const relScore = keywordRelevanceScore(it, keyword, resolved, aliasQueries);
      const titleMatch = relScore >= 100 || Array.from(normOrig).length >= 3 && (normRaw.includes(normOrig) || normFiles && normFiles.includes(normOrig)) || normClean && normClean === normKw;
      if (!titleMatch) continue;
      const isCollection = RE_COLLECTION_CUE.test(it.title);
      if (resolved.strictType !== false && !isCollection) {
        if (resolved.mediaType === "movie" && RE_SEARCH_TV_CUE.test(it.title) && !RE_SEARCH_MOVIE_CUE.test(it.title)) {
          continue;
        }
        if (resolved.mediaType === "tv" && RE_SEARCH_MOVIE_CUE.test(it.title) && !RE_SEARCH_TV_CUE.test(it.title)) {
          continue;
        }
      }
      const resYear = Number(resolved.year || 0);
      if (resolved.strictYear !== false && resYear > 0 && !isCollection) {
        const combined = `${it.title} ${it.matchText || ""}`;
        const hasNearYear = combined.includes(String(resYear)) || combined.includes(String(resYear - 1)) || combined.includes(String(resYear + 1));
        if (!hasNearYear) {
          const ty = extractBestYear(it.title);
          if (resolved.mediaType === "tv") {
            if (ty > 0 && ty < resYear - 1) continue;
          } else if (ty > 0 && Math.abs(ty - resYear) >= 3) {
            continue;
          }
        }
      }
      if (relScore > 0) strict.push(it);
    }
    if (strict.length > 0 || RE_PURE_YEAR.test(normKw)) return strict;
  }
  const scored = pool.map((it) => ({
    it,
    score: keywordRelevanceScore(it, keyword, resolved, aliasQueries)
  }));
  const hasStrong = scored.some((s) => s.score >= 640);
  if (hasStrong) {
    const strongFiltered = scored.filter((s) => s.score >= 240).map((s) => s.it);
    if (strongFiltered.length > 0) return strongFiltered;
  }
  const relevant = scored.filter((s) => s.score >= 100).map((s) => s.it);
  return relevant.length > 0 ? relevant : RE_PURE_YEAR.test(normKw) ? [] : pool;
}
function annotateObfuscatedTitles(items, query, resolved = null, aliasQueries = []) {
  const displayTarget = pickSearchDisplayTitle(String(resolved?.title || query || ""));
  const normTarget = normalizeMatchText(displayTarget);
  const hasUsableTarget = Boolean(displayTarget && normTarget && !RE_PURE_YEAR.test(normTarget));
  const normQuery = normalizeMatchText(query);
  const knownNorms = [];
  const addNorm = (s) => {
    const n = normalizeMatchText(s);
    if (n && Array.from(n).length >= 2 && !knownNorms.includes(n)) knownNorms.push(n);
  };
  if (hasUsableTarget) addNorm(displayTarget);
  addNorm(query);
  if (resolved?.originalTitle) addNorm(resolved.originalTitle);
  if (Array.isArray(resolved?.altTitles)) {
    for (const a of resolved.altTitles) addNorm(a);
  }
  if (Array.isArray(aliasQueries)) {
    for (const a of aliasQueries) addNorm(a);
  }
  const cleanPeerTitles = [];
  const seenPeers = /* @__PURE__ */ new Set();
  const pushPeer = (t) => {
    const c = cleanMediaTitle(t).title || String(t || "").trim();
    if (!c || !hasCJKChar(c) || isObfuscatedCjkTitle(c)) return;
    const key = normalizeMatchText(c);
    if (key.length >= 2 && !seenPeers.has(key)) {
      seenPeers.add(key);
      cleanPeerTitles.push(c);
    }
  };
  if (resolved?.title) pushPeer(resolved.title);
  for (const a of aliasQueries || []) pushPeer(a);
  for (const it of items || []) {
    if (!it) continue;
    pushPeer(it.cleanTitle || it.title);
  }
  for (const it of items || []) {
    if (!it || !it.title) continue;
    const rawClean = cleanMediaTitle(it.cleanTitle || it.title).title || String(it.cleanTitle || it.title);
    if (isObfuscatedCjkTitle(rawClean)) {
      const matchedCanonical = (hasUsableTarget && isObfuscatedVariantOf(rawClean, displayTarget) ? displayTarget : "") || cleanPeerTitles.find((peer) => isObfuscatedVariantOf(rawClean, peer)) || "";
      if (matchedCanonical) {
        it.cleanTitle = matchedCanonical;
        it.displayTitle = matchedCanonical;
        if (!normalizeMatchText(it.title).includes(normalizeMatchText(matchedCanonical))) {
          it.title = `${matchedCanonical} (${it.title})`;
        }
        continue;
      }
    }
    if (!hasUsableTarget) continue;
    const normTitle = normalizeMatchText(it.title);
    if (!normTitle) continue;
    if (knownNorms.some((kn) => normTitle.includes(kn))) continue;
    if (normQuery && matchesSequelRange(it.title, normQuery)) continue;
    if (hasCJKChar(displayTarget) && hasSharedCJKBigram(it.title, displayTarget)) continue;
    it.title = `${displayTarget} (${it.title})`;
    it.cleanTitle = displayTarget;
    it.displayTitle = displayTarget;
  }
}
function computeRelevanceScore(item, keyword, resolved = null, aliasQueries = []) {
  const rel = keywordRelevanceScore(item, keyword, resolved, aliasQueries);
  const verifiedBonus = item.verified ? 120 : 0;
  const quality = computeQualityScore(item);
  const recency = recencyScore(item.datetime);
  return rel + verifiedBonus + quality + recency;
}
function sortCloudSearchResults(items, sort = "default", keyword = "", resolved = null, aliasQueries = []) {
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
    (a, b) => computeRelevanceScore(b, keyword, resolved, aliasQueries) - computeRelevanceScore(a, keyword, resolved, aliasQueries) || String(b.datetime || "").localeCompare(String(a.datetime || ""))
  );
  return list;
}
function readVerifyCache(vKey) {
  if (typeof host === "undefined" || typeof host?.cache?.get !== "function") return null;
  try {
    const res = host.cache.get(`${VERIFY_CACHE_PREFIX}${vKey}`);
    if (!res || !res.found || !res.value) return null;
    return JSON.parse(res.value);
  } catch {
    return null;
  }
}
function writeVerifyCache(vKey, entry, ttlSec) {
  if (typeof host === "undefined" || typeof host?.cache?.put !== "function") return;
  try {
    host.cache.put(`${VERIFY_CACHE_PREFIX}${vKey}`, JSON.stringify(entry), { ttlSec });
  } catch {
  }
}
async function verifySearchCandidates(items, { expected = null, accounts = null, deadlineMs = 0 } = {}) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const verifyDeadline = deadlineMs > 0 ? deadlineMs : Date.now() + 4500;
  const states = items.map((it) => {
    const vKey = `${it.shareKey}|${it.password || ""}`;
    const cached = readVerifyCache(vKey);
    if (cached && typeof cached === "object" && typeof cached.alive === "boolean") {
      if (cached.alive === true && cached.sampleMeta) {
        const mergedTags = extractReleaseTags(`${it.title} ${cached.sampleMeta}`);
        if (mergedTags.length > (it.tags || []).length) it.tags = mergedTags;
      }
      return {
        vKey,
        checked: true,
        alive: cached.alive,
        warning: String(cached.warning || ""),
        sampleMeta: String(cached.sampleMeta || "")
      };
    }
    return { vKey, checked: false, alive: null, warning: "", sampleMeta: "" };
  });
  const pending115 = [];
  for (let i = 0; i < items.length && pending115.length < 16; i++) {
    if (items[i].driveType === "115" && !states[i].checked && !items[i].warning) {
      pending115.push({ idx: i, link: items[i].link, password: items[i].password || "" });
    }
  }
  if (pending115.length > 0 && Date.now() < verifyDeadline) {
    const p115Cookie = String(accounts?.["115"]?.cookie || "");
    const res115 = await pan115BatchCheckSharesAlive(pending115, p115Cookie);
    for (let j = 0; j < pending115.length; j++) {
      const st = states[pending115[j].idx];
      const r = res115[j];
      st.checked = true;
      if (r && r.alive !== null) {
        st.alive = r.alive;
        st.warning = r.warning || "";
        writeVerifyCache(
          st.vKey,
          { alive: r.alive, warning: st.warning, sampleMeta: "" },
          r.alive ? VERIFY_ALIVE_TTL_SEC : VERIFY_DEAD_TTL_SEC
        );
      }
    }
  }
  const quarkCookie = String(accounts?.quark?.cookie || "");
  const runQuarkVerifyWave = async (maxCount) => {
    if (Date.now() >= verifyDeadline) return 0;
    const batch = [];
    for (let i = 0; i < items.length && batch.length < maxCount; i++) {
      if (states[i].checked || items[i].warning) continue;
      if (items[i].driveType === "quark") {
        batch.push({
          idx: i,
          link: items[i].link,
          password: items[i].password || "",
          expected: expected ? { ...expected, rawTitle: items[i].title } : null
        });
      }
    }
    if (batch.length === 0) return 0;
    const qResults = await quarkBatchCheckSharesAlive(batch, quarkCookie, (slotIdx, shareTitle, videoFileName) => {
      const itemIdx = batch[slotIdx]?.idx;
      const targetItem = items[itemIdx];
      if (!targetItem) return;
      const sampleMeta = [shareTitle, videoFileName].filter(Boolean).join(" ").trim();
      if (sampleMeta && states[itemIdx]) states[itemIdx].sampleMeta = sampleMeta;
      const mergedTags = extractReleaseTags([targetItem.title, shareTitle, videoFileName].filter(Boolean).join(" "));
      if (mergedTags.length > (targetItem.tags || []).length) targetItem.tags = mergedTags;
      if (!targetItem.warning) {
        const warn = detectReleaseWarning(shareTitle || videoFileName || "");
        if (warn) targetItem.warning = warn;
      }
    });
    let aliveCount = 0;
    for (let j = 0; j < batch.length; j++) {
      const st = states[batch[j].idx];
      const res = qResults[j];
      st.checked = true;
      if (res === "mismatch") {
        st.alive = false;
        continue;
      }
      st.alive = res;
      if (res === true) aliveCount += 1;
      if (res !== null) {
        writeVerifyCache(
          st.vKey,
          {
            alive: res,
            warning: String(items[batch[j].idx]?.warning || ""),
            sampleMeta: res === true ? st.sampleMeta || "" : ""
          },
          res ? VERIFY_ALIVE_TTL_SEC : VERIFY_DEAD_TTL_SEC
        );
      }
    }
    return aliveCount;
  };
  let aliveQuark = 0;
  for (let i = 0; i < items.length; i++) {
    if (items[i].driveType === "quark" && states[i].checked && states[i].alive === true) {
      aliveQuark += 1;
    }
  }
  aliveQuark += await runQuarkVerifyWave(8);
  if (aliveQuark < 4) aliveQuark += await runQuarkVerifyWave(8);
  if (aliveQuark === 0) await runQuarkVerifyWave(8);
  const pendingGuangya = [];
  for (let i = 0; i < items.length && pendingGuangya.length < 4; i++) {
    if (!states[i].checked && !items[i].warning && items[i].driveType === "guangya") {
      pendingGuangya.push({ idx: i, link: items[i].link, password: items[i].password || "" });
    }
  }
  if (pendingGuangya.length > 0 && Date.now() < verifyDeadline) {
    const gyResults = await guangyaBatchCheckSharesAlive(pendingGuangya, accounts?.guangya || null);
    for (let j = 0; j < pendingGuangya.length; j++) {
      const st = states[pendingGuangya[j].idx];
      const alive = gyResults[j];
      st.checked = true;
      st.alive = alive;
      if (alive !== null) {
        writeVerifyCache(
          st.vKey,
          { alive, warning: "", sampleMeta: "" },
          alive ? VERIFY_ALIVE_TTL_SEC : VERIFY_DEAD_TTL_SEC
        );
      }
    }
  }
  const out = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const st = states[i];
    if (st.checked && st.alive === false) continue;
    const effectiveWarning = String(it.warning || st.warning || "");
    if (effectiveWarning) continue;
    if (st.checked && st.alive === true) {
      it.verified = true;
    }
    out.push(it);
  }
  return out;
}
var MAX_BATCH_REQUESTS = 8;
var EARLY_STOP_TOTAL_HITS = 36;
var EARLY_STOP_MIN_PER_DRIVE = 6;
function hasEnoughBalancedHits(allByKey, driveFilter = "all") {
  if (driveFilter && driveFilter !== "all") {
    let count = 0;
    for (const hit of allByKey.values()) {
      if (hit.driveType === driveFilter) count += 1;
    }
    return count >= 18;
  }
  if (allByKey.size < EARLY_STOP_TOTAL_HITS) return false;
  let quark = 0;
  let p115 = 0;
  let guangya = 0;
  for (const hit of allByKey.values()) {
    if (hit.driveType === "quark") quark += 1;
    else if (hit.driveType === "115") p115 += 1;
    else if (hit.driveType === "guangya") guangya += 1;
  }
  return quark >= EARLY_STOP_MIN_PER_DRIVE && p115 >= EARLY_STOP_MIN_PER_DRIVE && guangya >= EARLY_STOP_MIN_PER_DRIVE;
}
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
  transferredByShareKey = null,
  resolvedMedia = null,
  verifyShares = false,
  verifyAccounts = null
}) {
  const q = String(keyword || "").trim();
  const pageNum = Math.max(1, Number(page) || 1);
  if (!q) {
    return { items: [], hasMore: false, nextCursor: null };
  }
  const allByKey = /* @__PURE__ */ new Map();
  const sourceErrors = [];
  let successes = 0;
  let failures = 0;
  let tgCooldownSkipped = false;
  let melostOk = false;
  const nextCursor = { melost: false, tgBefore: /* @__PURE__ */ Object.create(null) };
  const deadline = Date.now() + 4500;
  const aliasQueries = [];
  const addAlias = (alias) => {
    const a = String(alias || "").trim();
    if (a && a !== q && !aliasQueries.includes(a)) aliasQueries.push(a);
  };
  if (resolvedMedia?.title) addAlias(resolvedMedia.title);
  if (resolvedMedia?.originalTitle) addAlias(resolvedMedia.originalTitle);
  if (Array.isArray(resolvedMedia?.altTitles)) {
    for (const a of resolvedMedia.altTitles.slice(0, 4)) addAlias(a);
  }
  let latinTitle = sanitizeLatinOriginal(resolvedMedia?.originalTitle || "");
  let latinQueried = false;
  let matchedMovies = [];
  let aipanDetailFetched = false;
  let expandedQuery = "";
  const collect = (list) => {
    for (const rawItem of list || []) {
      if (!rawItem || !rawItem.shareKey) continue;
      if (rawItem.warning) continue;
      if (isNonVideoNoiseItem(rawItem, q)) continue;
      if (typeof isDeadLink === "function" && isDeadLink(rawItem.driveType, rawItem.shareId)) {
        continue;
      }
      const prevAll = allByKey.get(rawItem.shareKey);
      allByKey.set(rawItem.shareKey, prevAll ? mergeDuplicateHit(prevAll, rawItem) : { ...rawItem });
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
  const normQ = normalizeMatchText(q);
  const wave1MelostQuery = RE_PURE_YEAR.test(normQ) && Number(resolvedMedia?.year || 0) > 0 && String(resolvedMedia.year) !== normQ ? `${q} ${resolvedMedia.year}` : q;
  const wave1AltQuery = useMelost && pageNum === 1 ? deriveWave1AltQuery(q, resolvedMedia) : "";
  if (wave1AltQuery) {
    addAlias(wave1AltQuery);
    if (latinTitle && wave1AltQuery.toLowerCase() === latinTitle.toLowerCase()) latinQueried = true;
  }
  const wave1Entries = [];
  if (usePansou) {
    wave1Entries.push({ kind: "pansou", req: buildPansouRequest(pansouUrl, q, 2800) });
  }
  if (useMelost) {
    wave1Entries.push({ kind: "melost", req: buildMelostRequest(wave1MelostQuery, pageNum, 2600) });
  }
  if (wave1AltQuery && wave1Entries.length < MAX_BATCH_REQUESTS - 3) {
    wave1Entries.push({ kind: "melost_alt", req: buildMelostRequest(wave1AltQuery, 1, 2400) });
  }
  if (useSupplements) {
    wave1Entries.push({ kind: "wpys", req: buildWpysRequest(q, 2e3) });
    wave1Entries.push({ kind: "aipan_search", req: buildAipanSearchRequest(q, 2e3) });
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
  const parseJsonRes = async (res) => {
    if (!res || !res.ok) return null;
    try {
      return typeof res.json === "function" ? await res.json() : JSON.parse(res.body || "null");
    } catch {
      return null;
    }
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
          const data = await parseJsonRes(res);
          if (data) {
            collect(parsePansouPayload(data));
            successes += 1;
          } else {
            failures += 1;
            sourceErrors.push("PanSou: 响应解析失败");
          }
        }
      } else if (entry.kind === "melost") {
        const payload = await parseJsonRes(res);
        if (!payload) {
          failures += 1;
          const msg = res?.error || `Melost HTTP ${res?.status || 0}`;
          sourceErrors.push(`Melost: ${msg}`);
          host?.log?.warn?.("melost search failed", { error: msg });
        } else {
          const melostRes = parseMelostPayload(payload, pageNum);
          collect(melostRes.items);
          nextCursor.melost = Boolean(melostRes.hasMore);
          melostOk = true;
          successes += 1;
        }
      } else if (entry.kind === "melost_alt") {
        const payload = await parseJsonRes(res);
        if (payload) {
          collect(parseMelostPayload(payload, 1).items);
          successes += 1;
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
      } else if (entry.kind === "aipan_search") {
        const payload = await parseJsonRes(res);
        if (payload) {
          matchedMovies = selectAipanMovies(payload, q);
          const exp = extractExpandedMovieQuery(matchedMovies, q);
          if (exp) {
            expandedQuery = exp;
            addAlias(exp);
          }
          if (!latinTitle) {
            latinTitle = extractLatinTitleFromAipanMovies(matchedMovies);
            if (latinTitle) addAlias(latinTitle);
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
  const wave2Entries = [];
  if (pageNum === 1 && useMelost && !melostOk) {
    wave2Entries.push({ kind: "melost_retry", req: buildMelostRequest(wave1MelostQuery, 1, 2600) });
  }
  const exactMelostHits = Array.from(allByKey.values()).filter(
    (it) => it.channel === "Melost" && keywordRelevanceScore(it, q, resolvedMedia, aliasQueries) >= 640
  ).length;
  const shouldFetchAipanDetails = pageNum === 1 && matchedMovies.length > 0 && (exactMelostHits < 3 || !melostOk);
  if (shouldFetchAipanDetails) {
    aipanDetailFetched = true;
    for (const mv of matchedMovies) {
      wave2Entries.push({ kind: "aipan_detail", req: buildAipanDetailRequest(mv.id, 2200) });
    }
  }
  if (pageNum === 1 && useMelost && expandedQuery && expandedQuery !== wave1AltQuery) {
    wave2Entries.push({ kind: "melost_alt", req: buildMelostRequest(expandedQuery, 1, 2200) });
    wave2Entries.push({ kind: "wpys", req: buildWpysRequest(expandedQuery, 1800) });
  }
  if (pageNum === 1 && useMelost && latinTitle && !latinQueried && hasCJKChar(q) && allByKey.size < 6 && wave2Entries.length < MAX_BATCH_REQUESTS) {
    latinQueried = true;
    wave2Entries.push({ kind: "melost_alt", req: buildMelostRequest(latinTitle, 1, 2200) });
  }
  let tgOffset = tgWave1.length;
  if (!tgTripped && !hasEnoughBalancedHits(allByKey, driveFilter)) {
    const freeSlots = Math.max(0, MAX_BATCH_REQUESTS - wave2Entries.length);
    const tgWave2 = tgChannels.slice(tgOffset, tgOffset + freeSlots);
    tgOffset += tgWave2.length;
    for (const ch of tgWave2) {
      wave2Entries.push({
        kind: "tg",
        channel: ch,
        req: buildTelegramChannelRequest(ch, q, pageNum, tgBeforeIn, 1800)
      });
    }
  }
  if (wave2Entries.length > 0 && Date.now() < deadline) {
    const wave2Responses = await host.fetch(wave2Entries.map((e) => e.req));
    let tgBatchOk = 0;
    let tgBatchNetFail = 0;
    let tgBatchTotal = 0;
    for (let i = 0; i < wave2Entries.length; i++) {
      const entry = wave2Entries[i];
      const res = wave2Responses?.[i];
      if (entry.kind === "melost_retry") {
        const payload = await parseJsonRes(res);
        if (payload) {
          const melostRes = parseMelostPayload(payload, 1);
          collect(melostRes.items);
          nextCursor.melost = Boolean(melostRes.hasMore);
          melostOk = true;
          successes += 1;
        }
      } else if (entry.kind === "melost_alt") {
        const payload = await parseJsonRes(res);
        if (payload) {
          collect(parseMelostPayload(payload, 1).items);
          successes += 1;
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
      } else if (entry.kind === "aipan_detail") {
        const detail = await parseJsonRes(res);
        if (detail) {
          const parsed = parseAipanDetailPayload(detail);
          if (parsed.length > 0) {
            collect(parsed);
            successes += 1;
          }
        }
      } else if (entry.kind === "tg") {
        tgBatchTotal += 1;
        const outcome = await processTgResponse(entry.channel, res);
        if (outcome.ok) tgBatchOk += 1;
        if (outcome.netFail) tgBatchNetFail += 1;
      }
    }
    if (tgBatchTotal > 0 && tgBatchOk === 0 && tgBatchNetFail === tgBatchTotal) {
      tgTripped = true;
      writeGlobalCooldown(Date.now() + TG_UNREACHABLE_COOLDOWN_MS);
    }
  }
  while (!tgTripped && tgOffset < tgChannels.length && !hasEnoughBalancedHits(allByKey, driveFilter)) {
    const remainingMs = deadline - Date.now();
    if (remainingMs < 700) break;
    const batch = tgChannels.slice(tgOffset, tgOffset + MAX_BATCH_REQUESTS);
    tgOffset += batch.length;
    const batchesLeft = Math.max(1, Math.ceil((tgChannels.length - tgOffset + batch.length) / MAX_BATCH_REQUESTS));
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
  const expectedMedia = {
    title: String(resolvedMedia?.title || q),
    originalTitle: String(resolvedMedia?.originalTitle || latinTitle || ""),
    mediaType: String(resolvedMedia?.mediaType || "").toLowerCase(),
    year: Number(resolvedMedia?.year || 0) || 0,
    aliasQueries
  };
  let allItems = Array.from(allByKey.values()).filter(
    (it) => !melostFilesAllMismatchExpected(it.matchText, it.title, expectedMedia)
  );
  allItems = filterRelevantSearchItems(allItems, q, resolvedMedia, aliasQueries);
  allItems = sortCloudSearchResults(allItems, "default", q, resolvedMedia, aliasQueries);
  if (verifyShares) {
    const verifyBudgetEnd = Date.now() + 4500;
    allItems = await verifySearchCandidates(allItems, {
      expected: expectedMedia,
      accounts: verifyAccounts,
      deadlineMs: verifyBudgetEnd
    });
    if (pageNum === 1 && !allItems.some((it) => it.verified) && matchedMovies.length > 0 && !aipanDetailFetched) {
      aipanDetailFetched = true;
      let aipanRaw = [];
      try {
        const dSlots = await host.fetch(matchedMovies.map((mv) => buildAipanDetailRequest(mv.id, 2500)));
        for (const dSlot of dSlots || []) {
          const detail = await parseJsonRes(dSlot);
          if (detail) aipanRaw.push(...parseAipanDetailPayload(detail));
        }
      } catch {
      }
      if (aipanRaw.length > 0) {
        const seenKeys = new Set(allItems.map((it) => it.shareKey));
        let extra = aipanRaw.filter((it) => !it.warning && !seenKeys.has(it.shareKey)).filter((it) => !(typeof isDeadLink === "function" && isDeadLink(it.driveType, it.shareId))).filter((it) => !melostFilesAllMismatchExpected(it.matchText, it.title, expectedMedia));
        extra = filterRelevantSearchItems(extra, q, resolvedMedia, aliasQueries);
        extra = sortCloudSearchResults(extra, "default", q, resolvedMedia, aliasQueries);
        extra = await verifySearchCandidates(extra, {
          expected: expectedMedia,
          accounts: verifyAccounts,
          deadlineMs: Date.now() + 3e3
        });
        if (extra.length > 0) {
          for (const it of extra) {
            if (!seenKeys.has(it.shareKey)) {
              seenKeys.add(it.shareKey);
              allItems.push(it);
            }
          }
        }
      }
    }
    if (pageNum === 1 && useMelost && !allItems.some((it) => it.verified)) {
      const rescueQuery = !melostOk ? wave1MelostQuery : latinTitle && !latinQueried ? latinTitle : "";
      if (rescueQuery) {
        if (rescueQuery === latinTitle) latinQueried = true;
        let rescueItems = [];
        try {
          const req = buildMelostRequest(rescueQuery, 1, 3e3);
          const resp = await host.fetch(req.url, req);
          const payload = await parseJsonRes(resp);
          if (payload) rescueItems = parseMelostPayload(payload, 1).items;
        } catch {
        }
        if (rescueItems.length > 0) {
          const seenKeys = new Set(allItems.map((it) => it.shareKey));
          let extra = rescueItems.filter((it) => !it.warning && !seenKeys.has(it.shareKey)).filter((it) => !isNonVideoNoiseItem(it, q)).filter((it) => !(typeof isDeadLink === "function" && isDeadLink(it.driveType, it.shareId))).filter((it) => !melostFilesAllMismatchExpected(it.matchText, it.title, expectedMedia));
          extra = filterRelevantSearchItems(extra, q, resolvedMedia, aliasQueries);
          extra = sortCloudSearchResults(extra, "default", q, resolvedMedia, aliasQueries);
          extra = await verifySearchCandidates(extra, {
            expected: expectedMedia,
            accounts: verifyAccounts,
            deadlineMs: Date.now() + 3e3
          });
          if (extra.length > 0) {
            for (const it of extra) {
              if (!seenKeys.has(it.shareKey)) {
                seenKeys.add(it.shareKey);
                allItems.push(it);
              }
            }
          }
        }
      }
    }
  }
  annotateObfuscatedTitles(allItems, q, resolvedMedia, aliasQueries);
  const driveCounts = { all: allItems.length, quark: 0, "115": 0, guangya: 0 };
  for (const hit of allItems) {
    if (hit.driveType && Object.prototype.hasOwnProperty.call(driveCounts, hit.driveType)) {
      driveCounts[hit.driveType] += 1;
    }
  }
  let items = driveFilter && driveFilter !== "all" ? allItems.filter((it) => it.driveType === driveFilter) : allItems;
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
  const sorted = sortCloudSearchResults(items, sort, q, resolvedMedia, aliasQueries);
  const hasMoreTg = Object.keys(nextCursor.tgBefore || {}).length > 0;
  const hasMore = Boolean(nextCursor.melost || hasMoreTg);
  return {
    items: sorted.slice(0, 120),
    hasMore,
    nextCursor: hasMore ? nextCursor : null,
    tgCooldownSkipped,
    driveCounts,
    aliasQueries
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
var RE_DEAD_SHARE_ERROR = /已失效|不存在|已取消|已删除|已撤销|违规|无法访问|分享链接无效|分享内没有(?:可转存|可接收|文件)|没有可转存的视频|可能已被清理为空目录|没有可生成\s*STRM|未找到可播放的视频|expired|not\s*found|removed|revoked|cancelled/i;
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
function isExactTitleCandidate(c, normQuery, rawQuery = "") {
  if (!normQuery) return false;
  const rawTitle = String(c?.Title || c?.title || "");
  const rawOrig = String(c?.OriginalTitle || c?.originalTitle || "");
  const t = normalizeMatchTitle(rawTitle);
  const ot = normalizeMatchTitle(rawOrig);
  if (t && t === normQuery || ot && ot === normQuery) return true;
  const altList = Array.isArray(c?.AltTitles) ? c.AltTitles : Array.isArray(c?.altTitles) ? c.altTitles : [];
  for (const alt of altList) {
    const na = normalizeMatchTitle(alt);
    if (na && na === normQuery) return true;
  }
  if (rawQuery && isObfuscatedCjkTitle(rawQuery) && rawTitle && isObfuscatedVariantOf(rawQuery, rawTitle)) {
    return true;
  }
  return false;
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
  const obfRef = isObfuscatedCjkTitle(rawTitle) ? rawTitle : queryTitle;
  if (wantYear > 0) {
    if (normQuery) {
      const exactTitleAndYear = filtered.find(
        (c) => candidateYear(c) === wantYear && isExactTitleCandidate(c, normQuery, obfRef)
      );
      if (exactTitleAndYear) return exactTitleAndYear;
    }
    const exact = filtered.find((c) => candidateYear(c) === wantYear);
    if (exact) return exact;
    if (normQuery) {
      const exactTitleNearYear = filtered.find((c) => {
        const y = candidateYear(c);
        return y > 0 && Math.abs(y - wantYear) <= 1 && isExactTitleCandidate(c, normQuery, obfRef);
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
    const exactTitle = filtered.find((c) => isExactTitleCandidate(c, normQuery, obfRef));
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
  if (isObfuscatedCjkTitle(baseTitle)) {
    addQuery(deobfuscateCjkText(baseTitle));
  }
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
  const episodeOverrides = options?.episodeOverrides || null;
  const getVideoSe = (v) => episodeOverrides?.get(v) || extractSeasonEpisodeClassified(v.filename, v.relDir || "");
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
  const episodeOverrides = options?.episodeOverrides || null;
  const getVideoSe = (v) => episodeOverrides?.get(v) || extractSeasonEpisodeClassified(v.filename, v.relDir || "");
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
      const ea = getVideoSe(a);
      const eb = getVideoSe(b);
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
      const se = getVideoSe(v);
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
    classified.episodeOverrides ? { ...options || {}, episodeOverrides: classified.episodeOverrides } : options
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
  if (isObfuscatedCjkTitle(base)) {
    push(deobfuscateCjkText(base));
  }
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
              if (!primaryHasHan || normalizeMatchTitle(candidateTitle) === normPrimary || isObfuscatedVariantOf(primaryTitle, candidateTitle)) {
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
function resolveSearchTargetMetadata(keyword) {
  const kw = String(keyword || "").trim();
  if (!kw || typeof host.ext?.media?.resolveMetadata !== "function") return null;
  const cacheKey = `cloud:searchmeta:v1:${kw.toLowerCase()}`;
  const cached = readCacheJson(cacheKey);
  if (cached && typeof cached === "object") {
    return cached.found ? cached.meta : null;
  }
  const cleaned = cleanMediaTitle(kw);
  const isPureYear = /^(?:19|20)\d{2}$/.test(kw);
  const queryTitle = isPureYear ? kw : cleaned.title || kw;
  const wantYear = isPureYear ? 0 : Number(cleaned.year || 0) || 0;
  const normKw = normalizeMatchText(queryTitle);
  if (!normKw || Array.from(normKw).length < 2) return null;
  let candidates = [];
  try {
    candidates = host.ext.media.resolveMetadata({ title: queryTitle, year: wantYear || void 0 }) || [];
  } catch {
    return null;
  }
  if (!Array.isArray(candidates) || candidates.length === 0) {
    writeCacheJson(cacheKey, { found: false }, 3600);
    return null;
  }
  const kwSplit = splitTrailingSequelNum(normKw);
  const isCandidateStrongMatch = (c) => {
    const names = [c?.Title, c?.title, c?.OriginalTitle, c?.originalTitle, ...Array.isArray(c?.AltTitles) ? c.AltTitles : []].map((n) => String(n || "").trim()).filter(Boolean);
    for (const n of names) {
      const nn = normalizeMatchText(n);
      if (!nn) continue;
      if (nn === normKw) return true;
      if (kwSplit && kwSplit.num >= 2 && nn.startsWith(kwSplit.base) && nn !== kwSplit.base) {
        return true;
      }
    }
    return false;
  };
  const matched = candidates.filter(isCandidateStrongMatch);
  if (matched.length === 0) {
    writeCacheJson(cacheKey, { found: false }, 3600);
    return null;
  }
  const best = pickBestTmdbCandidate(matched, wantYear, kw, queryTitle) || matched[0];
  if (!best) {
    writeCacheJson(cacheKey, { found: false }, 3600);
    return null;
  }
  const kinds = new Set(
    matched.map((c) => String(c?.Kind || c?.mediaType || "").toLowerCase()).filter((k) => k === "movie" || k === "tv")
  );
  const years = new Set(matched.map((c) => candidateYear(c)).filter((y) => y > 0));
  const bestKind = String(best.Kind || best.mediaType || "").toLowerCase();
  const bestYear = candidateYear(best) || wantYear;
  const bestPoster = String(best.PosterURL || best.posterUrl || best.poster || "").trim();
  const bestTmdbId = Number(best.ID || best.tmdbId || 0) || 0;
  const meta = {
    title: String(best.Title || best.title || queryTitle).trim(),
    originalTitle: String(best.OriginalTitle || best.originalTitle || "").trim(),
    altTitles: Array.isArray(best.AltTitles) ? best.AltTitles.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 6) : [],
    mediaType: bestKind === "movie" || bestKind === "tv" ? bestKind : "",
    year: bestYear,
    poster: bestPoster,
    tmdbId: bestTmdbId,
    strictType: kinds.size === 1,
    strictYear: wantYear > 0 || years.size <= 1
  };
  if (bestPoster && meta.title) {
    const posterPayload = {
      poster: bestPoster,
      displayTitle: meta.title,
      year: bestYear,
      tmdbId: bestTmdbId
    };
    if (bestYear > 0) writeCacheJson(posterCacheKey(meta.title, bestYear), posterPayload, POSTER_CACHE_TTL_SEC);
    writeCacheJson(posterCacheKey(meta.title, 0), posterPayload, POSTER_CACHE_TTL_SEC);
    if (queryTitle && queryTitle.toLowerCase() !== meta.title.toLowerCase()) {
      writeCacheJson(posterCacheKey(queryTitle, bestYear), posterPayload, POSTER_CACHE_TTL_SEC);
      writeCacheJson(posterCacheKey(queryTitle, 0), posterPayload, POSTER_CACHE_TTL_SEC);
    }
  }
  writeCacheJson(cacheKey, { found: true, meta }, 21600);
  return meta;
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
        const directTitle = existing?.title || directShare.title || `${providerLabel(directShare.provider)}分享链接`;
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
          transferred: existing ? { id: existing.id, title: existing.title, mediaId: Number(existing.mediaId || 0) } : null
        };
        const items = enrichItemsWithPosters([directItem], existing?.title || directShare.title || "");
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
      const resolvedMedia = page <= 1 ? resolveSearchTargetMetadata(effectiveKeyword) : null;
      const settingsRev = Number(host?.context?.settingsRevision || 1);
      const searchCacheKey = `cloud:search:v7:${settingsRev}:${effectiveKeyword.toLowerCase()}:p${page}`;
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
          isDeadLink: isShareDeadLink,
          resolvedMedia,
          verifyShares: true,
          verifyAccounts: {
            quark: getProviderAccount("quark"),
            "115": getProviderAccount("115"),
            guangya: getProviderAccount("guangya")
          }
        });
        const freshItems = Array.isArray(fresh.items) ? fresh.items : [];
        baseResult = {
          items: freshItems,
          hasMore: Boolean(fresh.hasMore),
          nextCursor: fresh.nextCursor || null,
          tgCooldownSkipped: Boolean(fresh.tgCooldownSkipped),
          aliasQueries: Array.isArray(fresh.aliasQueries) ? fresh.aliasQueries : []
        };
        writeCacheJson(searchCacheKey, baseResult, SEARCH_CACHE_TTL_SEC);
      }
      const aliveItems = baseResult.items.filter(
        (it) => it && it.shareKey && !it.warning && !isShareDeadLink(it.driveType, it.shareId)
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
      const sorted = sortCloudSearchResults(
        filtered,
        sort,
        effectiveKeyword,
        resolvedMedia,
        Array.isArray(baseResult.aliasQueries) ? baseResult.aliasQueries : []
      ).slice(0, 120);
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
        return { kind: "proxyStream", url: streamInfo.url, headers: streamInfo.headers, cacheTtlSec: 300 };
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
  let targetDirWasEmpty = false;
  let quarkTaskDone = true;
  if (!targetDirId) {
    report(10, `正在转存到${providerLabel(provider)}...`, {
      stage: "transferring",
      provider,
      shareId
    });
    let transferRes;
    try {
      if (provider === "quark") {
        const prevQuarkCookie = account.cookie;
        transferRes = await transferQuarkShare(account, {
          shareId,
          password,
          rootDirName: settings.transferRootDir,
          title
        });
        targetDirId = String(transferRes.targetDirFid || "");
        targetDirWasEmpty = Boolean(transferRes.targetDirWasEmpty);
        quarkTaskDone = transferRes.taskDone !== false;
        const quarkPatch = {};
        if (account.cookie && account.cookie !== prevQuarkCookie) {
          quarkPatch.cookie = account.cookie;
          quarkPatch.updatedAt = Date.now();
        }
        if (transferRes.rootFid && (account.transferRootFid !== transferRes.rootFid || account.transferRootName !== transferRes.rootDirName)) {
          quarkPatch.transferRootFid = transferRes.rootFid;
          quarkPatch.transferRootName = transferRes.rootDirName;
        }
        if (Object.keys(quarkPatch).length > 0) {
          patchAccount("quark", quarkPatch);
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
      const maxQuarkAttempts = quarkTaskDone ? 2 : 4;
      try {
        for (let attempt = 0; attempt < maxQuarkAttempts; attempt++) {
          checkCancelled();
          videos = await listQuarkVideosRecursive(latestAcc, targetDirId);
          if (videos.length > 0) break;
          if (attempt < maxQuarkAttempts - 1) {
            report(42 + attempt * 5, "正在等待夸克目录同步...");
            if (typeof host.sleep === "function") host.sleep(900 + attempt * 500);
          }
        }
      } catch (err) {
        if (targetDirWasEmpty && targetDirId) {
          await deleteQuarkFiles(latestAcc.cookie, [targetDirId]);
        }
        throw err;
      }
      if (videos.length === 0 && targetDirWasEmpty && targetDirId && quarkTaskDone) {
        await deleteQuarkFiles(latestAcc.cookie, [targetDirId]);
      }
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
      const prevGyToken = latestAcc.accessToken;
      const prevGyRefresh = latestAcc.refreshToken;
      videos = await listGuangyaVideosRecursive(latestAcc, targetDirId);
      persistGuangyaTokenIfRefreshed(latestAcc, prevGyToken, prevGyRefresh);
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
