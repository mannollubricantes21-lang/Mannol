// =====================================================
// Tests v5.45.0 — edad de la tasa del día + aviso al admin
// =====================================================
import { describe, it, expect } from "vitest";
import {
  RATE_STALE_MIN,
  rateUpdatedAt,
  rateAgeMs,
  isLiveSource,
  rateAgeChip,
  shouldWarnRateStale,
} from "../js/rate-age.js";
import { applyMnSurcharge, mixRestInMN } from "../js/payment-utils.js";

const NOW = 1_800_000_000_000;
const MIN = 60000;

describe("edad de la tasa (pure)", () => {
  const rates = {
    MN: { rateUSD: 1 / 440, source: "eltoque", updatedAt: NOW - 5 * MIN },
  };

  it("lee updatedAt desde el mapa o el array de filas (como llegan de la BD)", () => {
    expect(rateUpdatedAt(rates)).toBe(NOW - 5 * MIN);
    expect(rateUpdatedAt([{ ...rates.MN, currency: "MN" }])).toBe(NOW - 5 * MIN);
    expect(rateUpdatedAt([{ ...rates.MN, id: "MN" }])).toBe(NOW - 5 * MIN);
    expect(rateUpdatedAt({})).toBeNull();
    expect(rateUpdatedAt({ MN: { updatedAt: "no-fecha" } })).toBeNull();
  });

  it("calcula la edad y nunca es negativa", () => {
    expect(rateAgeMs(rates, NOW)).toBe(5 * MIN);
    expect(rateAgeMs({ MN: { updatedAt: NOW + 10 * MIN } }, NOW)).toBe(0);
    expect(rateAgeMs({}, NOW)).toBeNull();
  });

  it("solo eltoque/api es fuente viva (manual no dispara avisos)", () => {
    expect(isLiveSource(rates)).toBe(true);
    expect(isLiveSource({ MN: { source: "api" } })).toBe(true);
    expect(isLiveSource({ MN: { source: "manual" } })).toBe(false);
    expect(isLiveSource({})).toBe(false);
  });

  it("chip: verde ≤ 30 min, ámbar > 30 min, gris sin fecha", () => {
    const ok = rateAgeChip(5 * MIN);
    const late = rateAgeChip(45 * MIN);
    const none = rateAgeChip(null);
    expect(ok.stale).toBe(false);
    expect(ok.label).toContain("5 min");
    expect(late.stale).toBe(true);
    expect(none.stale).toBe(false);
    expect(RATE_STALE_MIN).toBe(30);
  });

  it("aviso al admin: solo admin, solo fuente viva, > 30 min, máx 1/hora", () => {
    const base = { role: "admin", source: "eltoque", ageMs: 45 * MIN, lastWarnAt: 0, now: NOW };
    expect(shouldWarnRateStale(base)).toBe(true);
    // no-admin: jamás
    expect(shouldWarnRateStale({ ...base, role: "vendedor" })).toBe(false);
    // tasa manual: decisión del admin, no fallo del workflow
    expect(shouldWarnRateStale({ ...base, source: "manual" })).toBe(false);
    // dentro del ciclo normal (15 min): sin aviso
    expect(shouldWarnRateStale({ ...base, ageMs: 15 * MIN })).toBe(false);
    // ya se avisó hace 20 min: no repetir; hace 61 min: sí
    expect(shouldWarnRateStale({ ...base, lastWarnAt: NOW - 20 * MIN })).toBe(false);
    expect(shouldWarnRateStale({ ...base, lastWarnAt: NOW - 61 * MIN })).toBe(true);
  });
});

describe("pago mixto sigue cuadrando con la tasa viva + recargo (v5.45.0)", () => {
  it("recalcula el resto en MN al cambiar la tasa del día", () => {
    // Tasa vieja 320 + 10 → resto con 20 USD pagados sobre 50 USD
    const vieja = applyMnSurcharge({ MN: { rateUSD: 1 / 320 } }, 10);
    expect(mixRestInMN({ USD: 20, MN: 0 }, 50, vieja)).toBe(30 * 330);
    // Tasa nueva del día 440 + 10 → el MISMO resto ahora usa la tasa nueva
    const nueva = applyMnSurcharge({ MN: { rateUSD: 1 / 440 } }, 10);
    expect(mixRestInMN({ USD: 20, MN: 0 }, 50, nueva)).toBe(30 * 450);
  });
});
