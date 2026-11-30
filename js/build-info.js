// =====================================================
// Build info — «actualizada hace X min» (v5.45.0)
// =====================================================
// El pie (menú de inicio y drawer) muestra la versión que corre
// y HACE CUÁNTO que este equipo la recibió. Cada vez que la app
// arranca con una versión o un hash nuevos (recién actualizada o
// primera visita), se sella la fecha en localStorage.
// Puro y sin efectos al importar: las funciones de fecha aceptan
// `now` para poder testearlas.
//
// NOTA: este módulo NO lo importa sw.js (usa localStorage).

import { APP_VERSION, APP_HASH } from "./version.js";
import { formatDataAge } from "./data-freshness.js";

const KEY = "mannol-build-info-v1";

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    return v && typeof v === "object" && Number.isFinite(v.at) ? v : null;
  } catch {
    return null;
  }
}

function write(info) {
  try { localStorage.setItem(KEY, JSON.stringify(info)); } catch {}
}

/** { version, hash, at } con lo que hay guardado, o null. */
export function getStoredBuildInfo() {
  return read();
}

/**
 * Sella el arranque actual. Si la versión/hash guardados difieren de los
 * que corren AHORA, la app acaba de actualizarse (o es la 1ª visita):
 * guarda { version, hash, at: now } y devuelve { changed: true, ... }.
 * Llamar UNA vez al arrancar (app.js / admin-app.js).
 */
export function touchBuildInfo(now = Date.now()) {
  const prev = read();
  const same = prev && prev.version === APP_VERSION && prev.hash === APP_HASH;
  if (same) return { changed: false, ...prev };
  const info = { version: APP_VERSION, hash: APP_HASH, at: now };
  write(info);
  return { changed: true, ...info };
}

/** Info del build con su edad: null si aún no se selló (no debería pasar). */
export function getBuildInfo(now = Date.now()) {
  const info = read();
  if (!info) return null;
  return { ...info, ageMs: Math.max(0, now - info.at) };
}

/**
 * Línea de pie: «v5.45.0 (a1b2c3d) · actualizada hace 12 min».
 * Sin marca guardada aún, cae a la versión sola.
 */
export function buildFooterLine(now = Date.now()) {
  const info = getBuildInfo(now);
  const ver = `v${APP_VERSION}${APP_HASH && APP_HASH !== "dev" ? ` (${APP_HASH})` : ""}`;
  if (!info || info.version !== APP_VERSION) return `${ver} · actualizada ahora`;
  const edad = formatDataAge(info.ageMs);
  return `${ver} · actualizada hace ${edad || "menos de 1 min"}`;
}
