// =====================================================
// Tests v5.48.0 (cierre del plan, tarea 13 de la Fase 3):
// «Pruebas para db.js, sales-stats y diagnostics» — db.js quedó cubierto en
// db-offline-v548.test.js, sales-stats en closure-stats/closures-report;
// aquí el diagnóstico de equipo (collectDiagnostics + formatReport).
// =====================================================
import { describe, it, expect } from "vitest";
import { collectDiagnostics, formatReport } from "../js/diagnostics.js";
import { APP_VERSION } from "../js/version.js";

describe("diagnóstico de equipo (js/diagnostics.js)", () => {
  it("collectDiagnostics reúne el estado del equipo sin explotar en jsdom", async () => {
    const d = await collectDiagnostics(1732950000000);
    expect(d.version).toBe(APP_VERSION);
    expect(typeof d.at).toBe("number");
    expect(d).toHaveProperty("swState");
    expect(d).toHaveProperty("online");
    expect(d).toHaveProperty("pendingSales");
    expect(d).toHaveProperty("mirrorQuotaFailedAt");
    // sin service worker en jsdom → estado honesto, no una cadena vacía
    expect(d.swState.length).toBeGreaterThan(3);
  });

  it("formatReport produce texto copiable para el chat de soporte, sin «undefined» ni «NaN»", async () => {
    const d = await collectDiagnostics();
    const txt = formatReport(d);
    expect(txt).toMatch(/MANNOL POS · Diagnóstico de equipo/);
    expect(txt).toMatch(new RegExp(`Versión: ${APP_VERSION}`));
    expect(txt).not.toMatch(/undefined/);
    expect(txt).not.toMatch(/NaN/);
    // copiable: una línea por dato, sin HTML
    expect(txt).not.toMatch(/<\w+[\s>]/);
    expect(txt.split("\n").length).toBeGreaterThan(5);
  });

  it("formatReport tolera un informe parcial (campos faltantes → texto, no crash)", () => {
    const txt = formatReport({ at: 1732950000000, version: "5.48.0", hash: "dev", buildDate: "2026-11-30" });
    expect(txt).toMatch(/MANNOL POS · Diagnóstico de equipo/);
    expect(txt).not.toMatch(/NaN/);
  });
});
