import {
  cleanMediaTitle,
  fileExt,
  filterVideoFiles,
  formatCapacitySummary,
  hasArchiveFiles,
  hasISOFiles,
  isVideoFilename,
  mergeCookieString,
  naturalCompare,
  sanitizePathSegment,
} from "../core.mjs"
import { qrCodeToSvgDataUri } from "../qrcode.mjs"

const QUARK_PC_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) quark-cloud-drive/2.5.20 Chrome/100.0.4896.160 Electron/18.3.5.4-b478491100 Safari/537.36 Channel/pckk_other_ch"
const QUARK_REFERER = "https://pan.quark.cn/"
const QUARK_ORIGIN = "https://pan.quark.cn"
const DRIVE_BASE = "https://drive-pc.quark.cn/1/clouddrive"
const UOP_BASE = "https://uop.quark.cn"
const PAN_BASE = "https://pan.quark.cn"

let quarkCookieUpdater = null

export function setQuarkCookieUpdater(fn) {
  quarkCookieUpdater = typeof fn === "function" ? fn : null
}

async function quarkFetch(url, options = {}, cookie = "") {
  const resp = await host.fetch(url, options)
  if (cookie && quarkCookieUpdater) {
    const setCookies = resp?.setCookies || resp?.headers?.setCookies?.() || []
    if (Array.isArray(setCookies) && setCookies.length > 0) {
      const merged = mergeCookieString(cookie, setCookies)
      if (merged && merged !== cookie) {
        try {
          quarkCookieUpdater(merged)
        } catch {
          // best-effort cookie refresh
        }
      }
    }
  }
  return resp
}

export function quarkHeaders(cookie = "") {
  const headers = {
    Referer: QUARK_REFERER,
    Origin: QUARK_ORIGIN,
    "User-Agent": QUARK_PC_UA,
    Accept: "application/json, text/plain, */*",
  }
  if (cookie) headers.Cookie = cookie
  return headers
}

function quarkRequestId() {
  let hex = ""
  if (typeof host !== "undefined" && typeof host?.crypto?.randomHex === "function") {
    hex = String(host.crypto.randomHex(16) || "").toLowerCase()
  }
  if (hex.length < 32) {
    hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("")
  }
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

export async function startQuarkQRLogin() {
  const reqId = quarkRequestId()
  const url = `${UOP_BASE}/cas/ajax/getTokenForQrcodeLogin?client_id=532&v=1.2&request_id=${encodeURIComponent(reqId)}`
  const resp = await host.fetch(url, { headers: quarkHeaders() })
  const data = await resp.json()
  const token = data?.data?.members?.token
  if (!resp.ok || data?.status !== 2000000 || !token) {
    throw new Error(data?.message || "获取夸克登录二维码失败")
  }
  const qrContent =
    `https://su.quark.cn/4_eMHBJ?token=${encodeURIComponent(token)}` +
    "&client_id=532&ssb=weblogin&uc_param_str=" +
    "&uc_biz_str=S%3Acustom%7COPT%3ASAREA%400%7COPT%3AIMMERSIVE%401%7COPT%3ABACK_BTN_STYLE%400"
  return {
    provider: "quark",
    token,
    qrContent,
    qrImageDataUri: qrCodeToSvgDataUri(qrContent, 240),
    message: "请使用夸克 App 扫码登录",
  }
}

export async function pollQuarkQRLogin(session) {
  const reqId = quarkRequestId()
  const url =
    `${UOP_BASE}/cas/ajax/getServiceTicketByQrcodeToken?client_id=532&v=1.2` +
    `&token=${encodeURIComponent(session.token)}&request_id=${encodeURIComponent(reqId)}`
  const resp = await host.fetch(url, { headers: quarkHeaders() })
  const data = await resp.json()

  if (data?.status === 50004001) {
    return { status: "pending", message: "请使用夸克 App 扫码登录" }
  }
  if (data?.status === 50004002) {
    return { status: "expired", message: "二维码已过期，请重新生成" }
  }
  if (data?.status !== 2000000) {
    const msg = String(data?.message || "").trim()
    if (msg.includes("过期")) {
      return { status: "expired", message: msg }
    }
    return { status: "scanned", message: msg || "已扫码，请在夸克 App 上点击确认" }
  }

  const st = data?.data?.members?.service_ticket
  if (!st) {
    return { status: "error", message: "夸克登录票据为空，请刷新二维码重试" }
  }

  try {
    const loginResp = await host.fetch(
      `${PAN_BASE}/account/info?st=${encodeURIComponent(st)}&lw=scan`,
      { headers: quarkHeaders() }
    )
    const cookie = mergeCookieString("", loginResp.setCookies || loginResp.headers?.setCookies?.() || [])
    if (!cookie) {
      throw new Error("夸克登录成功但未返回有效 Cookie")
    }
    let hintNickname = ""
    try {
      const loginInfo = await loginResp.json()
      hintNickname = String(loginInfo?.data?.nickname || loginInfo?.data?.mobilekps || "").trim()
    } catch {
      // optional nickname hint from ticket exchange response
    }
    const account = await verifyQuarkCookie(cookie, hintNickname)
    return {
      status: "confirmed",
      message: "夸克网盘登录成功",
      account,
    }
  } catch (err) {
    return {
      status: "error",
      message: String(err?.message || err || "夸克登录校验失败"),
    }
  }
}

export async function verifyQuarkCookie(cookie, hintNickname = "") {
  const cleanCookie = String(cookie || "").trim()
  if (!cleanCookie) throw new Error("夸克 Cookie 不能为空")

  let merged = cleanCookie
  let infoOk = false
  let infoNickname = ""
  let infoUserId = ""
  try {
    const resp = await host.fetch(`${PAN_BASE}/account/info?fr=pc&platform=pc`, {
      headers: quarkHeaders(merged),
    })
    merged = mergeCookieString(merged, resp.setCookies || resp.headers?.setCookies?.() || [])
    const info = await resp.json()
    const hasAccountObj = Boolean(info?.data && typeof info.data === "object" && !Array.isArray(info.data))
    infoOk = Boolean(resp.ok && info?.success && hasAccountObj)
    infoNickname = String(info?.data?.nickname || info?.data?.mobilekps || "").trim()
    infoUserId = String(info?.data?.uid || info?.data?.user_id || info?.data?.kps_wg_uid || info?.data?.mobilekps || "").trim()
  } catch {
    // fallback to /member check below
  }

  let memberOk = false
  let memberNickname = ""
  let memberUserId = ""
  let memberType = ""
  let usedBytes = 0
  let totalBytes = 0
  try {
    const memberResp = await host.fetch(`${DRIVE_BASE}/member?pr=ucpro&fr=pc&fetch_subscribe=true`, {
      headers: quarkHeaders(merged),
    })
    merged = mergeCookieString(merged, memberResp.setCookies || memberResp.headers?.setCookies?.() || [])
    const m = await memberResp.json()
    if (memberResp.ok && m?.code === 0) {
      memberOk = true
      memberNickname = String(m?.data?.nickname || "").trim()
      memberUserId = String(m?.data?.uid || m?.data?.member_uid || m?.data?.user_id || "").trim()
      memberType = String(m?.data?.member_type || "").trim()
      const total = Number(m?.data?.total_capacity || 0)
      const used = Number(m?.data?.use_capacity || 0)
      if (total > 0) {
        totalBytes = total
        usedBytes = Math.max(0, used)
      }
    }
  } catch {
    // optional when /account/info already verified
  }

  if (!infoOk && !memberOk) {
    throw new Error("夸克 Cookie 无效或已过期")
  }

  try {
    const growthResp = await host.fetch(`${DRIVE_BASE}/capacity/growth/info?pr=ucpro&fr=pc&uc_param_str=`, {
      headers: quarkHeaders(merged),
    })
    merged = mergeCookieString(merged, growthResp.setCookies || growthResp.headers?.setCookies?.() || [])
    const g = await growthResp.json()
    const gType = String(g?.data?.member_type || "").trim()
    if (gType && (!memberType || memberType === "NORMAL")) {
      memberType = gType
    }
  } catch {
    // optional growth info
  }

  const capText = totalBytes > 0 ? formatCapacitySummary(usedBytes, totalBytes) : ""
  const detail = [memberType, capText].filter(Boolean).join(" · ")
  const nickname = infoNickname || memberNickname || String(hintNickname || "").trim() || "夸克用户"
  const userId = infoUserId || memberUserId

  return {
    cookie: merged,
    ...(userId ? { userId } : {}),
    nickname,
    detail,
    usedBytes,
    totalBytes,
    updatedAt: Date.now(),
  }
}

export async function listQuarkDirEntries(cookie, parentFid = "0") {
  const pdir = String(parentFid || "0") || "0"
  const out = []
  for (let page = 1; page <= 10; page++) {
    const resp = await quarkFetch(
      `${DRIVE_BASE}/file/sort?pr=ucpro&fr=pc&pdir_fid=${encodeURIComponent(pdir)}&_page=${page}&_size=100&_sort=file_name:asc`,
      { headers: quarkHeaders(cookie) },
      cookie
    )
    const data = await resp.json()
    if (!resp.ok || (data?.code !== undefined && data.code !== 0)) {
      throw new Error(data?.message || "读取夸克目录失败")
    }
    const list = data?.data?.list || []
    if (list.length === 0) break
    out.push(...list)
    if (list.length < 100) break
  }
  return out
}

export async function listQuarkFolders(account, parentFid = "0", preferredName = "") {
  const pdir = String(parentFid || "0") || "0"
  const list = await listQuarkDirEntries(account.cookie, pdir)
  const folders = list
    .filter((item) => item?.dir && item.fid && item.fid !== pdir && item.file_name)
    .map((item) => ({
      id: String(item.fid),
      name: String(item.file_name),
    }))
  folders.sort(
    (a, b) =>
      Number(b.name === preferredName) - Number(a.name === preferredName) ||
      naturalCompare(a.name, b.name)
  )
  return folders
}

function normalizeQuarkWriteError(rawMessage, fallbackText, code = 0) {
  const msg = String(rawMessage || "").trim()
  if (
    Number(code) === 41020 ||
    /capacity\s*limit|space\s*limit|quota|容量不足|空间不足|容量已满|空间已满|超出容量/i.test(msg)
  ) {
    return "夸克网盘剩余空间不足，请清理或扩容后再试"
  }
  return msg || fallbackText
}

async function ensureFolder(cookie, parentFid, dirName) {
  const cleanName = sanitizePathSegment(dirName, 80) || "懒猫影视转存"
  const listUrl = `${DRIVE_BASE}/file/sort?pr=ucpro&fr=pc&pdir_fid=${encodeURIComponent(parentFid)}&_page=1&_size=200&_sort=file_name:asc`
  const listResp = await host.fetch(listUrl, { headers: quarkHeaders(cookie) })
  const listData = await listResp.json()
  const existing = (listData?.data?.list || []).find((f) => f.dir && f.file_name === cleanName)
  if (existing?.fid) return existing.fid

  const createResp = await host.fetch(`${DRIVE_BASE}/file?pr=ucpro&fr=pc`, {
    method: "POST",
    headers: { ...quarkHeaders(cookie), "Content-Type": "application/json" },
    body: { pdir_fid: parentFid, file_name: cleanName, dir_path: "", dir_init_lock: false },
  })
  const createData = await createResp.json()
  if (createResp.ok && createData?.data?.fid) {
    return createData.data.fid
  }

  // Re-check once in case folder already existed
  const retryResp = await host.fetch(listUrl, { headers: quarkHeaders(cookie) })
  const retryData = await retryResp.json()
  const retryExisting = (retryData?.data?.list || []).find((f) => f.dir && f.file_name === cleanName)
  if (retryExisting?.fid) return retryExisting.fid

  throw new Error(
    normalizeQuarkWriteError(createData?.message, `创建夸克目录 ${cleanName} 失败`, createData?.code)
  )
}

export async function listQuarkFilesRecursive(account, rootDirFid, maxDepth = 6, maxFiles = 2000) {
  const cookie = account.cookie
  const files = []
  const queue = [{ fid: rootDirFid, relDir: "", depth: 0 }]

  while (queue.length > 0 && files.length < maxFiles) {
    const current = queue.shift()
    const list = await listQuarkDirEntries(cookie, current.fid)
    for (const item of list) {
      if (item.dir) {
        if (current.depth < maxDepth) {
          const subRel = current.relDir ? `${current.relDir}/${item.file_name}` : item.file_name
          queue.push({ fid: item.fid, relDir: subRel, depth: current.depth + 1 })
        }
      } else {
        files.push({
          fid: String(item.fid),
          filename: String(item.file_name || ""),
          size: Number(item.size || 0),
          relDir: current.relDir,
        })
        if (files.length >= maxFiles) break
      }
    }
  }
  return files
}

export async function listQuarkVideosRecursive(account, targetDirFid, maxDepth = 6) {
  const allFiles = await listQuarkFilesRecursive(account, targetDirFid, maxDepth)
  const videos = filterVideoFiles(allFiles)
  if (videos.length === 0) {
    if (hasISOFiles(allFiles)) {
      throw new Error("该夸克分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源")
    }
    if (hasArchiveFiles(allFiles)) {
      throw new Error("该夸克分享为压缩包（.zip/.rar），无法直接播放，请切换其他片源")
    }
  }
  return videos
}

export async function transferQuarkShare(account, { shareId, password, rootDirName, title = "" }) {
  const cookie = account.cookie
  const desiredRootName = sanitizePathSegment(rootDirName || "懒猫影视转存", 80) || "懒猫影视转存"

  // 1. Get share stoken
  const stResp = await quarkFetch(
    `${DRIVE_BASE}/share/sharepage/token?pr=ucpro&fr=pc`,
    {
      method: "POST",
      headers: { ...quarkHeaders(cookie), "Content-Type": "application/json" },
      body: { pwd_id: shareId, passcode: password || "" },
    },
    cookie
  )
  const stData = await stResp.json()
  const stoken = stData?.data?.stoken
  if (!stResp.ok || stData?.code !== 0 || !stoken) {
    if (Number(stData?.code) === 41038 || /没有被分享/.test(String(stData?.message || ""))) {
      throw new Error("该分享已失效，文件已被分享者删除")
    }
    throw new Error(stData?.message || "获取夸克分享令牌失败（可能已失效或密码错误）")
  }
  const shareTitle = stData?.data?.title || title || shareId

  // 2. List share root (paginated up to 10 pages x 100 items)
  const shareItems = []
  for (let page = 1; page <= 10; page++) {
    const detailResp = await host.fetch(
      `${DRIVE_BASE}/share/sharepage/detail?pr=ucpro&fr=pc&pwd_id=${encodeURIComponent(shareId)}&stoken=${encodeURIComponent(stoken)}&pdir_fid=0&_page=${page}&_size=100&_fetch_share=1`,
      { headers: quarkHeaders(cookie) }
    )
    const detailData = await detailResp.json()
    const list = detailData?.data?.list || []
    shareItems.push(...list)
    if (list.length < 100) break
  }
  if (shareItems.length === 0) {
    throw new Error("该分享已失效，文件已被分享者删除")
  }

  // Pre-check pure ISO / archive shares before saving into user's Quark drive
  let hasDirOrPlayable = false
  let hasOnlyISO = false
  let hasOnlyArchive = false
  for (const item of shareItems) {
    if (item.dir || isVideoFilename(item.file_name)) {
      hasDirOrPlayable = true
      break
    }
    const ext = fileExt(item.file_name)
    if (ext === ".iso") hasOnlyISO = true
    else if (ext === ".zip" || ext === ".rar" || ext === ".7z") hasOnlyArchive = true
  }
  if (!hasDirOrPlayable) {
    if (hasOnlyISO) {
      throw new Error("该夸克分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源")
    }
    if (hasOnlyArchive) {
      throw new Error("该夸克分享为压缩包（.zip/.rar），不支持直接播放，请选择非压缩包片源")
    }
  }

  // 3. Ensure /懒猫影视转存/<title>_<pwd6> isolated subfolder
  let rootFid = account.transferRootName === desiredRootName ? account.transferRootFid || "" : ""
  if (rootFid) {
    try {
      const chkResp = await host.fetch(
        `${DRIVE_BASE}/file/sort?pr=ucpro&fr=pc&pdir_fid=${encodeURIComponent(rootFid)}&_page=1&_size=1`,
        { headers: quarkHeaders(cookie) }
      )
      const chkData = await chkResp.json()
      if (!chkResp.ok || chkData?.code !== 0) rootFid = ""
    } catch {
      rootFid = ""
    }
  }
  if (!rootFid) {
    rootFid = await ensureFolder(cookie, "0", desiredRootName)
  }

  const shortId = String(shareId || "").slice(0, 6)
  const cleanBase = cleanMediaTitle(title || shareTitle).title || title || shareTitle || shareId
  const subName = `${sanitizePathSegment(cleanBase, 60) || shortId}_${shortId}`
  const targetDirFid = await ensureFolder(cookie, rootFid, subName)

  const fidList = shareItems.map((i) => i.fid).filter(Boolean)
  const fidTokenList = shareItems.filter((i) => i.fid).map((i) => i.share_fid_token)
  const hasShareSubdirs = shareItems.some((i) => Boolean(i?.dir))
  const expectedRootVideos = shareItems.filter((i) => !i?.dir && isVideoFilename(i?.file_name)).length

  // Reuse existing transferred videos if this isolated share folder already has them
  let existingVideos = []
  try {
    const existingFiles = await listQuarkFilesRecursive(account, targetDirFid)
    existingVideos = filterVideoFiles(existingFiles)
    if (existingVideos.length > 0) {
      let reusable =
        existingFiles.length >= fidList.length ||
        (!hasShareSubdirs && existingVideos.length >= Math.max(1, expectedRootVideos))
      if (!reusable && hasShareSubdirs) {
        const topEntries = await listQuarkDirEntries(cookie, targetDirFid)
        const topNames = new Set(topEntries.map((e) => String(e?.file_name || "")))
        reusable = shareItems
          .filter((i) => i?.dir || isVideoFilename(i?.file_name))
          .every((i) => topNames.has(String(i?.file_name || "")))
      }
      if (reusable) {
        return {
          rootFid,
          rootDirName: desiredRootName,
          targetDirFid,
          shareTitle,
          existingVideos,
        }
      }
    }
  } catch {
    // proceed to save
  }

  // 4. Save share files into isolated subfolder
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
      scene: "link",
    },
  })
  const saveData = await saveResp.json()
  if (!saveResp.ok || saveData?.code !== 0) {
    if (existingVideos.length > 0) {
      return { rootFid, rootDirName: desiredRootName, targetDirFid, shareTitle, existingVideos }
    }
    throw new Error(normalizeQuarkWriteError(saveData?.message, "夸克转存提交失败", saveData?.code))
  }

  // 5. Poll save task (up to 30 retries x 600ms, matching original cloudhub)
  const taskId = saveData?.data?.task_id
  if (taskId) {
    for (let i = 0; i < 30; i++) {
      const tResp = await host.fetch(
        `${DRIVE_BASE}/task?pr=ucpro&fr=pc&task_id=${encodeURIComponent(taskId)}&retry_index=${i}`,
        { headers: quarkHeaders(cookie) }
      )
      const tData = await tResp.json()
      if (tData?.data?.status === 2) break
      if (tData?.data?.status === 3) {
        if (existingVideos.length > 0) {
          return { rootFid, rootDirName: desiredRootName, targetDirFid, shareTitle, existingVideos }
        }
        throw new Error(
          normalizeQuarkWriteError(
            tData?.data?.message || tData?.message,
            "夸克转存任务失败",
            tData?.code
          )
        )
      }
      host.sleep(600)
    }
  }

  return {
    rootFid,
    rootDirName: desiredRootName,
    targetDirFid,
    shareTitle,
  }
}

async function requestQuarkDownload(cookie, fid) {
  const resp = await quarkFetch(
    `${DRIVE_BASE}/file/download?pr=ucpro&fr=pc`,
    {
      method: "POST",
      headers: { ...quarkHeaders(cookie), "Content-Type": "application/json" },
      body: { fids: [fid] },
    },
    cookie
  )
  const nextCookie = mergeCookieString(cookie, resp.setCookies || [])
  const data = await resp.json()
  return {
    resp,
    data,
    cookie: nextCookie,
    dlUrl: data?.data?.[0]?.download_url || "",
  }
}

export async function getQuarkDownloadUrl(account, fid) {
  let cookie = account.cookie
  let attempt = await requestQuarkDownload(cookie, fid)

  // Only refresh session cookie via /member on auth failure instead of adding serial latency on every stream
  if (!attempt.resp.ok || !attempt.dlUrl) {
    try {
      const memberResp = await host.fetch(`${DRIVE_BASE}/member?pr=ucpro&fr=pc&fetch_subscribe=true`, {
        headers: quarkHeaders(attempt.cookie),
      })
      cookie = mergeCookieString(attempt.cookie, memberResp.setCookies || [])
      if (cookie !== attempt.cookie) {
        attempt = await requestQuarkDownload(cookie, fid)
      }
    } catch {
      // keep initial error below
    }
  }

  if (!attempt.resp.ok || !attempt.dlUrl) {
    throw new Error(attempt.data?.message || "获取夸克直链失败")
  }
  return {
    url: attempt.dlUrl,
    headers: {
      Cookie: attempt.cookie,
      Referer: QUARK_REFERER,
      "User-Agent": QUARK_PC_UA,
    },
    updatedCookie: attempt.cookie,
  }
}
