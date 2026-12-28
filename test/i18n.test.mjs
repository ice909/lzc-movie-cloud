import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import vm from "node:vm"
import { CLOUD_EN_TRANSLATIONS, localizeAccountDetail, localizeBackendMessage } from "../src/i18n.mjs"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

function loadBuiltUiRegister() {
  const uiBundle = fs.readFileSync(path.join(ROOT, "dist/ui.mjs"), "utf8")
  const uiNoImport = uiBundle
    .replace(/^import\s+\{[\s\S]*?\}\s+from\s+["']vue["'];?\s*/m, "")
    .replace(/\bexport\s*\{[^}]*\};?\s*$/m, "")
    .replace(/^export\s+default\s+register;?\s*$/m, "")
    .replace(/^export\s+function\s+register\b/m, "function register")

  const uiSandbox = {
    DOMException: globalThis.DOMException,
    Set,
    Map,
    clearTimeout,
    setTimeout,
    clearInterval,
    setInterval,
    Teleport: "Teleport",
    computed: (fn) => ({ get value() { return fn() } }),
    defineComponent: (def) => def,
    h: (type, props, children) => ({ type, props, children }),
    nextTick: async (cb) => { if (typeof cb === "function") cb() },
    onBeforeUnmount: () => {},
    onMounted: () => {},
    reactive: (obj) => obj,
    ref: (v) => ({ value: v }),
    watch: (_src, cb, opts) => { if (opts?.immediate) cb() },
  }
  vm.createContext(uiSandbox)
  return new vm.Script(`${uiNoImport}\nregister;`, { filename: "dist/ui.mjs" }).runInContext(uiSandbox)
}

function collectVNodeText(node) {
  if (node == null || typeof node === "boolean") return ""
  if (typeof node === "string" || typeof node === "number") return String(node)
  if (Array.isArray(node)) return node.map(collectVNodeText).join(" ")
  if (typeof node === "function") return collectVNodeText(node())
  if (typeof node === "object") {
    const parts = []
    if (node.props) {
      for (const k of ["title", "subtitle", "badge", "meta", "loadingText", "placeholder", "alt"]) {
        if (typeof node.props[k] === "string") parts.push(node.props[k])
      }
      if (Array.isArray(node.props.items)) {
        for (const item of node.props.items) {
          if (typeof item?.label === "string") parts.push(item.label)
        }
      }
    }
    if (node.children !== undefined) parts.push(collectVNodeText(node.children))
    return parts.join(" ")
  }
  return ""
}

test("cloud plugin registers complete English translations covering manifest, settings, and injected UI", async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "plugin.json"), "utf8"))
  assert.ok(CLOUD_EN_TRANSLATIONS["manifest.name"], "manifest.name must have English copy")
  assert.ok(CLOUD_EN_TRANSLATIONS["manifest.description"], "manifest.description must have English copy")
  assert.ok(CLOUD_EN_TRANSLATIONS[manifest.name], "raw manifest.name must have English copy")
  assert.ok(CLOUD_EN_TRANSLATIONS[manifest.description], "raw manifest.description must have English copy")

  for (const setting of manifest.settings || []) {
    assert.ok(
      CLOUD_EN_TRANSLATIONS[`settings.${setting.key}.label`],
      `missing English label for setting ${setting.key}`
    )
    if (setting.description) {
      assert.ok(
        CLOUD_EN_TRANSLATIONS[`settings.${setting.key}.description`],
        `missing English description for setting ${setting.key}`
      )
    }
  }

  let registeredBundles = null
  const translateEn = (key, params) => {
    const template = registeredBundles?.en?.[key] ?? key
    if (!params) return template
    return String(template).replace(/\{\{\s*([^}\s]+)\s*\}\}/g, (m, name) =>
      params[name] !== undefined && params[name] !== null ? String(params[name]) : m
    )
  }

  const openedDialogs = []
  const regFn = loadBuiltUiRegister()
  const reg = regFn({
    ui: {
      components: {
        PosterCard: { name: "PosterCard" },
        Button: { name: "Button" },
        Tabs: { name: "Tabs" },
        Textarea: { name: "Textarea" },
        Loading: { name: "Loading" },
        Progress: { name: "Progress" },
        Tag: { name: "Tag" },
      },
      registerTranslations(bundles) {
        registeredBundles = bundles
        return () => {}
      },
      t: translateEn,
      language: { value: "en" },
      openDialog(opts) {
        openedDialogs.push(opts)
        return { close() {} }
      },
      toast: { info() {}, success() {}, error() {}, warning() {} },
    },
    plugin: {
      async invoke(action) {
        if (action === "search") {
          return {
            items: [
              {
                id: "1",
                driveType: "quark",
                shareId: "abc",
                title: "Dune Part Two",
                year: 2024,
                tags: ["4K", "杜比视界", "中字"],
                size: "24.5 GB",
                sourceCount: 3,
              },
            ],
            total: 1,
            driveCounts: { all: 1, quark: 1, "115": 0, guangya: 0 },
            resolvedKeyword: "Dune",
            accounts: [
              {
                provider: "quark",
                loggedIn: true,
                nickname: "夸克用户",
                detail: "VIP 用户 · 1.2GB / 10TB",
                usedBytes: 1200000000,
                totalBytes: 10000000000000,
                freeBytes: 9998800000000,
                usagePercent: 1,
                lowSpace: false,
                updatedAt: 0,
              },
            ],
          }
        }
        return {}
      },
    },
  })

  assert.ok(registeredBundles?.en, "registerTranslations must be called with en bundle")

  const section = reg.searchSections[0]
  assert.equal(section.label, "Cloud Drive")
  assert.deepEqual(
    Array.from(section.filters[0].options, (o) => o.label),
    ["All", "Quark", "115", "Guangya"]
  )
  assert.deepEqual(
    Array.from(section.sorts, (s) => s.label),
    ["Recommended", "Latest"]
  )
  assert.equal(section.toolbarActions[0].label, "Sign in")
  assert.equal(section.emptyAction.label, "Manage Accounts")
  assert.match(section.emptyText, /^No cloud drive sources found/)

  const searchRes = await section.search({
    keyword: "Dune",
    page: 1,
    pageSize: 24,
    filters: { driveType: "all" },
    sort: "default",
  })
  assert.deepEqual(
    Array.from(searchRes.filterOptions.driveType, (o) => o.label),
    ["All", "Quark", "115", "Guangya"]
  )
  assert.equal(searchRes.toolbarActions[0].label, "Accounts 1/3")
  assert.equal(searchRes.notice, 'Searched by title "Dune"')

  // Verify poster card & list row English rendering
  const posterRender = section.previewItemComponent.setup({ item: searchRes.items[0], mode: "preview", isMobile: false })
  const posterText = collectVNodeText(posterRender())
  assert.ok(posterText.includes("Quark"))
  assert.ok(posterText.includes("3 sources"))

  const listRender = section.itemComponent.setup({ item: searchRes.items[0], isMobile: false })
  const listText = collectVNodeText(listRender())
  assert.ok(listText.includes("Quark"))
  assert.ok(listText.includes("Dolby Vision"))
  assert.ok(listText.includes("ZH Sub"))
  assert.ok(listText.includes("Save"))

  // Verify account dialog English rendering
  section.toolbarActions[0].onClick()
  assert.equal(openedDialogs.length, 1)
  assert.equal(openedDialogs[0].title, "Cloud Accounts")
  const dialogRender = openedDialogs[0].component.setup()
  const dialogVNode = dialogRender()
  const dialogText = collectVNodeText(dialogVNode)
  assert.ok(dialogText.includes("Quark Drive"))
  assert.ok(dialogText.includes("115 Drive"))
  assert.ok(dialogText.includes("Guangya Drive"))
  assert.ok(dialogText.includes("Signed in"))
  assert.ok(dialogText.includes("Provider"))
  assert.ok(dialogText.includes("Storage"))
  assert.ok(dialogText.includes("Refresh"))
  assert.ok(dialogText.includes("Sign Out"))
  assert.ok(dialogText.includes("Sync videos"))

  // Verify folder picker loading renders icon-only Loading without visible text
  const findVNode = (node, pred) => {
    if (!node || typeof node !== "object") return null
    if (Array.isArray(node)) {
      for (const child of node) {
        const hit = findVNode(child, pred)
        if (hit) return hit
      }
      return null
    }
    if (pred(node)) return node
    if (node.children) {
      const ch = typeof node.children === "function" ? node.children() : node.children
      return findVNode(ch, pred)
    }
    return null
  }
  const syncBtn = findVNode(
    dialogVNode,
    (n) => n.type?.name === "Button" && collectVNodeText(n).includes("Sync videos")
  )
  assert.ok(syncBtn?.props?.onClick, "Sync videos button must have onClick handler")
  syncBtn.props.onClick()
  const loadingFolderTree = dialogRender()
  const folderState = findVNode(
    loadingFolderTree,
    (n) => typeof n.props?.class === "string" && n.props.class.includes("cloud-folder-state")
  )
  assert.ok(folderState, "folder loading state must render")
  assert.equal(collectVNodeText(folderState).trim(), "", "folder loading must render icon only without visible text")
  assert.ok(
    findVNode(folderState, (n) => n.type?.name === "Loading"),
    "folder loading must include Loading icon component"
  )

  // Verify backend message & detail helpers
  assert.equal(localizeAccountDetail("VIP 用户 · 1.2GB / 10TB", translateEn), "VIP · 1.2GB / 10TB")
  assert.equal(
    localizeBackendMessage("该分享已失效，文件已被分享者删除", translateEn),
    "This share link has expired or was deleted by the owner"
  )
  assert.equal(
    localizeBackendMessage("账号未登录: 夸克网盘", translateEn),
    "Account not signed in: Quark Drive"
  )
  assert.equal(
    localizeBackendMessage("网盘搜索源暂时不可用（Melost HTTP 502）", translateEn),
    "Cloud search sources are temporarily unavailable (Melost HTTP 502)"
  )
  assert.equal(
    localizeBackendMessage("正在扫描目录 (2/5)：电影", translateEn),
    "Scanning folder (2/5): 电影"
  )
  assert.equal(
    localizeBackendMessage("正在同步 (3/10)：沙丘2", translateEn),
    "Syncing (3/10): 沙丘2"
  )
  assert.equal(
    localizeBackendMessage("夸克网盘中的同步文件已被删除，请重新同步目录后再播放", translateEn),
    "The synced file in Quark Drive was deleted. Please re-sync the folder before playing."
  )
})
