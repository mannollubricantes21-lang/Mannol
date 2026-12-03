// =====================================================
// Tests v5.48.0 (Fase 3): los módulos que «vuelan sin red» ya tienen pruebas
// — db.js con Supabase mockeado. Se valida de extremo a extremo el MODO
// MANUAL de tasas (v5.47), los espejos offline y la sanitización al guardar.
// =====================================================
import { describe, it, expect, beforeEach, vi } from "vitest";

const state = vi.hoisted(() => ({
  rateConfigRow: null, // fila que «devuelve» Supabase
  upserts: [], // captura de upserts (para ver qué se guarda de verdad)
  upsertError: null, // v5.52.0: simular que Supabase RECHAZA el guardado
  online: true,
}));

vi.mock("../js/supabase.js", () => {
  const camelToSnake = (obj) => {
    const conv = (k) => k.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase());
    const out = {};
    for (const [k, v] of Object.entries(obj || {})) out[conv(k)] = v;
    return out;
  };
  const snakeToCamel = (obj) => {
    const conv = (k) => k.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
    const out = {};
    for (const [k, v] of Object.entries(obj || {})) out[conv(k)] = v;
    return out;
  };
  return {
    camelToSnake,
    snakeToCamel,
    msToIso: (v) => (typeof v === "number" ? new Date(v).toISOString() : v),
    isoToMs: (v) => (typeof v === "string" ? Date.parse(v) || null : v ?? null),
    isSupabaseConfigured: () => state.online,
    isSupabaseConfiguredAsync: vi.fn(async () => state.online),
    getSupabase: vi.fn(async () =>
      state.online
        ? {
            client: {},
            rpc: vi.fn(async () => ({ error: null })),
            from: () => ({
              select: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: state.rateConfigRow, error: null }),
                }),
              }),
              upsert: vi.fn(async (row) => {
                state.upserts.push(row);
                if (state.upsertError) return { error: state.upsertError };
                return { error: null };
              }),
              insert: vi.fn(async () => ({ error: null })),
            }),
          }
        : null
    ),
  };
});

import { getTodayRates, getRateConfig, saveRateConfig } from "../js/db.js";

const cfg = (over = {}) => ({
  id: "default",
  api_url: "https://api.eltoque.com/v1/currency/rates",
  markup_mode: "FIXED",
  markup_usd: 10,
  markup_eur: 10,
  manual_usd_rate: null,
  manual_eur_rate: null,
  force_manual: false,
  last_sync_at: Date.now() - 300000,
  last_usd_rate: 420,
  last_eur_rate: 480,
  cache_ttl_minutes: 60,
  auto_sync: false,
  ...over,
});

describe("db.js sin red / con datos mock (Fase 3)", () => {
  beforeEach(() => {
    localStorage.clear();
    state.upserts = [];
    state.upsertError = null;
    state.online = true;
    state.rateConfigRow = cfg();
  });

  it("MODO MANUAL de tasas (v5.47): getTodayRates cobra con lo fijado por el admin", async () => {
    state.rateConfigRow = cfg({ force_manual: true, manual_usd_rate: 460, manual_eur_rate: 500 });
    const r = await getTodayRates();
    expect(r.source).toBe("manual");
    expect(r.forcedManual).toBe(true);
    expect(r.usd).toBe(470); // 460 + margen fijo 10
    // v5.52.0: el EUR va SIN margen — precio tal cual lo escribió el admin
    expect(r.eur).toBe(500);
    expect(r.markupEur).toBe(0);
  });

  it("MODO MANUAL manda aunque exista una última tasa del API más vieja", async () => {
    state.rateConfigRow = cfg({ force_manual: true, manual_usd_rate: 460, last_usd_rate: 999, last_eur_rate: 999 });
    const r = await getTodayRates();
    expect(r.forcedManual).toBe(true);
    expect(r.usd).toBe(470); // NO 999+10
  });

  it("sin modo manual: tasa del API guardada + margen SOLO en USD (v5.52)", async () => {
    const r = await getTodayRates();
    expect(r.source).toBe("api");
    expect(r.usd).toBe(430); // 420 + 10
    expect(r.eur).toBe(480); // v5.52.0: 480 crudo, sin margen
  });

  it("los valores de fábrica/en muestra no son tasa real: fallback sin inventar", async () => {
    // lastUsdRate 305 = valor de ejemplo del demo → no cuenta como real
    state.rateConfigRow = cfg({ last_usd_rate: 305, last_eur_rate: 332, manual_usd_rate: null, manual_eur_rate: null });
    const r = await getTodayRates();
    expect(r.source).toBe("manual");
    expect(r.usd).toBeNull(); // sin tasa real NO se cobra con una inventada
    expect(r.rawUsd).toBeNull();
  });

  it("fallback manual de verdad (última opción) YA CON margen (v5.47)", async () => {
    state.rateConfigRow = cfg({ last_usd_rate: 305, last_eur_rate: 332, manual_usd_rate: 440, manual_eur_rate: null });
    const r = await getTodayRates();
    expect(r.source).toBe("manual");
    expect(r.usd).toBe(450); // 440 + 10
    expect(r.eur).toBe(450); // EUR sin valor: cae al USD
  });

  it("getRateConfig mapea force_manual y queda guardada en el espejo offline", async () => {
    state.rateConfigRow = cfg({ markup_usd: 23 }); // valor distinguible del espejo
    const c = await getRateConfig();
    expect(c.forceManual).toBe(false);
    expect(c.manualUsdRate).toBeNull();
    const espejo = JSON.parse(localStorage.getItem("mannol-mirror-v1:rate_config") || "null");
    expect(espejo?.data?.markupUsd).toBe(23); // el espejo guarda la config leída
  });

  it("saveRateConfig guarda force_manual y NUNCA el token junto a la config", async () => {
    await saveRateConfig({
      markupMode: "PERCENT",
      markupUsd: 5,
      markupEur: 0, // v5.52.0: el admin manda el margen del EUR siempre a 0
      manualUsdRate: 450,
      manualEurRate: 480,
      forceManual: true,
      apiToken: "secreto",
    });
    const row = state.upserts.find((r) => r && r.id === "default");
    expect(row).toBeTruthy();
    expect(row.force_manual).toBe(true);
    expect(row.manual_usd_rate).toBe(450);
    expect(row).not.toHaveProperty("api_token");
    expect(row.markup_mode).toBe("PERCENT");
    expect(row.markup_eur).toBe(0);
  });

  it("saveRateConfig falla DE VERDAD cuando Supabase rechaza el guardado (v5.52)", async () => {
    // Antes el error se tragaba: el admin veía «guardada» y el +20 no quedaba.
    state.upsertError = { message: "new row violates row-level security policy", code: "42501" };
    await expect(saveRateConfig({ markupUsd: 20, markupEur: 0 })).rejects.toThrow(/row-level security/);
  });

  it("SIN CONEXIÓN: la última config guardada (espejo) sigue disponible", async () => {
    // primera lectura con red → guarda espejo con un valor distinguible
    state.rateConfigRow = cfg({ markup_usd: 23 });
    await getRateConfig();
    state.online = false;
    const c = await getRateConfig();
    expect(c).toBeTruthy();
    expect(c.markupUsd).toBe(23); // viene del ESPEJO, no de los valores por defecto
  });
});
