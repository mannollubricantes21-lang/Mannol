// =====================================================
// Tests v5.45.0 — texto del aviso de versión nueva + reporte de diagnóstico
// =====================================================
import { describe, it, expect, beforeEach, vi } from "vitest";
import { updateNoticeText } from "../js/components/update-notice.js";
import { formatReport } from "../js/diagnostics.js";

const NOW = 1_800_000_000_000;
const MIN = 60000;

beforeEach(() => {
  const mem = {};
  const ls = {
    getItem: (k) => (k in mem ? mem[k] : null),
    setItem: (k, v) => { mem[k] = String(v); },
    removeItem: (k) => { delete mem[k]; },
    clear: () => {},
  };
  vi.stubGlobal("localStorage", ls);
});

describe("aviso de versión nueva (texto)", () => {
  it("con número de versión y detección", () => {
    const txt = updateNoticeText({ pending: true, version: "5.45.1", detectedAt: NOW - 12 * MIN }, NOW);
    expect(txt).toContain("Nueva versión 5.45.1");
    expect(txt).toContain("detectada hace 12 min");
  });

  it("sin número (SW detectado antes del fetch de versión)", () => {
    const txt = updateNoticeText({ pending: true, version: null, detectedAt: NOW - 1 * MIN }, NOW);
    expect(txt).toContain("Nueva versión disponible");
    expect(txt).toContain("detectada hace");
  });

  it("no pendiente → texto vacío no se renderiza (mount filtra por pending)", () => {
    expect(typeof updateNoticeText({ pending: false }, NOW)).toBe("string");
  });
});

describe("diagnóstico de equipo (reporte copiable)", () => {
  const d = {
    at: NOW,
    version: "5.45.0",
    hash: "a1b2c3d",
    buildDate: "2026-11-30",
    buildAgeMs: 12 * MIN,
    updatePending: true,
    updateVersion: "5.45.1",
    updateDetectedAt: NOW - 7 * MIN,
    demo: false,
    online: true,
    swState: "activo · hay versión nueva en espera",
    cachesTxt: "3 caché(s)",
    rateAgeMs: 45 * MIN,
    rateSource: "eltoque",
    rateLive: true,
    rateUsd: 440,
    tasaReadAt: NOW - 45 * MIN,
    lastRateSync: null,
    pendingSales: 2,
    lastSyncOkAt: NOW - 9 * MIN,
    lastError: { code: "23505", message: "duplicate key", at: NOW - 5 * MIN, network: false },
    mirrorQuotaFailedAt: 0,
    standalone: true,
    screen: "390x844",
  };

  it("incluye versión, hash, edad y estado clave", () => {
    const r = formatReport(d);
    expect(r).toContain("Versión: 5.45.0 (hash a1b2c3d");
    expect(r).toContain("Actualizada: hace 12 min");
    expect(r).toContain("Actualización pendiente: 5.45.1");
    expect(r).toContain("440 MN/USD");
    expect(r).toContain("hace 45 min");
    expect(r).toContain("Ventas sin subir: 2");
    expect(r).toContain("[23505] duplicate key");
    expect(r).toContain("app instalada");
  });

  it("sin tasa: «sin tasa» en lugar de NaN", () => {
    const r = formatReport({ ...d, rateUsd: null, rateAgeMs: null, rateSource: "" });
    expect(r).toContain("Tasa: sin tasa");
    expect(r).not.toContain("NaN");
    expect(r).not.toContain("undefined");
  });
});
