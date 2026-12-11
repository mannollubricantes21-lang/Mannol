// =====================================================
// Tests v5.53.0 — Cierre de caja por RANGO de fechas
// (de ___ a ___) + QR: el lector nativo ya no es el único
// =====================================================
import { describe, it, expect } from "vitest";
import {
  computeClosureStats,
  rangeDayKeys,
  closureRangeLabel,
  MAX_CLOSURE_RANGE_DAYS,
  buildClosureShareText,
} from "../js/sales-stats.js";

const DAY = 86400000;
const t1 = new Date(2026, 11, 1, 10, 0, 0).getTime(); // 2026-12-01
const t2 = new Date(2026, 11, 3, 10, 0, 0).getTime(); // 2026-12-03
const tOut = new Date(2026, 11, 10, 10, 0, 0).getTime();

function sale(amount, createdAt) {
  return {
    status: "COMPLETADA",
    createdAt,
    totalAmount: amount,
    paymentMode: "SINGLE",
    currency: "USD",
    items: [{ productId: "p1", name: "Aceite", quantity: 1, subtotal: amount }],
  };
}

describe("rangeDayKeys", () => {
  it("devuelve todos los días incluidos, ambos extremos", () => {
    expect(rangeDayKeys("2026-12-01", "2026-12-03")).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
    ]);
  });
  it("un solo día devuelve ese día", () => {
    expect(rangeDayKeys("2026-12-01", "2026-12-01")).toEqual(["2026-12-01"]);
  });
  it("al revés, fechas inválidas o más de 31 días → []", () => {
    expect(rangeDayKeys("2026-12-03", "2026-12-01")).toEqual([]);
    expect(rangeDayKeys("2026-12-01", "2026-13-01")).toEqual([]);
    expect(rangeDayKeys("2026-12-01", "2027-01-15")).toEqual([]);
    expect(MAX_CLOSURE_RANGE_DAYS).toBe(31);
  });
  it("cruza de mes bien", () => {
    expect(rangeDayKeys("2026-11-30", "2026-12-02")).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
  });
});

describe("closureRangeLabel", () => {
  it("dice del DD/MM/AAAA al DD/MM/AAAA", () => {
    expect(closureRangeLabel("2026-12-01", "2026-12-07")).toBe("del 01/12/2026 al 07/12/2026");
  });
});

describe("computeClosureStats en un rango", () => {
  it("suma solo las ventas dentro del período", () => {
    const from = new Date(2026, 11, 1).getTime();
    const to = new Date(2026, 11, 4).getTime();
    const s = computeClosureStats(
      [sale(25, t1), sale(40, t2), sale(99, tOut), { ...sale(10, t1), status: "CANCELADA" }],
      { fromMs: from, toMs: to },
    );
    expect(s.salesCount).toBe(2);
    expect(s.totalUSD).toBe(65);
    expect(s.unitsSold).toBe(2);
  });
});

describe("buildClosureShareText en un rango", () => {
  const stats = computeClosureStats([sale(25, t1), sale(40, t2)], {
    fromMs: new Date(2026, 11, 1).getTime(),
    toMs: new Date(2026, 11, 4).getTime(),
  });
  it("la cabecera dice el período, no un día", () => {
    const txt = buildClosureShareText({
      warehouseName: "Vedado",
      dateMs: t1,
      stats,
      rangeLabel: closureRangeLabel("2026-12-01", "2026-12-03"),
    });
    expect(txt).toContain("del 01/12/2026 al 03/12/2026");
    expect(txt).toContain("Ventas: *2*");
  });
  it("sin ventas en el período no dice «Sin ventas hoy»", () => {
    const txt = buildClosureShareText({
      warehouseName: "Vedado",
      dateMs: t1,
      stats: computeClosureStats([], {}),
      rangeLabel: closureRangeLabel("2026-12-01", "2026-12-03"),
    });
    expect(txt).toContain("Sin ventas en el período");
    expect(txt).not.toContain("Sin ventas hoy");
  });
  it("sin rango sigue diciendo la fecha de un día", () => {
    const txt = buildClosureShareText({ warehouseName: "Vedado", dateMs: t1, stats });
    expect(txt).toContain("1 de diciembre de 2026");
  });
});
