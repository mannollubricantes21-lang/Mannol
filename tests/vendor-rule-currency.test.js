// =====================================================
// Tests v5.42.0 — regla «por venta» del vendedor con MONEDA (USD o MN)
// =====================================================
// El admin pidió poder poner la comisión en MN o USD. La regla por venta
// (lo normal) ahora guarda `currency`; los ítems de la venta viajan con
// esa moneda y las ganancias la muestran etiquetada (sin ₱/$).
import { describe, it, expect } from "vitest";
import { normalizeVendorRule, vendorRuleLabel, applyVendorRuleToItems, DEFAULT_VENDOR_RULE } from "../js/vendor-rule.js";
import { itemVendorCommission, moneyPair } from "../js/seller-earnings.js";

describe("regla por venta con moneda (v5.42.0)", () => {
  it("normalizeVendorRule: USD por defecto, MN si se pide, basura → USD", () => {
    expect(DEFAULT_VENDOR_RULE.currency).toBe("USD");
    expect(normalizeVendorRule(null).currency).toBe("USD");
    expect(normalizeVendorRule({}).currency).toBe("USD");
    expect(normalizeVendorRule({ currency: "MN" }).currency).toBe("MN");
    expect(normalizeVendorRule({ currency: "mn" }).currency).toBe("MN"); // tolera minúsculas
    expect(normalizeVendorRule({ currency: "EUR" }).currency).toBe("USD"); // solo USD|MN
    // los montos siguen normalizándose igual que antes
    expect(normalizeVendorRule({ threshold: "30", above: "2", below: "0.5" }))
      .toMatchObject({ threshold: 30, above: 2, below: 0.5 });
  });

  it("regla antigua sin moneda guardada (jsonb viejo): sigue en USD y no rompe", () => {
    const r = normalizeVendorRule(JSON.stringify({ threshold: 25, above: 1, below: 0.4 }));
    expect(r.currency).toBe("USD");
    const out = applyVendorRuleToItems([{ productId: "p1", quantity: 1, subtotal: 30 }], 30, r);
    expect(out.items[0].vendorSaleCommission).toBe(1);
    expect(out.items[0].vendorSaleCommissionCurrency).toBe("USD");
  });

  it("vendorRuleLabel con la moneda elegida (sin ₱ ni $)", () => {
    expect(vendorRuleLabel({ currency: "USD" }))
      .toBe("Venta desde USD 25.00 → USD 1.00 · menos de USD 25.00 → USD 0.40");
    expect(vendorRuleLabel({ currency: "MN", threshold: 400, above: 20, below: 8 }))
      .toBe("Venta desde MN 400.00 → MN 20.00 · menos de MN 400.00 → MN 8.00");
    expect(vendorRuleLabel(null)).not.toContain("$"); // regla por defecto: USD sin símbolo
  });

  it("applyVendorRuleToItems etiqueta la comisión con la MONEDA de la regla", () => {
    const items = [{ productId: "p1", name: "Aceite", quantity: 2, subtotal: 30 }];
    const usd = applyVendorRuleToItems(items, 30, { threshold: 25, above: 1, below: 0.4 });
    expect(usd.items[0].vendorSaleCommission).toBe(1);
    expect(usd.items[0].vendorSaleCommissionCurrency).toBe("USD");

    const mn = applyVendorRuleToItems(items, 30, { threshold: 700, above: 40, below: 15, currency: "MN" });
    // venta de 30 < umbral 700 → cobra el tramo «menos»: 15
    expect(mn.items[0].vendorSaleCommission).toBe(15);
    expect(mn.items[0].vendorSaleCommissionCurrency).toBe("MN");
  });

  it("la ganancia del vendedor lee la comisión en MN y la muestra etiquetada", () => {
    // venta de 30 con regla MN (desde 700 → 40, menos → 15): cobra 15 MN
    const out = applyVendorRuleToItems(
      [{ productId: "p1", name: "Aceite", quantity: 2, subtotal: 30 }],
      30, { threshold: 700, above: 40, below: 15, currency: "MN" }
    );
    const c = itemVendorCommission(out.items[0], null);
    expect(c.mn).toBe(15);
    expect(c.usd).toBe(0);
    expect(moneyPair(c.usd, c.mn)).toBe("MN 15.00"); // «gana el vendedor MN 15.00»
  });
});
