// =====================================================
// v5.47.0 — SALIDA para las ventas «para revisar» (Fase 2 del plan)
// Antes una venta bloqueada quedaba congelada para siempre: no se subía,
// no aparecía en las listas y no había nada que hacer con ella. Ahora se
// puede reintentar (una o todas) sin perder la idempotencia: el clientRef
// NO cambia, así la RPC evita duplicados si la venta llegó a medias.
// =====================================================
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const fakeClient = () => ({ client: {} });

vi.mock("../js/supabase.js", () => ({
  getSupabase: vi.fn(async () => fakeClient()),
  isSupabaseConfiguredAsync: vi.fn(async () => true),
}));

import {
  retryBlockedSale,
  retryAllBlocked,
  blockedReasonText,
  getPendingSales,
  discardBlockedSale,
} from "../js/offline-sync.js";
import { addToQueue, readQueue, updateQueuedSale } from "../js/offline-queue.js";

const ROOT = resolve(__dirname, "..");
const VIB = { id: "11111111-1111-4111-8111-111111111111", code: "VIB", name: "Víbora" };

const sale = (id, wh, code) => ({
  id, clientRef: `ref-${id}`, code,
  warehouseId: wh.id, warehouseCode: wh.code, warehouseName: wh.name,
  totalUSD: 10, currency: "USD", status: "COMPLETADA",
  items: [{ productId: "p1", quantity: 1, unitPrice: 10, subtotal: 10 }],
  createdAt: Date.now(),
});

// Bloquea igual que runSync: patch con _blocked sobre la venta en cola
const block = (id, reason = "warehouse_missing") => {
  updateQueuedSale(id, { _blocked: reason, _blockedAt: Date.now() });
};

describe("salida para ventas bloqueadas (v5.47)", () => {
  beforeEach(() => {
    vi.useFakeTimers(); // evita que el reintento dispare una sync real
    localStorage.clear();
    localStorage.setItem("mannol-offline-queue-v2", "[]");
    localStorage.setItem("mannol-offline-uploaded-v1", "[]");
  });
  afterEach(() => vi.useRealTimers());

  it("retryBlockedSale limpia el bloqueo y conserva el clientRef", () => {
    addToQueue(sale("1", VIB, "VIB-1"));
    block("1", "sync_failed");
    expect(getPendingSales()[0].blockedReason).toBe("sync_failed");

    expect(retryBlockedSale("1")).toBe(true);
    const [s] = getPendingSales();
    expect(s.blockedReason).toBeNull();
    expect(s.attempts).toBe(0);
    expect(s.clientRef).toBe("ref-1"); // idempotencia intacta
    expect(readQueue()[0]._blocked).toBeFalsy();
  });

  it("retryBlockedSale devuelve false si no existe o no estaba bloqueada", () => {
    addToQueue(sale("2", VIB, "VIB-2"));
    expect(retryBlockedSale("2")).toBe(false); // normal, no bloqueada
    expect(retryBlockedSale("nope")).toBe(false);
  });

  it("retryAllBlocked desbloquea SOLO las bloqueadas y cuenta cuántas", () => {
    addToQueue(sale("3", VIB, "VIB-3"));
    addToQueue(sale("4", VIB, "VIB-4"));
    addToQueue(sale("5", VIB, "VIB-5"));
    block("3", "warehouse_missing");
    block("4", "sale_invalid");

    expect(retryAllBlocked()).toBe(2);
    const pend = getPendingSales();
    expect(pend.every((s) => !s.blockedReason)).toBe(true);
    expect(pend.find((s) => s.id === "5").clientRef).toBe("ref-5");
    // repetir no hace nada
    expect(retryAllBlocked()).toBe(0);
  });

  it("discardBlockedSale sigue funcionando (ahora es la segunda opción, no la única)", () => {
    addToQueue(sale("6", VIB, "VIB-6"));
    block("6", "items_empty");
    expect(discardBlockedSale("6")).toBe(true);
    expect(readQueue()).toHaveLength(0);
  });

  it("blockedReasonText traduce el motivo a texto claro", () => {
    expect(blockedReasonText("warehouse_missing")).toMatch(/ya no existe/);
    expect(blockedReasonText("cualquiera")).toBe("cualquiera");
    expect(blockedReasonText(undefined)).toMatch(/Sin motivo/);
  });

  it("el modal «Ventas en espera» ofrece Reintentar (una y todas)", () => {
    const src = readFileSync(resolve(ROOT, "js/components/sync-banner.js"), "utf8");
    expect(src).toMatch(/data-retry-sale/);
    expect(src).toMatch(/data-pending-retry-all/);
    expect(src).toMatch(/retryBlockedSale/);
    expect(src).toMatch(/retryAllBlocked/);
  });
});
