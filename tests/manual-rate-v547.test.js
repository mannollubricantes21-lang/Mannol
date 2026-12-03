import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  applyMarkup,
  realManual,
  manualOverrideActive,
  computeManualUsdEur,
  FACTORY_MANUAL,
} from "../js/rate-mode.js";

// v5.47.0 — Modo manual de tasas: el admin fija USD/EUR a mano y la app los
// USA (ya no solo de último recurso). Reglas: los valores de fábrica
// (320/345) nunca cuentan, y el margen de Admin → Tasas se aplica igual.

const ROOT = resolve(__dirname, "..");
const read = (p) => readFileSync(resolve(ROOT, p), "utf8");

describe("rate-mode: helpers puros", () => {
  it("applyMarkup: fijo y porcentaje, null si la tasa no vale", () => {
    expect(applyMarkup(420, "FIXED", 10)).toBe(430);
    expect(applyMarkup(420, "PERCENT", 10)).toBeCloseTo(462);
    expect(applyMarkup(0, "FIXED", 10)).toBeNull();
    expect(applyMarkup(null, "FIXED", 10)).toBeNull();
  });

  it("realManual: los valores de fábrica NO son una tasa real", () => {
    expect(realManual(420, FACTORY_MANUAL.usd)).toBe(420);
    expect(realManual(320, FACTORY_MANUAL.usd)).toBeNull();
    expect(realManual(345, FACTORY_MANUAL.eur)).toBeNull();
    expect(realManual(null, FACTORY_MANUAL.usd)).toBeNull();
    expect(realManual("8", FACTORY_MANUAL.usd)).toBeNull(); // absurda
  });

  it("manualOverrideActive: solo con interruptor + tasa USD real", () => {
    expect(manualOverrideActive({ forceManual: true, manualUsdRate: 420 })).toBe(true);
    expect(manualOverrideActive({ forceManual: false, manualUsdRate: 420 })).toBe(false);
    expect(manualOverrideActive({ forceManual: true, manualUsdRate: null })).toBe(false);
    expect(manualOverrideActive({ forceManual: true, manualUsdRate: 320 })).toBe(false); // de fábrica
    expect(manualOverrideActive(null)).toBe(false);
    expect(manualOverrideActive(undefined)).toBe(false);
  });

  it("computeManualUsdEur: margen fijo SOLO al USD — el EUR va crudo (v5.52)", () => {
    const r = computeManualUsdEur({ forceManual: true, manualUsdRate: 420, manualEurRate: 450, markupMode: "FIXED", markupUsd: 10, markupEur: 10 });
    expect(r.usd).toBe(430);
    expect(r.eur).toBe(450); // v5.52.0: 450 sin margen (antes 460 = 450 + 10)
    expect(r.rawUsd).toBe(420);
    expect(r.rawEur).toBe(450);
  });

  it("computeManualUsdEur: margen porcentual y EUR sin valor cae al USD", () => {
    const r = computeManualUsdEur({ forceManual: true, manualUsdRate: 400, manualEurRate: null, markupMode: "PERCENT", markupUsd: 10, markupEur: 10 });
    expect(r.usd).toBeCloseTo(440);
    expect(r.eur).toBeCloseTo(440); // sin EUR manual: cae al USD (con su margen)
  });

  it("computeManualUsdEur: null fuera del modo manual o sin tasa real", () => {
    expect(computeManualUsdEur({ forceManual: false, manualUsdRate: 420, markupMode: "FIXED", markupUsd: 10 })).toBeNull();
    expect(computeManualUsdEur({ forceManual: true, manualUsdRate: 320, markupMode: "FIXED", markupUsd: 10 })).toBeNull();
  });
});

describe("modo manual — cableado correcto", () => {
  it("el SQL añade force_manual y lo deja legible (grant por columnas)", () => {
    const sql = read("supabase/instalar.sql");
    expect(sql).toMatch(/add column if not exists force_manual boolean not null default false/);
    expect(sql).toMatch(/grant select \([^)]*force_manual\)\s*\n?\s*on public\.rate_config/);
  });

  it("db.js pide force_manual en SUS dos lecturas de rate_config", () => {
    const db = read("js/db.js");
    expect((db.match(/force_manual/g) || []).length).toBeGreaterThanOrEqual(2);
  });

  it("Admin → Tasas tiene el interruptor de modo manual", () => {
    const admin = read("js/views/admin.js");
    expect(admin).toMatch(/id="r-forceManual"/);
    expect(admin).toMatch(/aunque elToque responda/);
    // los valores de fábrica ya no se guardan como tasa «real»
    expect(admin).not.toMatch(/manualUsdRate: parseFloat\([^)]*\) \|\| 320/);
    expect(admin).not.toMatch(/manualEurRate: parseFloat\([^)]*\) \|\| 345/);
  });
});
