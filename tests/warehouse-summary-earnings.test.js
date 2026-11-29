// =====================================================
// Tests v5.43.0 — botón «Comisión» en el resumen del almacén
// =====================================================
// v5.41.0 puso la ganancia del vendedor en el resumen (Hoy/Semana/Mes) como
// texto «gana el vendedor …». v5.43.0 la convierte en el BOTÓN «Comisión»
// (dentro de la tarjeta, abre la sección Caja) a petición del usuario; la
// cifra usa el MISMO cálculo que la tarjeta mensual (saleVendorCommission)
// sobre las ventas COMPLETADAS del período, vía moneyPair (USD + MN).
import { describe, it, expect, vi, beforeEach } from "vitest";

const WH = { id: "wh-1", code: "VIB", name: "Víbora", sellerMode: "one", sellerName: "Ana" };
const HOY = Date.now();

// holder mutable para cambiar las ventas entre tests (vi.mock se evalúa al importar)
const holder = vi.hoisted(() => ({ ventas: [] }));

// 4 ventas: 2 COMPLETADAS de hoy (₱3 + $0.50 de comisión), 1 PENDIENTE
// (no cuenta) y 1 COMPLETADA de hace 3 días (fuera del período Hoy).
const VENTAS = [
  { id: "s1", warehouseId: WH.id, status: "COMPLETADA", createdAt: HOY, currency: "USD", totalAmount: 20,
    items: [{ productId: "p1", name: "Clavo", quantity: 2, price: 10, vendorCommission: 1.5, vendorCommissionCurrency: "MN" }] },
  { id: "s2", warehouseId: WH.id, status: "COMPLETADA", createdAt: HOY, currency: "USD", totalAmount: 15,
    items: [{ productId: "p2", name: "Martillo", quantity: 1, price: 15, vendorCommission: 0.5, vendorCommissionCurrency: "USD" }] },
  { id: "s3", warehouseId: WH.id, status: "PENDIENTE", createdAt: HOY, currency: "USD", totalAmount: 100,
    items: [{ productId: "p3", name: "Taladro", quantity: 1, price: 100, vendorCommission: 10, vendorCommissionCurrency: "USD" }] },
  { id: "s4", warehouseId: WH.id, status: "COMPLETADA", createdAt: HOY - 3 * 86400000, currency: "USD", totalAmount: 50,
    items: [{ productId: "p4", name: "Pintura", quantity: 1, price: 50, vendorCommission: 5, vendorCommissionCurrency: "USD" }] },
];

// db.js parcial: solo las llamadas del montaje; el resto queda real.
vi.mock("../js/db.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    listProducts: vi.fn(async () => []),
    listWarehouses: vi.fn(async () => [WH]),
    listSalesInRange: vi.fn(async () => []),
    listTransferRequests: vi.fn(async () => []),
    listDailyClosures: vi.fn(async () => []),
    subscribeSales: vi.fn((cb) => { cb(holder.ventas); return () => {}; }),
    subscribeStock: vi.fn((_id, cb) => { cb([]); return () => {}; }),
  };
});

import { mountWarehouseInterior } from "../js/views/warehouse-interior.js";
import { getStore } from "../js/store.js";

beforeEach(() => {
  holder.ventas = VENTAS;
  const store = getStore();
  store.setUser({ id: "u-pin", role: "empleado_pin", displayName: "Vendedor VIB" });
  store.setWarehouse({ ...WH });
  localStorage.clear();
});

function mount() {
  document.body.innerHTML = "";
  const el = document.createElement("div");
  document.body.appendChild(el);
  const unmount = mountWarehouseInterior(el, () => {});
  return { el, unmount };
}

describe("resumen del almacén: botón «Comisión» (v5.43.0)", () => {
  it("el botón Comisión muestra la ganancia del período y abre la sección Caja", () => {
    const { el, unmount } = mount();
    try {
      const btn = el.querySelector(".wi2-comi");
      expect(btn).toBeTruthy();
      expect(btn.dataset.go).toBe("wi-caja");
      const texto = btn.textContent;
      expect(texto).toContain("Comisión");
      // comisiones: MN 3.00 (Clavo 2 u × 1.5 MN) + USD 0.50 (Martillo 1 u × 0.5 USD)
      // v5.41.1: etiqueta de moneda explícita, USD primero, cada una aparte
      expect(texto).toContain("USD 0.50");
      expect(texto).toContain("MN 3.00");
      expect(texto).not.toContain("₱");
    } finally { unmount?.(); }
  });

  it("el texto viejo «gana el vendedor» ya no está en la columna lateral", () => {
    const { el, unmount } = mount();
    try {
      const side = el.querySelector(".wi2-sum-side");
      expect(side).toBeTruthy();
      const texto = side.textContent;
      expect(texto).not.toContain("gana el vendedor");
      expect(texto).not.toContain("ticket");
      // 2 COMPLETADAS de hoy; la PENDIENTE y la de hace 3 días no cuentan
      expect(texto).toContain("2 ventas");
    } finally { unmount?.(); }
  });

  it("el resumen grande sigue mostrando el total vendido (no se toca)", () => {
    const { el, unmount } = mount();
    try {
      expect(el.querySelector(".wi2-big")?.textContent).toBeTruthy();
      // las unidades también suman solo las del período (3 unidades hoy)
      expect(el.querySelector(".wi2-sum-side").textContent).toContain("3 unidades");
    } finally { unmount?.(); }
  });

  it("sin ventas muestra USD 0.00 en el botón y no rompe (0 ÷ 0 ya no existe)", () => {
    holder.ventas = [];
    const { el, unmount } = mount();
    try {
      const texto = el.querySelector(".wi2-comi").textContent;
      expect(texto).toContain("Comisión");
      expect(texto).toContain("USD 0.00");
      expect(el.querySelector(".wi2-sum-side").textContent).toContain("0 ventas");
      expect(texto).not.toContain("₱");
    } finally { unmount?.(); }
  });
});
