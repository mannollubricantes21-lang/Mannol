// v5.51.27 — cada perfil ve solo sus ventas; el stock sigue siendo del almacén.
import { describe, it, expect } from "vitest";
import { salesOfSeller } from "../js/seller-earnings.js";

const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";
const wh = { id: "w1", sellerMode: "pin", sellerName: "Ana", sellerWeekendName: "Luis" };
const sale = (id, extra = {}) => ({ id, warehouseId: "w1", status: "COMPLETADA", ...extra });
const ids = (l) => l.map((s) => s.id);

describe("salesOfSeller — dos vendedores con PIN propio", () => {
  const sales = [
    sale("a", { sellerSlot: 1, userName: "Ana" }),
    sale("b", { sellerSlot: 2, userName: "Luis" }),
    sale("c", { userName: "Ana" }),              // antigua, sin sellerSlot
    sale("d", { userName: "Luis" }),             // antigua, sin sellerSlot
    sale("e", { userName: "Empleado · VIB" }),   // nombre desconocido → vendedor 1 (como antes)
  ];
  const pin = (slot, name) => ({ id: `pin-${Date.now()}`, role: "empleado_pin", sellerSlot: slot, displayName: name });

  it("el vendedor 1 no ve las ventas del 2", () => {
    expect(ids(salesOfSeller(sales, pin(1, "Ana"), wh))).toEqual(["a", "c", "e"]);
  });
  it("el vendedor 2 solo ve las suyas", () => {
    expect(ids(salesOfSeller(sales, pin(2, "Luis"), wh))).toEqual(["b", "d"]);
  });
  it("sin nombres configurados (Vendedor 1 / Vendedor 2) también se separan", () => {
    const bare = { id: "w1", sellerMode: "pin" };
    const l = [sale("x", { userName: "Vendedor 1" }), sale("y", { userName: "Vendedor 2" })];
    expect(ids(salesOfSeller(l, pin(1, "Vendedor 1"), bare))).toEqual(["x"]);
    expect(ids(salesOfSeller(l, pin(2, "Vendedor 2"), bare))).toEqual(["y"]);
  });
  it("PIN único (sin sellerSlot) ve todas las del almacén", () => {
    expect(salesOfSeller(sales, { id: "pin-1", role: "empleado_pin", sellerSlot: null }, wh)).toHaveLength(5);
  });
});

describe("salesOfSeller — cuentas de usuario", () => {
  const sales = [sale("a", { userId: U1 }), sale("b", { userId: U2 }), sale("c", { userId: null })];
  it("cada cuenta ve solo lo que registró", () => {
    expect(ids(salesOfSeller(sales, { id: U1, role: "warehouse" }, wh))).toEqual(["a"]);
    expect(ids(salesOfSeller(sales, { id: U2, role: "vendedor" }, wh))).toEqual(["b"]);
  });
  it("admin y gestor no se filtran", () => {
    expect(salesOfSeller(sales, { id: U1, role: "admin" }, wh)).toHaveLength(3);
    expect(salesOfSeller(sales, { id: U1, role: "gestor" }, wh)).toHaveLength(3);
  });
  it("entradas inválidas no rompen", () => {
    expect(salesOfSeller(null, { id: U1, role: "warehouse" })).toEqual([]);
    expect(salesOfSeller(sales, null)).toHaveLength(3);
  });
});
