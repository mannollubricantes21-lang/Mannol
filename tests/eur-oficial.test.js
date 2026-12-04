// v5.52.0 — el EURO va a su valor oficial (sin margen); el margen es solo del USD
import { describe, it, expect } from "vitest";
import { officialEur, computeManualUsdEur } from "../js/rate-mode.js";
import { buildRateRows } from "../scripts/tasa-eltoque.mjs";

describe("EUR oficial", () => {
  it("officialEur devuelve la tasa tal cual o null si no vale", () => {
    expect(officialEur(520)).toBe(520);
    expect(officialEur(0)).toBeNull();
    expect(officialEur(null)).toBeNull();
  });
  it("el +20 de USD no toca el EUR (tasa manual)", () => {
    const r = computeManualUsdEur({ forceManual: true, manualUsdRate: 420, manualEurRate: 450, markupMode: "FIXED", markupUsd: 20, markupEur: 20 });
    expect(r.usd).toBe(440);
    expect(r.eur).toBe(450);
  });
  it("el trabajo de GitHub tampoco suma margen al EUR aunque la base tenga markup_eur", () => {
    const { appliedUsd, appliedEur } = buildRateRows({ usd: 470, eur: 520 }, { markup_mode: "FIXED", markup_usd: 20, markup_eur: 20 }, "t");
    expect(appliedUsd).toBe(490);
    expect(appliedEur).toBe(520);
  });
});

describe("v5.52.1: sin euro en la app", () => {
  it("no se puede cobrar en euros ni elegirlo en tarjetas", async () => {
    const { CURRENCIES } = await import("../js/types.js");
    expect(CURRENCIES).toEqual(["USD", "MN", "TRANSFERENCIA"]);
  });
  it("el arqueo de caja solo cuenta USD y MN", async () => {
    const { CASH_CURRENCIES } = await import("../js/sales-stats.js");
    expect(CASH_CURRENCIES).toEqual(["USD", "MN"]);
  });
});
