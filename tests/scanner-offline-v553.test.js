// =====================================================
// Tests v5.53.1 — El lector de respaldo (ZXing) funciona
// sin conexión desde la primera vez
// =====================================================
// Antes, js/zxing.min.js no estaba en el precache: el SW solo lo guardaba
// al primer uso. Un teléfono sin conexión, con el lector nativo roto y sin
// haber escaneado nunca, se quedaba sin ningún lector. Ahora va en
// CORE_ASSETS: se guarda al instalar el service worker, para todos los
// roles (el escáner lo usan vendedores, gestores, almacén y admin).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CORE_ASSETS, ROLE_ASSETS } from "../js/precache-plan.js";

const ROOT = resolve(__dirname, "..");
const read = (p) => readFileSync(resolve(ROOT, p), "utf8");

describe("v5.53.1: ZXing en el precache de instalación", () => {
  it("js/zxing.min.js está en CORE_ASSETS (una sola vez)", () => {
    expect(CORE_ASSETS).toContain("js/zxing.min.js");
    expect(CORE_ASSETS.filter((f) => f === "js/zxing.min.js")).toHaveLength(1);
  });

  it("el SW instala CORE_ASSETS al instalar (así llega sin conexión)", () => {
    const sw = read("sw.js");
    expect(sw).toContain("const INSTALL_ASSETS = [...SHELL_ASSETS, ...CORE_ASSETS");
    expect(sw).toContain('caches.open(CACHE_VERSION)');
  });

  it("el escáner sigue cargando el mismo archivo que se precachea", () => {
    expect(read("js/barcode-scanner.js")).toContain('"./zxing.min.js"');
    // y ya no promete que «la primera vez» necesite conexión
    expect(read("js/barcode-scanner.js")).not.toContain("necesita conexión la primera vez");
  });

  it("no hace falta repetirlo en cada rol: el core ya lo cubre a todos", () => {
    for (const [role, list] of Object.entries(ROLE_ASSETS)) {
      expect(list, `${role} no debe duplicar zxing`).not.toContain("js/zxing.min.js");
    }
  });
});
