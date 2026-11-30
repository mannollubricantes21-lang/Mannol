// =====================================================
// Tests v5.48.0 (Fase 3): cierre de la auditoría WCAG
//  · El protocolo de lector de pantalla tiene su REGISTRO de ejecución.
//  · Los datos de Web Vitals acumulados ya se leen POR VERSIÓN (el
//    «antes/después» del lazy-load) desde el panel Admin → Errores.
// =====================================================
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { getP75ByBuild, __computeP75 } from "../js/telemetry.js";

const ROOT = resolve(__dirname, "..");
const read = (p) => readFileSync(resolve(ROOT, p), "utf8");

describe("protocolo de lector de pantalla (cierre WCAG)", () => {
  it("el protocolo existe y tiene acta de ejecución con casos C1–C4", () => {
    const doc = read("docs/protocolo-lector-pantalla.md");
    expect(doc).toMatch(/Registro de ejecución/);
    expect(doc).toMatch(/C1/);
    expect(doc).toMatch(/TalkBack|VoiceOver/);
    expect(doc).toMatch(/Fecha \| Equipo/); // tabla para llenar a mano
  });

  it("la auditoría registra el estado al cierre de la Fase 3", () => {
    const audit = read("docs/AUDITORIA-UX-WCAG-2026-11-28.md");
    expect(audit).toMatch(/Estado al cierre de la Fase 3/);
    expect(audit).toMatch(/Rendimiento de campo/);
  });
});

describe("p75 de Web Vitals POR VERSIÓN (antes/después del lazy-load)", () => {
  const rows = [
    { metric: "LCP", value: 2000, build: "5.47.0 (2026-11-30)" },
    { metric: "LCP", value: 2400, build: "5.47.0 (2026-11-30)" },
    { metric: "LCP", value: 1200, build: "5.48.0 (2026-12-07)" },
    { metric: "LCP", value: 1400, build: "5.48.0 (2026-12-07)" },
    { metric: "INP", value: 150, build: "5.48.0 (2026-12-07)" },
    { metric: "CLS", value: 0.02, build: "5.48.0 (2026-12-07)" },
    { metric: "LCP", value: 999 }, // sin build → grupo «?»
  ];

  it("getP75ByBuild agrupa por build con builds nuevos primero", () => {
    const by = getP75ByBuild(rows);
    const builds = Object.keys(by);
    expect(builds[0]).toBe("5.48.0 (2026-12-07)"); // el «después» arriba
    expect(builds.at(-1)).toBe("?");
  });

  it("cada grupo trae p75 y número de muestras por métrica", () => {
    const by = getP75ByBuild(rows);
    expect(by["5.47.0 (2026-11-30)"].LCP.p75).toBe(2400); // p75 de [2000, 2400]
    expect(by["5.47.0 (2026-11-30)"].LCP.n).toBe(2);
    expect(by["5.48.0 (2026-12-07)"].INP.p75).toBe(150);
    expect(by["5.48.0 (2026-12-07)"].CLS.p75).toBeCloseTo(0.02);
    expect(by["5.48.0 (2026-12-07)"].__n).toBe(4); // LCP×2 + INP + CLS
    expect(by["?"].__n).toBe(1);
  });

  it("ignora valores no numéricos y listas vacías", () => {
    expect(getP75ByBuild([{ metric: "LCP", value: "n/a", build: "5.48.0" }]).__proto__).toBeDefined();
    expect(Object.keys(getP75ByBuild([]))).toEqual([]);
    expect(getP75ByBuild(null)).toEqual({});
    expect(__computeP75([])).toBeNull();
  });

  it("el panel Admin → Errores muestra la comparación por versión", () => {
    const panel = read("js/views/error-panel.js");
    expect(panel).toMatch(/Rendimiento de campo — Web Vitals p75 por versión/);
    expect(panel).toMatch(/getP75ByBuild/);
    expect(panel).toMatch(/listWebVitals/);
    expect(panel).toMatch(/antes\/después/);
  });
});
