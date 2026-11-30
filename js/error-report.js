// =====================================================
// v5.39.2 — Red global de errores (hallazgo 4 de la revisión)
// v5.47.0 — Los errores SUBEN a Supabase (tabla error_log, Fase 2 del plan)
// =====================================================
// Antes los fallos de promesas rechazadas y los errores de runtime morían
// sin rastro: el soporte recibía «la app se queda rara» y no había nada que
// consultar. Este módulo instala window.onerror / unhandledrejection y
// guarda un anillo de los últimos errores en memoria + localStorage.
// v5.47.0: además encola los errores y los SUBE a la tabla public.error_log
// (RLS: inserta cualquiera, lee el admin). Así el admin los ve en
// Admin → Errores con su frecuencia y su versión, sin viajar al almacén.
// La subida es SIEMPRE secundaria: si falla, el error queda en el equipo y
// se reintenta más tarde; nunca molesta al flujo de venta.
// =====================================================

import { APP_VERSION, APP_HASH } from "./version.js";

const LOG_KEY = "mannol-error-log-v1";
const PENDING_KEY = "mannol-error-pending-v1";
const MAX_ERRORS = 30;
const MAX_PENDING = 100;
const MAX_MSG = 200;
const FLUSH_DELAY_MS = 45000; // sube en lote, no en cada error
const RETRY_DELAY_MS = 120000;
const BATCH = 20;

const _recent = []; // anillo en memoria: { kind, message, source, line, at }
let _installed = false;
let _flushTimer = null;

function safeMessage(err) {
  // Nunca ejecuta código del mensaje ni guarda objetos crudos
  try {
    return String(err?.message || err?.reason?.message || err || "Error desconocido").slice(0, MAX_MSG);
  } catch {
    return "Error desconocido";
  }
}

function loadPersisted() {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    if (Array.isArray(arr)) return arr.slice(-MAX_ERRORS);
  } catch {}
  return [];
}

function persist() {
  try { localStorage.setItem(LOG_KEY, JSON.stringify(_recent.slice(-MAX_ERRORS))); } catch {}
}

// ===== v5.47.0: cola de subida a Supabase =====

function loadPending() {
  try {
    const arr = JSON.parse(localStorage.getItem(PENDING_KEY) || "[]");
    return Array.isArray(arr) ? arr.slice(-MAX_PENDING) : [];
  } catch {
    return [];
  }
}

function savePending(list) {
  try { localStorage.setItem(PENDING_KEY, JSON.stringify(list.slice(-MAX_PENDING))); } catch {}
}

/** Encola un error para subirlo (con versión del app). Dedup suave por mensaje. */
function enqueueForUpload(entry) {
  const pending = loadPending();
  const last = pending[pending.length - 1];
  if (last && last.message === entry.message && last.kind === entry.kind) {
    last.count = (last.count || 1) + 1;
    last.lastSeen = entry.at;
  } else {
    pending.push({
      kind: entry.kind,
      message: entry.message,
      source: entry.source || "",
      line: entry.line || 0,
      at: entry.at,
      lastSeen: entry.at,
      count: 1,
      appVersion: APP_VERSION,
      appHash: APP_HASH,
      userAgent: typeof navigator !== "undefined" ? String(navigator.userAgent || "").slice(0, 180) : "",
    });
  }
  savePending(pending);
}

function scheduleFlush(delay = FLUSH_DELAY_MS) {
  if (_flushTimer) return; // ya hay una subida programada
  _flushTimer = setTimeout(() => {
    _flushTimer = null;
    flushPending();
  }, delay);
}

/**
 * Sube los errores pendientes a error_log (por lotes). La importación de
 * db.js es DINÁMICA a propósito: este módulo se instala ANTES que nada y no
 * puede depender de la cadena de importación de la app.
 * @returns {Promise<{sent:number, left:number}>}
 */
export async function flushPending() {
  let pending = loadPending();
  if (pending.length === 0) return { sent: 0, left: 0 };
  try {
    const db = await import("./db.js");
    let sent = 0;
    while (pending.length > 0) {
      const batch = pending.slice(0, BATCH);
      const ok = await db.uploadErrorEntries(batch);
      if (!ok) throw new Error("upload rechazado");
      sent += batch.length;
      pending = pending.slice(batch.length);
      savePending(pending);
    }
    return { sent, left: 0 };
  } catch {
    // Sin conexión o sin Supabase configurado: quedan en el equipo, se reintenta
    scheduleFlush(RETRY_DELAY_MS);
    return { sent: 0, left: pending.length };
  }
}

export function recordError(err, kind = "runtime", source = "", line = 0) {
  try {
    const entry = {
      kind: String(kind).slice(0, 20),
      message: safeMessage(err),
      source: String(source || "").slice(0, 120),
      line: Number(line) || 0,
      at: Date.now(),
    };
    // Dedupe: el mismo error repetido seguido (bucle de render) solo se
    // anota con timestamp nuevo una vez cada 2 s.
    const last = _recent[_recent.length - 1];
    if (last && last.message === entry.message && last.kind === entry.kind && entry.at - last.at < 2000) {
      last.at = entry.at;
      last.count = (last.count || 1) + 1;
    } else {
      _recent.push(entry);
      if (_recent.length > MAX_ERRORS) _recent.shift();
    }
    persist();
    // v5.47.0: subirlo al admin — en cola, en lote, sin molestar nunca
    try {
      enqueueForUpload(entry);
      scheduleFlush();
    } catch {}
    return entry;
  } catch {}
  return null;
}

/** Los errores aún sin subir de este equipo (para el panel/diagnóstico). */
export function getPendingErrorCount() {
  return loadPending().length;
}

/** Últimos errores registrados (más antiguos primero). */
export function getRecentErrors() {
  return _recent.slice();
}

export function clearErrorLog() {
  _recent.length = 0;
  try {
    localStorage.removeItem(LOG_KEY);
    localStorage.removeItem(PENDING_KEY);
  } catch {}
  if (_flushTimer) { clearTimeout(_flushTimer); _flushTimer = null; }
}

/**
 * Instala los manejadores globales. Idempotente: puede llamarse desde
 * index (app.js) y admin (admin-app.js); el segundo «install» no duplica.
 */
export function setupErrorReporting() {
  if (_installed || typeof window === "undefined") return;
  _installed = true;
  _recent.push(...loadPersisted());

  window.addEventListener("error", (event) => {
    // event.error puede faltar (errores de recursos: <img>, <script>)
    recordError(event.error || event.message, "error", event.filename || "", event.lineno || 0);
  });

  window.addEventListener("unhandledrejection", (event) => {
    recordError(event.reason, "promise", "", 0);
  });

  // v5.47.0: subir lo pendiente al volver la conexión, al cerrar/minimizar
  // y (lo que quedó de sesiones anteriores) en el primer lote programado.
  window.addEventListener("online", () => { flushPending(); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushPending();
  });
  scheduleFlush();
}
