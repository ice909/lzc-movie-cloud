import assert from "node:assert/strict"
import test from "node:test"
import {
  DEFAULT_TG_CHANNELS,
  deobfuscateCjkText,
  isObfuscatedCjkTitle,
  isObfuscatedVariantOf,
  isVideoFilenameMismatch,
  parseShareLink,
  sanitizeManualCredential,
} from "../src/core.mjs"
import { getGuangyaDownloadUrl, transferGuangyaShare, verifyGuangyaToken } from "../src/providers/guangya.mjs"
import { listPan115FilesRecursive, transferPan115Share } from "../src/providers/pan115.mjs"
import { setQuarkCookieUpdater, transferQuarkShare } from "../src/providers/quark.mjs"
import { annotateObfuscatedTitles, keywordRelevanceScore, searchCloudResources } from "../src/search.mjs"

function jsonResp(data, { ok = true, status = 200, setCookies = [] } = {}) {
  const raw = JSON.stringify(data)
  return {
    ok,
    status,
    setCookies,
    headers: {
      get: () => null,
      setCookies: () => setCookies,
    },
    async text() {
      return raw
    },
    async json() {
      return JSON.parse(raw)
    },
  }
}

test("Quark transfer blocks nested empty-shell, wrong-movie bait, and low space before saving, and cleans up empty folder on task failure", async () => {
  const savedHost = globalThis.host
  const calls = []
  let mode = "empty_shell"
  let pollTicks = 0
  let updatedCookie = ""
  setQuarkCookieUpdater((next) => {
    updatedCookie = next
  })

  globalThis.host = {
    sleep() {},
    async fetch(reqOrBatch, init = {}) {
      const handleOne = async (req, opts = {}) => {
        const url = typeof req === "string" ? req : String(req?.url || "")
        const method = (typeof req === "object" && req?.method) || opts?.method || "GET"
        const u = new URL(url)
        calls.push(`${method} ${u.pathname}${u.searchParams.get("pdir_fid") ? `?pdir=${u.searchParams.get("pdir_fid")}` : ""}`)

        if (u.pathname.endsWith("/share/sharepage/token")) {
          return jsonResp(
            { code: 0, data: { stoken: "stk_ok", title: "华尔街之狼 (2013)" } },
            { setCookies: ["__puus=rotated_tok; Path=/"] }
          )
        }
        if (u.pathname.endsWith("/share/sharepage/detail")) {
          const pdir = u.searchParams.get("pdir_fid")
          if (mode === "empty_shell") {
            if (pdir === "0") {
              return jsonResp({
                code: 0,
                data: { list: [{ fid: "sub_empty", file_name: "华尔街之狼", dir: true, share_fid_token: "t_sub" }] },
              })
            }
            return jsonResp({
              code: 0,
              data: { list: [{ fid: "ad1", file_name: "关注公众号.png", dir: false, size: 12000 }] },
            })
          }
          if (mode === "bait") {
            return jsonResp({
              code: 0,
              data: {
                list: [{ fid: "bait1", file_name: "M.Butterfly.1993.1080p.mp4", dir: false, size: 4e9, share_fid_token: "t_b" }],
              },
            })
          }
          return jsonResp({
            code: 0,
            data: {
              list: [
                {
                  fid: "ok1",
                  file_name: "The.Wolf.of.Wall.Street.2013.2160p.mkv",
                  dir: false,
                  size: 10 * 1024 ** 3,
                  share_fid_token: "t_ok1",
                },
              ],
            },
          })
        }
        if (u.pathname.endsWith("/member")) {
          if (mode === "low_space") {
            return jsonResp({
              code: 0,
              data: { total_capacity: 100 * 1024 ** 3, use_capacity: 98 * 1024 ** 3 },
            })
          }
          return jsonResp({
            code: 0,
            data: { total_capacity: 6 * 1024 ** 4, use_capacity: 1 * 1024 ** 4 },
          })
        }
        if (u.pathname.endsWith("/file/sort")) {
          return jsonResp({ code: 0, data: { list: [] } })
        }
        if (u.pathname.endsWith("/file") && method === "POST") {
          const body = typeof req === "object" ? req.body : opts.body
          const name = body?.file_name || ""
          return jsonResp({ code: 0, data: { fid: name === "懒猫影视转存" ? "root_q" : "sub_q_new" } })
        }
        if (u.pathname.endsWith("/share/sharepage/save")) {
          return jsonResp({ code: 0, data: { task_id: "tk_fail" } })
        }
        if (u.pathname.endsWith("/task")) {
          pollTicks += 1
          if (pollTicks === 1) {
            throw new Error("transient network blip")
          }
          return jsonResp({ code: 0, data: { status: 3, error_msg: "保存失败：触发未知错误" } })
        }
        if (u.pathname.endsWith("/file/delete")) {
          return jsonResp({ code: 0, data: {} })
        }
        throw new Error(`Unexpected URL: ${url}`)
      }
      if (Array.isArray(reqOrBatch)) return Promise.all(reqOrBatch.map((r) => handleOne(r)))
      return handleOne(reqOrBatch, init)
    },
  }

  try {
    // 1. Nested empty-shell share blocked pre-transfer without creating folders or saving
    mode = "empty_shell"
    calls.length = 0
    await assert.rejects(
      () =>
        transferQuarkShare(
          { cookie: "kps=1" },
          { shareId: "qempty1234", password: "", rootDirName: "懒猫影视转存", title: "华尔街之狼 (2013)" }
        ),
      /可能已被清理为空目录/
    )
    assert.ok(!calls.some((c) => c.includes("/file ") || c.includes("/share/sharepage/save")))
    assert.ok(updatedCookie.includes("__puus=rotated_tok"), "Set-Cookie should be persisted")

    // 2. Wrong-movie bait rejected pre-transfer
    mode = "bait"
    calls.length = 0
    await assert.rejects(
      () =>
        transferQuarkShare(
          { cookie: "kps=1" },
          { shareId: "qbait1234", password: "", rootDirName: "懒猫影视转存", title: "华尔街之狼 (2013)" }
        ),
      /M\.Butterfly\.1993\.1080p\.mp4.*不匹配/
    )
    assert.ok(!calls.some((c) => c.includes("/share/sharepage/save")))

    // 3. Space pre-check rejects before creating folders or saving
    mode = "low_space"
    calls.length = 0
    await assert.rejects(
      () =>
        transferQuarkShare(
          { cookie: "kps=1" },
          { shareId: "qspace1234", password: "", rootDirName: "懒猫影视转存", title: "华尔街之狼 (2013)" }
        ),
      /夸克网盘剩余空间不足.*至少需要 10\.0GB.*仅剩 2\.00GB/
    )
    assert.ok(!calls.some((c) => c.includes("/share/sharepage/save")))

    // 4. Task polling tolerates transient tick blip, surfaces error_msg, and deletes empty created subfolder
    mode = "task_fail"
    calls.length = 0
    pollTicks = 0
    await assert.rejects(
      () =>
        transferQuarkShare(
          { cookie: "kps=1" },
          { shareId: "qfail1234", password: "", rootDirName: "懒猫影视转存", title: "华尔街之狼 (2013)" }
        ),
      /触发未知错误/
    )
    assert.equal(pollTicks, 2, "must survive transient poll error on tick 1")
    assert.ok(calls.some((c) => c.startsWith("POST /1/clouddrive/file/delete")), "must delete empty target folder on failure")
  } finally {
    setQuarkCookieUpdater(null)
    globalThis.host = savedHost
  }
})

test("115 pre-checks space, handles errno 20019, and tolerates unreadable nested subdirs", async () => {
  const savedHost = globalThis.host
  let mode = "low_space"
  let receiveCalled = false

  globalThis.host = {
    sleep() {},
    async fetch(url) {
      const u = new URL(String(url))
      if (u.pathname.endsWith("/share/snap")) {
        return jsonResp({
          state: true,
          data: {
            shareinfo: { share_state: 1, share_title: "沙丘2" },
            list: [{ fid: "f1", fc: "1", n: "Dune.Part.Two.2024.mkv", s: 25 * 1024 ** 3 }],
          },
        })
      }
      if (u.pathname.endsWith("/files/index_info")) {
        if (mode === "low_space") {
          return jsonResp({
            state: true,
            data: {
              space_info: {
                all_total: { size: 100 * 1024 ** 3 },
                all_use: { size: 95 * 1024 ** 3 },
                all_remain: { size: 5 * 1024 ** 3 },
              },
            },
          })
        }
        return jsonResp({
          state: true,
          data: {
            space_info: {
              all_total: { size: 1000 * 1024 ** 3 },
              all_use: { size: 100 * 1024 ** 3 },
              all_remain: { size: 900 * 1024 ** 3 },
            },
          },
        })
      }
      if (u.pathname.endsWith("/files/add")) {
        return jsonResp({ state: true, cid: "cid_target" })
      }
      if (u.pathname.includes("/ufile/files") || u.pathname.endsWith("/files")) {
        const cid = u.searchParams.get("cid")
        if (cid === "cid_bad_sub") {
          return jsonResp({ state: false, error: "forbidden" }, { ok: false, status: 403 })
        }
        if (cid === "cid_root_tree") {
          return jsonResp({
            state: true,
            data: [
              { fc: "0", cid: "cid_bad_sub", n: "损坏子目录" },
              { fc: "1", fid: "ok_f", pc: "pc_ok", n: "Movie.mkv", s: 5e9 },
            ],
          })
        }
        return jsonResp({ state: true, data: [] })
      }
      if (u.pathname.endsWith("/share/receive")) {
        receiveCalled = true
        return jsonResp({ state: false, errno: 20019, error: "quota exceeded" })
      }
      throw new Error(`Unexpected 115 URL: ${url}`)
    },
  }

  try {
    await assert.rejects(
      () => transferPan115Share({ cookie: "UID=1_A1_1; CID=1; SEID=1" }, { shareId: "swspace1", rootDirName: "懒猫影视转存" }),
      /115 网盘剩余空间不足.*至少需要 25\.0GB.*仅剩 5\.00GB/
    )
    assert.equal(receiveCalled, false)

    mode = "errno_20019"
    await assert.rejects(
      () => transferPan115Share({ cookie: "UID=1_A1_1; CID=1; SEID=1" }, { shareId: "swspace2", rootDirName: "懒猫影视转存" }),
      /115 网盘剩余空间不足/
    )
    assert.equal(receiveCalled, true)

    const listed = await listPan115FilesRecursive({ cookie: "UID=1_A1_1" }, "cid_root_tree")
    assert.equal(listed.length, 1)
    assert.equal(listed[0].fid, "pc_ok")
  } finally {
    globalThis.host = savedHost
  }
})

test("Guangya falls back to VOD download URL for non-VIP large files and formats space errors", async () => {
  const savedHost = globalThis.host
  globalThis.host = {
    sleep() {},
    async fetch(url) {
      const u = new URL(String(url))
      if (u.pathname.endsWith("/get_res_download_url")) {
        return jsonResp({ msg: "网页端非会员下载文件大小超过限制", data: {} })
      }
      if (u.pathname.endsWith("/file/get_file_detail")) {
        return jsonResp({ data: { fileInfo: { fileId: "gy_big_1", gcid: "GCID_ABC123" } } })
      }
      if (u.pathname.endsWith("/file/get_vod_download_url")) {
        return jsonResp({ data: { signedURL: "https://vod.guangyacdn.com/stream/gy_big_1.mkv" } })
      }
      if (u.pathname.endsWith("/get_share_access_token")) {
        return jsonResp({ data: { accessToken: "gy_st", shareName: "测试影片" } })
      }
      if (u.pathname.endsWith("/get_share_page_files_list")) {
        return jsonResp({ data: { list: [{ fileId: "sf1", fileName: "test.mkv", fileSize: 5e9, isDir: false }] } })
      }
      if (u.pathname.endsWith("/file/get_file_list")) {
        return jsonResp({ data: { list: [] } })
      }
      if (u.pathname.endsWith("/file/create_dir")) {
        return jsonResp({ data: { fileId: "gy_dir_1" } })
      }
      if (u.pathname.endsWith("/restore_share")) {
        return jsonResp({ msg: "云盘空间不足" })
      }
      throw new Error(`Unexpected Guangya URL: ${url}`)
    },
  }

  try {
    const res = await getGuangyaDownloadUrl({ accessToken: "tok_1" }, "gy_big_1")
    assert.equal(res.url, "https://vod.guangyacdn.com/stream/gy_big_1.mkv")

    await assert.rejects(
      () =>
        transferGuangyaShare(
          { accessToken: "tok_1", totalBytes: 50 * 1024 ** 3, usedBytes: 49 * 1024 ** 3 },
          { shareId: "gysp1", rootDirName: "懒猫影视转存" }
        ),
      /光鸭云盘剩余空间不足.*仅剩 1\.00GB/
    )
  } finally {
    globalThis.host = savedHost
  }
})

test("Search interleaves TG drives, integrates aipan.me detail + alias expansion, verifies links live, and rescues 0-alive via Latin title", async () => {
  // 1. Default TG channels must interleave Quark, 115, and Guangya in Wave 1
  const top6 = DEFAULT_TG_CHANNELS.slice(0, 6)
  assert.ok(top6.includes("Quark_Movies"), "Quark channel must appear in Wave 1")
  assert.ok(top6.includes("Lsp115"), "115 channel must appear in Wave 1")
  assert.ok(top6.includes("regengguangya"), "Guangya channel must appear in Wave 1")

  // 2. isVideoFilenameMismatch catches wrong-movie bait while sparing Chinese/English & generic filenames
  assert.equal(
    isVideoFilenameMismatch("M.Butterfly.1993.mp4", { title: "华尔街之狼", rawTitle: "华尔街之狼 (2013)", year: 2013 }),
    true
  )
  assert.equal(
    isVideoFilenameMismatch("Iron.Man.2008.2160p.mkv", { title: "钢铁侠", rawTitle: "钢铁侠 (2008)", year: 2008 }),
    false
  )
  assert.equal(
    isVideoFilenameMismatch("S01E01.mkv", { title: "华尔街之狼", rawTitle: "华尔街之狼 (2013)", year: 2013 }),
    false
  )

  const savedHost = globalThis.host
  const cacheMap = new Map()
  const requestedUrls = []
  let scenario = "aipan_alias"

  globalThis.host = {
    cache: {
      get: (k) => (cacheMap.has(k) ? { found: true, value: cacheMap.get(k) } : { found: false }),
      put: (k, v) => cacheMap.set(k, v),
    },
    kv: {
      get: () => ({ found: false }),
      set() {},
      delete() {},
    },
    log: { info() {}, warn() {}, error() {} },
    async fetch(reqOrBatch, opts = {}) {
      const handleOne = async (req, singleOpts = {}) => {
        const url = typeof req === "string" ? req : String(req?.url || "")
        const body = typeof req === "object" ? req.body : singleOpts?.body
        requestedUrls.push(url)
        const u = new URL(url)

        if (scenario === "aipan_alias") {
          if (u.hostname === "www.melost.cn") {
            const q = body?.q || ""
            if (q === "哪吒之魔童闹海") {
              return jsonResp({
                data: {
                  list: [
                    {
                      disk_name: "哪吒之魔童闹海 (2025) 4K REMUX",
                      link: "https://pan.quark.cn/s/nzalive111",
                      files: ["哪吒之魔童闹海.2025.2160p.mkv"],
                      update_time: "2026-12-20 12:00:00",
                    },
                  ],
                },
              })
            }
            return jsonResp({
              data: {
                list: [
                  {
                    disk_name: "哪吒2 空壳分享",
                    link: "https://pan.quark.cn/s/nzempty222",
                    files: ["dir:哪吒2"],
                    update_time: "2026-12-21 12:00:00",
                  },
                ],
              },
            })
          }
          if (u.hostname === "www.aipan.me" && u.pathname === "/api/movies/search") {
            return jsonResp({
              movies: [
                { id: "mv_nz2", title: "哪吒之魔童闹海 Ne Zha 2", subtitle: "哪吒2", year: 2025, panKinds: ["quark", "115"] },
              ],
            })
          }
          if (u.hostname === "www.aipan.me" && u.pathname === "/api/movies/detail/mv_nz2") {
            return jsonResp({
              title: "哪吒之魔童闹海",
              year: 2025,
              panLinks: [
                { url: "https://115.com/s/swnz115live", passcode: "8888", title: "4K HDR", sizeLabel: "24GB" },
                { url: "https://115.com/s/swnz115dead", passcode: "1234", title: "1080P" },
              ],
            })
          }
          if (u.hostname === "wpys.cc" || u.hostname === "t.me") {
            return jsonResp({}, { ok: false, status: 404 })
          }
          if (u.hostname === "webapi.115.com" && u.pathname === "/share/snap") {
            const code = u.searchParams.get("share_code")
            if (code === "swnz115live") {
              return jsonResp({
                state: true,
                data: { shareinfo: { share_state: 1, share_title: "哪吒之魔童闹海 4K" }, list: [{ fid: "1", n: "a.mkv" }] },
              })
            }
            return jsonResp({ state: false, errno: 4100010, error: "分享已取消" })
          }
          if (u.hostname === "drive-pc.quark.cn" && u.pathname.endsWith("/share/sharepage/token")) {
            const pwdId = body?.pwd_id
            return jsonResp({ code: 0, data: { stoken: `st_${pwdId}`, title: "哪吒之魔童闹海" } })
          }
          if (u.hostname === "drive-pc.quark.cn" && u.pathname.endsWith("/share/sharepage/detail")) {
            const pwdId = u.searchParams.get("pwd_id")
            if (pwdId === "nzalive111") {
              return jsonResp({
                code: 0,
                data: { list: [{ fid: "v1", file_name: "哪吒之魔童闹海.2025.2160p.mkv", dir: false, size: 15e9 }] },
              })
            }
            return jsonResp({ code: 0, data: { list: [{ fid: "ad", file_name: "扫码.png", dir: false, size: 1000 }] } })
          }
        }

        if (scenario === "latin_rescue") {
          if (u.hostname === "www.melost.cn") {
            const q = body?.q || ""
            if (q === "Game of Thrones") {
              return jsonResp({
                data: {
                  list: [
                    {
                      disk_name: "X 全力油戏 4K 全8季",
                      link: "https://pan.quark.cn/s/gotlatinok",
                      files: ["Game.of.Thrones.S01E01.2160p.mkv"],
                      update_time: "2026-12-20 12:00:00",
                    },
                  ],
                },
              })
            }
            return jsonResp({
              data: {
                list: [
                  {
                    disk_name: "权力的游戏 4K 全集",
                    link: "https://pan.quark.cn/s/gotdead111",
                    files: ["dir:权力的游戏"],
                    update_time: "2026-12-21 12:00:00",
                  },
                ],
              },
            })
          }
          if (u.hostname === "drive-pc.quark.cn" && u.pathname.endsWith("/share/sharepage/token")) {
            const pwdId = body?.pwd_id
            if (pwdId === "gotdead111") {
              return jsonResp({ code: 41008, message: "分享已失效" })
            }
            return jsonResp({ code: 0, data: { stoken: "st_got", title: "X 权力的油戏" } })
          }
          if (u.hostname === "drive-pc.quark.cn" && u.pathname.endsWith("/share/sharepage/detail")) {
            return jsonResp({
              code: 0,
              data: { list: [{ fid: "g1", file_name: "Game.of.Thrones.S01E01.2160p.mkv", dir: false, size: 4e9 }] },
            })
          }
          return jsonResp({}, { ok: false, status: 404 })
        }

        return jsonResp({}, { ok: false, status: 404 })
      }
      if (Array.isArray(reqOrBatch)) return Promise.all(reqOrBatch.map((r) => handleOne(r)))
      return handleOne(reqOrBatch, opts)
    },
  }

  try {
    // Scenario A: aipan.me detail (/api/movies/detail/:id) + expanded query + live verification drops empty-shell Quark & dead 115
    scenario = "aipan_alias"
    const resA = await searchCloudResources({
      keyword: "哪吒2",
      enableMelost: true,
      enableTelegram: false,
      verifyShares: true,
    })
    assert.ok(
      requestedUrls.some((u) => u.includes("/api/movies/detail/mv_nz2")),
      "must call aipan.me /api/movies/detail/:id"
    )
    const keysA = resA.items.map((it) => it.shareKey)
    assert.ok(keysA.includes("quark:nzalive111"), "expanded alias Melost live Quark share should be included")
    assert.ok(keysA.includes("115:swnz115live"), "aipan.me live 115 share should be included")
    assert.ok(!keysA.includes("quark:nzempty222"), "empty-shell Quark share must be filtered out by live verification")
    assert.ok(!keysA.includes("115:swnz115dead"), "dead 115 share must be filtered out by live verification")
    assert.ok(resA.items.every((it) => it.verified === true))

    // Scenario B: 0-alive Latin rescue + anti-censorship obfuscated title annotation
    scenario = "latin_rescue"
    requestedUrls.length = 0
    const resB = await searchCloudResources({
      keyword: "权力的游戏",
      enableMelost: true,
      enableTelegram: false,
      verifyShares: true,
      resolvedMedia: {
        title: "权力的游戏",
        originalTitle: "Game of Thrones",
        mediaType: "tv",
        year: 2011,
      },
    })
    assert.equal(resB.items.length, 1)
    assert.equal(resB.items[0].shareKey, "quark:gotlatinok")
    assert.equal(resB.items[0].verified, true)
    assert.ok(
      resB.items[0].title.includes("权力的游戏"),
      `obfuscated title should be annotated with clean title, got: ${resB.items[0].title}`
    )
  } finally {
    globalThis.host = savedHost
  }
})

test("Balanced per-drive early-stop does not starve Quark TG channels when Melost returns 35+ 115-only hits", async () => {
  const savedHost = globalThis.host
  const fetchedChannels = []
  globalThis.host = {
    kv: { get: () => ({ found: false }), set() {}, delete() {} },
    log: { info() {}, warn() {}, error() {} },
    async fetch(reqOrBatch) {
      const handleOne = async (req) => {
        const url = typeof req === "string" ? req : String(req?.url || "")
        const u = new URL(url)
        if (u.hostname === "www.melost.cn") {
          const list = Array.from({ length: 35 }, (_, idx) => ({
            disk_name: `测试电影 (2025) 4K #${idx + 1}`,
            link: `https://115.com/s/swflood${idx + 1}`,
            files: [`Test.Movie.2025.${idx + 1}.mkv`],
            update_time: "2026-12-20 12:00:00",
          }))
          return jsonResp({ data: { list } })
        }
        if (u.hostname === "t.me") {
          const ch = u.pathname.replace(/^\/s\//, "")
          fetchedChannels.push(ch)
          if (ch === "QukanMovie") {
            return {
              ok: true,
              status: 200,
              async text() {
                return `<div class="tgme_widget_message_wrap"><div class="tgme_widget_message" data-post="QukanMovie/88"><div class="tgme_widget_message_text">测试电影 (2025) 4K<br>https://pan.quark.cn/s/qkfound88</div></div></div>`
              },
            }
          }
          return { ok: true, status: 200, async text() { return "" } }
        }
        return jsonResp({}, { ok: false, status: 404 })
      }
      if (Array.isArray(reqOrBatch)) return Promise.all(reqOrBatch.map(handleOne))
      return handleOne(reqOrBatch)
    },
  }

  try {
    const res = await searchCloudResources({
      keyword: "测试电影",
      enableMelost: true,
      enableTelegram: true,
      telegramChannels: [
        "Lsp115",
        "Channel_Shares_115",
        "vip115hot",
        "regeng115",
        "gimy115iso",
        "Quark_Movies",
        "QukanMovie",
      ],
    })
    assert.ok(fetchedChannels.includes("QukanMovie"), "Wave 2 must continue to QukanMovie even after 35 Melost 115 hits")
    assert.ok(res.items.some((it) => it.shareKey === "quark:qkfound88"))
  } finally {
    globalThis.host = savedHost
  }
})

test("Obfuscated CJK titles (云@边有G小卖部), regex variants, share text title/hash pwd, and Guangya JSON credentials work cleanly", async () => {
  // 1. Obfuscated CJK helpers
  assert.equal(isObfuscatedCjkTitle("云@边有G小卖部"), true)
  assert.equal(deobfuscateCjkText("云@边有G小卖部"), "云边有小卖部")
  assert.equal(isObfuscatedVariantOf("云@边有G小卖部", "云边有个小卖部"), true)
  assert.equal(isObfuscatedVariantOf("新-W-女-W", "新闻女王"), true)
  assert.equal(isObfuscatedVariantOf("云边有个小卖部", "云边有个小卖部"), false)
  assert.equal(isObfuscatedVariantOf("让子弹飞", "云边有个小卖部"), false)

  // 2. Peer-based de-obfuscation on substring search ("小卖部") normalizes "云@边有G小卖部" -> "云边有个小卖部"
  const peerItems = [
    { shareKey: "115:yb1", title: "云边有个小卖部 (2024) 4K", cleanTitle: "云边有个小卖部", driveType: "115" },
    { shareKey: "quark:yb2", title: "云@边有G小卖部 (2024) 4K", cleanTitle: "云@边有G小卖部", driveType: "quark" },
  ]
  annotateObfuscatedTitles(peerItems, "小卖部", null, [])
  assert.equal(peerItems[1].cleanTitle, "云边有个小卖部")
  assert.equal(peerItems[1].displayTitle, "云边有个小卖部")
  assert.ok(peerItems[1].title.includes("云边有个小卖部"))

  // 3. Fixed search regexes: no-space pinyin lead, embedded sequel digit, sequel range with 、/部+
  assert.ok(keywordRelevanceScore({ title: "D大佛普拉斯 (2017) 1080P" }, "大佛普拉斯") >= 800)
  assert.ok(keywordRelevanceScore({ title: "哪吒2之魔童闹海 (2025) 4K" }, "哪吒2") >= 800)
  assert.ok(keywordRelevanceScore({ title: "沙丘 1、2 合集 4K" }, "沙丘2") >= 700)
  assert.ok(keywordRelevanceScore({ title: "流浪地球 1部+2部 4K" }, "流浪地球2") >= 700)

  // 4. Share text extracts 「title」 and #提取码 fragment
  const parsedShare = parseShareLink("分享文件：「沙丘2 (2024)」 https://pan.quark.cn/s/abc12345#提取码:9xYz")
  assert.equal(parsedShare?.provider, "quark")
  assert.equal(parsedShare?.shareId, "abc12345")
  assert.equal(parsedShare?.password, "9xYz")
  assert.equal(parsedShare?.title, "沙丘2 (2024)")
  assert.equal(parsedShare?.rawUrl, "https://pan.quark.cn/s/abc12345")

  // 5. Guangya accepts pasted JSON credential blob
  const rawJson = JSON.stringify({ accessToken: "gy_access_token_abcdef123456", refreshToken: "gy_rt_123456", clientId: "cid_custom" })
  assert.equal(sanitizeManualCredential("guangya", rawJson), rawJson)
  const savedHost = globalThis.host
  let seenAuth = ""
  let seenClientId = ""
  globalThis.host = {
    async fetch(url, opts = {}) {
      seenAuth = opts?.headers?.Authorization || ""
      seenClientId = opts?.headers?.["X-Client-Id"] || ""
      return jsonResp({ id: "u_gy_json", nickname: "光鸭JSON用户" })
    },
  }
  try {
    const acc = await verifyGuangyaToken(rawJson)
    assert.equal(acc.nickname, "光鸭JSON用户")
    assert.equal(acc.clientId, "cid_custom")
    assert.equal(seenAuth, "Bearer gy_access_token_abcdef123456")
    assert.equal(seenClientId, "cid_custom")
  } finally {
    globalThis.host = savedHost
  }
})

test("Archive and ISO unplayable sources (title-level and 115 snap-level) are completely excluded from search results", async () => {
  const savedHost = globalThis.host
  const cacheMap = new Map()
  globalThis.host = {
    cache: {
      get: (k) => (cacheMap.has(k) ? { found: true, value: cacheMap.get(k) } : { found: false }),
      put: (k, v) => cacheMap.set(k, v),
    },
    kv: { get: () => ({ found: false }), set() {}, delete() {} },
    log: { info() {}, warn() {}, error() {} },
    async fetch(reqOrBatch) {
      const handleOne = async (req) => {
        const url = typeof req === "string" ? req : String(req?.url || "")
        const u = new URL(url)
        if (u.hostname === "www.melost.cn") {
          return jsonResp({
            data: {
              list: [
                {
                  disk_name: "云边有个小卖部 (2024) 4K",
                  link: "https://pan.quark.cn/s/ybplayable1",
                  files: ["云边有个小卖部.2024.2160p.mkv"],
                  update_time: "2026-08-04 12:00:00",
                },
                {
                  disk_name: "《带着小卖部到古代》(1)(1).zip",
                  link: "https://pan.quark.cn/s/ybarchive2",
                  files: ["dir:压缩包资源"],
                  update_time: "2026-11-16 12:00:00",
                },
                {
                  disk_name: "云边有个小卖部 (2024) BDISO 原盘",
                  link: "https://pan.quark.cn/s/ybiso3",
                  files: ["dir:原盘目录"],
                  update_time: "2026-08-05 12:00:00",
                },
                {
                  disk_name: "云边有个小卖部 (2024) 115资源",
                  link: "https://115cdn.com/s/swarchive4?password=abcd",
                  files: ["dir:115目录"],
                  update_time: "2026-08-06 12:00:00",
                },
              ],
            },
          })
        }
        if (u.hostname === "drive-pc.quark.cn" && u.pathname.includes("/share/sharepage/token")) {
          return jsonResp({ code: 0, data: { stoken: "st_ok", title: "云边有个小卖部" } })
        }
        if (u.hostname === "drive-pc.quark.cn" && u.pathname.includes("/share/sharepage/detail")) {
          return jsonResp({
            code: 0,
            data: { list: [{ fid: "v1", file_name: "云边有个小卖部.2024.2160p.mkv", dir: false, size: 4e9 }] },
          })
        }
        if (u.hostname === "webapi.115.com" && u.pathname === "/share/snap") {
          return jsonResp({
            state: true,
            data: {
              shareinfo: { share_title: "云边有个小卖部", share_state: 1, forbid_reason: "", have_vio_file: 0 },
              list: [{ fid: "f_zip", n: "云边有个小卖部.rar", ico: "rar", s: 2e9 }],
            },
          })
        }
        return jsonResp({})
      }
      if (Array.isArray(reqOrBatch)) return Promise.all(reqOrBatch.map(handleOne))
      return handleOne(reqOrBatch)
    },
  }

  try {
    const res = await searchCloudResources({
      keyword: "小卖部",
      enableMelost: true,
      enableTelegram: false,
      verifyShares: true,
    })
    assert.deepEqual(
      res.items.map((i) => i.shareId),
      ["ybplayable1"],
      "title-level archive/ISO and 115 snap-detected archive shares must all be excluded"
    )
    assert.equal(res.items.some((i) => Boolean(i.warning)), false)
  } finally {
    globalThis.host = savedHost
  }
})
