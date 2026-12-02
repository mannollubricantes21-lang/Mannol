// =====================================================
// Tests: stock por marca (js/sales-stats.js, funciones puras)
// groupByBrand + buildStockShareText
// =====================================================
import { describe, it, expect } from "vitest";
import { groupByBrand, buildStockShareText, summarizeSaleItems } from "../js/sales-stats.js";

describe("groupByBrand", () => {
  it("MANNOL primero, resto A-Z, sin marca al final; agrupa sin importar mayúsculas", () => {
    const list = [
      { n: "a", brand: "Zeta" },
      { n: "b", brand: "" },
      { n: "c", brand: "mannol" },
      { n: "d", brand: "Alfa" },
      { n: "e", brand: "MANNOL" },
    ];
    const g = groupByBrand(list);
    expect(g.map((x) => x.label)).toEqual(["mannol", "Alfa", "Zeta", "Sin marca"]);
    expect(g[0].items.map((x) => x.n)).toEqual(["c", "e"]);
  });
  it("lista vacía o nula → []", () => {
    expect(groupByBrand([])).toEqual([]);
    expect(groupByBrand(null)).toEqual([]);
  });
});

describe("buildStockShareText", () => {
  const dateMs = new Date(2026, 11, 2, 10, 0, 0).getTime();
  it("solo stock > 0, separado por marca, con totales", () => {
    const text = buildStockShareText({
      warehouseName: "Centro",
      warehouseCode: "C1",
      dateMs,
      items: [
        { name: "Aceite 5W30", brand: "MANNOL", qty: 10 },
        { name: "Aceite 10W40", brand: "MANNOL", qty: 0 },
        { name: "Filtro X", brand: "Otra", qty: 3 },
        { name: "Sin marca prod", qty: 2 },
      ],
    });
    expect(text).toContain("*MANNOL · Stock disponible*");
    expect(text).toContain("Centro (C1)");
    expect(text).toContain("*MANNOL* (1 prod. · 10 u)");
    expect(text).toContain("• Aceite 5W30 — 10 u");
    expect(text).not.toContain("10W40");
    expect(text.indexOf("*MANNOL*")).toBeLessThan(text.indexOf("*Otra*"));
    expect(text.indexOf("*Otra*")).toBeLessThan(text.indexOf("*Sin marca*"));
    expect(text).toContain("Total: 3 productos · 15 unidades");
  });
  it("sin stock → mensaje claro", () => {
    const text = buildStockShareText({ warehouseName: "Centro", dateMs, items: [{ name: "A", brand: "M", qty: 0 }] });
    expect(text).toContain("Sin stock disponible.");
  });
});

describe("summarizeSaleItems", () => {
  it("un producto: nombre, cantidad y marca", () => {
    const r = summarizeSaleItems([{ name: "Aceite 5W30", brand: "MANNOL", quantity: 2 }]);
    expect(r).toEqual({ name: "Aceite 5W30", qty: 2, more: 0, brands: ["MANNOL"] });
  });
  it("varios productos: primero + cuántos más y marcas distintas sin repetir", () => {
    const r = summarizeSaleItems([
      { productName: "A", brand: "MANNOL", quantity: 1 },
      { name: "B", brand: "mannol", quantity: 1 },
      { name: "C", brand: "Otra", quantity: 1 },
      { name: "D", quantity: 1 },
    ]);
    expect(r.name).toBe("A");
    expect(r.more).toBe(3);
    expect(r.brands).toEqual(["MANNOL", "Otra"]);
  });
  it("sin items → vacío (la vista cae al código)", () => {
    expect(summarizeSaleItems([])).toEqual({ name: "", qty: 0, more: 0, brands: [] });
    expect(summarizeSaleItems(undefined).name).toBe("");
  });
});
