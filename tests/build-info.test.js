// =====================================================
// Tests v5.45.0 — build info («actualizada hace X min»)
// =====================================================
import { describe, it, expect, beforeEach, vi } from "vitest";
import { touchBuildInfo, getBuildInfo, buildFooterLine } from "../js/build-info.js";

// localStorage de memoria (jsdom no persiste y borramos entre tests)
let mem = {};
beforeEach(() => {
  mem = {};
  const ls = {
    getItem: (k) => (k in mem ? mem[k] : null),
    setItem: (k, v) => { mem[k] = String(v); },
    removeItem: (k) => { delete mem[k]; },
    clear: () => { mem = {}; },
  };
  vi.stubGlobal("localStorage", ls);
});

const NOW = 1_800_000_000_000;
const MIN = 60000;

describe("build info (pure con localStorage de memoria)", () => {
  it("primer arranque: sella y marca changed", () => {
    const r = touchBuildInfo(NOW);
    expect(r.changed).toBe(true);
    expect(r.at).toBe(NOW);
    expect(getBuildInfo(NOW).ageMs).toBe(0);
  });

  it("mismo build: no vuelve a sellar — la edad sigue creciendo", () => {
    touchBuildInfo(NOW);
    const r = touchBuildInfo(NOW + 12 * MIN);
    expect(r.changed).toBe(false);
    expect(r.at).toBe(NOW); // conserva el sellado original
    expect(getBuildInfo(NOW + 12 * MIN).ageMs).toBe(12 * MIN);
  });

  it("build nuevo (actualización): re-sella desde cero", () => {
    touchBuildInfo(NOW);
    // simular que llegó otra versión: se toca el localStorage como haría la app nueva
    mem["mannol-build-info-v1"] = JSON.stringify({ version: "0.0.0-old", hash: "old", at: NOW - 999 * MIN });
    const r = touchBuildInfo(NOW);
    expect(r.changed).toBe(true);
    expect(getBuildInfo(NOW).ageMs).toBe(0);
  });

  it("buildFooterLine: versión + edad legible", () => {
    touchBuildInfo(NOW);
    const line = buildFooterLine(NOW + 12 * MIN);
    expect(line).toContain("actualizada hace 12 min");
    expect(line.startsWith("v")).toBe(true);
  });

  it("sin sello previo (edge): cae a «actualizada ahora»", () => {
    expect(buildFooterLine(NOW)).toContain("actualizada ahora");
  });
});
