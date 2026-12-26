import { build } from "esbuild"
import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"
import { fileURLToPath } from "node:url"

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const DIST = path.join(ROOT, "dist")
fs.mkdirSync(DIST, { recursive: true })

const TRACKED = [
  "sonner", "cmdk", "input-otp", "@number-flow/react", "number-flow",
  "embla-carousel", "embla-carousel-react", "@dnd-kit/core", "@dnd-kit/sortable",
  "@dnd-kit/utilities", "react-day-picker", "react-dropzone", "@tanstack/react-table",
  "@floating-ui/react", "react", "react-dom",
]

function readVer(p) {
  const pkgPath = path.join(ROOT, "node_modules", ...p.split("/"), "package.json")
  return JSON.parse(fs.readFileSync(pkgPath, "utf8")).version
}

const libs = {}
for (const p of TRACKED) libs[p] = readVer(p)

const rawOut = path.join(DIST, "hub.raw.js")
await build({
  absWorkingDir: ROOT,
  entryPoints: [path.join(ROOT, "src", "hub.tsx")],
  outfile: rawOut,
  bundle: true,
  minify: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  jsx: "automatic",
  loader: { ".css": "text" },
  logLevel: "info",
})

const rawJs = fs.readFileSync(rawOut, "utf8").replaceAll("</script", "<\\/script")
const hashHex = crypto.createHash("sha256").update(rawJs, "utf8").digest("hex")
const now = new Date()
const stamp = now.toISOString().replace(/[-:TZ.]/g, "").slice(0, 14)
const manifest = {
  schema: 1,
  apiVersion: 1,
  buildId: `${stamp}-${hashHex.slice(0, 8)}`,
  builtAt: now.toISOString(),
  libs,
  bytes: 0,
  sha256: hashHex,
  hashScope: "payload",
  bundlePath: "dist/hub.js",
  bundleUrl: "https://raw.githubusercontent.com/vvvvvveng/scripting-ui-hub/main/dist/hub.js",
}
for (let i = 0; i < 5; i++) {
  const prefix = "window.__UICENTER_MANIFEST__=" + JSON.stringify(manifest) + ";\n"
  const total = Buffer.byteLength(prefix + rawJs, "utf8")
  if (manifest.bytes === total) break
  manifest.bytes = total
}
const finalJs = "window.__UICENTER_MANIFEST__=" + JSON.stringify(manifest) + ";\n" + rawJs
fs.writeFileSync(path.join(DIST, "hub.js"), finalJs, "utf8")
fs.unlinkSync(rawOut)
fs.writeFileSync(path.join(DIST, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8")
console.log("Built dist/hub.js", manifest.buildId, manifest.bytes, "bytes")
