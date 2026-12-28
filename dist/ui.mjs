// src/ui.mjs
import { defineComponent, h, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";

// src/core.mjs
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
var RE_TRAILING_YEAR = /[\s._-]+(?:19|20)\d{2}\s*$/;
var RE_ATTACHED_YEAR = /([\u4e00-\u9fff])((?:19[2-9]\d|20[0-3]\d))$/;
var RE_BRACKET_CONTENT = /[\[【]([^\]】]+)[\]】]/g;
var RE_BRACKET_NOISE = /^(?:\d{4}|\d+(?:\.\d+)?\s*[GMK]B?|(?:4K|2160P|1080P|720P|UHD|FHD|REMUX|HDR\d*\+?|DV|原盘|蓝光|高码|纯净版|未删减|国内电影|欧美电影|日韩电影|国语|粤语|国英|国粤|双语|多音轨|外挂|内封|中字|字幕|全\d+集).*)$/i;
var RE_SEASON_SUFFIX = /(?:\s*第\s*[一二三四五六七八九十两\d]+\s*[季期部].*|\s*Season\s*\d+.*|\s*[一二三四五六七八九十两\d]*季合集.*|\s*全\s*[一二三四五六七八九十两\d]+\s*季.*|\s*\d+\s*部合集.*|\s*真人版.*|\s*合集.*)$/i;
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
var QUOTA_MIN_TRANSFER_FREE_BYTES = 512 * 1024 * 1024;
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

// src/i18n.mjs
var CLOUD_EN_TRANSLATIONS = {
  // Manifest metadata (resolved by host plugin views)
  "manifest.name": "Cloud Drive",
  "manifest.description": "Search aggregated cloud drive sources and play directly via Guangya, 115, and Quark Drive with matched posters and source lists.",
  // Providers & drives
  云盘片源: "Cloud Drive",
  "集成网盘聚合片源搜索与光鸭云盘、115网盘、夸克网盘一键播放，支持在搜索页直接展示匹配封面与片源列表。": "Search aggregated cloud drive sources and play directly via Guangya, 115, and Quark Drive with matched posters and source lists.",
  夸克网盘: "Quark Drive",
  夸克: "Quark",
  "115网盘": "115 Drive",
  "115": "115",
  光鸭云盘: "Guangya Drive",
  光鸭: "Guangya",
  网盘: "Cloud Drive",
  "请使用夸克 App 扫码登录": "Scan with the Quark app to sign in",
  "请使用 115 App 扫码登录": "Scan with the 115 app to sign in",
  "请使用光鸭云盘 App 或微信扫码登录": "Scan with the Guangya Drive app or WeChat to sign in",
  "请使用{{drive}} App 扫码登录": "Scan with the {{drive}} app to sign in",
  // Search section, filters, sorts, toolbar & empty states
  全部: "All",
  综合推荐: "Recommended",
  最新发布: "Latest",
  "账号 {{count}}/{{total}}": "Accounts {{count}}/{{total}}",
  不支持直连: "Unsupported",
  "{{warning}}，请选择其他 MP4 / MKV 片源": "{{warning}}. Please choose another MP4 / MKV source",
  "ISO原盘镜像（不支持直连播放）": "ISO Image (unsupported)",
  "压缩包资源（不支持直连播放）": "Archive (unsupported)",
  登录网盘: "Sign in",
  "未搜到相关网盘片源，也可直接粘贴夸克/115/光鸭分享链接入库": "No cloud drive sources found. You can also paste a Quark, 115, or Guangya share link directly.",
  管理网盘账号: "Manage Accounts",
  "已按片名「{{keyword}}」检索": 'Searched by title "{{keyword}}"',
  // Cards, list rows & transfer stages
  未命名资源: "Untitled",
  已就绪: "Ready",
  "{{count}}源": "{{count}} sources",
  分享链接: "Share link",
  "准备中…": "Preparing...",
  "准备中 {{percent}}%": "Preparing {{percent}}%",
  "正在索引…": "Indexing...",
  播放: "Play",
  转存: "Save",
  影片: "Media",
  该资源: "this item",
  入库失败: "Import failed",
  未能启动播放准备任务: "Failed to start playback preparation task",
  "片源不可用，自动切换{{drive}}备用源…": "Source unavailable, switching to backup {{drive}} source...",
  "请先登录{{drive}}网盘，登录后将自动播放《{{title}}》": 'Please sign in to {{drive}} first. "{{title}}" will play automatically once signed in.',
  // Account dialog & QR / manual login
  网盘账号: "Cloud Accounts",
  "{{drive}}登录": "Sign in to {{drive}}",
  "{{drive}}网盘登录成功": "Signed in to {{drive}}",
  "{{drive}}登录成功": "Signed in to {{drive}}",
  "正在登录{{drive}}…": "Signing in to {{drive}}...",
  "正在退出{{drive}}网盘…": "Signing out of {{drive}}...",
  "正在刷新账号状态…": "Refreshing account status...",
  "已退出{{drive}}网盘": "Signed out of {{drive}}",
  退出失败: "Sign out failed",
  账号与会员状态已刷新: "Account & membership status refreshed",
  刷新失败: "Refresh failed",
  刚刚: "Just now",
  "{{drive}}账号": "{{drive}} Account",
  "{{drive}} · 授权有效": "{{drive}} · Authorized",
  已登录: "Signed in",
  所属渠道: "Provider",
  "会员 / 详情": "Membership / Details",
  普通账号: "Standard Account",
  最近同步: "Last Synced",
  空间告警: "Low Storage",
  空间容量: "Storage",
  "{{used}} / {{total}}（剩余 {{free}}）": "{{used}} / {{total}} ({{free}} free)",
  刷新状态: "Refresh",
  退出登录: "Sign Out",
  "手动导入 {{drive}} {{credential}}": "Import {{drive}} {{credential}}",
  "若扫码受限，可从网页端复制有效凭证粘贴到下方，提交后自动校验并保存。": "If QR sign-in is unavailable, copy a valid credential from the web client and paste it below to verify and save.",
  "粘贴 {{drive}} {{credential}}...": "Paste {{drive}} {{credential}}...",
  返回扫码: "Back to QR",
  验证并登录: "Verify & Sign In",
  "{{drive}}登录二维码": "{{drive}} sign-in QR code",
  二维码加载失败: "Failed to load QR code",
  获取二维码失败: "Failed to load QR code",
  "二维码已失效，请点击刷新": "QR code expired. Click refresh to try again.",
  "轮询扫码状态失败，请点击刷新重试": "Failed to check scan status. Click refresh to retry.",
  "刷新二维码": "Refresh QR",
  "改用 {{credential}} 登录": "Use {{credential}} instead",
  // Remote folder sync UI & status messages
  同步影片: "Sync videos",
  "同步影片中…": "Syncing videos...",
  同步网盘影片: "Sync videos",
  "同步中…": "Syncing...",
  返回账号: "Back",
  后退: "Back",
  前进: "Forward",
  名称: "Name",
  选择文件夹: "Select folder",
  选择要同步的网盘目录: "Choose a cloud folder to sync",
  目录: "Folder",
  根目录: "Root",
  "正在读取文件夹…": "Loading folders...",
  读取网盘目录失败: "Failed to load cloud folders",
  重试: "Retry",
  此目录没有子文件夹: "No subfolders in this folder",
  "此目录没有子文件夹，可直接同步当前目录": "This folder has no subfolders. You can sync it directly.",
  将同步的目录: "Folder to sync",
  请选择要同步的文件夹: "Choose a folder to sync",
  "点选文件夹同步，点右侧箭头进入": "Click to select, arrow to open",
  进入子目录: "Open subfolder",
  开始同步: "Sync current folder",
  同步当前目录: "Sync current folder",
  同步影片失败: "Failed to sync videos",
  该网盘已有同步任务正在进行中: "A sync task is already running for this drive",
  "已开始同步「{{folder}}」": 'Started syncing "{{folder}}"',
  "正在同步「{{folder}}」": 'Syncing "{{folder}}"',
  "正在同步网盘影片…": "Syncing drive videos...",
  "后台同步中…": "Syncing in background...",
  取消: "Cancel",
  已取消同步: "Sync cancelled",
  取消同步失败: "Failed to cancel sync",
  "已同步 {{groups}} 部影片（{{files}} 个文件），正在后台入库": "Synced {{groups}} titles ({{files}} files), indexing in background",
  "所选目录中的 {{groups}} 部影片均已同步": "All {{groups}} titles in this folder are already synced",
  在所选目录中未找到可同步的视频文件: "No playable video files found in the selected folder",
  "正在触发媒体库扫描入库…": "Scanning media library...",
  "正在读取{{drive}}目录…": "Reading {{drive}} folder...",
  "正在扫描目录 ({{done}}/{{total}})：{{name}}": "Scanning folder ({{done}}/{{total}}): {{name}}",
  "正在同步 ({{done}}/{{total}})：{{name}}": "Syncing ({{done}}/{{total}}): {{name}}",
  "{{drive}}中的同步文件已被删除，请重新同步目录后再播放": "The synced file in {{drive}} was deleted. Please re-sync the folder before playing.",
  // Release tags & account detail tokens
  杜比视界: "Dolby Vision",
  全景声: "Atmos",
  国粤双语: "Mandarin & Cantonese",
  内封简繁: "ZH Sub",
  中字: "ZH Sub",
  高码: "High Bitrate",
  全集: "Complete",
  "ISO 原盘镜像": "ISO Image",
  压缩包: "Archive",
  "VIP 用户": "VIP",
  普通用户: "Standard",
  已授权: "Authorized",
  夸克用户: "Quark User",
  // Backend & provider status / error copy
  "登录凭证无效或已过期，请重新获取": "Invalid or expired credential. Please obtain a new one.",
  "网络连接异常，请稍后重试": "Network error. Please try again later.",
  二维码会话已过期: "QR session expired",
  不支持的扫码协议: "Unsupported QR login provider",
  "二维码已过期，请重新生成": "QR code expired. Please refresh.",
  "二维码已过期，请点击刷新": "QR code expired. Please refresh.",
  二维码已过期: "QR code expired. Please refresh.",
  二维码已取消或过期: "QR code cancelled or expired",
  授权已取消或过期: "Authorization cancelled or expired",
  "已扫码，请在夸克 App 上点击确认": "Scanned. Please confirm in the Quark app.",
  "已扫码，请在 115 App 上点击确认登录": "Scanned. Please confirm sign-in in the 115 app.",
  "夸克登录票据为空，请刷新二维码重试": "Empty Quark login ticket. Please refresh the QR code.",
  夸克登录校验失败: "Quark sign-in verification failed",
  光鸭登录校验失败: "Guangya sign-in verification failed",
  "无法识别的网盘分享链接（目前支持夸克、115、光鸭）": "Unrecognized share link (Quark, 115, and Guangya are supported)",
  任务已取消: "Task cancelled",
  该网盘暂未启用转存协议: "Transfer is not enabled for this drive",
  转存目录中未找到可播放的视频文件: "No playable video files found in the saved folder",
  "该分享已失效，文件已被分享者删除": "This share link has expired or was deleted by the owner",
  "获取夸克分享令牌失败（可能已失效或密码错误）": "Failed to access Quark share (link may be expired or password incorrect)",
  "该夸克分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源": "This Quark share is a Blu-ray ISO image and cannot be streamed directly. Please pick an MP4, MKV, or REMUX source.",
  "该光鸭分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源": "This Guangya share is a Blu-ray ISO image and cannot be streamed directly. Please pick an MP4, MKV, or REMUX source.",
  "该夸克分享为压缩包（.zip/.rar），无法直接播放，请切换其他片源": "This Quark share is an archive (.zip/.rar) and cannot be played directly. Please choose another source.",
  "该夸克分享为压缩包（.zip/.rar），不支持直接播放，请选择非压缩包片源": "This Quark share is an archive (.zip/.rar) and cannot be played directly. Please choose another source.",
  "该光鸭分享为压缩包（.zip/.rar），无法直接播放，请切换其他非压缩包片源": "This Guangya share is an archive (.zip/.rar) and cannot be played directly. Please choose another source.",
  "夸克 Cookie 不能为空": "Quark Cookie cannot be empty",
  "夸克 Cookie 无效或已过期": "Quark Cookie is invalid or expired",
  "115 Cookie 不能为空": "115 Cookie cannot be empty",
  "光鸭 Token 或 RefreshToken 不能为空": "Guangya Token or RefreshToken cannot be empty",
  "尚未登录光鸭云盘，请先扫码登录": "Not signed in to Guangya Drive. Please scan the QR code first.",
  网盘搜索源暂时不可用: "Cloud search sources are temporarily unavailable",
  "网盘搜索源暂时不可用（{{detail}}）": "Cloud search sources are temporarily unavailable ({{detail}})",
  "不支持的网盘类型: {{detail}}": "Unsupported cloud drive: {{detail}}",
  "账号未登录: {{detail}}": "Account not signed in: {{detail}}",
  "光鸭分享已失效或无法访问: {{detail}}": "Guangya share expired or inaccessible: {{detail}}",
  "光鸭转存失败: {{detail}}": "Guangya transfer failed: {{detail}}",
  "获取 115 二维码失败: {{detail}}": "Failed to get 115 QR code: {{detail}}",
  "115 登录确认失败: {{detail}}": "115 sign-in confirmation failed: {{detail}}"
};
var CLOUD_TRANSLATIONS = {
  en: CLOUD_EN_TRANSLATIONS
};
function createPluginTranslator(ctx) {
  if (typeof ctx?.ui?.registerTranslations === "function") {
    ctx.ui.registerTranslations(CLOUD_TRANSLATIONS);
  }
  return function t(key, params) {
    if (typeof ctx?.ui?.t === "function") {
      return ctx.ui.t(key, params);
    }
    const text = String(key ?? "");
    if (!params) return text;
    return text.replace(
      /\{\{\s*([^}\s]+)\s*\}\}/g,
      (match, name) => Object.prototype.hasOwnProperty.call(params, name) && params[name] !== void 0 && params[name] !== null ? String(params[name]) : match
    );
  };
}
function localizeTag(tag, t) {
  const raw = String(tag || "").trim();
  if (!raw) return "";
  return t(raw);
}
function localizeAccountDetail(detail, t) {
  const raw = String(detail || "").trim();
  if (!raw) return "";
  return raw.split(/\s*·\s*/).map((part) => {
    const trimmed = part.trim();
    return trimmed ? t(trimmed) : "";
  }).filter(Boolean).join(" · ");
}
var DYNAMIC_BACKEND_PATTERNS = [
  { re: /^网盘搜索源暂时不可用（(.+)）$/, key: "网盘搜索源暂时不可用（{{detail}}）" },
  { re: /^不支持的网盘类型:\s*(.+)$/, key: "不支持的网盘类型: {{detail}}" },
  { re: /^账号未登录:\s*(.+)$/, key: "账号未登录: {{detail}}", translateDetail: true },
  { re: /^光鸭分享已失效或无法访问:\s*(.+)$/, key: "光鸭分享已失效或无法访问: {{detail}}" },
  { re: /^光鸭转存失败:\s*(.+)$/, key: "光鸭转存失败: {{detail}}" },
  { re: /^获取 115 二维码失败:\s*(.+)$/, key: "获取 115 二维码失败: {{detail}}" },
  { re: /^115 登录确认失败:\s*(.+)$/, key: "115 登录确认失败: {{detail}}" },
  {
    re: /^正在读取(.+)目录…$/,
    format: (m, t) => t("正在读取{{drive}}目录…", { drive: t(m[1].trim()) })
  },
  {
    re: /^正在扫描目录 \((\d+)\/(\d+)\)：(.+)$/,
    format: (m, t) => t("正在扫描目录 ({{done}}/{{total}})：{{name}}", {
      done: m[1],
      total: m[2],
      name: m[3].trim()
    })
  },
  {
    re: /^正在同步 \((\d+)\/(\d+)\)：(.+)$/,
    format: (m, t) => t("正在同步 ({{done}}/{{total}})：{{name}}", {
      done: m[1],
      total: m[2],
      name: m[3].trim()
    })
  },
  {
    re: /^已同步 (\d+) 部影片（(\d+) 个文件），正在后台入库$/,
    format: (m, t) => t("已同步 {{groups}} 部影片（{{files}} 个文件），正在后台入库", {
      groups: m[1],
      files: m[2]
    })
  },
  {
    re: /^所选目录中的 (\d+) 部影片均已同步$/,
    format: (m, t) => t("所选目录中的 {{groups}} 部影片均已同步", { groups: m[1] })
  },
  {
    re: /^(.+)中的同步文件已被删除，请重新同步目录后再播放$/,
    format: (m, t) => t("{{drive}}中的同步文件已被删除，请重新同步目录后再播放", {
      drive: t(m[1].trim())
    })
  }
];
function localizeBackendMessage(rawMessage, t, fallbackKey = "") {
  const raw = String(rawMessage || "").trim();
  if (!raw) return fallbackKey ? t(fallbackKey) : "";
  for (const entry of DYNAMIC_BACKEND_PATTERNS) {
    const match = entry.re.exec(raw);
    if (match) {
      if (typeof entry.format === "function") {
        return entry.format(match, t);
      }
      if (match[1]) {
        const detail = entry.translateDetail ? t(match[1].trim()) : match[1].trim();
        return t(entry.key, { detail });
      }
    }
  }
  return t(raw);
}

// src/ui.mjs
var DRIVE_LIST = [
  { key: "quark", label: "夸克网盘", short: "夸克", credentialLabel: "Cookie", qrPrompt: "请使用夸克 App 扫码登录" },
  { key: "115", label: "115网盘", short: "115", credentialLabel: "Cookie", qrPrompt: "请使用 115 App 扫码登录" },
  { key: "guangya", label: "光鸭云盘", short: "光鸭", credentialLabel: "Access Token", qrPrompt: "请使用光鸭云盘 App 或微信扫码登录" }
];
var MAX_POSTER_ENRICH_BATCH = 6;
var RE_TMDB_POSTER_URL = new RegExp(
  "^https://(image\\.tmdb\\.org|" + ["tmdb", "services", "lazycat", "cloud"].join("\\.") + ")(/t/p/)([^/]+)(/.+)$",
  "i"
);
function toProxiedPosterUrl(rawUrl, size = "w342") {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("lzc-local-image://")) {
    return `/api/media/image?url=${encodeURIComponent(trimmed)}`;
  }
  const m = RE_TMDB_POSTER_URL.exec(trimmed);
  if (m) {
    const rewritten = `https://${m[1]}${m[2]}${size}${m[4]}`;
    return `/api/media/image?url=${encodeURIComponent(rewritten)}`;
  }
  return trimmed;
}
function shareKeyOf(item) {
  if (item?.shareKey) return String(item.shareKey);
  const drive = String(item?.driveType || "").trim();
  const shareId = String(item?.shareId || item?.link || item?.url || item?.id || "").trim();
  return `${drive}:${shareId}`;
}
function normalizeTitleText(value) {
  let base = String(value || "").replace(
    /[\(\[（【][^)\]）】]*(?:4k|2160p|1080p|720p|hdr|remux|bluray|blu-ray|web-dl|高码|国语|粤语|中字|双语|简繁|杜比|全景声|全集|完结|\d+集|合集|部曲|系列|夸克|115|光鸭|网盘|云盘)[^)\]）】]*[\)\]）】]/gi,
    " "
  ).replace(/[\(\[（【]\s*(?:19|20)\d{2}(?:\s*[-~至]\s*(?:19|20)\d{2})?\s*[\)\]）】]/g, " ").replace(/^(?:【(?:夸克|115|光鸭|网盘|云盘|4k|蓝光)[^】]{0,8}】|\[(?:夸克|115|光鸭|网盘|云盘|4k|蓝光)[^\]]{0,8}\])\s*/gi, " ").replace(/^(?:(?:资源|影片|影视|电影|剧集|动漫|动画|综艺|节目)?(?:名称|片名|标题|资源名|剧名)|影视|电影|剧集|电视剧|动漫|动画|夸克|115|光鸭)\s*[:：丨|｜\-]\s*/i, " ").replace(
    /(?:^|[\s._\-·|丨｜/\\])(?:4k|2160p|1080p|720p|uhd|fhd|remux|bluray|blu-ray|web-dl|webrip|hdr10\+?|hdr|dv|dovi|hevc|x265|x264|h\.?265|h\.?264|60fps|120fps|\d+(?:\.\d+)?\s*[tgm]b)\b.*$/i,
    " "
  ).replace(
    /(?:^|[\s._\-·|丨｜/\\])(?:杜比视界|杜比全景声|高码率?|内封简繁|国粤双语|中文字幕|中字|全\s*\d+\s*[集话期]|更新至\s*\d+\s*[集话期]|完结)(?:[\s._\-·|丨｜/\\].*|$)/i,
    " "
  ).replace(/\s+/g, " ").trim();
  const bilingualMatch = /^((?:[A-Za-z][\u4e00-\u9fff]|[\u4e00-\u9fff]{2})[\u4e00-\u9fff0-9：:·\-—]*)\s+[A-Za-z]{2,}[A-Za-z0-9'’:.,\-\s]*$/.exec(
    base
  );
  if (bilingualMatch?.[1]) {
    base = bilingualMatch[1];
  }
  const strippedYear = base.replace(/(?:19|20)\d{2}/g, " ").replace(/[^\p{L}\p{N}]+/gu, "").trim().toLowerCase();
  if (strippedYear) return strippedYear;
  return base.replace(/[^\p{L}\p{N}]+/gu, "").trim().toLowerCase();
}
function rawTitleKeyOf(item) {
  const key = shareKeyOf(item);
  return normalizeTitleText(item?.displayTitle || item?.cleanTitle || item?.title || "") || key;
}
var CN_NUM_MAP = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
function parseCnSeasonNumber(raw) {
  const s = String(raw || "").trim();
  if (!s) return 0;
  if (/^\d+$/.test(s)) return Number(s);
  if (s === "十") return 10;
  if (s.length === 2 && s.startsWith("十") && CN_NUM_MAP[s[1]]) return 10 + CN_NUM_MAP[s[1]];
  return CN_NUM_MAP[s] || 0;
}
function extractExplicitSeasonNumber(raw) {
  const text = String(raw || "");
  if (!text) return 0;
  if (/第\s*[0-9一二三四五六七八九十]+\s*[-~至]\s*[0-9一二三四五六七八九十]+\s*季/.test(text)) return 0;
  if (/\bS0?\d{1,2}\s*[-~]\s*S?0?\d{1,2}\b/i.test(text)) return 0;
  const mCn = /第\s*([0-9一二三四五六七八九十]{1,2})\s*季/.exec(text);
  if (mCn) return parseCnSeasonNumber(mCn[1]);
  const mEn = /\b(?:Season\s*0*(\d{1,2})|S0*(\d{1,2})(?!\s*E\d))\b/i.exec(text);
  if (mEn) return Number(mEn[1] || mEn[2] || 0);
  return 0;
}
function stripSeasonLabelForMatch(raw) {
  return String(raw || "").replace(/第\s*[0-9一二三四五六七八九十]{1,2}\s*季/g, " ").replace(/\b(?:Season\s*\d{1,2}|S0?\d{1,2}(?!\s*E\d))\b/gi, " ");
}
function jobProgressValue(job) {
  const raw = Number(job?.progress);
  if (Number.isFinite(raw) && raw > 0) {
    return Math.max(5, Math.min(99, Math.round(raw)));
  }
  if (job?.status === "queued") return 10;
  return 15;
}
function summarizeStage(job, t) {
  if (!job) return t("准备中…");
  if (typeof job.progress === "number" && Number.isFinite(job.progress) && job.progress > 0 && job.progress < 100) {
    return t("准备中 {{percent}}%", { percent: Math.round(job.progress) });
  }
  if (job.status === "queued") return t("准备中…");
  return t("准备中 {{percent}}%", { percent: 15 });
}
var DEAD_LINK_ERROR_RE = /失效|不存在|已取消|已删除|已被分享者删除|分享内没有|违规|过期|空分享|无视频|未找到视频|没有可生成\s*STRM|404/i;
function isDeadLinkErrorMessage(msg) {
  const s = String(msg || "");
  if (!s) return false;
  if (/提取码|密码|登录|cookie|token|401|403|429|限流|频繁|超时/i.test(s)) return false;
  return DEAD_LINK_ERROR_RE.test(s);
}
function formatBytes(bytes) {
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
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)}${units[idx]}`;
}
function formatShortDate(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const m = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  const ts = Number(s);
  if (Number.isFinite(ts) && ts > 1e9) {
    const d = new Date(ts < 1e11 ? ts * 1e3 : ts);
    if (!Number.isNaN(d.getTime())) {
      const pad = (v) => String(v).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }
  }
  return "";
}
function register(ctx) {
  const t = createPluginTranslator(ctx);
  const UI = ctx.ui.components;
  function driveLabel(driveType) {
    const hit = DRIVE_LIST.find((d) => d.key === driveType);
    return hit ? t(hit.label) : t(String(driveType || "网盘"));
  }
  function driveShortLabel(driveType) {
    const hit = DRIVE_LIST.find((d) => d.key === driveType);
    return hit ? t(hit.short) : t(String(driveType || "网盘"));
  }
  function runWithDelayToast(task, { loading, success, error, delay = 300 } = {}) {
    if (typeof ctx.ui?.toast?.promise === "function") {
      return ctx.ui.toast.promise(task, { loading, success, error, delay });
    }
    const resolveMsg = (v, arg) => typeof v === "function" ? v(arg) : v;
    return Promise.resolve(task).then(
      (res) => {
        const msg = resolveMsg(success, res);
        if (msg) ctx.ui.toast.success(msg);
        return res;
      },
      (err) => {
        const msg = resolveMsg(error, err);
        if (msg) ctx.ui.toast.error(msg);
        throw err;
      }
    );
  }
  function defaultQrPrompt(driveType) {
    const hit = DRIVE_LIST.find((d) => d.key === driveType);
    if (hit?.qrPrompt) return t(hit.qrPrompt);
    return t("请使用{{drive}} App 扫码登录", { drive: driveShortLabel(driveType) });
  }
  const accountsState = reactive({
    quark: { loggedIn: false, accountId: "", nickname: "", detail: "", usedBytes: 0, totalBytes: 0, freeBytes: 0, usagePercent: 0, lowSpace: false, updatedAt: 0 },
    "115": { loggedIn: false, accountId: "", nickname: "", detail: "", usedBytes: 0, totalBytes: 0, freeBytes: 0, usagePercent: 0, lowSpace: false, updatedAt: 0 },
    guangya: { loggedIn: false, accountId: "", nickname: "", detail: "", usedBytes: 0, totalBytes: 0, freeBytes: 0, usagePercent: 0, lowSpace: false, updatedAt: 0 }
  });
  const syncStates = reactive({ quark: null, "115": null, guangya: null });
  const cardStates = reactive({});
  const invalidatedDrives = reactive({ quark: false, "115": false, guangya: false });
  const resolvedPosters = reactive({});
  let importedRawEntries = [];
  const importedIndexByDrive = /* @__PURE__ */ new Map();
  const importedRev = ref(0);
  const posterRequestedKeys = /* @__PURE__ */ new Set();
  const activePollers = /* @__PURE__ */ new Map();
  const activeSyncPollers = /* @__PURE__ */ new Map();
  const searchCursorByKey = /* @__PURE__ */ new Map();
  let disposed = false;
  let accountDialogOpen = false;
  let activeAccountDialog = null;
  const lastPreviewKeyword = ref("");
  function queuePosterEnrichment(items, keyword) {
    if (!Array.isArray(items) || items.length === 0) return;
    const currentReps = groupPreviewItems(items);
    if (currentReps.length > 0 && currentReps.every((card) => cardHasPoster(card))) {
      return;
    }
    const coveredTitles = /* @__PURE__ */ new Set();
    const driveBuckets = /* @__PURE__ */ new Map();
    for (const d of DRIVE_LIST) {
      driveBuckets.set(d.key, []);
    }
    const seenKeys = /* @__PURE__ */ new Set();
    for (const item of items) {
      const key = shareKeyOf(item);
      if (!key) continue;
      const titleKey = rawTitleKeyOf(item);
      if (item.poster || resolvedPosters[key]?.poster) {
        if (titleKey) coveredTitles.add(titleKey);
        continue;
      }
      if (posterRequestedKeys.has(key) || seenKeys.has(key)) continue;
      seenKeys.add(key);
      const driveKey = String(item?.driveType || "other").trim() || "other";
      if (!driveBuckets.has(driveKey)) {
        driveBuckets.set(driveKey, []);
      }
      driveBuckets.get(driveKey).push({ item, key, driveKey, titleKey });
    }
    const activeBuckets = [...driveBuckets.entries()].filter(([, list]) => list.length > 0).sort(
      ([dA], [dB]) => Number(Boolean(accountsState[dB]?.loggedIn)) - Number(Boolean(accountsState[dA]?.loggedIn))
    ).map(([, list]) => list);
    if (activeBuckets.length === 0) return;
    const picked = [];
    const pickedKeys = /* @__PURE__ */ new Set();
    const coveredDriveTitles = /* @__PURE__ */ new Set();
    const runRoundRobinPass = (predicate) => {
      while (picked.length < MAX_POSTER_ENRICH_BATCH) {
        let progressed = false;
        for (const bucket of activeBuckets) {
          if (picked.length >= MAX_POSTER_ENRICH_BATCH) break;
          const cand = bucket.find((entry) => !pickedKeys.has(entry.key) && predicate(entry));
          if (!cand) continue;
          picked.push(cand);
          pickedKeys.add(cand.key);
          if (cand.titleKey) {
            coveredTitles.add(cand.titleKey);
            coveredDriveTitles.add(`${cand.driveKey}|${cand.titleKey}`);
          }
          progressed = true;
        }
        if (!progressed) break;
      }
    };
    const repKeys = new Set(currentReps.map((c) => shareKeyOf(c)));
    runRoundRobinPass((entry) => repKeys.has(entry.key));
    runRoundRobinPass(
      (entry) => !coveredTitles.has(entry.titleKey) || !coveredDriveTitles.has(`${entry.driveKey}|${entry.titleKey}`)
    );
    runRoundRobinPass(() => true);
    if (picked.length === 0) return;
    const batch = picked.map(({ item, key }) => {
      posterRequestedKeys.add(key);
      return {
        shareKey: key,
        title: String(item.title || item.displayTitle || ""),
        year: Number(item.year || 0) || 0
      };
    });
    for (const entry of batch) {
      ctx.plugin.invoke("resolvePosters", { keyword: String(keyword || ""), items: [entry] }).then((res) => {
        if (disposed) return;
        const posters = res?.posters;
        if (!posters || typeof posters !== "object") return;
        for (const [key, meta] of Object.entries(posters)) {
          if (meta && (meta.poster || meta.displayTitle || meta.year || meta.tmdbId)) {
            resolvedPosters[key] = {
              poster: String(meta.poster || ""),
              displayTitle: String(meta.displayTitle || ""),
              year: Number(meta.year || 0) || 0,
              tmdbId: Number(meta.tmdbId || 0) || 0
            };
          }
        }
      }).catch(() => {
      });
    }
  }
  function clearDriveImportedState(provider) {
    const drive = String(provider || "").trim();
    if (!drive) return;
    stopSyncPoller(drive);
    if (Object.prototype.hasOwnProperty.call(syncStates, drive)) {
      syncStates[drive] = null;
    }
    if (Object.prototype.hasOwnProperty.call(invalidatedDrives, drive)) {
      invalidatedDrives[drive] = true;
    }
    const prefix = `${drive}:`;
    for (const k of Object.keys(cardStates)) {
      if (k.startsWith(prefix)) {
        stopPoller(k);
        delete cardStates[k];
      }
    }
    if (importedRawEntries.length > 0) {
      const remaining = importedRawEntries.filter((e) => String(e?.provider || "") !== drive);
      if (remaining.length !== importedRawEntries.length) {
        rebuildImportedIndex(remaining);
      }
    }
  }
  function syncAccounts(list) {
    if (!Array.isArray(list)) return;
    for (const acc of list) {
      const key = String(acc?.provider || "");
      if (key && Object.prototype.hasOwnProperty.call(accountsState, key)) {
        const prev = accountsState[key];
        const nextLoggedIn = Boolean(acc.loggedIn);
        const nextAccountId = String(acc.accountId || "");
        const loggedOut = Boolean(prev?.loggedIn && !nextLoggedIn);
        const switchedAccount = Boolean(
          prev?.loggedIn && nextLoggedIn && prev.accountId && nextAccountId && prev.accountId !== nextAccountId
        );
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
          updatedAt: Number(acc.updatedAt || 0)
        };
        if (loggedOut || switchedAccount) {
          clearDriveImportedState(key);
        }
      }
    }
  }
  function parseAccountMeta(detail) {
    const raw = String(detail || "").trim();
    if (!raw) return { vipBadge: "", extraText: "" };
    const parts = raw.split(/[·|｜/／]+/).map((s) => s.trim()).filter(Boolean);
    const vipIdx = parts.findIndex((p) => /(?:svip|vip|会员|超级会员|年费)/i.test(p));
    if (vipIdx >= 0) {
      const vipBadge = parts[vipIdx];
      const rest = parts.filter((_, idx) => idx !== vipIdx).join(" · ");
      return { vipBadge, extraText: rest };
    }
    return { vipBadge: "", extraText: raw };
  }
  function formatUpdatedTime(ts) {
    const n = Number(ts || 0);
    if (!n) return t("刚刚");
    const d = new Date(n);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (v) => String(v).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  function loggedInCount() {
    return DRIVE_LIST.filter((d) => accountsState[d.key]?.loggedIn).length;
  }
  function accountToolbarAction() {
    return {
      get label() {
        const count = loggedInCount();
        return count > 0 ? t("账号 {{count}}/{{total}}", { count, total: DRIVE_LIST.length }) : t("登录网盘");
      },
      get tone() {
        return loggedInCount() > 0 ? void 0 : "primary";
      },
      get dot() {
        return loggedInCount() > 0 ? "success" : void 0;
      },
      onClick: () => openAccountDialog()
    };
  }
  function stopPoller(key) {
    const timer = activePollers.get(key);
    if (timer) {
      clearTimeout(timer);
      activePollers.delete(key);
    }
  }
  function stopSyncPoller(provider) {
    const timer = activeSyncPollers.get(provider);
    if (timer) {
      clearTimeout(timer);
      activeSyncPollers.delete(provider);
    }
  }
  function syncJobProgressValue(job) {
    const raw = Number(job?.progress);
    if (Number.isFinite(raw) && raw > 0) {
      return Math.max(5, Math.min(99, Math.round(raw)));
    }
    return 5;
  }
  function applySyncJobSnapshot(provider, job) {
    if (!provider || !Object.prototype.hasOwnProperty.call(syncStates, provider)) return;
    if (!job || job.status !== "queued" && job.status !== "running") {
      syncStates[provider] = null;
      return;
    }
    const runId = String(job.id || "");
    const prev = syncStates[provider];
    const rawProgress = syncJobProgressValue(job);
    const progress = prev && prev.runId && prev.runId === runId ? Math.max(prev.progress, rawProgress) : rawProgress;
    syncStates[provider] = {
      runId,
      status: String(job.status || "running"),
      progress,
      message: String(job.message || ""),
      folderName: String(job.input?.folderName || "")
    };
  }
  function pollSyncJob(provider, runId) {
    if (!provider || !runId || disposed) return;
    stopSyncPoller(provider);
    let notifiedLibraryMidRun = false;
    const tick = async () => {
      if (disposed) return;
      try {
        const res = await ctx.plugin.invoke("getSyncJob", { runId, provider });
        if (disposed) return;
        const job = res?.job;
        if (!job) {
          stopSyncPoller(provider);
          syncStates[provider] = null;
          return;
        }
        if (job.status === "done") {
          stopSyncPoller(provider);
          syncStates[provider] = null;
          const syncedFiles = Number(job.result?.syncedFiles || 0);
          if (syncedFiles > 0 || job.result?.libraryEnsured) {
            ctx.media?.invalidateLibrary?.();
          }
          return;
        }
        if (job.status === "failed" || job.status === "cancelled") {
          stopSyncPoller(provider);
          syncStates[provider] = null;
          return;
        }
        if (!notifiedLibraryMidRun && job.checkpoint?.libraryEnsured) {
          notifiedLibraryMidRun = true;
          ctx.media?.invalidateLibrary?.();
        }
        applySyncJobSnapshot(provider, job);
        activeSyncPollers.set(provider, setTimeout(tick, 1500));
      } catch {
        if (!disposed) {
          activeSyncPollers.set(provider, setTimeout(tick, 2200));
        }
      }
    };
    activeSyncPollers.set(provider, setTimeout(tick, 1e3));
  }
  function syncActiveSyncJobs(jobs) {
    if (!Array.isArray(jobs)) return;
    const activeProviders = /* @__PURE__ */ new Set();
    for (const job of jobs) {
      if (!job || job.status !== "queued" && job.status !== "running") continue;
      const provider = String(job.input?.provider || "");
      if (!provider || !Object.prototype.hasOwnProperty.call(syncStates, provider)) continue;
      activeProviders.add(provider);
      applySyncJobSnapshot(provider, job);
      if (!activeSyncPollers.has(provider) && job.id) {
        pollSyncJob(provider, String(job.id));
      }
    }
    for (const d of DRIVE_LIST) {
      if (!activeProviders.has(d.key) && syncStates[d.key]) {
        stopSyncPoller(d.key);
        syncStates[d.key] = null;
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
        color: ""
      });
    }
    return h(
      "svg",
      {
        class: "cloud-folder-icon",
        width: size,
        height: size,
        viewBox: "0 0 32 32",
        fill: "none",
        "aria-hidden": "true"
      },
      [
        h("path", {
          "fill-rule": "evenodd",
          "clip-rule": "evenodd",
          d: "M5.05263 2H14.7492C16.0893 2 17.3744 2.53233 18.322 3.47989L18.7306 3.88855C19.6782 4.83611 20.9634 5.36844 22.3034 5.36844H26.9474C29.7379 5.36844 32 7.63059 32 10.4211V20.5264H0V7.05266C0 4.26215 2.26214 2 5.05263 2Z",
          fill: "#6BBBF5"
        }),
        h("path", {
          "fill-rule": "evenodd",
          "clip-rule": "evenodd",
          d: "M6.73683 7.89453H25.2631C27.1235 7.89453 28.6316 9.40263 28.6316 11.263V18.842H3.36841V11.263C3.36841 9.40263 4.8765 7.89453 6.73683 7.89453Z",
          fill: "#E2F3FF"
        }),
        h("path", {
          "fill-rule": "evenodd",
          "clip-rule": "evenodd",
          d: "M5.05263 10.4209H26.9474C29.7379 10.4209 32 12.6831 32 15.4736V25.5789C32 28.3694 29.7379 30.6315 26.9474 30.6315H5.05263C2.26214 30.6315 0 28.3694 0 25.5789V15.4736C0 12.6831 2.26214 10.4209 5.05263 10.4209Z",
          fill: "#8AD1FF"
        })
      ]
    );
  }
  function renderNavBackSvg() {
    return h(
      "svg",
      {
        width: 20,
        height: 20,
        viewBox: "0 0 24 24",
        fill: "none",
        "aria-hidden": "true"
      },
      [
        h("path", {
          d: "M14 17L9 12L14 7",
          stroke: "currentColor",
          "stroke-width": 1.6,
          "stroke-linecap": "round",
          "stroke-linejoin": "round"
        })
      ]
    );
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
        "aria-hidden": "true"
      },
      [
        h("path", {
          d: "M4.927 0.339999H6.123L1.586 12.3H0.377L4.927 0.339999Z",
          fill: "currentColor"
        })
      ]
    );
  }
  function renderMobileCheckboxSvg(checked) {
    if (UI.SvgIcon) {
      return h(UI.SvgIcon, {
        name: checked ? "app-选中" : "app-不透明未选中",
        width: 18,
        height: 18,
        color: ""
      });
    }
    return h(
      "svg",
      {
        width: 18,
        height: 18,
        viewBox: "0 0 16 16",
        fill: "none",
        "aria-hidden": "true"
      },
      checked ? [
        h("rect", { width: 16, height: 16, rx: 8, fill: "var(--primary, #2563eb)" }),
        h("path", {
          d: "M4.5 8L7 10.5L12 5.5",
          stroke: "#ffffff",
          "stroke-width": 1.6,
          "stroke-linecap": "round",
          "stroke-linejoin": "round"
        })
      ] : [
        h("rect", {
          x: 0.5,
          y: 0.5,
          width: 15,
          height: 15,
          rx: 7.5,
          stroke: "var(--divider, #cdcdcd)"
        })
      ]
    );
  }
  function syncActiveJobs(jobs) {
    if (!Array.isArray(jobs)) return;
    for (const job of jobs) {
      if (!job || job.status !== "queued" && job.status !== "running") continue;
      const provider = String(job.input?.provider || "");
      const shareId = String(job.input?.shareId || "");
      if (!provider || !shareId) continue;
      const key = `${provider}:${shareId}`;
      cardStates[key] = {
        status: "loading",
        text: summarizeStage(job, t),
        progress: jobProgressValue(job),
        runId: job.id
      };
      if (!activePollers.has(key)) {
        pollTransferJob(key, job.id, String(job.input?.title || ""));
      }
    }
  }
  function reconcileCardStates(items) {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      const key = shareKeyOf(item);
      const st = key ? cardStates[key] : null;
      if (!st || st.status !== "done") continue;
      const freshMediaId = Number(item?.mediaId || item?.transferred?.mediaId || 0);
      if (freshMediaId <= 0) {
        delete cardStates[key];
      } else if (st.mediaId !== freshMediaId) {
        cardStates[key] = { ...st, mediaId: freshMediaId };
      }
    }
  }
  async function openOrPlayImportedMedia(mediaId, fallbackTitle = "") {
    const id = Number(mediaId || 0);
    if (id <= 0) return false;
    if (typeof ctx.media?.getMedia === "function") {
      let media = null;
      try {
        media = await ctx.media.getMedia(id);
      } catch (err) {
        const status = Number(err?.status || err?.response?.status || err?.statusCode || 0);
        const msg = String(err?.message || err || "");
        if (status === 404 || /404|not\s*found|不存在|已删除/i.test(msg)) {
          return false;
        }
        if (typeof ctx.navigation?.openMediaDetail === "function") {
          await ctx.navigation.openMediaDetail(id);
          return true;
        }
        return false;
      }
      if (!media || !media.id) {
        return false;
      }
      if ((media.itemType === "Movie" || media.itemType === "Video") && typeof ctx.player?.playMedia === "function") {
        await ctx.player.playMedia(media);
        return true;
      }
      if (typeof ctx.navigation?.openMediaDetail === "function") {
        await ctx.navigation.openMediaDetail(id, media.itemType);
        return true;
      }
      return true;
    }
    if (typeof ctx.navigation?.openMediaDetail === "function") {
      await ctx.navigation.openMediaDetail(id);
      return true;
    }
    return true;
  }
  function shortToastTitle(rawTitle, maxChars = 8) {
    const chars = [...String(rawTitle || t("影片")).trim()];
    if (chars.length === 0) return t("影片");
    return chars.length > maxChars ? `${chars.slice(0, maxChars).join("")}…` : chars.join("");
  }
  function pickFallbackForTransferFailure(errMsg, currentDriveType, fallbacks) {
    if (!Array.isArray(fallbacks) || fallbacks.length === 0) return null;
    if (!isDeadLinkErrorMessage(errMsg)) return null;
    const sameDriveIdx = fallbacks.findIndex(
      (cand) => !currentDriveType || cand?.driveType === currentDriveType
    );
    if (sameDriveIdx < 0) return null;
    const nextItem = fallbacks[sameDriveIdx];
    const restFallbacks = fallbacks.filter((_, idx) => idx !== sameDriveIdx);
    return {
      nextItem,
      restFallbacks,
      toastMsg: t("片源不可用，自动切换{{drive}}备用源…", {
        drive: driveShortLabel(nextItem.driveType)
      })
    };
  }
  function pollTransferJob(key, runId, fallbackTitle, opts = {}) {
    stopPoller(key);
    const { autoPlay = false, fallbacks = [], groupKey = "", driveType = "" } = opts;
    const MAX_FRONTEND_INDEX_POLLS = 8;
    let indexWaitCount = 0;
    const setGroupState = (nextState) => {
      if (nextState) {
        cardStates[key] = nextState;
        if (groupKey && groupKey !== key) cardStates[groupKey] = nextState;
      } else {
        delete cardStates[key];
        if (groupKey && groupKey !== key) delete cardStates[groupKey];
      }
    };
    const tick = async () => {
      try {
        const res = await ctx.plugin.invoke("getTransferJob", { runId });
        const job = res?.job;
        if (!job) {
          setGroupState(null);
          activePollers.delete(key);
          return;
        }
        if (job.status === "done") {
          const mediaId = Number(job.result?.mediaId || 0);
          const doneTitle = job.result?.title || fallbackTitle || t("影片");
          if (mediaId > 0) {
            activePollers.delete(key);
            setGroupState({
              status: "done",
              text: t("播放"),
              progress: 100,
              mediaId
            });
            const doneProvider = String(job.result?.provider || job.input?.provider || "");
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
                poster: String(job.result?.poster || "")
              });
            }
            if (autoPlay && !disposed) {
              void openOrPlayImportedMedia(mediaId, doneTitle);
            }
            return;
          }
          if (!disposed && indexWaitCount < MAX_FRONTEND_INDEX_POLLS) {
            indexWaitCount += 1;
            setGroupState({
              status: "loading",
              text: t("正在索引…"),
              progress: 96,
              runId
            });
            activePollers.set(key, setTimeout(tick, 1200));
            return;
          }
          activePollers.delete(key);
          setGroupState(null);
          return;
        }
        if (job.status === "failed" || job.status === "cancelled") {
          setGroupState(null);
          activePollers.delete(key);
          const rawErrMsg = String(job.error || "");
          const curDrive = String(driveType || job.input?.provider || "");
          if (job.status === "failed") {
            const fb = pickFallbackForTransferFailure(rawErrMsg, curDrive, fallbacks);
            if (fb) {
              ctx.ui.toast.info(fb.toastMsg);
              void startItemImport(fb.nextItem, { fallbacks: fb.restFallbacks, groupKey: groupKey || key });
              return;
            }
          }
          ctx.ui.toast.error(localizeBackendMessage(rawErrMsg, t, "入库失败"));
          return;
        }
        setGroupState({
          status: "loading",
          text: summarizeStage(job, t),
          progress: jobProgressValue(job),
          runId
        });
        activePollers.set(key, setTimeout(tick, 1200));
      } catch {
        activePollers.set(key, setTimeout(tick, 2e3));
      }
    };
    activePollers.set(key, setTimeout(tick, 900));
  }
  async function startItemImport(item, opts = {}) {
    const key = shareKeyOf(item);
    const groupKey = opts.groupKey || key;
    const fallbacks = Array.isArray(opts.fallbacks) ? opts.fallbacks : Array.isArray(item?.fallbacks) ? item.fallbacks : [];
    const driveType = String(item?.driveType || "");
    const existingState = cardStates[key] || (groupKey !== key ? cardStates[groupKey] : null);
    const displayTitle = String(
      resolvedPosters[key]?.displayTitle || item?.displayTitle || item?.title || t("该资源")
    );
    if (item?.warning) {
      ctx.ui.toast.error(
        t("{{warning}}，请选择其他 MP4 / MKV 片源", { warning: localizeTag(item.warning, t) })
      );
      return;
    }
    if (existingState?.status === "loading") return;
    const driveInvalidated = Boolean(driveType && invalidatedDrives[driveType]);
    const doneMediaId = driveInvalidated ? 0 : Number(existingState?.mediaId || item?.mediaId || item?.transferred?.mediaId || 0);
    if (doneMediaId > 0 && (existingState?.status === "done" || item?.transferred)) {
      const opened = await openOrPlayImportedMedia(doneMediaId, displayTitle);
      if (opened) return;
      delete cardStates[key];
      if (groupKey !== key) delete cardStates[groupKey];
      removeImportedMediaById(doneMediaId);
      item.mediaId = 0;
      if (item.transferred && typeof item.transferred === "object") {
        item.transferred.mediaId = 0;
      }
    }
    if (driveType && !accountsState[driveType]?.loggedIn) {
      openAccountDialog({
        initialProvider: driveType,
        reason: t("请先登录{{drive}}网盘，登录后将自动播放《{{title}}》", {
          drive: driveShortLabel(driveType),
          title: displayTitle
        }),
        onLoggedIn: () => {
          void startItemImport(item, { fallbacks, groupKey });
        }
      });
      return;
    }
    const loadingState = { status: "loading", text: t("准备中…"), progress: 15 };
    cardStates[key] = loadingState;
    if (groupKey !== key) cardStates[groupKey] = loadingState;
    try {
      const started = await ctx.plugin.invoke("startTransfer", {
        link: item.link || item.url || "",
        password: item.password || "",
        title: displayTitle
      });
      const job = started?.job || started;
      const runId = String(job?.id || "");
      if (!runId) {
        delete cardStates[key];
        if (groupKey !== key) delete cardStates[groupKey];
        ctx.ui.toast.error(t("未能启动播放准备任务"));
        return;
      }
      const nextState = {
        status: "loading",
        text: summarizeStage(job, t),
        progress: jobProgressValue(job),
        runId
      };
      cardStates[key] = nextState;
      if (groupKey !== key) cardStates[groupKey] = nextState;
      pollTransferJob(key, runId, displayTitle, {
        autoPlay: true,
        fallbacks,
        groupKey,
        driveType
      });
    } catch (err) {
      delete cardStates[key];
      if (groupKey !== key) delete cardStates[groupKey];
      const rawMsg = String(err?.message || "");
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
          updatedAt: 0
        };
        openAccountDialog({
          initialProvider: driveType,
          reason: t("请先登录{{drive}}网盘，登录后将自动播放《{{title}}》", {
            drive: driveShortLabel(driveType),
            title: displayTitle
          }),
          onLoggedIn: () => {
            void startItemImport(item, { fallbacks, groupKey });
          }
        });
        return;
      }
      const fb = pickFallbackForTransferFailure(rawMsg, driveType, fallbacks);
      if (fb) {
        ctx.ui.toast.info(fb.toastMsg);
        void startItemImport(fb.nextItem, { fallbacks: fb.restFallbacks, groupKey });
        return;
      }
      ctx.ui.toast.error(localizeBackendMessage(rawMsg, t, "入库失败"));
    }
  }
  function openAccountDialog(options = {}) {
    if (accountDialogOpen) return;
    accountDialogOpen = true;
    const initialProvider = DRIVE_LIST.some((d) => d.key === options.initialProvider) ? options.initialProvider : "quark";
    let dialogHandle = null;
    const closeDialog = () => {
      dialogHandle?.close?.();
    };
    const DialogContent = defineComponent({
      name: "CloudAccountDialog",
      setup() {
        const activeTab = ref(initialProvider);
        const qrLoading = ref(false);
        const qrData = ref(null);
        const qrStatus = ref("");
        const showManual = ref(false);
        const manualCredential = ref("");
        const manualSubmitting = ref(false);
        const actionBusy = ref(false);
        const showFolderPicker = ref(false);
        const folderPath = ref([]);
        const folderEntries = ref([]);
        const selectedFolder = ref(null);
        const folderLoading = ref(false);
        const folderError = ref("");
        const syncSubmitting = ref(false);
        const folderListRef = ref(null);
        const accScrollRef = ref(null);
        let folderReqSeq = 0;
        let pollTimer = null;
        let dialogUnmounted = false;
        function clearQrPoll() {
          if (pollTimer) {
            clearTimeout(pollTimer);
            pollTimer = null;
          }
        }
        async function loadQr(provider) {
          clearQrPoll();
          if (dialogUnmounted) return;
          qrData.value = null;
          qrStatus.value = defaultQrPrompt(provider);
          if (accountsState[provider]?.loggedIn) return;
          qrLoading.value = true;
          try {
            const res = await ctx.plugin.invoke("startQRLogin", { provider });
            if (dialogUnmounted || activeTab.value !== provider) return;
            qrData.value = res;
            qrStatus.value = res.message ? localizeBackendMessage(res.message, t) : defaultQrPrompt(provider);
            scheduleQrPoll(res.sessionId, provider);
          } catch (err) {
            if (dialogUnmounted) return;
            qrStatus.value = localizeBackendMessage(err?.message, t, "获取二维码失败");
          } finally {
            qrLoading.value = false;
          }
        }
        function scheduleQrPoll(sessionId, provider, failCount = 0) {
          clearQrPoll();
          if (dialogUnmounted) return;
          pollTimer = setTimeout(async () => {
            if (dialogUnmounted || activeTab.value !== provider || !sessionId) return;
            try {
              const res = await ctx.plugin.invoke("pollQRLogin", { sessionId });
              if (dialogUnmounted || activeTab.value !== provider) return;
              if (res?.status === "confirmed") {
                if (res.accounts) syncAccounts(res.accounts);
                else accountsState[provider] = { loggedIn: true, nickname: res.account?.nickname || "" };
                qrData.value = null;
                qrStatus.value = "";
                ctx.media?.invalidateLibrary?.();
                ctx.ui.toast.success(t("{{drive}}网盘登录成功", { drive: driveShortLabel(provider) }));
                if (typeof options.onLoggedIn === "function" && provider === initialProvider) {
                  closeDialog();
                  options.onLoggedIn();
                }
                return;
              }
              if (res?.status === "expired" || res?.status === "cancelled" || res?.status === "error") {
                qrStatus.value = localizeBackendMessage(
                  res.message,
                  t,
                  "二维码已失效，请点击刷新"
                );
                return;
              }
              if (res?.status !== "pending" && res?.message) {
                qrStatus.value = localizeBackendMessage(res.message, t);
              }
              scheduleQrPoll(sessionId, provider, 0);
            } catch (err) {
              if (failCount + 1 >= 3) {
                qrStatus.value = localizeBackendMessage(
                  err?.message,
                  t,
                  "轮询扫码状态失败，请点击刷新重试"
                );
                return;
              }
              scheduleQrPoll(sessionId, provider, failCount + 1);
            }
          }, 2e3);
        }
        async function handleManualImport() {
          const provider = activeTab.value;
          const rawVal = manualCredential.value.trim();
          if (!rawVal || manualSubmitting.value) return;
          const cleanVal = sanitizeManualCredential(provider, rawVal);
          if (!cleanVal) {
            ctx.ui.toast.error(localizeBackendMessage(INVALID_CREDENTIAL_MESSAGE, t));
            return;
          }
          manualSubmitting.value = true;
          try {
            const task = ctx.plugin.invoke("importCookie", {
              provider,
              cookie: cleanVal,
              token: cleanVal
            }).then((res2) => {
              if (!res2 || res2.ok === false || res2.error) {
                throw new Error(formatCredentialImportError(res2?.error));
              }
              return res2;
            });
            const res = await runWithDelayToast(task, {
              loading: t("正在登录{{drive}}…", { drive: driveLabel(provider) }),
              success: t("{{drive}}登录成功", { drive: driveLabel(provider) }),
              error: (err) => localizeBackendMessage(formatCredentialImportError(err), t),
              delay: 300
            });
            if (res?.accounts) syncAccounts(res.accounts);
            else accountsState[provider] = { loggedIn: true, nickname: res?.nickname || "" };
            manualCredential.value = "";
            showManual.value = false;
            clearQrPoll();
            ctx.media?.invalidateLibrary?.();
            if (typeof options.onLoggedIn === "function" && provider === initialProvider) {
              closeDialog();
              options.onLoggedIn();
            }
          } catch {
          } finally {
            manualSubmitting.value = false;
          }
        }
        async function handleLogout(provider) {
          if (actionBusy.value) return;
          actionBusy.value = true;
          try {
            const res = await runWithDelayToast(
              ctx.plugin.invoke("logoutAccount", { provider }),
              {
                loading: t("正在退出{{drive}}网盘…", { drive: driveShortLabel(provider) }),
                success: t("已退出{{drive}}网盘", { drive: driveShortLabel(provider) }),
                error: (err) => localizeBackendMessage(err?.message, t, "退出失败"),
                delay: 300
              }
            );
            stopSyncPoller(provider);
            syncStates[provider] = null;
            showFolderPicker.value = false;
            syncAccounts(res?.accounts);
            if (res?.activeSyncJobs) syncActiveSyncJobs(res.activeSyncJobs);
            ctx.media?.invalidateLibrary?.();
            void loadQr(provider);
          } catch {
          } finally {
            actionBusy.value = false;
          }
        }
        async function handleRefreshAccounts() {
          if (actionBusy.value) return;
          actionBusy.value = true;
          try {
            const res = await runWithDelayToast(
              ctx.plugin.invoke("refreshAccounts", {}),
              {
                loading: t("正在刷新账号状态…"),
                success: t("账号与会员状态已刷新"),
                error: (err) => localizeBackendMessage(err?.message, t, "刷新失败"),
                delay: 300
              }
            );
            syncAccounts(res?.accounts);
          } catch {
          } finally {
            actionBusy.value = false;
          }
        }
        async function browseRemoteFolder(nextPath) {
          const provider = activeTab.value;
          if (!accountsState[provider]?.loggedIn || syncSubmitting.value) return;
          const normalizedPath = Array.isArray(nextPath) ? [...nextPath] : [];
          const reqId = ++folderReqSeq;
          folderPath.value = normalizedPath;
          selectedFolder.value = null;
          folderEntries.value = [];
          folderLoading.value = true;
          folderError.value = "";
          const parent = normalizedPath.length > 0 ? normalizedPath[normalizedPath.length - 1] : null;
          try {
            const res = await ctx.plugin.invoke("listRemoteFolders", {
              provider,
              parentId: parent ? parent.id : ""
            });
            if (dialogUnmounted || reqId !== folderReqSeq || activeTab.value !== provider) return;
            folderEntries.value = Array.isArray(res?.folders) ? res.folders : [];
          } catch (err) {
            if (dialogUnmounted || reqId !== folderReqSeq || activeTab.value !== provider) return;
            folderError.value = localizeBackendMessage(err?.message, t, "读取网盘目录失败");
          } finally {
            if (!dialogUnmounted && reqId === folderReqSeq) {
              folderLoading.value = false;
            }
          }
        }
        function toggleSelectFolder(folder) {
          if (syncSubmitting.value) return;
          if (selectedFolder.value?.id === folder.id) {
            selectedFolder.value = null;
          } else {
            selectedFolder.value = folder;
          }
        }
        function openFolderPicker() {
          const provider = activeTab.value;
          if (!accountsState[provider]?.loggedIn || syncStates[provider]) return;
          showFolderPicker.value = true;
          void browseRemoteFolder([]);
        }
        function closeFolderPicker() {
          folderReqSeq += 1;
          showFolderPicker.value = false;
          folderPath.value = [];
          selectedFolder.value = null;
          folderEntries.value = [];
          folderLoading.value = false;
          folderError.value = "";
        }
        async function handleStartFolderSync() {
          const provider = activeTab.value;
          const currentFolder = folderPath.value.length > 0 ? folderPath.value[folderPath.value.length - 1] : null;
          const targetFolder = selectedFolder.value || currentFolder;
          if (!targetFolder?.id || folderLoading.value || folderError.value || syncSubmitting.value) {
            return;
          }
          syncSubmitting.value = true;
          try {
            const res = await ctx.plugin.invoke("startFolderSync", {
              provider,
              folderId: targetFolder.id,
              folderName: targetFolder.name
            });
            const job = res?.job || res;
            if (!job?.id) {
              ctx.ui.toast.error(t("同步影片失败"));
              return;
            }
            applySyncJobSnapshot(provider, job);
            pollSyncJob(provider, String(job.id));
            closeFolderPicker();
          } catch (err) {
            ctx.ui.toast.error(localizeBackendMessage(err?.message, t, "同步影片失败"));
          } finally {
            syncSubmitting.value = false;
          }
        }
        watch(activeTab, (provider) => {
          showManual.value = false;
          manualCredential.value = "";
          closeFolderPicker();
          void loadQr(provider);
        });
        onMounted(async () => {
          try {
            const res = await ctx.plugin.invoke("getAccounts", {});
            syncAccounts(res?.accounts);
            syncActiveSyncJobs(res?.activeSyncJobs);
          } catch {
          }
          void loadQr(activeTab.value);
        });
        onBeforeUnmount(() => {
          dialogUnmounted = true;
          folderReqSeq += 1;
          clearQrPoll();
          accountDialogOpen = false;
          activeAccountDialog = null;
        });
        return () => {
          const provider = activeTab.value;
          const drive = DRIVE_LIST.find((d) => d.key === provider) || DRIVE_LIST[0];
          const currentDriveLabel = t(drive.label);
          const currentDriveShort = t(drive.short);
          const acc = accountsState[provider] || { loggedIn: false, nickname: "", detail: "", updatedAt: 0 };
          const localizedDetail = localizeAccountDetail(acc.detail, t);
          const { vipBadge, extraText } = parseAccountMeta(localizedDetail);
          const displayNickname = acc.nickname ? localizeBackendMessage(acc.nickname, t) : t("{{drive}}账号", { drive: currentDriveLabel });
          const tabItems = DRIVE_LIST.map((d) => ({
            key: d.key,
            label: t(d.label)
          }));
          const activeSync = syncStates[provider];
          const isMobilePicker = Boolean(ctx.ui?.isMobile?.value);
          const useHostScrollBar = Boolean(!isMobilePicker && UI.ScrollBar);
          const currentFolder = folderPath.value.length > 0 ? folderPath.value[folderPath.value.length - 1] : null;
          const targetFolder = selectedFolder.value || currentFolder;
          const pcBreadcrumbNode = h("div", { class: "cloud-fp-toolbar" }, [
            h(
              "button",
              {
                type: "button",
                class: "cloud-fp-nav-btn",
                title: t("返回账号"),
                "aria-label": t("返回账号"),
                disabled: syncSubmitting.value,
                onClick: closeFolderPicker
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
                      folderPath.value.length === 0 ? "is-current" : ""
                    ],
                    disabled: syncSubmitting.value || folderPath.value.length === 0,
                    onClick: () => browseRemoteFolder([])
                  },
                  currentDriveLabel
                ),
                folderPath.value.length > 1 ? h("span", { class: "cloud-fp-crumb-sep", "aria-hidden": "true" }, "/") : null,
                folderPath.value.length > 1 ? h(
                  "button",
                  {
                    type: "button",
                    class: "cloud-fp-crumb-btn",
                    title: folderPath.value[folderPath.value.length - 2].name,
                    disabled: syncSubmitting.value,
                    onClick: () => browseRemoteFolder(folderPath.value.slice(0, -1))
                  },
                  "..."
                ) : null,
                currentFolder ? h("span", { class: "cloud-fp-crumb-sep", "aria-hidden": "true" }, "/") : null,
                currentFolder ? h(
                  "span",
                  { class: "cloud-fp-crumb-current", title: currentFolder.name },
                  currentFolder.name
                ) : null
              ])
            ])
          ]);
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
                    folderPath.value.length === 0 ? "is-current" : ""
                  ],
                  disabled: syncSubmitting.value || folderPath.value.length === 0,
                  onClick: () => browseRemoteFolder([])
                },
                currentDriveLabel
              ),
              ...folderPath.value.flatMap((seg, idx) => {
                const isLast = idx === folderPath.value.length - 1;
                return [
                  renderMobileBreadcrumbSlashSvg(),
                  isLast ? h(
                    "span",
                    { class: "cloud-fp-mobile-crumb is-current", title: seg.name },
                    seg.name
                  ) : h(
                    "button",
                    {
                      type: "button",
                      class: "cloud-fp-mobile-crumb",
                      title: seg.name,
                      disabled: syncSubmitting.value,
                      onClick: () => browseRemoteFolder(folderPath.value.slice(0, idx + 1))
                    },
                    seg.name
                  )
                ];
              })
            ]
          );
          const folderListBody = folderLoading.value ? h(
            "div",
            {
              class: "cloud-folder-state",
              role: "status",
              "aria-label": t("正在读取文件夹…")
            },
            [h(UI.Loading, { width: 26, height: 26 })]
          ) : folderError.value ? h("div", { class: "cloud-folder-state is-error" }, [
            h("span", folderError.value),
            h(
              UI.Button,
              {
                size: "small",
                variant: "default",
                onClick: () => browseRemoteFolder(folderPath.value)
              },
              () => t("重试")
            )
          ]) : folderEntries.value.length === 0 ? h(
            "div",
            { class: "cloud-folder-state" },
            currentFolder ? t("此目录没有子文件夹，可直接同步当前目录") : t("此目录没有子文件夹")
          ) : folderEntries.value.map((folder) => {
            const isSelected = selectedFolder.value?.id === folder.id;
            if (isMobilePicker) {
              return h(
                "div",
                {
                  key: folder.id,
                  role: "option",
                  "aria-selected": String(isSelected),
                  class: ["cloud-fp-row", "is-mobile", isSelected ? "is-selected" : ""],
                  onClick: () => browseRemoteFolder([...folderPath.value, folder])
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
                        e.stopPropagation();
                        toggleSelectFolder(folder);
                      }
                    },
                    [renderMobileCheckboxSvg(isSelected)]
                  )
                ]
              );
            }
            return h(
              "div",
              {
                key: folder.id,
                role: "option",
                "aria-selected": String(isSelected),
                class: ["cloud-fp-row", isSelected ? "is-selected" : ""],
                onClick: (e) => {
                  e.stopPropagation();
                  toggleSelectFolder(folder);
                },
                onDblclick: (e) => {
                  e.stopPropagation();
                  void browseRemoteFolder([...folderPath.value, folder]);
                }
              },
              [
                renderFolderSvg(20),
                h(
                  "span",
                  { class: "cloud-fp-row-name", title: folder.name },
                  folder.name
                )
              ]
            );
          });
          const bodyNode = acc.loggedIn ? showFolderPicker.value ? h(
            "div",
            {
              class: [
                "cloud-acc-panel",
                "cloud-folder-panel",
                isMobilePicker ? "is-mobile" : "is-pc"
              ]
            },
            [
              isMobilePicker ? mobileBreadcrumbNode : pcBreadcrumbNode,
              h("div", { class: "cloud-fp-body" }, [
                h("div", { class: "cloud-fp-list-wrap" }, [
                  useHostScrollBar ? h(UI.ScrollBar, {
                    containerEl: folderListRef.value,
                    rightOffset: 2,
                    thin: true
                  }) : null,
                  h(
                    "div",
                    {
                      ref: folderListRef,
                      class: [
                        "cloud-folder-list",
                        isMobilePicker ? "is-mobile" : "is-pc",
                        useHostScrollBar ? "has-custom-scrollbar" : ""
                      ],
                      role: "listbox",
                      onClick: () => {
                        if (!isMobilePicker && !syncSubmitting.value) {
                          selectedFolder.value = null;
                        }
                      }
                    },
                    [folderListBody]
                  )
                ])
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
                      onClick: closeFolderPicker
                    },
                    () => t("取消")
                  ),
                  h(
                    UI.Button,
                    {
                      size: isMobilePicker ? "medium" : "small",
                      variant: "primary",
                      disabled: !targetFolder || folderLoading.value || Boolean(folderError.value) || syncSubmitting.value,
                      onClick: handleStartFolderSync
                    },
                    () => t("同步当前目录")
                  )
                ]
              )
            ]
          ) : h("div", { class: "cloud-acc-panel cloud-acc-connected" }, [
            h("div", { class: "cloud-acc-scroll-wrap" }, [
              useHostScrollBar ? h(UI.ScrollBar, {
                containerEl: accScrollRef.value,
                rightOffset: 2,
                thin: true
              }) : null,
              h(
                "div",
                {
                  ref: accScrollRef,
                  class: [
                    "cloud-acc-scroll",
                    useHostScrollBar ? "has-custom-scrollbar" : ""
                  ]
                },
                [
                  h("div", { class: "cloud-acc-card" }, [
                    h("div", { class: `cloud-acc-avatar cloud-acc-avatar-${provider}` }, currentDriveShort.slice(0, 2)),
                    h("div", { class: "cloud-acc-identity" }, [
                      h("div", { class: "cloud-acc-title-row" }, [
                        h("span", { class: "cloud-acc-name" }, displayNickname),
                        vipBadge ? h("span", { class: "cloud-acc-vip" }, vipBadge) : null
                      ]),
                      h(
                        "div",
                        { class: "cloud-acc-sub" },
                        extraText || t("{{drive}} · 授权有效", { drive: currentDriveLabel })
                      )
                    ]),
                    h("span", { class: "cloud-acc-online" }, t("已登录"))
                  ]),
                  h("div", { class: "cloud-acc-meta-list" }, [
                    h("div", { class: "cloud-acc-meta-row" }, [
                      h("span", { class: "cloud-acc-meta-label" }, t("所属渠道")),
                      h("span", { class: "cloud-acc-meta-val" }, currentDriveLabel)
                    ]),
                    h("div", { class: "cloud-acc-meta-row" }, [
                      h("span", { class: "cloud-acc-meta-label" }, t("会员 / 详情")),
                      h("span", { class: "cloud-acc-meta-val" }, localizedDetail || t("普通账号"))
                    ]),
                    h("div", { class: "cloud-acc-meta-row" }, [
                      h("span", { class: "cloud-acc-meta-label" }, t("最近同步")),
                      h("span", { class: "cloud-acc-meta-val" }, formatUpdatedTime(acc.updatedAt))
                    ]),
                    acc.totalBytes > 0 ? h("div", { class: "cloud-acc-quota-row" }, [
                      h("div", { class: "cloud-acc-meta-row" }, [
                        h("span", { class: "cloud-acc-meta-label" }, acc.lowSpace ? t("空间告警") : t("空间容量")),
                        h(
                          "span",
                          { class: acc.lowSpace ? "cloud-acc-meta-val cloud-acc-low-space" : "cloud-acc-meta-val" },
                          t("{{used}} / {{total}}（剩余 {{free}}）", {
                            used: formatBytes(acc.usedBytes),
                            total: formatBytes(acc.totalBytes),
                            free: formatBytes(acc.freeBytes)
                          })
                        )
                      ]),
                      h(UI.Progress, {
                        percent: acc.usagePercent,
                        status: acc.lowSpace ? "danger" : "normal",
                        showText: false
                      })
                    ]) : null
                  ]),
                  activeSync ? h("div", { class: "cloud-sync-strip", role: "status" }, [
                    h(
                      "span",
                      {
                        class: "cloud-sync-strip-text",
                        title: localizeBackendMessage(activeSync.message, t) || void 0
                      },
                      activeSync.folderName ? t("正在同步「{{folder}}」", { folder: activeSync.folderName }) : t("正在同步网盘影片…")
                    ),
                    h("div", { class: "cloud-sync-strip-track", "aria-hidden": "true" }, [
                      h("div", {
                        class: "cloud-sync-strip-bar",
                        style: { width: `${activeSync.progress}%` }
                      })
                    ]),
                    h("span", { class: "cloud-sync-strip-pct" }, `${activeSync.progress}%`)
                  ]) : null
                ]
              )
            ]),
            h("div", { class: "cloud-acc-footer" }, [
              h("div", { class: "cloud-acc-footer-left" }, [
                h(
                  UI.Button,
                  {
                    size: "small",
                    variant: "default",
                    disabled: actionBusy.value,
                    onClick: handleRefreshAccounts
                  },
                  () => t("刷新状态")
                ),
                h(
                  UI.Button,
                  {
                    size: "small",
                    variant: "danger",
                    disabled: actionBusy.value,
                    onClick: () => handleLogout(provider)
                  },
                  () => t("退出登录")
                )
              ]),
              h(
                UI.Button,
                {
                  size: "small",
                  variant: "primary",
                  disabled: Boolean(activeSync) || actionBusy.value,
                  onClick: openFolderPicker
                },
                () => activeSync ? t("同步影片中…") : t("同步影片")
              )
            ])
          ]) : showManual.value ? h("div", { class: "cloud-acc-panel cloud-manual-panel" }, [
            h("div", { class: "cloud-manual-head" }, [
              h(
                "div",
                { class: "cloud-manual-title" },
                t("手动导入 {{drive}} {{credential}}", {
                  drive: currentDriveLabel,
                  credential: drive.credentialLabel
                })
              ),
              h(
                "div",
                { class: "cloud-manual-desc" },
                t("若扫码受限，可从网页端复制有效凭证粘贴到下方，提交后自动校验并保存。")
              )
            ]),
            h("div", { class: "cloud-manual-input" }, [
              h(UI.Textarea, {
                modelValue: manualCredential.value,
                rows: 5,
                placeholder: t("粘贴 {{drive}} {{credential}}...", {
                  drive: currentDriveLabel,
                  credential: drive.credentialLabel
                }),
                "onUpdate:modelValue": (v) => {
                  manualCredential.value = String(v);
                }
              })
            ]),
            h("div", { class: "cloud-acc-footer" }, [
              h(
                UI.Button,
                {
                  size: "small",
                  variant: "default",
                  onClick: () => {
                    showManual.value = false;
                    if (!qrData.value) void loadQr(provider);
                  }
                },
                () => t("返回扫码")
              ),
              h(
                UI.Button,
                {
                  size: "small",
                  variant: "primary",
                  disabled: !manualCredential.value.trim() || manualSubmitting.value,
                  onClick: handleManualImport
                },
                () => t("验证并登录")
              )
            ])
          ]) : h("div", { class: "cloud-acc-panel cloud-qr-panel" }, [
            h("div", { class: "cloud-qr-center" }, [
              h("div", { class: "cloud-qr-box" }, [
                qrLoading.value ? h(UI.Loading, { width: 26, height: 26 }) : qrData.value?.qrImageDataUri ? h("img", {
                  src: qrData.value.qrImageDataUri,
                  alt: t("{{drive}}登录二维码", { drive: currentDriveLabel }),
                  class: "cloud-qr-img"
                }) : h("span", { class: "cloud-qr-empty" }, t("二维码加载失败"))
              ]),
              h("div", { class: "cloud-qr-status" }, qrStatus.value || defaultQrPrompt(provider))
            ]),
            h("div", { class: "cloud-acc-footer" }, [
              h(
                UI.Button,
                {
                  size: "small",
                  variant: "default",
                  disabled: qrLoading.value,
                  onClick: () => loadQr(provider)
                },
                () => t("刷新二维码")
              ),
              h(
                UI.Button,
                {
                  size: "small",
                  variant: "text",
                  onClick: () => {
                    showManual.value = true;
                  }
                },
                () => t("改用 {{credential}} 登录", { credential: drive.credentialLabel })
              )
            ])
          ]);
          return h("div", { class: "cloud-account-dialog" }, [
            options.reason && !showFolderPicker.value ? h("div", { class: "cloud-account-tip" }, options.reason) : null,
            !showFolderPicker.value ? h(UI.Tabs, {
              modelValue: activeTab.value,
              items: tabItems,
              "onUpdate:modelValue": (v) => {
                activeTab.value = String(v);
              }
            }) : null,
            bodyNode
          ]);
        };
      }
    });
    dialogHandle = ctx.ui.openDialog({
      title: options.initialProvider ? t("{{drive}}登录", { drive: driveLabel(initialProvider) }) : t("网盘账号"),
      component: DialogContent
    });
    activeAccountDialog = dialogHandle;
  }
  function hasReadyMediaId(item, state) {
    const drive = String(item?.driveType || "");
    if (drive && invalidatedDrives[drive] && state?.status !== "done") {
      return false;
    }
    const id = Number(state?.mediaId || item?.mediaId || item?.transferred?.mediaId || 0);
    return id > 0 && (state?.status === "done" || Boolean(item?.transferred));
  }
  function rankSourceCandidate(item) {
    const key = shareKeyOf(item);
    const state = cardStates[key];
    const done = hasReadyMediaId(item, state);
    const indexing = !done && Boolean(item?.transferred);
    const loggedIn = Boolean(accountsState[item?.driveType]?.loggedIn);
    const q = Number(item?.qualityScore || 0);
    return (done ? 1e4 : indexing ? 5e3 : 0) + (loggedIn ? 1e3 : 0) + q;
  }
  function pushToBucketMap(map, key, val) {
    if (!key) return;
    let arr = map.get(key);
    if (!arr) {
      arr = [];
      map.set(key, arr);
    }
    if (!arr.includes(val)) arr.push(val);
  }
  function indexImportedEntry(entry) {
    const provider = String(entry?.provider || "").trim();
    const mediaId = Number(entry?.mediaId || 0);
    if (!provider || mediaId <= 0) return false;
    let bucket = importedIndexByDrive.get(provider);
    if (!bucket) {
      bucket = { byMediaId: /* @__PURE__ */ new Set(), byTmdbId: /* @__PURE__ */ new Map(), byExactKey: /* @__PURE__ */ new Map(), byTvKey: /* @__PURE__ */ new Map() };
      importedIndexByDrive.set(provider, bucket);
    }
    if (bucket.byMediaId.has(mediaId)) return false;
    bucket.byMediaId.add(mediaId);
    const tmdbId = Number(entry.tmdbId || 0);
    if (tmdbId > 0) pushToBucketMap(bucket.byTmdbId, tmdbId, entry);
    const isTv = entry.mediaType === "tv" || entry.mediaItemType === "Series";
    for (const rawTitle of entry.titles || []) {
      const exactKey = normalizeTitleText(rawTitle);
      if (exactKey) pushToBucketMap(bucket.byExactKey, exactKey, entry);
      if (isTv) {
        const tvKey = normalizeTitleText(stripSeasonLabelForMatch(rawTitle));
        if (tvKey) pushToBucketMap(bucket.byTvKey, tvKey, entry);
      }
    }
    return true;
  }
  function rebuildImportedIndex(entries) {
    importedRawEntries = [];
    importedIndexByDrive.clear();
    if (Array.isArray(entries)) {
      for (const entry of entries) {
        if (indexImportedEntry(entry)) {
          importedRawEntries.push(entry);
        }
      }
    }
    importedRev.value += 1;
  }
  function syncImportedMedia(list) {
    rebuildImportedIndex(list);
  }
  function appendImportedMediaEntry(entry) {
    if (indexImportedEntry(entry)) {
      importedRawEntries.push(entry);
      importedRev.value += 1;
    }
  }
  function removeImportedMediaById(mediaId) {
    const target = Number(mediaId || 0);
    if (target <= 0 || importedRawEntries.length === 0) return;
    const filtered = importedRawEntries.filter((e) => Number(e?.mediaId || 0) !== target);
    if (filtered.length !== importedRawEntries.length) {
      rebuildImportedIndex(filtered);
    }
  }
  function findImportedDriveMatch(driveKey, bucketItems, displayTitle, cardYear, cardTmdbId) {
    void importedRev.value;
    if (!driveKey || importedIndexByDrive.size === 0) return null;
    const bucket = importedIndexByDrive.get(driveKey);
    if (!bucket) return null;
    const wantsCollection = /(?:合集|部曲)/.test(String(lastPreviewKeyword.value || ""));
    const kwSeason = extractExplicitSeasonNumber(lastPreviewKeyword.value);
    const cardSeason = kwSeason || extractExplicitSeasonNumber(displayTitle) || extractExplicitSeasonNumber(bucketItems?.[0]?.title || "");
    const isSeasonCompatible = (imp) => {
      const isTv = imp.mediaType === "tv" || imp.mediaItemType === "Series";
      if (isTv && cardSeason > 0 && Array.isArray(imp.seasons) && imp.seasons.length > 0) {
        return imp.seasons.includes(cardSeason);
      }
      return true;
    };
    const wantTmdbId = Number(cardTmdbId || 0);
    if (wantTmdbId > 0) {
      const tmdbCandidates = bucket.byTmdbId.get(wantTmdbId);
      if (tmdbCandidates) {
        const byTmdb = tmdbCandidates.find(isSeasonCompatible);
        if (byTmdb) return byTmdb;
      }
    }
    if (wantsCollection) return null;
    const wantYear = Number(cardYear || 0);
    const isCandidateCompatible = (imp) => {
      if (!isSeasonCompatible(imp)) return false;
      if (wantTmdbId > 0 && Number(imp.tmdbId || 0) > 0 && Number(imp.tmdbId) !== wantTmdbId) {
        return false;
      }
      const isTv = imp.mediaType === "tv" || imp.mediaItemType === "Series";
      if (!isTv && wantYear > 0 && Number(imp.year || 0) > 0 && Math.abs(wantYear - Number(imp.year)) > 1) {
        return false;
      }
      return true;
    };
    for (const candTitle of [displayTitle, bucketItems?.[0]?.displayTitle, bucketItems?.[0]?.title]) {
      const t2 = String(candTitle || "").trim();
      if (!t2) continue;
      const exactKey = normalizeTitleText(t2);
      if (exactKey) {
        const hits = bucket.byExactKey.get(exactKey);
        if (hits) {
          const matched = hits.find(isCandidateCompatible);
          if (matched) return matched;
        }
      }
      const tvKey = normalizeTitleText(stripSeasonLabelForMatch(t2));
      if (tvKey) {
        const tvHits = bucket.byTvKey.get(tvKey);
        if (tvHits) {
          const matched = tvHits.find(isCandidateCompatible);
          if (matched) return matched;
        }
      }
    }
    return null;
  }
  function cardHasPoster(card) {
    return Boolean(card?.poster || resolvedPosters[shareKeyOf(card)]?.poster);
  }
  function rankPreviewCard(card) {
    return rankSourceCandidate(card) + (cardHasPoster(card) ? 100 : 0);
  }
  function titleKeywordMatchScore(tKey, activeKw) {
    if (!activeKw || !tKey) return 0;
    if (tKey === activeKw) return 600;
    if (tKey.startsWith(activeKw)) return 320;
    if (tKey.includes(activeKw) || tKey.length >= 2 && activeKw.includes(tKey)) return 220;
    return 0;
  }
  function scoreDriveRepresentative(card, idxInDrive, activeKw, consensusTitleKey, hasKeywordMatchedGroup = false) {
    const tKey = String(card?.__titleKey || "");
    const kwScore = titleKeywordMatchScore(tKey, activeKw);
    let score = Number(card?.qualityScore || 0) + kwScore;
    if (hasKeywordMatchedGroup && kwScore === 0) {
      score -= 2e4;
    }
    if (consensusTitleKey && tKey === consensusTitleKey) {
      score += 150;
    }
    if (cardHasPoster(card)) {
      score += 100;
    }
    score += Math.min(30, Math.max(0, (Number(card?.sourceCount || 1) - 1) * 5));
    score -= idxInDrive * 10;
    return score;
  }
  function pickOneRepresentativePerDrive(cards, activeKw, consensusTitleKey, hasKeywordMatchedGroup = false) {
    if (cards.length <= 1) return cards;
    let pool = cards;
    if (hasKeywordMatchedGroup && /[\u4e00-\u9fff]/.test(activeKw)) {
      const relevant = cards.filter((card) => {
        const tKey = String(card?.__titleKey || "");
        if (titleKeywordMatchScore(tKey, activeKw) > 0) return true;
        return !/[\u4e00-\u9fff]/.test(tKey);
      });
      if (relevant.length > 0) {
        pool = relevant;
      }
    }
    if (pool.length <= 1) return pool;
    const driveBuckets = /* @__PURE__ */ new Map();
    const firstDriveIdx = /* @__PURE__ */ new Map();
    pool.forEach((card, idx) => {
      const driveKey = String(card?.driveType || "other").trim() || "other";
      if (!driveBuckets.has(driveKey)) {
        driveBuckets.set(driveKey, []);
        firstDriveIdx.set(driveKey, idx);
      }
      driveBuckets.get(driveKey).push(card);
    });
    const representatives = [];
    for (const [driveKey, list] of driveBuckets.entries()) {
      let bestCard = list[0];
      let bestScore = -Infinity;
      list.forEach((cand, idxInDrive) => {
        const s = scoreDriveRepresentative(
          cand,
          idxInDrive,
          activeKw,
          consensusTitleKey,
          hasKeywordMatchedGroup
        );
        if (s > bestScore) {
          bestScore = s;
          bestCard = cand;
        }
      });
      representatives.push({
        driveKey,
        firstIdx: firstDriveIdx.get(driveKey) ?? 0,
        card: {
          ...bestCard,
          key: `drive:${driveKey}`
        }
      });
    }
    representatives.sort(
      (a, b) => rankPreviewCard(b.card) - rankPreviewCard(a.card) || a.firstIdx - b.firstIdx
    );
    return representatives.map((entry) => entry.card);
  }
  function groupPreviewItems(rawItems) {
    if (!Array.isArray(rawItems) || rawItems.length === 0) return [];
    const rawToCanonicalKey = /* @__PURE__ */ new Map();
    const cleanTitlesForBridge = [];
    const seenBridgeTitles = /* @__PURE__ */ new Set();
    const itemMetaList = rawItems.map((item) => {
      const sKey = shareKeyOf(item);
      const resolved = resolvedPosters[sKey];
      const rawDisplay = String(item?.displayTitle || item?.cleanTitle || item?.title || "").trim();
      const rawKey = rawTitleKeyOf(item);
      const resolvedTitle = String(resolved?.displayTitle || "").trim();
      const resolvedKey = resolvedTitle ? normalizeTitleText(resolvedTitle) : "";
      if (resolvedKey && rawKey && resolvedKey !== rawKey && !rawToCanonicalKey.has(rawKey)) {
        rawToCanonicalKey.set(rawKey, resolvedKey);
      }
      for (const candTitle of [resolvedTitle, rawDisplay]) {
        if (!candTitle || isObfuscatedCjkTitle(candTitle)) continue;
        const ck = normalizeTitleText(candTitle);
        if (ck && !seenBridgeTitles.has(ck)) {
          seenBridgeTitles.add(ck);
          cleanTitlesForBridge.push({ title: candTitle, key: ck });
        }
      }
      return { item, rawDisplay, rawKey, resolvedKey };
    });
    for (const meta of itemMetaList) {
      if (meta.resolvedKey || !meta.rawDisplay || !isObfuscatedCjkTitle(meta.rawDisplay)) continue;
      const peer = cleanTitlesForBridge.find((c) => isObfuscatedVariantOf(meta.rawDisplay, c.title));
      if (peer && peer.key && peer.key !== meta.rawKey) {
        rawToCanonicalKey.set(meta.rawKey, peer.key);
      }
    }
    const titleGroups = /* @__PURE__ */ new Map();
    for (const { item, rawKey, resolvedKey } of itemMetaList) {
      const tKey = resolvedKey || rawToCanonicalKey.get(rawKey) || rawKey;
      let group = titleGroups.get(tKey);
      if (!group) {
        group = { tKey, orderIdx: titleGroups.size, allItems: [], byDrive: /* @__PURE__ */ new Map() };
        titleGroups.set(tKey, group);
      }
      group.allItems.push(item);
      const driveKey = String(item?.driveType || "other").trim() || "other";
      let driveBucket = group.byDrive.get(driveKey);
      if (!driveBucket) {
        driveBucket = [];
        group.byDrive.set(driveKey, driveBucket);
      }
      driveBucket.push(item);
    }
    const normKw = normalizeTitleText(lastPreviewKeyword.value);
    const activeKw = normKw && [...titleGroups.keys()].some((k) => titleKeywordMatchScore(k, normKw) > 0) ? normKw : "";
    const hasKeywordMatchedGroup = Boolean(activeKw);
    let consensusTitleKey = "";
    let bestConsensusScore = -Infinity;
    for (const group of titleGroups.values()) {
      const kwScore = titleKeywordMatchScore(group.tKey, activeKw);
      if (hasKeywordMatchedGroup && kwScore === 0) continue;
      const cScore = kwScore + group.byDrive.size * 40 - group.orderIdx * 10;
      if (cScore > bestConsensusScore) {
        bestConsensusScore = cScore;
        consensusTitleKey = group.tKey;
      }
    }
    const aggregated = [];
    for (const group of titleGroups.values()) {
      const allSorted = [...group.allItems].sort(
        (a, b) => rankSourceCandidate(b) - rankSourceCandidate(a)
      );
      let sharedPoster = "";
      let sharedYear = 0;
      let sharedDisplayTitle = "";
      let sharedTmdbId = 0;
      for (const cand of allSorted) {
        const cKey = shareKeyOf(cand);
        const cResolved = resolvedPosters[cKey];
        const p = cand.poster || cResolved?.poster || "";
        const y = cand.year || cResolved?.year || 0;
        const tid = Number(cand.tmdbId || cResolved?.tmdbId || 0) || 0;
        if (!sharedPoster && p) {
          sharedPoster = p;
          sharedDisplayTitle = String(cResolved?.displayTitle || cand.displayTitle || "");
        }
        if (!sharedDisplayTitle && cResolved?.displayTitle) {
          sharedDisplayTitle = String(cResolved.displayTitle);
        }
        if (!sharedYear && y) {
          sharedYear = y;
        }
        if (!sharedTmdbId && tid) {
          sharedTmdbId = tid;
        }
        if (sharedPoster && sharedYear && sharedDisplayTitle && sharedTmdbId) break;
      }
      for (const [driveKey, driveBucket] of group.byDrive.entries()) {
        const sorted = [...driveBucket].sort(
          (a, b) => rankSourceCandidate(b) - rankSourceCandidate(a)
        );
        const primary = sorted[0];
        const primaryKey = shareKeyOf(primary);
        const primaryResolved = resolvedPosters[primaryKey];
        const fallbacks = sorted.slice(1, 6);
        let cardPoster = primary.poster || primaryResolved?.poster || "";
        let cardPosterTitle = cardPoster ? String(primaryResolved?.displayTitle || primary.displayTitle || "") : "";
        let cardYear = primary.year || primaryResolved?.year || 0;
        let cardTmdbId = Number(primary.tmdbId || primaryResolved?.tmdbId || 0) || 0;
        if (!cardPoster) {
          for (const cand of sorted) {
            const cResolved = resolvedPosters[shareKeyOf(cand)];
            const p = cand.poster || cResolved?.poster || "";
            if (p) {
              cardPoster = p;
              cardPosterTitle = String(cResolved?.displayTitle || cand.displayTitle || "");
              break;
            }
          }
        }
        if (!cardYear) {
          for (const cand of sorted) {
            const y = cand.year || resolvedPosters[shareKeyOf(cand)]?.year || 0;
            if (y) {
              cardYear = y;
              break;
            }
          }
        }
        if (!cardTmdbId) {
          for (const cand of sorted) {
            const tid = Number(cand.tmdbId || resolvedPosters[shareKeyOf(cand)]?.tmdbId || 0) || 0;
            if (tid) {
              cardTmdbId = tid;
              break;
            }
          }
        }
        const finalPoster = cardPoster || sharedPoster || primary.poster;
        const finalYear = cardYear || sharedYear || primary.year;
        const finalTmdbId = cardTmdbId || sharedTmdbId;
        const finalDisplayTitle = primaryResolved?.displayTitle || cardPosterTitle || sharedDisplayTitle || primary.displayTitle || primary.title;
        const alreadyReady = hasReadyMediaId(primary, cardStates[primaryKey]);
        const matchedImport = alreadyReady ? null : findImportedDriveMatch(driveKey, sorted, finalDisplayTitle, finalYear, finalTmdbId);
        aggregated.push({
          ...primary,
          __titleKey: group.tKey,
          key: `drive:${driveKey}`,
          displayTitle: finalDisplayTitle,
          poster: finalPoster || matchedImport?.poster || "",
          year: finalYear,
          ...finalTmdbId ? { tmdbId: finalTmdbId } : {},
          ...matchedImport ? {
            transferred: {
              id: matchedImport.id || "",
              title: matchedImport.titles?.[0] || finalDisplayTitle,
              mediaId: matchedImport.mediaId
            },
            mediaId: matchedImport.mediaId,
            mediaItemType: matchedImport.mediaItemType || primary.mediaItemType || ""
          } : {},
          sourceCount: sorted.length,
          fallbacks
        });
      }
    }
    return pickOneRepresentativePerDrive(aggregated, activeKw, consensusTitleKey, hasKeywordMatchedGroup);
  }
  const CloudPosterItem = defineComponent({
    name: "CloudPosterItem",
    props: {
      item: { type: Object, required: true },
      mode: { type: String, default: "full" },
      isMobile: { type: Boolean, default: false }
    },
    setup(props) {
      return () => {
        const item = props.item;
        const key = shareKeyOf(item);
        const state = cardStates[key];
        const resolved = resolvedPosters[key];
        const isLoading = state?.status === "loading";
        const isDone = hasReadyMediaId(item, state);
        const title = String(resolved?.displayTitle || item.displayTitle || item.title || t("未命名资源"));
        const year = resolved?.year || item.year;
        const sourceCount = Number(item.sourceCount || 1);
        const subtitleParts = [];
        if (year) subtitleParts.push(String(year));
        if (isDone) subtitleParts.push(t("已就绪"));
        if (sourceCount > 1) subtitleParts.push(t("{{count}}源", { count: sourceCount }));
        else if (!isDone && item.size) subtitleParts.push(String(item.size));
        const rawQualityMeta = item.quality || (Array.isArray(item.tags) && item.tags.length > 0 ? String(item.tags[0]) : "");
        const qualityMeta = rawQualityMeta ? localizeTag(rawQualityMeta, t) : item.isDirectLink ? t("分享链接") : "";
        return h(UI.PosterCard, {
          title,
          subtitle: subtitleParts.join(" · "),
          poster: toProxiedPosterUrl(resolved?.poster || item.poster || ""),
          badge: driveShortLabel(item.driveType),
          meta: qualityMeta,
          loading: isLoading,
          loadingText: state?.text || t("准备中…"),
          onClick: () => startItemImport(item)
        });
      };
    }
  });
  const CloudListRow = defineComponent({
    name: "CloudListRow",
    props: {
      item: { type: Object, required: true },
      isMobile: { type: Boolean, default: false }
    },
    setup(props) {
      return () => {
        const item = props.item;
        const key = shareKeyOf(item);
        const state = cardStates[key];
        const resolved = resolvedPosters[key];
        const isLoading = state?.status === "loading";
        const isDone = hasReadyMediaId(item, state);
        const title = String(item.title || resolved?.displayTitle || item.displayTitle || t("未命名资源"));
        const tags = Array.isArray(item.tags) ? item.tags.filter(Boolean).slice(0, 4) : [];
        const dateText = formatShortDate(item.updatedAt || item.datetime || item.date);
        const metaParts = [];
        if (item.size) metaParts.push(String(item.size));
        if (dateText) metaParts.push(dateText);
        if (item.sourceChannel) metaParts.push(String(item.sourceChannel));
        const progressPercent = isLoading ? Math.max(5, Math.min(99, Number(state?.progress || 15))) : 0;
        const actionLabel = isDone ? t("播放") : t("转存");
        return h(
          "div",
          {
            class: [
              "cloud-list-row",
              isLoading ? "is-loading" : "",
              isDone ? "is-done" : ""
            ],
            onClick: () => startItemImport(item)
          },
          [
            h("div", { class: "cloud-list-main" }, [
              h("div", { class: "cloud-list-title-row" }, [
                h("span", { class: `cloud-drive-badge cloud-drive-${item.driveType || "other"}` }, driveShortLabel(item.driveType)),
                h("span", { class: "cloud-list-title", title }, title)
              ]),
              h("div", { class: "cloud-list-sub" }, [
                ...tags.map(
                  (tag) => h(
                    UI.Tag,
                    {
                      type: /4K|2160P|HDR|杜比|REMUX/i.test(String(tag)) ? "info" : "default"
                    },
                    () => localizeTag(tag, t)
                  )
                ),
                metaParts.length > 0 ? h("span", { class: "cloud-list-meta" }, metaParts.join(" · ")) : null
              ])
            ]),
            h("div", { class: "cloud-list-action", onClick: (e) => e.stopPropagation() }, [
              isLoading ? h("span", { class: "cloud-progress-pill" }, [
                h("span", { class: "cloud-progress-spinner", "aria-hidden": "true" }),
                h("span", state?.text || t("准备中 {{percent}}%", { percent: progressPercent }))
              ]) : h(
                UI.Button,
                {
                  size: "small",
                  variant: isDone ? "primary" : "default",
                  onClick: () => startItemImport(item)
                },
                () => actionLabel
              )
            ]),
            isLoading ? h("div", { class: "cloud-list-progress-track", "aria-hidden": "true" }, [
              h("div", {
                class: "cloud-list-progress-bar",
                style: { width: `${progressPercent}%` }
              })
            ]) : null
          ]
        );
      };
    }
  });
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
              { value: "guangya", label: t("光鸭") }
            ]
          }
        ],
        sorts: [
          { value: "default", label: t("综合推荐") },
          { value: "latest", label: t("最新发布") }
        ],
        toolbarActions: [accountToolbarAction()],
        itemKey: (item) => shareKeyOf(item),
        itemComponent: CloudListRow,
        emptyText: t("未搜到相关网盘片源，也可直接粘贴夸克/115/光鸭分享链接入库"),
        emptyAction: {
          label: t("管理网盘账号"),
          onClick: () => openAccountDialog()
        },
        async search(query) {
          const keyword = String(query.keyword || "").trim();
          const driveType = String(query.filters?.driveType || "all");
          const sort = String(query.sort || "default");
          const cursorKey = `${keyword}|${driveType}|${sort}`;
          if (query.page <= 1) {
            searchCursorByKey.delete(cursorKey);
            if (driveType === "all" || !lastPreviewKeyword.value) {
              lastPreviewKeyword.value = keyword;
            }
          }
          let res;
          try {
            res = await ctx.plugin.invoke("search", {
              keyword,
              driveType,
              sort,
              page: query.page,
              cursor: query.page > 1 ? searchCursorByKey.get(cursorKey) || null : null
            });
          } catch (err) {
            const rawMsg = String(err?.message || "");
            if (rawMsg) {
              throw new Error(localizeBackendMessage(rawMsg, t));
            }
            throw err;
          }
          syncAccounts(res?.accounts);
          invalidatedDrives.quark = false;
          invalidatedDrives["115"] = false;
          invalidatedDrives.guangya = false;
          syncActiveJobs(res?.activeJobs);
          if (query.page <= 1) {
            syncImportedMedia(Array.isArray(res?.importedMedia) ? res.importedMedia : []);
          } else if (Array.isArray(res?.importedMedia)) {
            syncImportedMedia(res.importedMedia);
          }
          if (res?.nextCursor) {
            searchCursorByKey.set(cursorKey, res.nextCursor);
          } else {
            searchCursorByKey.delete(cursorKey);
          }
          const counts = res?.driveCounts || {};
          const totalCount = typeof counts.all === "number" ? counts.all : typeof res?.total === "number" ? res.total : Array.isArray(res?.items) ? res.items.length : 0;
          const resultItems = Array.isArray(res?.items) ? res.items : [];
          reconcileCardStates(resultItems);
          const effectiveKeyword = String(res?.resolvedKeyword || keyword || "").trim();
          if (query.page <= 1) {
            if (driveType === "all" || !lastPreviewKeyword.value) {
              lastPreviewKeyword.value = effectiveKeyword;
            }
            if (driveType === "all") {
              queuePosterEnrichment(resultItems, effectiveKeyword);
            }
          }
          if (query.page > 1) {
            return {
              items: resultItems,
              hasMore: Boolean(res?.hasMore)
            };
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
                { value: "guangya", label: t("光鸭"), count: Number(counts.guangya || 0) }
              ]
            },
            toolbarActions: [accountToolbarAction()],
            notice: res?.resolvedKeyword ? t("已按片名「{{keyword}}」检索", { keyword: res.resolvedKeyword }) : void 0
          };
        }
      }
    ],
    dispose() {
      disposed = true;
      for (const key of [...activePollers.keys()]) {
        stopPoller(key);
      }
      for (const provider of [...activeSyncPollers.keys()]) {
        stopSyncPoller(provider);
      }
      syncStates.quark = null;
      syncStates["115"] = null;
      syncStates.guangya = null;
      lastPreviewKeyword.value = "";
      importedRawEntries = [];
      importedIndexByDrive.clear();
      searchCursorByKey.clear();
      posterRequestedKeys.clear();
      for (const key of Object.keys(resolvedPosters)) {
        delete resolvedPosters[key];
      }
      activeAccountDialog?.close?.();
      activeAccountDialog = null;
      accountDialogOpen = false;
    }
  };
}
export {
  register
};
