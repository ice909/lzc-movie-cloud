import {
  cleanMediaTitle,
  filterVideoFiles,
  formatCapacitySummary,
  formatSpaceFailureError,
  hasArchiveFiles,
  hasISOFiles,
  isSpaceErrorText,
  isVideoFilename,
  naturalCompare,
  parseShareLink,
  sanitizePathSegment,
} from "../core.mjs"
import { qrCodeToSvgDataUri } from "../qrcode.mjs"

const GUANGYA_CLIENT_ID = "aMe-8VSlkrbQXpUR"
const ACCOUNT_BASE = "https://account.guangyapan.com"
const API_BASE = "https://api.guangyapan.com"
const GUANGYA_UA = "Mozilla/5.0"

function gyHeaders(accessToken = "", clientId = GUANGYA_CLIENT_ID) {
  const h = {
    "User-Agent": GUANGYA_UA,
    Accept: "application/json",
    "X-Client-Id": clientId || GUANGYA_CLIENT_ID,
  }
  if (accessToken) h.Authorization = `Bearer ${accessToken}`
  return h
}

async function guangyaFetch(url, options = {}, retries = 1) {
  const opts = { timeoutMs: 8000, ...options }
  let lastErr = null
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await host.fetch(url, opts)
    } catch (err) {
      lastErr = err
    }
  }
  throw lastErr
}

function gyStr(v) {
  if (v === null || v === undefined) return ""
  return String(v).trim()
}

function gyInt(v) {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

export async function startGuangyaQRLogin() {
  const resp = await guangyaFetch(`${ACCOUNT_BASE}/v1/auth/device/code`, {
    method: "POST",
    headers: { ...gyHeaders(), "Content-Type": "application/json" },
    body: { client_id: GUANGYA_CLIENT_ID, scope: "user" },
  })
  const body = await resp.json()
  if (body?.error || !body?.device_code) {
    throw new Error(body?.error_description || body?.error || "获取光鸭二维码失败")
  }
  const qrContent =
    gyStr(body.verification_uri_complete) ||
    gyStr(body.verification_url) ||
    gyStr(body.verification_uri)
  if (!qrContent) {
    throw new Error("获取光鸭二维码链接失败")
  }
  const ttlSec = gyInt(body.expires_in) > 30 ? gyInt(body.expires_in) : 300
  return {
    provider: "guangya",
    token: body.device_code,
    userCode: gyStr(body.user_code),
    clientId: GUANGYA_CLIENT_ID,
    expiresAt: Date.now() + ttlSec * 1000,
    qrContent,
    qrImageDataUri: qrCodeToSvgDataUri(qrContent, 240),
    message: "请使用光鸭云盘 App 或微信扫码登录",
  }
}

export async function refreshGuangyaTokens(refreshToken, clientId = GUANGYA_CLIENT_ID) {
  const rt = gyStr(refreshToken)
  if (!rt) throw new Error("光鸭 refresh_token 为空")
  const cid = clientId || GUANGYA_CLIENT_ID
  const resp = await guangyaFetch(`${ACCOUNT_BASE}/v1/auth/token`, {
    method: "POST",
    headers: { ...gyHeaders("", cid), "Content-Type": "application/json" },
    body: {
      grant_type: "refresh_token",
      refresh_token: rt,
      client_id: cid,
    },
  })
  const body = await resp.json()
  if (body?.error || !body?.access_token) {
    throw new Error(`光鸭 Token 刷新失败: ${body?.error_description || body?.error || "未知错误"}`)
  }
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token || rt,
  }
}

async function fetchGuangyaProfile(accessToken, refreshToken = "", clientId = GUANGYA_CLIENT_ID) {
  let token = gyStr(accessToken)
  let rToken = gyStr(refreshToken)
  const cid = clientId || GUANGYA_CLIENT_ID

  const doMe = async (tok) =>
    guangyaFetch(`${ACCOUNT_BASE}/v1/user/me`, {
      headers: gyHeaders(tok, cid),
    })

  let resp = await doMe(token)
  if (resp.status === 401 && rToken) {
    const refreshed = await refreshGuangyaTokens(rToken, cid)
    token = refreshed.accessToken
    rToken = refreshed.refreshToken
    resp = await doMe(token)
  }
  if (!resp.ok) {
    throw new Error(`光鸭登录凭证校验失败 (HTTP ${resp.status})`)
  }
  const me = await resp.json()
  if (me?.error) {
    throw new Error(`光鸭用户信息获取失败: ${me.error}`)
  }
  const nickname = gyStr(me?.nickname) || gyStr(me?.name) || gyStr(me?.phone_number) || "光鸭用户"
  const userId = gyStr(me?.id) || gyStr(me?.sub)
  const totalBytes = Math.max(
    0,
    gyInt(me?.totalCapacity) || gyInt(me?.total_capacity) || gyInt(me?.space_total) || 0
  )
  const usedBytes = Math.max(
    0,
    gyInt(me?.useCapacity) || gyInt(me?.used_capacity) || gyInt(me?.space_used) || 0
  )
  const capText = totalBytes > 0 ? formatCapacitySummary(usedBytes, totalBytes) : ""
  return {
    accessToken: token,
    refreshToken: rToken,
    clientId: cid,
    userId,
    nickname,
    detail: capText || "已授权",
    ...(totalBytes > 0 ? { usedBytes, totalBytes } : {}),
    updatedAt: Date.now(),
  }
}

export async function pollGuangyaQRLogin(session) {
  if (session?.expiresAt && Date.now() > Number(session.expiresAt)) {
    return { status: "expired", message: "二维码已过期，请点击刷新" }
  }
  const clientId = session.clientId || GUANGYA_CLIENT_ID
  let resp
  try {
    resp = await guangyaFetch(`${ACCOUNT_BASE}/v1/auth/token`, {
      method: "POST",
      headers: { ...gyHeaders("", clientId), "Content-Type": "application/json" },
      body: {
        grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        device_code: session.token,
        client_id: clientId,
      },
    })
  } catch {
    return { status: "pending", message: "请使用光鸭云盘 App 或微信扫码登录" }
  }
  let body
  try {
    body = await resp.json()
  } catch {
    return { status: "pending", message: "请使用光鸭云盘 App 或微信扫码登录" }
  }
  if (body?.error === "authorization_pending" || body?.error === "slow_down") {
    return { status: "pending", message: "请使用光鸭云盘 App 或微信扫码登录" }
  }
  if (body?.error === "expired_token" || body?.error === "access_denied") {
    return { status: "expired", message: body?.error_description || "授权已取消或过期" }
  }
  if (body?.error) {
    return { status: "error", message: body?.error_description || body.error }
  }
  if (!body?.access_token && !body?.refresh_token) {
    return { status: "pending", message: "请使用光鸭云盘 App 或微信扫码登录" }
  }
  try {
    const account = await fetchGuangyaProfile(body.access_token || "", body.refresh_token || "", clientId)
    return {
      status: "confirmed",
      message: "光鸭云盘登录成功",
      account,
    }
  } catch (err) {
    return {
      status: "error",
      message: String(err?.message || err || "光鸭登录校验失败"),
    }
  }
}

export async function verifyGuangyaToken(credential, refreshToken = "") {
  let rawCred = gyStr(credential)
  let accessToken = ""
  let rToken = gyStr(refreshToken)
  let clientId = GUANGYA_CLIENT_ID

  if (rawCred.startsWith("{") && rawCred.endsWith("}")) {
    try {
      const parsed = JSON.parse(rawCred)
      accessToken = gyStr(parsed?.accessToken || parsed?.access_token).replace(/^Bearer\s+/i, "")
      if (!rToken) rToken = gyStr(parsed?.refreshToken || parsed?.refresh_token)
      if (parsed?.clientId || parsed?.client_id) {
        clientId = gyStr(parsed.clientId || parsed.client_id) || GUANGYA_CLIENT_ID
      }
    } catch {
      // fall through to standard string parsing
    }
  } else {
    accessToken = rawCred.replace(/^Bearer\s+/i, "")
  }

  if (!accessToken && !rToken) {
    throw new Error("光鸭 Token 或 RefreshToken 不能为空")
  }
  // Short token pasted directly -> treat as refresh_token (matches original cloudhub)
  if (accessToken && accessToken.length < 100 && !rToken) {
    rToken = accessToken
    accessToken = ""
  }
  if (!accessToken && rToken) {
    const refreshed = await refreshGuangyaTokens(rToken, clientId)
    accessToken = refreshed.accessToken
    rToken = refreshed.refreshToken
  }
  return fetchGuangyaProfile(accessToken, rToken, clientId)
}

async function guangyaAuthPost(account, apiPath, payload) {
  const clientId = account.clientId || GUANGYA_CLIENT_ID
  let token = gyStr(account.accessToken)
  let rToken = gyStr(account.refreshToken)
  let updated = false

  if (!token && rToken) {
    const refreshed = await refreshGuangyaTokens(rToken, clientId)
    token = refreshed.accessToken
    rToken = refreshed.refreshToken
    account.accessToken = token
    account.refreshToken = rToken
    account.updatedAt = Date.now()
    updated = true
  }
  if (!token) {
    throw new Error("尚未登录光鸭云盘，请先扫码登录")
  }

  const call = async (tok) =>
    host.fetch(`${API_BASE}${apiPath}`, {
      method: "POST",
      headers: { ...gyHeaders(tok), "Content-Type": "application/json" },
      body: payload,
    })

  let resp = await call(token)
  if (resp.status === 401 && rToken) {
    const refreshed = await refreshGuangyaTokens(rToken, clientId)
    token = refreshed.accessToken
    rToken = refreshed.refreshToken
    account.accessToken = token
    account.refreshToken = rToken
    account.updatedAt = Date.now()
    updated = true
    resp = await call(token)
  }
  if (!resp.ok) {
    const errText = await resp.text()
    throw new Error(`光鸭接口错误 (HTTP ${resp.status}): ${errText.trim()}`)
  }
  const data = await resp.json()
  return { data, updated }
}

export async function listGuangyaDir(account, parentId = "") {
  const out = []
  for (let page = 0; page < 10; page++) {
    const { data } = await guangyaAuthPost(account, "/userres/v1/file/get_file_list", {
      parentId,
      page,
      pageSize: 200,
    })
    const rawList = data?.data?.list?.length ? data.data.list : data?.data?.files || []
    if (!Array.isArray(rawList) || rawList.length === 0) break

    for (const it of rawList) {
      const id = gyStr(it.fileId) || gyStr(it.id) || gyStr(it.fid)
      const name = gyStr(it.fileName) || gyStr(it.name)
      const size = gyInt(it.fileSize) || gyInt(it.size)
      const resType = gyInt(it.resType)
      let isDir = false
      if (typeof it.isDir === "boolean") {
        isDir = it.isDir
      } else if (resType === 2) {
        isDir = true
      } else if (resType === 0 && gyInt(it.fileType) === 0 && size === 0) {
        isDir = true
      } else if (it.type === "dir" || it.type === "folder") {
        isDir = true
      }
      if (id) {
        out.push({ fileId: id, fileName: name, size, isDir })
      }
    }
    if (rawList.length < 200) break
  }
  return out
}

export async function listGuangyaFolders(account, parentId = "", preferredName = "") {
  const pid = gyStr(parentId)
  const entries = await listGuangyaDir(account, pid)
  const folders = entries
    .filter((e) => e.isDir && e.fileId && e.fileId !== pid && e.fileName)
    .map((e) => ({ id: e.fileId, name: e.fileName }))
  folders.sort(
    (a, b) =>
      Number(b.name === preferredName) - Number(a.name === preferredName) ||
      naturalCompare(a.name, b.name)
  )
  return folders
}

async function ensureGuangyaDir(account, parentId, dirName) {
  const cleanName = sanitizePathSegment(dirName, 80) || "懒猫影视转存"
  try {
    const entries = await listGuangyaDir(account, parentId)
    const hit = entries.find((e) => e.isDir && e.fileName === cleanName)
    if (hit) return hit.fileId
  } catch {
    // try create
  }

  try {
    const { data } = await guangyaAuthPost(account, "/userres/v1/file/create_dir", {
      dirName: cleanName,
      parentId,
      failIfNameExist: true,
    })
    const createdId = gyStr(data?.data?.fileId) || gyStr(data?.data?.id)
    if (createdId) return createdId
  } catch {
    // re-list below
  }

  const entries = await listGuangyaDir(account, parentId)
  const hit = entries.find((e) => e.isDir && e.fileName === cleanName)
  return hit ? hit.fileId : parentId
}

export async function listGuangyaFilesRecursive(account, parentId, relDir = "", depth = 0, maxDepth = 6) {
  if (depth > maxDepth) return []
  let entries = []
  try {
    entries = await listGuangyaDir(account, parentId)
  } catch (err) {
    if (depth === 0) throw err
    return []
  }
  const out = []
  for (const e of entries) {
    if (e.isDir) {
      const subRel = relDir ? `${relDir}/${e.fileName}` : e.fileName
      const sub = await listGuangyaFilesRecursive(account, e.fileId, subRel, depth + 1, maxDepth)
      out.push(...sub)
    } else {
      out.push({
        fid: e.fileId,
        filename: e.fileName,
        size: e.size,
        relDir,
      })
    }
    if (out.length >= 2000) break
  }
  return out
}

export async function listGuangyaVideosRecursive(account, targetDirId, maxDepth = 6) {
  let allFiles = []
  for (let attempt = 0; attempt < 3; attempt++) {
    allFiles = await listGuangyaFilesRecursive(account, targetDirId, "", 0, maxDepth)
    if (allFiles.length > 0) break
    if (attempt < 2) host.sleep(1000)
  }
  const videos = filterVideoFiles(allFiles)
  if (videos.length === 0) {
    if (hasISOFiles(allFiles)) {
      throw new Error("该光鸭分享为蓝光原盘 ISO 镜像，不支持网盘直连流播，请选择 MP4 / MKV / REMUX 片源")
    }
    if (hasArchiveFiles(allFiles)) {
      throw new Error("该光鸭分享为压缩包（.zip/.rar），无法直接播放，请切换其他非压缩包片源")
    }
  }
  return videos
}

export async function transferGuangyaShare(account, { shareId, password = "", rootDirName, title = "" }) {
  const desiredRootName = sanitizePathSegment(rootDirName || "懒猫影视转存", 80) || "懒猫影视转存"
  const pwd = gyStr(password)

  // 1. Get share accessToken (forward password when present)
  const tokenPayload = pwd ? { shareId, password: pwd, pwd } : { shareId }
  const { data: tokResp } = await guangyaAuthPost(account, "/userres/v1/get_share_access_token", tokenPayload)
  const shareToken = gyStr(tokResp?.data?.accessToken)
  if (!shareToken) {
    throw new Error(`光鸭分享已失效或无法访问: ${tokResp?.msg || "未知错误"}`)
  }
  const shareTitle = gyStr(tokResp?.data?.shareName) || gyStr(tokResp?.data?.title) || title || shareId

  // 2. List share root files (paginated)
  const rawList = []
  for (let page = 0; page < 10; page++) {
    const { data: listResp } = await guangyaAuthPost(account, "/userres/v1/get_share_page_files_list", {
      accessToken: shareToken,
      parent_id: "",
      page,
      pageSize: 100,
    })
    const pageItems = listResp?.data?.list?.length ? listResp.data.list : listResp?.data?.files || []
    if (!Array.isArray(pageItems) || pageItems.length === 0) break
    rawList.push(...pageItems)
    if (pageItems.length < 100) break
  }
  const fileIds = rawList.map((it) => gyStr(it.fileId) || gyStr(it.id) || gyStr(it.fid)).filter(Boolean)
  if (fileIds.length === 0) {
    throw new Error("该分享已失效，文件已被分享者删除")
  }

  // 3. Ensure /懒猫影视转存/<title>_<share6> isolated subfolder
  let rootId = account.transferRootName === desiredRootName ? gyStr(account.transferRootId) : ""
  if (rootId) {
    try {
      await listGuangyaDir(account, rootId)
    } catch {
      rootId = ""
    }
  }
  if (!rootId) {
    rootId = await ensureGuangyaDir(account, "", desiredRootName)
  }

  const shortId = String(shareId || "").slice(0, 6)
  const cleanBase = cleanMediaTitle(title || shareTitle).title || title || shareTitle || shareId
  const subName = `${sanitizePathSegment(cleanBase, 60) || shortId}_${shortId}`
  const targetDirId = await ensureGuangyaDir(account, rootId, subName)

  // Reuse already-restored videos in this isolated folder if present
  const isGyShareItemDir = (it) => {
    if (typeof it?.isDir === "boolean") return it.isDir
    const rt = gyInt(it?.resType)
    const sz = gyInt(it?.fileSize) || gyInt(it?.size)
    return rt === 2 || (rt === 0 && gyInt(it?.fileType) === 0 && sz === 0) || it?.type === "dir" || it?.type === "folder"
  }
  const hasShareSubdirs = rawList.some(isGyShareItemDir)
  const expectedRootVideos = rawList.filter(
    (it) => !isGyShareItemDir(it) && isVideoFilename(gyStr(it?.fileName) || gyStr(it?.name))
  ).length

  let existingVideos = []
  try {
    const existingFiles = await listGuangyaFilesRecursive(account, targetDirId)
    existingVideos = filterVideoFiles(existingFiles)
    if (existingVideos.length > 0) {
      let reusable =
        existingFiles.length >= fileIds.length ||
        (!hasShareSubdirs && existingVideos.length >= Math.max(1, expectedRootVideos))
      if (!reusable && hasShareSubdirs) {
        const topEntries = await listGuangyaDir(account, targetDirId)
        const topNames = new Set(topEntries.map((e) => e.fileName))
        reusable = rawList
          .filter((it) => isGyShareItemDir(it) || isVideoFilename(gyStr(it?.fileName) || gyStr(it?.name)))
          .every((it) => topNames.has(gyStr(it?.fileName) || gyStr(it?.name)))
      }
      if (reusable) {
        return {
          rootId,
          rootDirName: desiredRootName,
          targetDirId,
          shareTitle,
          existingVideos,
        }
      }
    }
  } catch {
    // proceed to restore
  }

  // 4. Restore share
  const gyQuota =
    Number(account?.totalBytes || 0) > 0
      ? {
          totalBytes: Number(account.totalBytes),
          usedBytes: Math.max(0, Number(account.usedBytes || 0)),
          freeBytes: Math.max(0, Number(account.totalBytes) - Number(account.usedBytes || 0)),
        }
      : null
  let restoreResp
  try {
    const out = await guangyaAuthPost(account, "/userres/v1/restore_share", {
      accessToken: shareToken,
      fileIds,
      parentId: targetDirId,
    })
    restoreResp = out.data
  } catch (err) {
    const rawMsg = String(err?.message || err || "")
    if (isSpaceErrorText(rawMsg)) {
      throw new Error(formatSpaceFailureError("光鸭云盘", gyQuota, rawMsg))
    }
    throw err
  }
  if (restoreResp?.error || (restoreResp?.msg && restoreResp.msg !== "success")) {
    if (existingVideos.length > 0) {
      return {
        rootId,
        rootDirName: desiredRootName,
        targetDirId,
        shareTitle,
        existingVideos,
      }
    }
    const rawMsg = String(restoreResp.error || restoreResp.msg || "")
    if (isSpaceErrorText(rawMsg)) {
      throw new Error(formatSpaceFailureError("光鸭云盘", gyQuota, rawMsg))
    }
    throw new Error(`光鸭转存失败: ${rawMsg}`)
  }

  host.sleep(600)
  return {
    rootId,
    rootDirName: desiredRootName,
    targetDirId,
    shareTitle,
  }
}

export async function guangyaBatchCheckSharesAlive(entries, account = null) {
  if (!Array.isArray(entries) || entries.length === 0) return []
  const results = entries.map(() => null)
  const valid = []
  for (let i = 0; i < entries.length; i++) {
    const parsed = parseShareLink(entries[i]?.link || "", entries[i]?.password || "")
    if (!parsed || parsed.provider !== "guangya" || !parsed.shareId) {
      results[i] = false
      continue
    }
    valid.push({ idx: i, shareId: parsed.shareId, password: parsed.password || "" })
  }
  if (valid.length === 0) return results

  const headers = {
    ...gyHeaders(gyStr(account?.accessToken), gyStr(account?.clientId) || GUANGYA_CLIENT_ID),
    "Content-Type": "application/json",
  }
  for (let start = 0; start < valid.length; start += 8) {
    const slice = valid.slice(start, start + 8)
    let slots = []
    try {
      slots = await host.fetch(
        slice.map((x) => ({
          url: `${API_BASE}/userres/v1/get_share_access_token`,
          method: "POST",
          headers,
          body: x.password ? { shareId: x.shareId, password: x.password, pwd: x.password } : { shareId: x.shareId },
          timeoutMs: 2500,
        }))
      )
    } catch {
      continue
    }
    if (!Array.isArray(slots)) continue
    for (let j = 0; j < slice.length; j++) {
      const slot = slots[j]
      if (!slot || slot.error) continue
      if (slot.status === 404) {
        results[slice[j].idx] = false
        continue
      }
      try {
        const body =
          typeof slot.json === "function"
            ? await slot.json()
            : slot.body
              ? JSON.parse(slot.body)
              : null
        if (body?.data?.accessToken) {
          results[slice[j].idx] = true
        } else if (body && (body.error || (body.msg && body.msg !== "success"))) {
          results[slice[j].idx] = false
        }
      } catch {
        // leave unknown
      }
    }
  }
  return results
}

export async function getGuangyaDownloadUrl(account, fileId) {
  let primaryErr = ""
  let tokenUpdated = false
  try {
    const { data, updated } = await guangyaAuthPost(account, "/userres/v1/get_res_download_url", {
      fileId,
    })
    if (updated) tokenUpdated = true
    const dlUrl = gyStr(data?.data?.signedURL)
    if (dlUrl) {
      return {
        url: dlUrl,
        headers: { "User-Agent": GUANGYA_UA },
        updatedAccount: tokenUpdated ? account : null,
      }
    }
    primaryErr = gyStr(data?.msg) || gyStr(data?.error)
  } catch (err) {
    primaryErr = String(err?.message || err || "")
  }

  // Fallback to Guangya's official VOD playback endpoint (supports large 4K/BluRay video files
  // where web file-download rejects non-VIP file sizes).
  try {
    const { data: detail, updated: dUpd } = await guangyaAuthPost(
      account,
      "/userres/v1/file/get_file_detail",
      { fileId }
    )
    if (dUpd) tokenUpdated = true
    const info = detail?.data?.fileInfo || detail?.data || {}
    const gcid = gyStr(info?.gcid)
    if (gcid) {
      const { data: vodResp, updated: vUpd } = await guangyaAuthPost(
        account,
        "/userres/v1/file/get_vod_download_url",
        { fileId, gcid }
      )
      if (vUpd) tokenUpdated = true
      const vodUrl = gyStr(vodResp?.data?.signedURL)
      if (vodUrl) {
        return {
          url: vodUrl,
          headers: { "User-Agent": GUANGYA_UA },
          updatedAccount: tokenUpdated ? account : null,
        }
      }
    }
  } catch {
    // fall through and surface the primary error
  }

  throw new Error(`光鸭未返回有效下载地址: ${primaryErr || "未知错误"}`)
}
