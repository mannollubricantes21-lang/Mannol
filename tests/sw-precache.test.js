// =====================================================
// Tests v5.48.0 (Fase 3): el MODO AVIÓN funciona en cada vista
//  · Todo módulo que app.js/admin-app.js cargan ESTÁTICAMENTE está en el
//    precache de instalación (core) — la app abre sin conexión.
//  · Todo módulo alcanzable (estático + dinámico) está en core ∪ alguna
//    lista de rol (precache al iniciar sesión) o se guarda al primer uso.
//  · Por ROL: las vistas del rol y sus dependencias están en SU lista
//    (precache garantizado aunque nunca haya abierto la vista).
// =====================================================
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname, relative } from "node:path";
import { CORE_ASSETS, ROLE_ASSETS } from "../js/precache-plan.js";

const ROOT = resolve(__dirname, "..");
const sw = readFileSync(resolve(ROOT, "sw.js"), "utf8");
// lo que el SW lista literal (casco: html/css/fuentes/iconos) + el core
const shell = new Set([...sw.matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]));
const precached = new Set([...shell, ...CORE_ASSETS]);
const OPTIONAL = new Set(["js/github-config.js", "js/supabase-config.js", "js/github-config.example.js", "js/supabase-config.example.js"]);
const ALL_ROLES = Object.values(ROLE_ASSETS).flat();

function importsOf(file) {
  const src = readFileSync(file, "utf8");
  const out = [];
  for (const m of src.matchAll(/^\s*(?:import|export)\s[^;]*?from\s+["'](\.{1,2}\/[^"']+)["']/gm)) out.push({ spec: m[1], dynamic: false });
  for (const m of src.matchAll(/^\s*import\s+["'](\.{1,2}\/[^"']+)["']/gm)) out.push({ spec: m[1], dynamic: false });
  for (const m of src.matchAll(/import\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g)) out.push({ spec: m[1], dynamic: true });
  return out.map((x) => ({ ...x, abs: resolve(dirname(file), x.spec) }));
}

function graph(entry, { dynamic }) {
  const seen = new Set();
  const stack = [resolve(ROOT, entry)];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    if (!existsSync(f) || !f.endsWith(".js")) continue;
    stack.push(...importsOf(f).filter((x) => (dynamic ? true : !x.dynamic)).map((x) => x.abs));
  }
  return [...seen].map((f) => relative(ROOT, f).split("\\").join("/"));
}

const REL_ROLE_VIEWS = {
  admin: ["js/views/sales.js", "js/views/stock.js", "js/views/team-status.js", "js/views/managers.js", "js/views/sales-history.js", "js/views/catalog.js", "js/views/commissions.js", "js/views/transfers.js", "js/views/users.js", "js/views/settings.js", "js/views/product-dialog.js", "js/views/wholesale-admin.js", "js/views/backup-admin.js", "js/views/error-panel.js"],
  gestor: ["js/views/sales.js", "js/views/stock.js", "js/views/team-status.js", "js/views/managers.js", "js/views/sales-history.js", "js/views/catalog.js"],
  vendedor: ["js/views/sales.js", "js/views/team-status.js", "js/views/managers.js", "js/views/sales-history.js"],
  warehouse: ["js/views/sales.js", "js/views/stock.js", "js/views/team-status.js", "js/views/managers.js", "js/views/sales-history.js", "js/views/transfers.js"],
  empleado_pin: ["js/views/sales.js", "js/views/stock.js", "js/views/sales-history.js", "js/views/team-status.js"],
};

describe("caché del service worker — casco y core", () => {
  for (const entry of ["js/app.js", "js/admin-app.js"]) {
    it(`${entry}: todo su grafo ESTÁTICO está precacheado (la app abre sin conexión)`, () => {
      const files = graph(resolve(ROOT, entry), { dynamic: false }).map((f) => f);
      expect(files.length).toBeGreaterThan(10);
      const missing = files.filter((f) => !precached.has(f) && !OPTIONAL.has(f));
      expect(missing).toEqual([]);
    });
  }

  it("el SW usa el plan por rol: importa precache-plan y atiende precache-role", () => {
    expect(sw).toMatch(/import \{ CORE_ASSETS \} from "\.\/js\/precache-plan\.js"/);
    expect(sw).toMatch(/precache-role/);
    expect(sw).toMatch(/INSTALL_ASSETS/);
    // ya no precachea las vistas perezosas una por una
    expect(sw).not.toMatch(/"\.\/js\/views\/sales\.js"/);
  });
});

describe("modo avión por vista (Fase 3)", () => {
  it("todo módulo alcanzable (estático + dinámico) está en core ∪ rol ∪ primer-uso", () => {
    const files = new Set([
      ...graph(resolve(ROOT, "js/app.js"), { dynamic: true }),
      ...graph(resolve(ROOT, "js/admin-app.js"), { dynamic: true }),
    ]);
    expect(files.size).toBeGreaterThan(40);
    const covered = new Set([...precached, ...ALL_ROLES]);
    const missing = [...files].filter((f) => !covered.has(f) && !OPTIONAL.has(f));
    // zxing.min.js se descarga al usarse y el SW lo guarda (fill on fetch)
    const FILL_ON_FETCH = new Set(["js/zxing.min.js"]);
    const hard = missing.filter((f) => !FILL_ON_FETCH.has(f));
    expect(hard).toEqual([]);
  });

  for (const [role, views] of Object.entries(REL_ROLE_VIEWS)) {
    it(`rol ${role}: sus vistas y dependencias están en SU lista de precache`, () => {
      const list = new Set(ROLE_ASSETS[role] || []);
      expect(list.size).toBeGreaterThan(0);
      const need = new Set();
      for (const v of views) for (const f of graph(resolve(ROOT, v), { dynamic: false })) need.add(f);
      const missing = [...need].filter((f) => !precached.has(f) && !list.has(f) && !OPTIONAL.has(f));
      expect(missing).toEqual([]);
    });
  }
});
