// =====================================================
// Tests v5.42.0 — comisiones de GESTORES con USD y MN separados
// =====================================================
// El admin pidió que las comisiones de los gestores salgan con USD y MN
// separados (etiqueta explícita, sin ₱/$, y sin el total fundido a USD
// con conversión que había en el pie de la tabla).
import { describe, it, expect, vi, beforeEach } from "vitest";

const REGISTROS = [
  { managerId: "g1", name: "Carlos", code: "G-01", phone: "53000000", managerType: "LOCAL",
    warehouseName: "Víbora", commission: 5, commissionType: "PERCENT", salesCount: 4,
    weekdayCount: 3, weekendCount: 1, totalUnits: 10, totalSales: 300,
    amountUSD: 15, amountMN: 0, retailUSD: 10, retailCount: 3, wholesaleUSD: 5, wholesaleCount: 1,
    paid: false },
  { managerId: "g2", name: "María", code: "G-02", phone: "", managerType: "LOCAL",
    warehouseName: "Cebra", commission: 5, commissionType: "PERCENT", salesCount: 2,
    weekdayCount: 2, weekendCount: 0, totalUnits: 4, totalSales: 100,
    amountUSD: 0, amountMN: 800, paid: true },
];

vi.mock("../js/db.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    listManagerCommissions: vi.fn(async () => REGISTROS),
    markManagerCommissionPaid: vi.fn(async () => {}),
  };
});

import { mountCommissionsView } from "../js/views/commissions.js";
import { getStore } from "../js/store.js";

beforeEach(() => {
  getStore().setUser({ id: "u-admin", role: "admin", displayName: "Dueño" });
});

function mount() {
  document.body.innerHTML = "";
  const el = document.createElement("div");
  document.body.appendChild(el);
  const unmount = mountCommissionsView(el, () => {});
  return { el, unmount };
}

describe("comisiones de gestores: USD y MN separados (v5.42.0)", () => {
  it("cada gestor muestra su comisión MN y USD por separado, sin ₱ ni $", async () => {
    const { el, unmount } = mount();
    try {
      // esperar DATOS (la tabla del skeleton también existe al inicio)
      await vi.waitFor(() => expect(el.textContent).toContain("Carlos"));
      const todo = el.textContent;
      expect(todo).toContain("USD 15.00");  // Carlos (ventas normales + caja)
      expect(todo).toContain("MN 800.00");  // María (comisión en MN)
      expect(todo).not.toContain("₱");
      expect(todo).not.toContain("Normales $"); // el desglose de caja también etiquetado
      expect(todo).toContain("Normales USD 10.00");
    } finally { unmount?.(); }
  });

  it("las tarjetas de totales muestran USD + MN juntos con etiquetas", async () => {
    const { el, unmount } = mount();
    try {
      await vi.waitFor(() => expect(el.textContent).toContain("USD 15.00 + MN 800.00"));
      const todo = el.textContent;
      // pagadas: solo MN 800 (María, sin placeholder USD 0.00 falso)
      // pendientes: solo USD 15 (Carlos) — cada moneda sale limpia y separada
      expect(todo).toContain("MN 800.00");
      expect(todo).toContain("USD 15.00");
    } finally { unmount?.(); }
  });

  it("el pie de la tabla ya NO funde MN a USD con conversión", async () => {
    const { el, unmount } = mount();
    try {
      await vi.waitFor(() => expect(el.querySelector("tfoot")).toBeTruthy());
      const tfoot = el.querySelector("tfoot").textContent;
      expect(tfoot).toContain("MN 800.00");
      expect(tfoot).toContain("USD 15.00");
      // antes: totalUSD + totalMN × tasa fundido en una sola cifra USD
      expect(tfoot).not.toContain("$");
    } finally { unmount?.(); }
  });
});
