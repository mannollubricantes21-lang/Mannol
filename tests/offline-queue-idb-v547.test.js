// =====================================================
// v5.47.0 — Cola offline en IndexedDB (Fase 2 del plan)
// La cola vive en MEMORIA + IndexedDB; localStorage queda de espejo.
// Mitigación del plan: al arrancar se LEE el localStorage viejo y se
// mezcla sin duplicar — la clave vieja nunca se borra hasta validar.
// Sin IndexedDB (navegadores viejos, tests) todo funciona como siempre.
// =====================================================
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const QUEUE_KEY = "mannol-offline-queue-v2";
const UPLOADED_KEY = "mannol-offline-uploaded-v1";

/** IndexedDB de mentira, suficiente para el módulo (open/get/put). */
function makeFakeIDB() {
  const store = new Map();
  const dbObj = {
    transaction(_name, _mode) {
      const tx = { oncomplete: null, onerror: null, onabort: null };
      const os = {
        get(key) {
          const req = {};
          queueMicrotask(() => {
            req.result = store.has(key) ? structuredClone(store.get(key)) : null;
            req.onsuccess?.();
          });
          return req;
        },
        put(value, key) {
          store.set(key, structuredClone(value));
          queueMicrotask(() => tx.oncomplete?.());
          return {};
        },
      };
      tx.objectStore = () => os;
      return tx;
    },
  };
  const idb = {
    open() {
      const req = {};
      queueMicrotask(() => {
        req.result = dbObj;
        req.onsuccess?.();
      });
      return req;
    },
    _store: store,
  };
  return idb;
}

const VIB = { id: "w1", code: "VIB", name: "Víbora" };
const sale = (id) => ({ id, clientRef: `ref-${id}`, code: `VIB-${id}`, warehouseId: VIB.id, createdAt: Date.now() });

async function freshModule(idb) {
  vi.resetModules();
  localStorage.clear();
  if (idb) vi.stubGlobal("indexedDB", idb);
  else vi.unstubAllGlobals();
  return await import("../js/offline-queue.js");
}

describe("cola en IndexedDB (v5.47)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("initQueueStorage hidrata desde IndexedDB y sincroniza el espejo", async () => {
    const idb = makeFakeIDB();
    idb._store.set(QUEUE_KEY, [sale("a")]);
    const q = await freshModule(idb);

    const n = await q.initQueueStorage();
    expect(n).toBe(1);
    expect(q.readQueue().map((s) => s.id)).toEqual(["a"]);
    // el espejo localStorage quedó sincronizado (validado, NO borrado)
    expect(JSON.parse(localStorage.getItem(QUEUE_KEY)).map((s) => s.id)).toEqual(["a"]);
  });

  it("mezcla lo que quedó en localStorage con lo de IndexedDB, sin duplicar", async () => {
    const idb = makeFakeIDB();
    idb._store.set(QUEUE_KEY, [sale("a"), sale("b")]);
    const q = await freshModule(idb);
    localStorage.setItem(QUEUE_KEY, JSON.stringify([sale("b"), sale("c")])); // el navegador conservó b y c

    await q.initQueueStorage();
    const ids = q.readQueue().map((s) => s.id).sort();
    expect(ids).toEqual(["a", "b", "c"]);
  });

  it("con localStorage lleno, la venta NO se pierde si hay IndexedDB", async () => {
    const idb = makeFakeIDB();
    const q = await freshModule(idb);
    await q.initQueueStorage(); // como en la app real: se hidrata al arrancar
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === QUEUE_KEY) throw new DOMException("lleno", "QuotaExceededError");
      return orig.call(this, k, v);
    };
    try {
      expect(() => q.addToQueue(sale("x"))).not.toThrow();
    } finally {
      Storage.prototype.setItem = orig;
    }
    expect(q.readQueue()).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 0)); // deja correr la escritura async a IndexedDB
    // y el equipo quedó una copia en IndexedDB
    expect(idb._store.get(QUEUE_KEY)).toHaveLength(1);
  });

  it("sin IndexedDB y con localStorage lleno se conserva el contrato viejo (lanza)", async () => {
    const q = await freshModule(null); // sin indexedDB (como jsdom)
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === QUEUE_KEY) throw new DOMException("lleno", "QuotaExceededError");
      return orig.call(this, k, v);
    };
    try {
      expect(() => q.addToQueue(sale("y"))).toThrow();
    } finally {
      Storage.prototype.setItem = orig;
    }
    expect(q.readQueue()).toHaveLength(0);
  });

  it("mergeQueueLists: gana la versión con _queuedAt más nuevo", async () => {
    const { mergeQueueLists } = await import("../js/offline-queue.js");
    const vieja = { ...sale("z"), _queuedAt: 1000 };
    const nueva = { ...sale("z"), _queuedAt: 2000, totalUSD: 99 };
    expect(mergeQueueLists([vieja], [nueva])[0].totalUSD).toBe(99);
    expect(mergeQueueLists([nueva], [vieja])[0].totalUSD).toBe(99);
    expect(mergeQueueLists([{ sinId: true }], null)).toHaveLength(0);
  });

  it("markUploaded queda en memoria + espejo + IndexedDB", async () => {
    const idb = makeFakeIDB();
    const q = await freshModule(idb);
    await q.initQueueStorage();
    q.markUploaded("ref-1");
    await new Promise((r) => setTimeout(r, 0)); // deja correr la escritura async a IndexedDB
    expect(q.wasUploaded("ref-1")).toBe(true);
    expect(JSON.parse(localStorage.getItem(UPLOADED_KEY))).toContain("ref-1");
    expect(idb._store.get(UPLOADED_KEY)).toContain("ref-1");
  });
});
