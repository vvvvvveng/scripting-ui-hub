import fs from "node:fs"
import { execSync } from "node:child_process"

const force = process.argv.includes("--force")
const tracked = [
  "sonner", "cmdk", "input-otp", "@number-flow/react", "embla-carousel-react",
  "@dnd-kit/core", "@dnd-kit/sortable", "@dnd-kit/utilities",
  "react-day-picker", "react-dropzone", "@tanstack/react-table", "@floating-ui/react",
]

const prev = JSON.parse(fs.readFileSync("dist/manifest.json", "utf8"))
const latest = {}
for (const pkg of tracked) {
  const url = "https://registry.npmjs.org/" + encodeURIComponent(pkg).replace("%40", "@") + "/latest"
  const res = await fetch(url, { headers: { "User-Agent": "scripting-ui-hub-ci/1.0" } })
  if (!res.ok) throw new Error(`npm registry failed for ${pkg}: HTTP ${res.status}`)
  const data = await res.json()
  latest[pkg] = data.version
}

const diffs = {}
for (const pkg of tracked) {
  const current = prev.libs?.[pkg]
  if (current !== latest[pkg]) diffs[pkg] = { from: current || null, to: latest[pkg] }
}
const changed = force || Object.keys(diffs).length > 0
if (changed) {
  const pkgJson = JSON.parse(fs.readFileSync("package.json", "utf8"))
  for (const pkg of tracked) {
    pkgJson.dependencies[pkg] = latest[pkg]
  }
  fs.writeFileSync("package.json", JSON.stringify(pkgJson, null, 2) + "\n")
  const specs = tracked.map(p => `${p}@${latest[p]}`)
  execSync(`npm install --no-audit --no-fund ${specs.map(s => `"${s}"`).join(" ")}`, { stdio: "inherit" })
  execSync("node build.mjs", { stdio: "inherit" })
}
const result = { checkedAt: new Date().toISOString(), changed, forced: force, diffs, npmLatest: latest, buildId: JSON.parse(fs.readFileSync("dist/manifest.json", "utf8")).buildId }
fs.writeFileSync("dist/last-check.json", JSON.stringify(result, null, 2) + "\n")
console.log(JSON.stringify(result, null, 2))
