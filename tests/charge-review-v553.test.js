import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { chargeReviewLines } from "../js/sales-stats.js";

// v5.53.3 — En el paso de cobro se ve TODO lo que se va a cobrar antes de
// completar el pago (antes solo salía el total y la cantidad de productos).
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");

describe("chargeReviewLines: el apartado «Productos a cobrar» (v5.53.3)", () => {
  it("por unidad: una línea por producto, con marca, unidades y total", () => {
    const r = chargeReviewLines({
      saleType: "RETAIL",
      cart: [
        { name: "Aceite 5W-30", brand: "MANNOL", quantity: 2, unitPrice: 12, subtotal: 24 },
        { name: "Filtro", brand: "MANNOL", quantity: 1, unitPrice: 5, subtotal: 5 },
      ],
    });
    expect(r.lines).toEqual([
      { name: "Aceite 5W-30", brand: "MANNOL", qty: 2, unitPrice: 12, amount: 24, note: "" },
      { name: "Filtro", brand: "MANNOL", qty: 1, unitPrice: 5, amount: 5, note: "" },
    ]);
    expect(r.units).toBe(3);
    expect(r.total).toBe(29);
  });

  it("misma numeración, distinta marca: las líneas se distinguen por la marca", () => {
    // v5.53.4: dos 5W-30 (MANNOL y FANFARO) no pueden verse iguales en el cobro.
    const r = chargeReviewLines({
      saleType: "RETAIL",
      cart: [
        { name: "Aceite 5W-30", brand: "MANNOL", quantity: 1, unitPrice: 12, subtotal: 12 },
        { name: "Aceite 5W-30", brand: "FANFARO", quantity: 1, unitPrice: 9, subtotal: 9 },
      ],
    });
    expect(r.lines.map((l) => `${l.brand} ${l.name}`)).toEqual(["MANNOL Aceite 5W-30", "FANFARO Aceite 5W-30"]);
    expect(r.total).toBe(21);
  });

  it("por unidad: el subtotal se calcula si falta, y el carrito vacío no da líneas", () => {
    const r = chargeReviewLines({
      saleType: "RETAIL",
      cart: [{ name: "Grasa", quantity: 3, unitPrice: 4 }],
    });
    expect(r.lines[0].amount).toBe(12);
    expect(chargeReviewLines({ saleType: "RETAIL", cart: [] })).toEqual({ lines: [], units: 0, total: 0 });
  });

  it("mayorista: una sola línea con marca, cajas, pomos y precio por caja", () => {
    const r = chargeReviewLines({
      saleType: "WHOLESALE",
      wholesale: { name: "Aceite 5W-30", brand: "MANNOL", boxes: 2, unitsPerBox: 12, pricePerBox: 100 },
    });
    expect(r.lines).toEqual([
      { name: "Aceite 5W-30", brand: "MANNOL", qty: 2, unitPrice: 100, amount: 200, note: "2 cajas × 12 pomos" },
    ]);
    expect(r.units).toBe(24);
    expect(r.total).toBe(200);
  });

  it("mayorista: sin producto no da líneas, y no acepta cantidades negativas", () => {
    expect(chargeReviewLines({ saleType: "WHOLESALE", wholesale: null })).toEqual({ lines: [], units: 0, total: 0 });
    const r = chargeReviewLines({
      saleType: "WHOLESALE",
      wholesale: { name: "Aceite", brand: "MANNOL", boxes: -1, unitsPerBox: 12, pricePerBox: 100 },
    });
    expect(r).toEqual({ lines: [{ name: "Aceite", brand: "MANNOL", qty: 0, unitPrice: 100, amount: 0, note: "0 cajas × 12 pomos" }], units: 0, total: 0 });
  });
});

describe("el apartado sale en el paso de cobro, y solo ahí (v5.53.3)", () => {
  it("sales.js pinta «Productos a cobrar» con las líneas de chargeReviewLines", () => {
    const src = read("js/views/sales.js");
    expect(src).toContain("chargeReviewLines");
    expect(src).toContain('aria-label="Productos a cobrar"');
    expect(src).toContain("sale-review");
    // Solo lectura: para cambiar algo hay que volver al carrito.
    expect(src).toContain("Revisa antes de cobrar");
    expect(src).toContain("«Cambiar» arriba para volver a los productos");
    // v5.53.4: cada línea dice la marca — dos productos con la misma
    // numeración (dos 5W-30) solo se distinguen por la marca.
    expect(src).toContain("esc(l.brand)");
    expect(src).toContain("brand: wholesaleProduct.brand");
    // Mayorista también: la línea lleva cajas y pomos, no el carrito.
    expect(src).toContain("wholesaleProduct.unitsPerBox");
  });

  it("el CSS solo lo muestra en el paso de cobro del teléfono", () => {
    const css = read("css/mobile-ux.css");
    expect(css).toContain(".sale-review { display: none; }");
    expect(css).toMatch(/@media \(max-width: 1023\.98px\) \{\s*\.sale-form-panel\[data-step="pay"\] \.sale-review \{ display: block; \}/);
  });
});
