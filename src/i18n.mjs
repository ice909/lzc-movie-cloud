export const CLOUD_EN_TRANSLATIONS = {
  // Manifest & settings metadata (resolved by host plugin views)
  "manifest.name": "Cloud Drive",
  "manifest.description":
    "Search aggregated cloud drive sources and play directly via Guangya, 115, and Quark Drive with matched posters and source lists.",
  "settings.enableMelost.label": "Enable Melost Search",
  "settings.enableMelost.description":
    "Aggregated cloud drive search source with direct access and multi-page lookup",
  "settings.enableTelegram.label": "Enable Telegram Channel Search",
  "settings.enableTelegram.description":
    "Search public Telegram resource channels (auto 5-minute cooldown when unreachable)",
  "settings.telegramChannels.label": "Telegram Channels (one per line or comma-separated)",
  "settings.pansouUrl.label": "External PanSou API URL",
  "settings.pansouUrl.description":
    "Optional self-hosted PanSou service URL (leave blank to use built-in Melost and Telegram search)",
  "settings.transferRootDir.label": "Cloud Save Root Folder",
  "settings.cloudLibraryName.label": "Local .strm Library Name",
  "settings.strmBaseDir.label": "Home Directory .strm Path",
  "settings.preferProxyStream.label": "Force Go Stream Proxy",
  "settings.preferProxyStream.description":
    "Quark uses proxy by default; enable to also proxy 115 and Guangya streams through the host to avoid CORS or hotlink issues",

  // Providers & drives
  云盘片源: "Cloud Drive",
  "集成网盘聚合片源搜索与光鸭云盘、115网盘、夸克网盘一键播放，支持在搜索页直接展示匹配封面与片源列表。":
    "Search aggregated cloud drive sources and play directly via Guangya, 115, and Quark Drive with matched posters and source lists.",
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
  登录网盘: "Sign in",
  "未搜到相关网盘片源，也可直接粘贴夸克/115/光鸭分享链接入库":
    "No cloud drive sources found. You can also paste a Quark, 115, or Guangya share link directly.",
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
  "片源不可用，自动切换{{drive}}备用源…":
    "Source unavailable, switching to backup {{drive}} source...",
  "请先登录{{drive}}网盘，登录后将自动播放《{{title}}》":
    'Please sign in to {{drive}} first. "{{title}}" will play automatically once signed in.',

  // Account dialog & QR / manual login
  网盘账号: "Cloud Accounts",
  "{{drive}}登录": "Sign in to {{drive}}",
  "{{drive}}网盘登录成功": "Signed in to {{drive}}",
  "{{drive}}登录成功": "Signed in to {{drive}}",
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
  "若扫码受限，可从网页端复制有效凭证粘贴到下方，提交后自动校验并保存。":
    "If QR sign-in is unavailable, copy a valid credential from the web client and paste it below to verify and save.",
  "粘贴 {{drive}} {{credential}}...": "Paste {{drive}} {{credential}}...",
  返回扫码: "Back to QR",
  验证并登录: "Verify & Sign In",
  "{{drive}}登录二维码": "{{drive}} sign-in QR code",
  二维码加载失败: "Failed to load QR code",
  获取二维码失败: "Failed to load QR code",
  "二维码已失效，请点击刷新": "QR code expired. Click refresh to try again.",
  "轮询扫码状态失败，请点击刷新重试": "Failed to check scan status. Click refresh to retry.",
  刷新二维码: "Refresh QR",
  "改用 {{credential}} 登录": "Use {{credential}} instead",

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
  "无法识别的网盘分享链接（目前支持夸克、115、光鸭）":
    "Unrecognized share link (Quark, 115, and Guangya are supported)",
  任务已取消: "Task cancelled",
  该网盘暂未启用转存协议: "Transfer is not enabled for this drive",
  转存目录中未找到可播放的视频文件: "No playable video files found in the saved folder",
  "该分享已失效，文件已被分享者删除": "This share link has expired or was deleted by the owner",
  "获取夸克分享令牌失败（可能已失效或密码错误）":
    "Failed to access Quark share (link may be expired or password incorrect)",
  "该夸克分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源":
    "This Quark share is a Blu-ray ISO image and cannot be streamed directly. Please pick an MP4, MKV, or REMUX source.",
  "该光鸭分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源":
    "This Guangya share is a Blu-ray ISO image and cannot be streamed directly. Please pick an MP4, MKV, or REMUX source.",
  "该夸克分享为压缩包（.zip/.rar），无法直接播放，请切换其他片源":
    "This Quark share is an archive (.zip/.rar) and cannot be played directly. Please choose another source.",
  "该夸克分享为压缩包（.zip/.rar），不支持直接播放，请选择非压缩包片源":
    "This Quark share is an archive (.zip/.rar) and cannot be played directly. Please choose another source.",
  "该光鸭分享为压缩包（.zip/.rar），无法直接播放，请切换其他非压缩包片源":
    "This Guangya share is an archive (.zip/.rar) and cannot be played directly. Please choose another source.",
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
  "115 登录确认失败: {{detail}}": "115 sign-in confirmation failed: {{detail}}",
}

export const CLOUD_TRANSLATIONS = {
  en: CLOUD_EN_TRANSLATIONS,
}

export function createPluginTranslator(ctx) {
  if (typeof ctx?.ui?.registerTranslations === "function") {
    ctx.ui.registerTranslations(CLOUD_TRANSLATIONS)
  }
  return function t(key, params) {
    if (typeof ctx?.ui?.t === "function") {
      return ctx.ui.t(key, params)
    }
    const text = String(key ?? "")
    if (!params) return text
    return text.replace(/\{\{\s*([^}\s]+)\s*\}\}/g, (match, name) =>
      Object.prototype.hasOwnProperty.call(params, name) &&
      params[name] !== undefined &&
      params[name] !== null
        ? String(params[name])
        : match
    )
  }
}

export function localizeTag(tag, t) {
  const raw = String(tag || "").trim()
  if (!raw) return ""
  return t(raw)
}

export function localizeAccountDetail(detail, t) {
  const raw = String(detail || "").trim()
  if (!raw) return ""
  return raw
    .split(/\s*·\s*/)
    .map((part) => {
      const trimmed = part.trim()
      return trimmed ? t(trimmed) : ""
    })
    .filter(Boolean)
    .join(" · ")
}

const DYNAMIC_BACKEND_PATTERNS = [
  { re: /^网盘搜索源暂时不可用（(.+)）$/, key: "网盘搜索源暂时不可用（{{detail}}）" },
  { re: /^不支持的网盘类型:\s*(.+)$/, key: "不支持的网盘类型: {{detail}}" },
  { re: /^账号未登录:\s*(.+)$/, key: "账号未登录: {{detail}}", translateDetail: true },
  { re: /^光鸭分享已失效或无法访问:\s*(.+)$/, key: "光鸭分享已失效或无法访问: {{detail}}" },
  { re: /^光鸭转存失败:\s*(.+)$/, key: "光鸭转存失败: {{detail}}" },
  { re: /^获取 115 二维码失败:\s*(.+)$/, key: "获取 115 二维码失败: {{detail}}" },
  { re: /^115 登录确认失败:\s*(.+)$/, key: "115 登录确认失败: {{detail}}" },
]

export function localizeBackendMessage(rawMessage, t, fallbackKey = "") {
  const raw = String(rawMessage || "").trim()
  if (!raw) return fallbackKey ? t(fallbackKey) : ""

  for (const entry of DYNAMIC_BACKEND_PATTERNS) {
    const match = entry.re.exec(raw)
    if (match?.[1]) {
      const detail = entry.translateDetail ? t(match[1].trim()) : match[1].trim()
      return t(entry.key, { detail })
    }
  }

  return t(raw)
}
