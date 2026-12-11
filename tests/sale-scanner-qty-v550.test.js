// =====================================================
// Tests v5.50.0 — El lector de venta lee UNA vez y pide la cantidad
// =====================================================
// Antes: `continuous: true` añadía +1 en cada lectura del escáner — una doble
// lectura (o el mismo código un momento de más delante de la cámara) metía
// unidades de más sin que se notara. Ahora: lectura única → diálogo «¿Cuántas
// unidades?» con stepper grande, botones rápidos y tope de stock. Además el
// lector mejora la calidad: cámara a 1080p, foco continuo y pasada invertida
// en ZXing (códigos claros sobre etiquetas oscuras).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { clampSaleQty, saleQtyChips } from "../js/sales-stats.js";

const ROOT = resolve(__dirname, "..");
const salesSrc = readFileSync(resolve(ROOT, "js/views/sales.js"), "utf8");
const scannerSrc = readFileSync(resolve(ROOT, "js/barcode-scanner.js"), "utf8");

describe("v5.50.0: cantidad del escáner de venta", () => {
  it("clampSaleQty: entero entre 1 y el stock disponible", () => {
    expect(clampSaleQty("1", 14)).toBe(1);
    expect(clampSaleQty("12", 14)).toBe(12);
    expect(clampSaleQty("99", 14)).toBe(14); // no pasa del stock
    expect(clampSaleQty(0, 14)).toBe(1); // nunca cero
    expect(clampSaleQty("-3", 14)).toBe(1);
    expect(clampSaleQty("2,5", 14)).toBe(2); // coma decimal → truncada
    expect(clampSaleQty("", 14)).toBe(1); // vacío = 1
    expect(clampSaleQty("abc", 14)).toBeNaN(); // el diálogo repinta el valor anterior
    expect(clampSaleQty("1500", 9999)).toBe(999); // tope duro anti-despiste
  });

  it("saleQtyChips: solo botones que caben en el stock", () => {
    expect(saleQtyChips(24)).toEqual([1, 2, 3, 5, 10, 12]);
    expect(saleQtyChips(10)).toEqual([1, 2, 3, 5, 10]);
    expect(saleQtyChips(4)).toEqual([1, 2, 3]);
    expect(saleQtyChips(2)).toEqual([1, 2]);
    expect(saleQtyChips(1)).toEqual([1]);
    expect(saleQtyChips(0)).toEqual([]);
  });

  it("el lector de venta ya NO es continuo: lee una vez y abre el diálogo de cantidad", () => {
    expect(salesSrc).not.toContain("continuous: true");
    expect(salesSrc).toContain("continuous: false");
    expect(salesSrc).toContain("openSaleQtyDialog(p)");
    expect(salesSrc).toContain("onClose: () => {");
    // el tope del diálogo descuenta lo que ya está en la venta
    expect(salesSrc).toContain("getStockQty(p.id) - inCart");
  });

  it("addProduct acepta qty y respeta el stock también en cantidades > 1", () => {
    // firma con qty por defecto 1 — todas las llamadas antiguas siguen igual
    expect(salesSrc).toContain("{ silent = false, quiet = false, qty = 1 } = {}");
    expect(salesSrc).toContain("(existing ? existing.quantity : 0) + qty > stockQty");
  });

  // v5.53.0: la cámara vuelve a 720p — la v5.50.0 la subió a 1080p y en el
  // teléfono que dejó de leer los QR el enfoque a 1080p es peor y ZXing va
  // más lento. El reintento invertido sigue, pero solo cada 3 fotogramas.
  it("calidad de lectura: cámara 720p, foco continuo y reintento de código invertido", () => {
    expect(scannerSrc).toContain("width: { ideal: 1280 }, height: { ideal: 720 }");
    expect(scannerSrc).toContain('focusMode: "continuous"');
    expect(scannerSrc).toContain("255 - lum[j]"); // pasada invertida en ZXing
    expect(scannerSrc).toContain("1000 / cw"); // más detalle que el tope anterior (800)
  });
});
