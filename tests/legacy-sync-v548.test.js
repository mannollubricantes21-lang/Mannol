// =====================================================
// Tests v5.48.0 (Fase 3): rutas legacy de sincronización con DECISIÓN
// ESCRITA (docs/LEGACY-SYNC.md). Dos se mantienen con fecha de caducidad,
// una se eliminó, dos se mantienen sin plazo.
// =====================================================
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(__dirname, "..");
const read = (p) => readFileSync(resolve(ROOT, p), "utf8");

import { importLegacyQueue, addToQueue, readQueue, LEGACY_IMPORT_UNTIL } from "../js/offline-queue.js";

const VIB = { id: "w1", code: "VIB", name: "Víbora" };
const sale = (id) => ({ id, clientRef: `ref-${id}`, code: `VIB-${id}`, warehouseId: VIB.id, createdAt: Date.now() });

describe("ruta 1: migración del estado viejo (importLegacyQueue)", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("mannol-offline-queue-v2", "[]");
  });
  afterEach(() => vi.useRealTimers());

  it("ANTES del plazo sigue importando (un equipo puede abrir tarde la app)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-06-01T12:00:00Z"));
    expect(importLegacyQueue([sale("a")])).toBe(1);
    expect(readQueue().map((s) => s.id)).toEqual(["a"]);
  });

  it("DESPUÉS del 30/6/2027 no importa nada (caducidad explícita)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-07-02T12:00:00Z"));
    expect(importLegacyQueue([sale("b")])).toBe(0);
    expect(readQueue()).toHaveLength(0);
  });

  it("el plazo está definido como constante y documentado", () => {
    expect(LEGACY_IMPORT_UNTIL).toBe("2027-06-30T23:59:59Z");
    const doc = read("docs/LEGACY-SYNC.md");
    expect(doc).toMatch(/SE MANTIENE CON CADUCIDAD/);
    expect(doc).toMatch(/30\/6\/2027/);
    expect(doc).toMatch(/julio de 2027/);
  });
});

describe("ruta 2: subida por fases (sin RPC register_sale)", () => {
  it("tiene plazo definido, aviso una sola vez y fallo claro al caducar", () => {
    const src = read("js/offline-sync.js");
    expect(src).toMatch(/export const LEGACY_PHASES_UNTIL = "2027-06-30T23:59:59Z"/);
    expect(src).toMatch(/warnLegacyPhasesOnce/);
    expect(src).toMatch(/CADUCÓ el 30\/6\/2027/);
    expect(src).toMatch(/e\.code = "RPC_MISSING"/); // mismo código: la venta pasa a «para revisar»
  });
});

describe("ruta 3: mensaje legacy retry-sync-sale", () => {
  it("ELIMINADO de la app: el SW solo necesita flush-queue / retry-sync", () => {
    expect(read("js/app.js")).not.toMatch(/msg\?\.type === "retry-sync-sale"/);
    expect(read("js/app.js")).toMatch(/flush-queue/);
    expect(read("docs/LEGACY-SYNC.md")).toMatch(/retry-sync-sale/);
  });
});

describe("rutas 4 y 5: se mantienen sin plazo, documentadas", () => {
  it("el alias syncElToqueRates sigue existiendo para home.js", () => {
    expect(read("js/db.js")).toMatch(/export async function syncElToqueRates/);
    expect(read("docs/LEGACY-SYNC.md")).toMatch(/syncElToqueRates/);
  });

  it("el espejo localStorage de la cola (v5.47) sigue siendo el respaldo del arranque", () => {
    expect(read("js/offline-queue.js")).toMatch(/espejo/);
    expect(read("docs/LEGACY-SYNC.md")).toMatch(/mannol-offline-queue-v2/);
  });

  it("el documento de decisiones existe y cubre las cinco rutas", () => {
    expect(existsSync(resolve(ROOT, "docs/LEGACY-SYNC.md"))).toBe(true);
    const doc = read("docs/LEGACY-SYNC.md");
    for (const clave of ["importLegacyQueue", "uploadLegacy|fases", "retry-sync-sale", "syncElToqueRates", "mannol-offline-queue-v2"]) {
      expect(doc).toMatch(new RegExp(clave));
    }
  });
});
