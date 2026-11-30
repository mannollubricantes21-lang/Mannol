// =====================================================
// Tests v5.48.0 (Fase 3): carga diferida de vistas + precache por rol
//  · dashboard.js ya NO importa las vistas estáticamente: cada pestaña trae
//    su módulo al abrir (import dinámico) con guard de generación.
//  · El interior del almacén (venta PIN) sigue ESTÁTICO: abre al instante.
//  · admin.js carga por import dinámico sus paneles externos.
//  · El plan (js/precache-plan.js) es la única fuente de verdad y la app
//    avisa al SW al iniciar sesión (notifyRolePrecache).
// =====================================================
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CORE_ASSETS, ROLE_ASSETS, rolePrecacheList, notifyRolePrecache } from "../js/precache-plan.js";

const ROOT = resolve(__dirname, "..");
const read = (p) => readFileSync(resolve(ROOT, p), "utf8");

describe("carga diferida en el dashboard del vendedor", () => {
  const dashboard = read("js/views/dashboard.js");

  it("las 10 vistas de pestaña son perezosas (import dinámico con guard)", () => {
    const lazyFiles = ["sales", "stock", "team-status", "sales-history", "managers", "commissions", "transfers", "catalog", "users", "settings"];
    for (const archivo of lazyFiles) {
      expect(dashboard, `falta ${archivo} en LAZY_VIEWS`).toMatch(new RegExp(`\\(\\) => import\\("\\./${archivo}\\.js"\\)`));
    }
    expect(dashboard).toMatch(/myGen !== viewGeneration/);
    expect(dashboard).toMatch(/async function renderActiveView/);
  });

  it("ya no importa las vistas estáticamente (ese era el peso del arranque)", () => {
    expect(dashboard).not.toMatch(/^import \{ mountSalesView \} from "\.\/sales\.js";$/m);
    expect(dashboard).not.toMatch(/^import \{ mountSettingsView \} from "\.\/settings\.js";$/m);
    expect(dashboard).not.toMatch(/^import \{ mountUsersView \} from "\.\/users\.js";$/m);
  });

  it("el interior del almacén (venta PIN) sigue ESTÁTICO — abre al instante sin conexión", () => {
    expect(dashboard).toMatch(/^import \{ mountWarehouseInterior, exitWarehouse \} from "\.\/warehouse-interior\.js";$/m);
    expect(dashboard).toMatch(/case "warehouse-interior": cleanup = mountWarehouseInterior\(content, navigate\); break;/);
  });

  it("un fallo de import avisa a la red de errores y ofrece reintentar", () => {
    expect(dashboard).toMatch(/recordError\(err, "runtime", "views\/dashboard\.js", 0\)/);
    expect(dashboard).toMatch(/para reintentar/);
  });
});

describe("carga diferida en el panel admin", () => {
  const admin = read("js/views/admin.js");

  it("los paneles externos van por import dinámico (admin.html arranca más ligero)", () => {
    expect(admin).toMatch(/const \{ mountWholesalePanel \} = await import\("\.\/wholesale-admin\.js"\)/);
    expect(admin).toMatch(/const \{ mountBackupPanel \} = await import\("\.\/backup-admin\.js"\)/);
    expect(admin).toMatch(/const \{ mountErrorPanel \} = await import\("\.\/error-panel\.js"\)/);
    expect(admin).toMatch(/const \{ mountSettingsView \} = await import\("\.\/settings\.js"\)/);
    expect((admin.match(/await import\("\.\/product-dialog\.js"\)/g) || []).length).toBe(2);
    expect(admin).toMatch(/async function renderTabContent/);
    // y ya no los importa estáticamente
    expect(admin).not.toMatch(/^import \{ mountBackupPanel \} from "\.\/backup-admin\.js";$/m);
    expect(admin).not.toMatch(/^import \{ showProductDialog \} from "\.\/product-dialog\.js";$/m);
  });

  it("tras cada import dinámico valida la generación (no pisa la sección nueva)", () => {
    const fn = admin.slice(admin.indexOf("async function renderTabContent"), admin.indexOf("async function renderTabContent") + 4500);
    expect((fn.match(/if \(stale\(\)\) return;/g) || []).length).toBeGreaterThanOrEqual(4);
  });
});

describe("plan de precache por rol (única fuente de verdad)", () => {
  it("core y listas por rol son consistentes y sin duplicados", () => {
    expect(CORE_ASSETS.length).toBeGreaterThan(40);
    for (const [role, list] of Object.entries(ROLE_ASSETS)) {
      expect(new Set(list).size, `duplicados en ${role}`).toBe(list.length);
    }
    // el core no repite vistas perezosas: van por rol
    expect(CORE_ASSETS.filter((f) => /^js\/views\/(sales|stock|users|settings|catalog|commissions|transfers)\.js$/.test(f))).toEqual([]);
    // pero el interior de almacén SÍ es core (venta PIN sin conexión)
    expect(CORE_ASSETS).toContain("js/views/warehouse-interior.js");
  });

  it("rolePrecacheList devuelve URLs relativas con ./", () => {
    expect(rolePrecacheList("vendedor")[0]).toMatch(/^\.\//);
    expect(rolePrecacheList("rol-inexistente")).toEqual([]);
  });

  it("notifyRolePrecache no explota sin service worker (tests, file://)", () => {
    expect(() => notifyRolePrecache("vendedor")).not.toThrow();
    expect(() => notifyRolePrecache(undefined)).not.toThrow();
  });

  it("la app y el panel avisan al SW (boot, login y montaje)", () => {
    expect(read("js/app.js")).toMatch(/notifyRolePrecache\(store\.getState\(\)\.currentUser\?\.role\)/);
    expect(read("js/app.js")).toMatch(/notifyRolePrecache\(user\.role\)/);
    expect(read("js/views/dashboard.js")).toMatch(/notifyRolePrecache\(store\.getState\(\)\.currentUser\?\.role\)/);
    expect((read("js/admin-app.js").match(/notifyRolePrecache\("admin"\)/g) || []).length).toBe(2);
  });

  it("el formulario de producto sigue cubierto (v5.15.0)", () => {
    expect(ROLE_ASSETS.admin).toContain("js/product-form.js");
    expect(ROLE_ASSETS.admin).toContain("js/views/product-dialog.js");
  });
});
