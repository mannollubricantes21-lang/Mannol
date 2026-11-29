#!/usr/bin/env node
// Sube la versión en TODOS los sitios a la vez (antes se hacía a mano y se desincronizaba):
//   package.json · js/version.js · sw.js (SW_STAMP) · ?v= de index.html y admin.html
// Uso: node scripts/bump-version.mjs 5.45.0      (o: npm run bump -- 5.45.0)
// SW_STAMP hace que sw.js cambie de bytes en cada versión, así TODOS los navegadores
// detectan el service worker nuevo (no dependen de que vigilen los módulos importados).
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version || "")) {
  console.error("Uso: node scripts/bump-version.mjs X.Y.Z");
  process.exit(1);
}
const today = new Date().toISOString().slice(0, 10);

const edit = (file, fn) => {
  const p = resolve(ROOT, file);
  const before = readFileSync(p, "utf8");
  const after = fn(before);
  if (after === before) console.warn(`(sin cambios) ${file}`);
  writeFileSync(p, after);
};

edit("package.json", (s) => s.replace(/("version":\s*")[^"]+(")/, `$1${version}$2`));
edit("js/version.js", (s) =>
  s.replace(/(APP_VERSION = ")[^"]+(")/, `$1${version}$2`).replace(/(APP_BUILD = ")[^"]+(")/, `$1${today}$2`));
edit("sw.js", (s) => s.replace(/(const SW_STAMP = ")[^"]+(")/, `$1${version}$2`));
for (const f of ["index.html", "admin.html"]) edit(f, (s) => s.replace(/(\.css\?v=)[\d.]+/g, `$1${version}`));
console.log(`Versión ${version} (${today}) aplicada.`);
