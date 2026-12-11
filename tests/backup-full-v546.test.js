import { describe, it, expect } from "vitest";
import { buildBackupSheets } from "../js/backup.js";

// v5.46.0 — La copia de seguridad cubre el ESQUEMA COMPLETO: a las 8 hojas
// originales se suman usuarios, ajustes, tasas, config de tasas, tarjetas,
// movimientos de tarjeta, traspasos, solicitudes y pagos de comisiones.
// Regla de seguridad: el PIN y el token de elToque NO viajan en la copia.

describe("copia de seguridad con esquema completo (v5.46)", () => {
  const data = {
    warehouses: [
      { id: "w1", name: "Víbora", code: "VIB" },
      { id: "w2", name: "Centro", code: "CEN" },
    ],
    products: [{ id: "p1", name: "Aceite 5W30", brand: "MANNOL" }],
    managers: [{ id: "m1", name: "Ana", commissionType: "PERCENT", commission: 5 }],
    sales: [],
    users: [
      { username: "ana", displayName: "Ana Pérez", email: "ana@mannol.cu", role: "admin", active: true },
      { username: "luis", displayName: "Luis", email: "luis@mannol.cu", role: "vendedor", warehouseCode: "VIB", active: false },
    ],
    settings: [{ businessName: "MANNOL Habana", elToqueEnabled: true, elToqueMarkup: 5,
      mixSurchargeOptions: [10, 20], mixSurchargeDefault: 10,
      weekendRedirectEnabled: false, lastRateSync: Date.UTC(2026, 10, 30, 12) }],
    rates: [
      { id: "USD", currency: "USD", rateUSD: 1, source: "api", updatedAt: Date.UTC(2026, 10, 30, 12) },
      { id: "MN", currency: "MN", rateUSD: 0.001, source: "api", updatedAt: Date.UTC(2026, 10, 30, 12) },
    ],
    rateConfig: [{ markupMode: "FIXED", markupUsd: 10, markupEur: 10, manualUsdRate: null,
      manualEurRate: null, lastUsdRate: 420, lastEurRate: 480, autoSync: true, lastSyncAt: Date.UTC(2026, 10, 30, 12) }],
    cards: [
      { id: "c1", name: "Tarjeta 001", bank: "BPA", last4: "1234", initialBalance: 100, balanceCurrency: "USD", active: true },
    ],
    cardMovements: [
      { id: "cm1", cardId: "c1", movementType: "CARGA", amount: 50, currency: "USD", note: "recarga", userName: "ana", createdAt: Date.UTC(2026, 10, 29, 10) },
    ],
    stockTransfers: [
      { id: "t1", code: "TR-1", productId: "p1", productName: "Aceite 5W30", quantity: 6,
        fromWarehouseId: "w1", toWarehouseId: "w2", status: "COMPLETADO",
        requestedByName: "Luis", processedByName: "Ana", processedAt: Date.UTC(2026, 10, 29, 9), note: "" },
    ],
    transferRequests: [
      { id: "r1", code: "SOL-1", productId: "p1", productName: "Aceite 5W30", quantity: 4,
        fromWarehouseId: "w2", toWarehouseId: "w1", status: "PENDIENTE",
        requestedByName: "Ana", createdAt: Date.UTC(2026, 10, 30, 8), note: "urgente" },
    ],
    commissionPayouts: [
      { id: "pg1", managerId: "m1", year: 2026, month: 10, paidAt: Date.UTC(2026, 10, 28, 15), paidBy: "admin" },
    ],
    sellerPayouts: [
      { id: "pv1", warehouseId: "w1", shiftKey: "2026-11-28|1", sellerName: "Luis", year: 2026, month: 10,
        amountUsd: 12.5, amountMn: 0, paidAt: Date.UTC(2026, 10, 28, 18), paidBy: "ana" },
    ],
  };

  const sheet = (sh, name) => sh.find((s) => s.name === name);

  it("las 18 hojas están, en orden", () => {
    const sh = buildBackupSheets(data);
    expect(sh.map((s) => s.name)).toEqual([
      "Resumen", "Ventas", "Detalle de ventas", "Productos", "Stock", "Almacenes", "Gestores", "Cierres de caja",
      "Usuarios", "Ajustes", "Tasas", "Config tasas", "Tarjetas", "Movimientos de tarjeta",
      "Traspasos", "Solicitudes traspaso", "Pagos gestores", "Pagos vendedores",
    ]);
  });

  it("usuarios con rol, almacén y estado", () => {
    const rows = sheet(buildBackupSheets(data), "Usuarios").rows;
    expect(rows[1]).toEqual(["ana", "Ana Pérez", "ana@mannol.cu", "admin", "", "Sí"]);
    expect(rows[2]).toEqual(["luis", "Luis", "luis@mannol.cu", "vendedor", "VIB", "No"]);
  });

  it("ajustes como pares clave/valor, SIN PIN en ninguna celda", () => {
    const rows = sheet(buildBackupSheets(data), "Ajustes").rows;
    expect(rows).toContainEqual(["Nombre del negocio", "MANNOL Habana"]);
    expect(rows).toContainEqual(["Recargos del pago mixto", "10, 20"]);
    const flat = rows.flat().join(" | ");
    expect(flat.toLowerCase()).not.toContain("pin");
    expect(flat).not.toContain("2025");
    expect(flat).not.toContain("salt");
    expect(flat).not.toContain("hash");
  });

  it("tasas y config de tasas (sin api_token)", () => {
    const sh = buildBackupSheets(data);
    // v5.53.2: las horas del Excel son de La Habana (UTC-5 en noviembre),
    // no UTC ni la hora local del equipo: 12:00 UTC = 07:00 en La Habana.
    expect(sheet(sh, "Tasas").rows[1]).toEqual(["USD", 1, "api", "2026-11-30 07:00"]);
    const cfg = sheet(sh, "Config tasas").rows[1];
    expect(cfg[0]).toBe("FIXED");
    expect(cfg[1]).toBe(10);
    expect(cfg[4]).toBe("Sí"); // sin columnas de EUR desde v5.52.1
    const flat = sheet(sh, "Config tasas").rows.flat().join(" | ");
    expect(flat.toLowerCase()).not.toContain("token");
  });

  it("tarjetas solo con last4 (nunca el número completo) y movimientos con nombre de tarjeta", () => {
    const sh = buildBackupSheets(data);
    const tarjeta = sheet(sh, "Tarjetas").rows[1];
    expect(tarjeta).toEqual(["Tarjeta 001", "BPA", "1234", 100, "USD", "Sí"]);
    const mov = sheet(sh, "Movimientos de tarjeta").rows[1];
    expect(mov[1]).toBe("Tarjeta 001"); // resuelto por cardId
    expect(mov[2]).toBe("CARGA");
    expect(mov[3]).toBe(50);
  });

  it("traspasos y solicitudes con nombres de almacén y personas", () => {
    const sh = buildBackupSheets(data);
    const traspaso = sheet(sh, "Traspasos").rows[1];
    expect(traspaso.slice(2, 8)).toEqual([6, "Víbora", "Centro", "COMPLETADO", "Luis", "Ana"]);
    const sol = sheet(sh, "Solicitudes traspaso").rows[1];
    expect(sol.slice(2, 9)).toEqual([4, "Centro", "Víbora", "PENDIENTE", "Ana", "", "2026-11-30 03:00"]); // 08:00 UTC = 03:00 en La Habana
    expect(sol[9]).toBe("urgente");
  });

  it("pagos de gestores y vendedores con nombres", () => {
    const sh = buildBackupSheets(data);
    expect(sheet(sh, "Pagos gestores").rows[1]).toEqual(["Ana", 2026, 10, "2026-11-28 10:00", "admin"]); // 15:00 UTC = 10:00 en La Habana
    const pv = sheet(sh, "Pagos vendedores").rows[1];
    expect(pv[0]).toBe("Víbora");
    expect(pv[5]).toBe(12.5);
  });

  it("las fechas salen en hora de La Habana, no en UTC ni en la hora local del equipo", () => {
    // v5.53.2: 05:00 UTC es la medianoche en La Habana (00:00, no 24:00) y
    // 10:00 UTC son las 05:00. Si el formateo volviera a usar la hora local,
    // este test fallaría en cualquier zona que no sea La Habana.
    const sh = buildBackupSheets({
      warehouses: [{ id: "w1", name: "Víbora", code: "VIB" }],
      sales: [
        { code: "V-1", createdAt: Date.UTC(2026, 10, 30, 5), warehouseId: "w1", status: "COMPLETADA", totalAmount: 10, currency: "USD", items: [] },
        { code: "V-2", createdAt: Date.UTC(2026, 10, 29, 10), warehouseId: "w1", status: "COMPLETADA", totalAmount: 20, currency: "USD", items: [] },
      ],
    });
    const ventas = sheet(sh, "Ventas").rows;
    expect(ventas[1][1]).toBe("2026-11-29 05:00");
    expect(ventas[2][1]).toBe("2026-11-30 00:00");
  });

  it("el Resumen cuenta el esquema nuevo", () => {
    const resumen = sheet(buildBackupSheets(data), "Resumen").rows;
    expect(resumen).toContainEqual(["Usuarios", 2]);
    expect(resumen).toContainEqual(["Tarjetas", 1]);
    expect(resumen).toContainEqual(["Traspasos", 1]);
    expect(resumen).toContainEqual(["Pagos de gestores", 1]);
    expect(resumen).toContainEqual(["Pagos de vendedores", 1]);
  });

  it("sin datos nuevos sigue funcionando (hojas con cabecera sola)", () => {
    const sh = buildBackupSheets({ sales: [] });
    expect(sh).toHaveLength(18);
    expect(sheet(sh, "Usuarios").rows).toHaveLength(1); // solo cabecera
    expect(sheet(sh, "Ajustes").rows).toHaveLength(1);
  });

  it("el .xlsx completo sigue siendo un zip válido", async () => {
    const { buildXlsx } = await import("../js/xlsx-lite.js");
    const bytes = buildXlsx(buildBackupSheets(data));
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
  });
});
