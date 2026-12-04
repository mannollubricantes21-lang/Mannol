// =====================================================
// Guarda contra doble registro de una venta (v5.52.2)
// =====================================================
// El bloqueo `registering` de la pantalla solo vale para UNA pantalla abierta.
// Esta guarda se guarda en el equipo (localStorage) y por eso vale también
// entre pestañas y si la pantalla de venta se vuelve a abrir a mitad del
// registro:
//   · «inflight»: la MISMA venta (misma huella) ya se está registrando ahora
//     mismo en otra pestaña / pantalla → se ignora el toque.
//   · «recent»: la misma venta se acaba de registrar (≤10 s) → pide confirmar.
// El candado caduca solo (20 s) por si una pestaña se cierra a mitad.
// =====================================================

const LOCK_KEY = "mannol-register-lock-v1";
const LAST_KEY = "mannol-register-last-v1";
export const LOCK_TTL_MS = 20000;
export const RECENT_MS = 10000;

const mem = new Map(); // respaldo si localStorage no está disponible

function read(key, storage) {
  try {
    const raw = storage ? storage.getItem(key) : mem.get(key);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === "object" ? v : null;
  } catch { return null; }
}
function write(key, value, storage) {
  const raw = JSON.stringify(value);
  try { if (storage) storage.setItem(key, raw); else mem.set(key, raw); } catch { mem.set(key, raw); }
}
function remove(key, storage) {
  try { if (storage) storage.removeItem(key); } catch { /* nada */ }
  mem.delete(key);
}
function defaultStorage() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}

/**
 * Pide permiso para registrar la venta con huella `fp`.
 * @returns {{ok:true}|{ok:false, reason:"inflight"|"recent"}}
 */
export function acquireRegisterLock(fp, { force = false, now = Date.now(), storage = defaultStorage() } = {}) {
  const lock = read(LOCK_KEY, storage);
  if (lock && lock.fp === fp && now - Number(lock.at) < LOCK_TTL_MS) return { ok: false, reason: "inflight" };
  if (!force) {
    const last = read(LAST_KEY, storage);
    if (last && last.fp === fp && now - Number(last.at) < RECENT_MS) return { ok: false, reason: "recent" };
  }
  write(LOCK_KEY, { fp, at: now }, storage);
  return { ok: true };
}

export function releaseRegisterLock({ storage = defaultStorage() } = {}) {
  remove(LOCK_KEY, storage);
}

/** La venta se guardó: recuerda su huella unos segundos. */
export function markRegistered(fp, { now = Date.now(), storage = defaultStorage() } = {}) {
  write(LAST_KEY, { fp, at: now }, storage);
}

/** «Deshacer»: la venta se retiró, ya no cuenta como reciente. */
export function clearRegistered({ storage = defaultStorage() } = {}) {
  remove(LAST_KEY, storage);
}
