#!/usr/bin/env node
// Sube la versión en TODOS los sitios a la vez (antes se hacía a mano y se desincronizaba):
//   package.json · js/version.js (versión, build, hash) · sw.js (SW_STAMP y SW_HASH)
//   · ?v= de index.html y admin.html
//
// Dos modos:
//   node scripts/bump-version.mjs 5.45.0   → bump manual a esa versión (hash → "dev")
//   node scripts/bump-version.mjs --auto   → modo CI (GitHub Actions): sube el patch
//     automáticamente (5.44.0 → 5.44.1), estampa el hash del commit en APP_HASH/SW_HASH
//     y la fecha del día en APP_BUILD. Así NADIE edita la versión a mano.
//
// SW_STAMP hace que sw.js cambie de bytes en cada versión y SW_HASH en cada push,
// así TODOS los navegadores detectan el service worker nuevo.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const shortSha = () => {
  try {
    return execSync("git rev-parse --short HEAD", { cwd: ROOT, encoding: "utf8" }).trim() || "dev";
  } catch {
    return "dev"; // fuera de un repo git (p. ej. el zip fuente)
  }
};

let version;
let hash;
let buildDate = new Date().toISOString().slice(0, 10);

if (process.argv[2] === "--auto") {
  // Modo CI: patch +1 sobre la versión actual de package.json + hash del commit
  const pkg = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8"));
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(pkg.version || "");
  if (!m) {
    console.error(`package.json tiene una versión no semver: "${pkg.version}"`);
    process.exit(1);
  }
  version = `${m[1]}.${m[2]}.${Number(m[3]) + 1}`;
  hash = shortSha();
} else {
  version = process.argv[2];
  if (!/^\d+\.\d+\.\d+$/.test(version || "")) {
    console.error("Uso: node scripts/bump-version.mjs X.Y.Z   (o: --auto)");
    process.exit(1);
  }
  hash = "dev";
}

const edit = (file, fn) => {
  const p = resolve(ROOT, file);
  const before = readFileSync(p, "utf8");
  const after = fn(before);
  if (after === before) console.warn(`(sin cambios) ${file}`);
  writeFileSync(p, after);
};

edit("package.json", (s) => s.replace(/("version":\s*")[^"]+(")/, `$1${version}$2`));
edit("js/version.js", (s) =>
  s
    .replace(/(APP_VERSION = ")[^"]+(")/, `$1${version}$2`)
    .replace(/(APP_BUILD = ")[^"]+(")/, `$1${buildDate}$2`)
    .replace(/(APP_HASH = ")[^"]*(")/, `$1${hash}$2`));
edit("sw.js", (s) =>
  s
    .replace(/(const SW_STAMP = ")[^"]+(")/, `$1${version}$2`)
    .replace(/(const SW_HASH = ")[^"]*(")/, `$1${hash}$2`));
for (const f of ["index.html", "admin.html"]) edit(f, (s) => s.replace(/(\.css\?v=)[\d.]+/g, `$1${version}`));
console.log(`Versión ${version} (${buildDate}) · hash ${hash} aplicada.`);
