// =====================================================
// v5.52.2 — Auditoría: ninguna venta se sube dos veces ni «sola»
// =====================================================
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const fakeClient = () => ({
  client: {},
  from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: [], error: null }) }) }) }),
});
vi.mock("../js/supabase.js", () => ({
  getSupabase: vi.fn(async () => fakeClient()),
  isSupabaseConfiguredAsync: vi.fn(async () => true),
}));
vi.mock("../js/ui.js", () => ({ toast: vi.fn() }));
vi.mock("../js/db.js", () => ({
  saveSale: vi.fn(async () => {}),
  adjustStock: vi.fn(async () => {}),
  deductSaleStockAtomic: vi.fn(async () => ({ ok: true, shortages: [] })),
  registerSaleRemote: vi.fn(),
  recordCardMovementForSale: vi.fn(async () => {}),
  isUuid: (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v)),
}));

import * as db from "../js/db.js";
import { enqueueSale, syncOfflineQueue, discardQueuedSale, getPendingSales } from "../js/offline-sync.js";
import { readQueue, wasUploaded, addToQueue, updateQueuedSale } from "../js/offline-queue.js";
import { acquireRegisterLock, releaseRegisterLock, markRegistered, clearRegistered, LOCK_TTL_MS, RECENT_MS } from "../js/register-guard.js";

const VIB = "11111111-1111-4111-8111-111111111111";
const P1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
let n = 0;
const newSale = (qty = 2) => {
  n++;
  return { id: `S-${1_700_000_000_000 + n}-x${n}`, code: `VIB-T${n}`, warehouseId: VIB, warehouseCode: "VIB", warehouseName: "VIB",
    status: "COMPLETADA", totalUSD: 10, createdAt: Date.now(), items: [{ productId: P1, quantity: qty }] };
};

let cloud;
const cloudRegister = (sale) => {
  if (cloud.sales.has(sale.clientRef)) return { ok: true, duplicate: true, sale_id: sale.id, deducted: 0, shortages: [] };
  cloud.sales.set(sale.clientRef, { ...sale });
  return { ok: true, duplicate: false, sale_id: sale.id, deducted: 1, shortages: [] };
};
async function sync() {
  let done = false, result;
  const p = syncOfflineQueue({ silent: true, immediate: true }).then((r) => { done = true; result = r; });
  for (let i = 0; i < 200 && !done; i++) await vi.advanceTimersByTimeAsync(50);
  await p; vi.clearAllTimers();
  return result;
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => true });
  cloud = { sales: new Map() };
  vi.mocked(db.registerSaleRemote).mockReset().mockImplementation(async (s) => cloudRegister(s));
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe("«Deshacer» nunca deja una venta suelta en la nube", () => {
  it("antes de intentar subir, se puede retirar", () => {
    const s = enqueueSale(newSale());
    expect(discardQueuedSale(s.id)).toBe(true);
    expect(readQueue()).toHaveLength(0);
  });

  it("si la subida llegó a la nube pero la respuesta se perdió, ya NO se puede deshacer y no se duplica", async () => {
    vi.mocked(db.registerSaleRemote).mockImplementationOnce(async (s) => { cloudRegister(s); throw new TypeError("Failed to fetch"); });
    const s = enqueueSale(newSale());
    await sync();                                      // la nube la guardó, la app no lo sabe
    expect(readQueue()).toHaveLength(1);
    expect(discardQueuedSale(s.id)).toBe(false);       // antes se podía: quedaba una venta «sola» en la nube
    expect(readQueue()).toHaveLength(1);
    await sync();                                      // reintento con el MISMO clientRef
    expect(readQueue()).toHaveLength(0);
    expect(cloud.sales.size).toBe(1);
  });

  it("otra pestaña subiéndola (sin estado en esta): también bloquea el deshacer", () => {
    const s = enqueueSale(newSale());
    // simula el marcador que deja la pestaña que está subiéndola
    updateQueuedSale(s.id, { _uploadStartedAt: Date.now() });
    expect(readQueue().find((x) => x.id === s.id)?._uploadStartedAt).toBeTruthy();
    expect(discardQueuedSale(s.id)).toBe(false);
  });
});

describe("la misma venta no entra ni sube dos veces", () => {
  it("meter dos veces el mismo clientRef deja una sola en la cola", () => {
    const a = enqueueSale(newSale());
    const b = { ...newSale(), clientRef: a.clientRef };
    expect(addToQueue(b)).toBe(false);
    expect(readQueue()).toHaveLength(1);
  });

  it("después de subida, volver a meterla (reintento tras un fallo de pantalla) no la repite", async () => {
    const a = enqueueSale(newSale());
    await sync();
    expect(wasUploaded(a.clientRef)).toBe(true);
    expect(addToQueue({ ...newSale(), clientRef: a.clientRef })).toBe(false);
    await sync();
    expect(cloud.sales.size).toBe(1);
    expect(db.registerSaleRemote).toHaveBeenCalledTimes(1);
  });

  it("pendiente en cola: getPendingSales lo ve por clientRef (así la pantalla no crea otra)", () => {
    const a = enqueueSale(newSale());
    expect(getPendingSales().some((x) => x.clientRef === a.clientRef)).toBe(true);
  });

  it("dos sincronizaciones a la vez suben UNA sola vez", async () => {
    enqueueSale(newSale());
    const p1 = syncOfflineQueue({ silent: true, immediate: true });
    const p2 = syncOfflineQueue({ silent: true, immediate: true });
    for (let i = 0; i < 20; i++) await vi.advanceTimersByTimeAsync(50);
    await Promise.all([p1, p2]); vi.clearAllTimers();
    expect(cloud.sales.size).toBe(1);
  });

  it("una venta con productos de prueba NO se sube sola", async () => {
    enqueueSale({ ...newSale(), items: [{ productId: "demo-1", quantity: 1 }] });
    const r = await sync();
    expect(r.blocked).toBe(1);
    expect(cloud.sales.size).toBe(0);
  });
});

describe("guarda contra doble registro (entre pestañas)", () => {
  const FP = "wh#RETAIL#p1:2:30##S0##60";
  beforeEach(() => { localStorage.clear(); });

  it("la misma venta ya registrándose en otra pestaña se ignora", () => {
    expect(acquireRegisterLock(FP, { now: 1000 }).ok).toBe(true);
    expect(acquireRegisterLock(FP, { now: 1500 })).toEqual({ ok: false, reason: "inflight" });
  });
  it("otra venta distinta sí puede registrarse a la vez", () => {
    expect(acquireRegisterLock(FP, { now: 1000 }).ok).toBe(true);
    expect(acquireRegisterLock(FP + "x", { now: 1100 }).ok).toBe(true);
  });
  it("el candado caduca solo (pestaña cerrada a mitad)", () => {
    acquireRegisterLock(FP, { now: 1000 });
    expect(acquireRegisterLock(FP, { now: 1000 + LOCK_TTL_MS + 1 }).ok).toBe(true);
  });
  it("una venta idéntica recién guardada pide confirmar; con force pasa; después de 10 s ya no", () => {
    acquireRegisterLock(FP, { now: 0 }); markRegistered(FP, { now: 100 }); releaseRegisterLock();
    expect(acquireRegisterLock(FP, { now: 3000 })).toEqual({ ok: false, reason: "recent" });
    expect(acquireRegisterLock(FP, { now: 3000, force: true }).ok).toBe(true);
    releaseRegisterLock();
    expect(acquireRegisterLock(FP, { now: 100 + RECENT_MS + 1 }).ok).toBe(true);
  });
  it("tras «Deshacer» la venta ya no cuenta como reciente", () => {
    markRegistered(FP, { now: 0 }); clearRegistered();
    expect(acquireRegisterLock(FP, { now: 500 }).ok).toBe(true);
  });
});

describe("pantalla de venta: el toque no se salta la guarda", () => {
  const src = readFileSync(resolve(__dirname, "../js/views/sales.js"), "utf8");
  it("el botón llama handleRegister() sin pasar el evento como «force»", () => {
    expect(src).toContain('registerBtn.addEventListener("click", () => handleRegister());');
    expect(src).toContain("force: force === true");
  });
  it("tras guardar, el formulario se limpia antes de cualquier aviso", () => {
    const i = src.indexOf("markRegistered(fp);");
    const j = src.indexOf("showUndoToast(sale,", i);
    expect(i).toBeGreaterThan(0);
    expect(src.slice(i, j)).toContain("resetSaleForm();");
  });
});
