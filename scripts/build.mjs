import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import vm from "node:vm"
import * as esbuild from "esbuild"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, "..")
const DIST = path.join(ROOT, "dist")

function verifyBackendBundle(outfile) {
  const code = fs.readFileSync(outfile, "utf8")
  const wrapped = `(function() {\n  const module = { exports: {} };\n  const exports = module.exports;\n${code}\n  return module.exports;\n});`
  new vm.Script(wrapped, { filename: outfile })
}

function validateCloudManifest() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "plugin.json"), "utf8"))
  if (manifest.apiVersion !== "2.0") {
    throw new Error("plugin.json must declare apiVersion 2.0")
  }
  for (const required of ["network", "background", "home:write", "media:read", "library:manage"]) {
    if (!manifest.permissions?.includes(required)) {
      throw new Error(`missing required permission: ${required}`)
    }
  }
  if (!manifest.contributes?.serve?.some((s) => s.route === "stream" && s.auth === "signed")) {
    throw new Error("missing signed stream serve route")
  }
  return manifest
}

function verifyBuiltArtifacts(manifest) {
  const backendPath = path.join(ROOT, manifest.runtime.backend)
  const uiPath = path.join(ROOT, manifest.runtime.frontend.entry)

  verifyBackendBundle(backendPath)
  const backendCode = fs.readFileSync(backendPath, "utf8")
  if (/host\.ext\.userHome\b/.test(backendCode)) {
    throw new Error("dist/backend.js must use host.userHome instead of deprecated host.ext.userHome")
  }
  if (/host\.qrcode\b/.test(backendCode)) {
    throw new Error("dist/backend.js must not reference removed host.qrcode")
  }
  if (/host\.fetch\.all\b/.test(backendCode)) {
    throw new Error("dist/backend.js must not reference removed host.fetch.all")
  }
  if (/host\.serve\.revoke\b/.test(backendCode)) {
    throw new Error("dist/backend.js must not reference removed host.serve.revoke")
  }

  const uiCode = fs.readFileSync(uiPath, "utf8")
  if (!/\bexport\s*\{[^}]*\bregister\b/.test(uiCode) && !/^export\s+function\s+register\b/m.test(uiCode)) {
    throw new Error("dist/ui.mjs must export register(ctx)")
  }
  if (/from\s+["']\./.test(uiCode)) {
    throw new Error("dist/ui.mjs must NOT contain relative imports")
  }

  for (const rel of [manifest.runtime.backend, manifest.runtime.frontend.entry, manifest.runtime.frontend.style]) {
    if (!fs.existsSync(path.join(ROOT, rel))) {
      throw new Error(`Missing built artifact declared in plugin.json: ${rel}`)
    }
  }
}

async function main() {
  fs.mkdirSync(DIST, { recursive: true })
  const manifest = validateCloudManifest()

  await esbuild.build({
    entryPoints: [path.join(ROOT, "src/backend.mjs")],
    outfile: path.join(ROOT, manifest.runtime.backend),
    bundle: true,
    format: "cjs",
    platform: "neutral",
    mainFields: ["module", "main"],
    conditions: ["import", "default"],
    target: ["es2022"],
    charset: "utf8",
    legalComments: "none",
  })

  await esbuild.build({
    entryPoints: [path.join(ROOT, "src/ui.mjs")],
    outfile: path.join(ROOT, manifest.runtime.frontend.entry),
    bundle: true,
    format: "esm",
    platform: "browser",
    target: ["es2022"],
    charset: "utf8",
    external: ["vue"],
    legalComments: "none",
  })

  fs.copyFileSync(path.join(ROOT, "src/style.css"), path.join(DIST, "style.css"))

  verifyBuiltArtifacts(manifest)
  console.log("Built lzc-movie-cloud -> dist/{backend.js,ui.mjs,style.css}")
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
