// =====================================================
// Tests v5.52.0 — El margen (+10 / +20) es SOLO para el USD
// =====================================================
// El negocio fijó la regla: el dólar se cobra con la tasa de elTOQUE más el
// margen de Admin → Tasas; el euro se cobra con el precio EXACTO de elTOQUE,
// sin excedente. Aquí se documenta de punta a punta:
//   · rate-mode.js (modo manual)  · db.js (todas las lecturas de tasas)
//   · scripts/tasa-eltoque.mjs (GitHub Actions)  · Admin → Tasas (UI)
//   · la migración SQL que pone markup_eur a 0
// Y también la otra mejora de la v5.52.0: «Editar venta» desde el historial
// (gestor, fecha y venta por caja se arrastran a Ventas).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { computeManualUsdEur, applyMarkup } from "../js/rate-mode.js";
import { buildRateRows } from "../scripts/tasa-eltoque.mjs";

const ROOT = resolve(__dirname, "..");
const read = (p) => readFileSync(resolve(ROOT, p), "utf8");

describe("v5.52.0 — el margen solo toca al USD", () => {
  it("rate-mode: margen al USD, EUR crudo (modo manual)", () => {
    const r = computeManualUsdEur({ forceManual: true, manualUsdRate: 460, manualEurRate: 500, markupMode: "FIXED", markupUsd: 20, markupEur: 20 });
    expect(r.usd).toBe(480); // 460 + 20
    expect(r.eur).toBe(500); // 500 tal cual, sin los 20
    expect(r.rawEur).toBe(500);
  });

  it("rate-mode: sin EUR manual la tasa EUR cae al USD (con su margen)", () => {
    const r = computeManualUsdEur({ forceManual: true, manualUsdRate: 400, manualEurRate: null, markupMode: "FIXED", markupUsd: 20 });
    expect(r.usd).toBe(420);
    expect(r.eur).toBe(420);
  });

  it("GitHub Actions (buildRateRows): filas con EUR sin margen", () => {
    const { appliedUsd, appliedEur, rows } = buildRateRows(
      { usd: 470, eur: 520 },
      { markup_mode: "FIXED", markup_usd: 20, markup_eur: 20, manual_usd_rate: null, manual_eur_rate: null },
      "t",
    );
    expect(appliedUsd).toBe(490); // 470 + 20
    expect(appliedEur).toBe(520); // crudo
    expect(rows.find((r) => r.currency === "EUR").rate_usd).toBeCloseTo(520 / 490);
    expect(rows.find((r) => r.currency === "MN").rate_usd).toBeCloseTo(1 / 490);
  });

  it("GitHub Actions: sin EUR de elTOQUE, cae al EUR manual y luego al USD", () => {
    const a = buildRateRows({ usd: 470, eur: NaN }, { markup_mode: "FIXED", markup_usd: 20, markup_eur: 20, manual_usd_rate: null, manual_eur_rate: 500 }, "t");
    expect(a.appliedEur).toBe(500);
    const b = buildRateRows({ usd: 470, eur: NaN }, { markup_mode: "FIXED", markup_usd: 20, markup_eur: 20, manual_usd_rate: null, manual_eur_rate: null }, "t");
    expect(b.appliedEur).toBe(490); // el USD con margen
  });

  it("db.js ya NO aplica margen al EUR en ninguna lectura", () => {
    const db = read("js/db.js");
    expect(db).not.toMatch(/applyMarkup\([^)]*markupEur/);
    expect(db).not.toMatch(/applyMarkup\([^)]*markup_eur/);
    // y las metadatas que van a getTodayRates lo declaran
    expect(db).toContain("markupEur: 0");
  });

  it("rate-mode.js documenta y aplica la regla", () => {
    const rm = read("js/rate-mode.js");
    expect(rm).toContain("const eur = rawEur || usd");
    expect(rm).not.toMatch(/applyMarkup\(rawEur/);
  });

  it("Admin → Tasas: sin campo de margen EUR y botones rápidos solo USD", () => {
    const admin = read("js/views/admin.js");
    expect(admin).not.toContain("r-markupEur"); // el input desapareció
    expect(admin).toContain("Sin margen — precio directo de elToque");
    expect(admin).toContain("markupEur: 0");
    // el botón rápido +20 NO debe rellenar el campo EUR (que ya no existe)
    const quick = admin.match(/querySelectorAll\("\[data-markup-fixed\]"\)[\s\S]*?\}\)\);/)?.[0] || "";
    expect(quick).not.toContain("r-markupEur");
    expect(quick).toContain("r-markupUsd");
  });

  it("Admin → Tasas: el guardado se verifica (el +20 se confirma o el error sale)", () => {
    const admin = read("js/views/admin.js");
    expect(admin).toMatch(/Configuración guardada · margen USD/);
    expect(admin).toMatch(/No se pudo guardar: /);
  });

  it("la migración SQL deja markup_eur = 0", () => {
    const sql = read("supabase/instalar.sql");
    expect(sql).toMatch(/v5\.52\.0 · Margen SOLO en USD/);
    expect(sql).toMatch(/alter column markup_eur set default 0/);
    expect(sql).toMatch(/update public\.rate_config set markup_eur = 0/);
  });

  it("applyMarkup sigue intacto para el USD (fijo y %)", () => {
    expect(applyMarkup(470, "FIXED", 20)).toBe(490);
    expect(applyMarkup(470, "PERCENT", 10)).toBeCloseTo(517);
  });
});

describe("v5.52.0 — «Editar venta» desde el historial", () => {
  it("la cabecera de la venta tiene el botón de gestor y el selector compartido", () => {
    const sales = read("js/views/sales.js");
    expect(sales).toContain("sale-gestor-btn");
    expect(sales).toContain("data-open-manager");
    expect(sales).toContain("gestor-dot");
    expect(sales).toContain("openManagerPicker");
    expect(sales).toContain("manager-pick-btn");
  });

  it("el historial arrastra gestor, fecha y venta por caja al borrador", () => {
    const hist = read("js/views/sales-history.js");
    expect(hist).toContain("managerId: sale.managerId");
    expect(hist).toContain("saleDate: saleDateKey");
    expect(hist).toContain("saleType: wholesaleItem ? \"WHOLESALE\" : \"RETAIL\"");
    expect(hist).toContain("wholesale: wholesaleItem");
    expect(hist).toContain("Editar venta"); // botón renombrado
  });

  it("la venta restaurada (por caja) sobrevive hasta que lleguen los productos", () => {
    const sales = read("js/views/sales.js");
    expect(sales).toContain("pendingWholesaleFromSale");
    expect(sales).toMatch(/d\.cart\.length > 0 \|\| \(d\.saleType === "WHOLESALE" && d\.wholesale\?\.productId\)/);
    expect(sales).toMatch(/cart\.length === 0 && !note && !pendingWholesaleFromSale/);
  });
});
