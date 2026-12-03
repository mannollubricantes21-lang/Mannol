// v5.52.0 — Editar una venta ya registrada (lógica pura)
import { describe, it, expect } from "vitest";
import {
  saleItemsLocked, saleEditBlock, editableItems, addProductToItems, setItemQuantity,
  removeItem, itemsTotal, maxQuantityFor, scalePayments, buildEditPatch,
} from "../js/sale-edit.js";

const mgr = { id: "m1", name: "JULIO", code: "J", commissionType: "PERCENT", commission: 5, commissionWholesale: 3 };
const sale = () => ({
  id: "S-1", code: "VED-1", status: "COMPLETADA", saleType: "RETAIL", paymentMode: "SINGLE",
  totalAmount: 60, items: [{ productId: "p1", name: "15w40", brand: "MANNOL", quantity: 2, unitPrice: 30, subtotal: 60, vendorCommission: 0 }],
  payments: [{ currency: "USD", amount: 60, amountUSD: 60, exchangeRate: 1 }],
  paidUSD: 60, paidMN: 0, paidEUR: 0, paidTransfer: 0, transferAmount: 0, managerId: null, note: null,
});

describe("editar venta", () => {
  it("bloquea ventas canceladas o por subir", () => {
    expect(saleEditBlock({ ...sale(), status: "CANCELADA" })).toMatch(/cancelada/i);
    expect(saleEditBlock({ ...sale(), pendingSync: true })).toMatch(/subido|suba/i);
    expect(saleEditBlock(sale())).toBeNull();
  });

  it("las ventas por caja no dejan tocar productos", () => {
    expect(saleItemsLocked({ saleType: "WHOLESALE", items: [] })).toBe(true);
    expect(saleItemsLocked(sale())).toBe(false);
  });

  it("añadir, cambiar cantidad y quitar", () => {
    let items = editableItems(sale());
    items = addProductToItems(items, { id: "p2", name: "ATF", brand: "MANNOL", salePrice: 30 }, 1);
    expect(items).toHaveLength(2);
    items = addProductToItems(items, { id: "p1", name: "15w40", salePrice: 30 }, 1); // ya estaba: suma 1
    expect(items[0].quantity).toBe(3);
    items = setItemQuantity(items, 0, 0); // mínimo 1
    expect(items[0].quantity).toBe(1);
    expect(itemsTotal(items)).toBe(60);
    expect(removeItem(items, 0)).toHaveLength(1);
  });

  it("el máximo incluye lo que la venta ya sacó del stock", () => {
    expect(maxQuantityFor(sale(), "p1", 3)).toBe(5);
    expect(maxQuantityFor({ ...sale(), status: "PENDIENTE" }, "p1", 3)).toBe(3);
  });

  it("el cobro USD sigue al nuevo total", () => {
    const p = scalePayments(sale(), 90);
    expect(p.paidUSD).toBe(90);
    expect(p.payments[0].amountUSD).toBe(90);
  });

  it("el cobro mixto se reparte en proporción y suma exacto", () => {
    const s = { ...sale(), paymentMode: "MULTI", totalAmount: 30, payments: [
      { currency: "USD", amount: 10, amountUSD: 10 },
      { currency: "MN", amount: 6600, amountUSD: 20, exchangeRate: 1 / 330 },
    ] };
    const p = scalePayments(s, 60);
    expect(p.paidUSD).toBe(20);
    expect(p.paidMN).toBe(13200);
    expect(p.payments.reduce((a, l) => a + l.amountUSD, 0)).toBeCloseTo(60, 2);
  });

  it("poner gestor a una venta sin gestor calcula su comisión (5 %)", () => {
    const s = sale();
    const { patch, preview } = buildEditPatch({ sale: s, items: editableItems(s), manager: mgr, note: "" });
    expect(patch.manager_id).toBe("m1");
    expect(patch.gestor_commission_usd).toBe(3);
    expect(preview.delta).toBe(0);
    expect(patch.total_amount).toBeUndefined(); // el cobro no se toca si el total no cambia
  });

  it("más productos → total, cobro y comisión nuevos", () => {
    const s = sale();
    const items = addProductToItems(editableItems(s), { id: "p2", name: "ATF", brand: "MANNOL", salePrice: 30 }, 1);
    const { patch, preview } = buildEditPatch({ sale: s, items, manager: mgr, note: " hola " });
    expect(patch.total_amount).toBe(90);
    expect(patch.paid_usd).toBe(90);
    expect(patch.gestor_commission_usd).toBe(4.5);
    expect(patch.note).toBe("hola");
    expect(preview.delta).toBe(30);
    expect(patch.items[1].product_id).toBe("p2");
  });

  it("venta por caja: solo gestor y nota (total y cobro intactos)", () => {
    const s = { ...sale(), saleType: "WHOLESALE", boxes: 10, totalAmount: 1200,
      items: [{ productId: "p1", name: "x", isWholesale: true, boxes: 10, quantity: 120, unitPrice: 10, subtotal: 1200, gestorCommissionPercent: 3 }] };
    const { patch } = buildEditPatch({ sale: s, items: editableItems(s), manager: mgr, note: "" });
    expect(patch.total_amount).toBeUndefined();
    expect(patch.gestor_commission_usd).toBe(36);
    expect(patch.gestor_commission_per_box).toBe(3.6);
  });
});
