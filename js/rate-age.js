// =====================================================
// Rate age — edad de la tasa del día (v5.45.0)
// =====================================================
// La tasa la publica GitHub cada 15 min (workflow tasa-eltoque → tasa.json)
// y cada equipo la lee con respaldo local. Si el workflow se rompe o elTOQUE
// deja de responder, ANTES nadie se enteraba: se seguía cobrando con una tasa
// vieja sin saberlo. Ahora:
//   · el chip junto a la tasa del cobro muestra «tasa de hace X min»,
//   · si pasan de 30 min sin actualizarse, el admin recibe un aviso.
//
// El umbral de 30 min sale del propio ciclo de publicación (cada 15 min):
// dos ciclos sin novedad = algo pasó. Solo avisa cuando la fila de MN viene
// de una fuente real (eltoque/api): una tasa fijada a mano por el admin es
// una decisión, no un fallo.
//
// Parte pura (testeada) + startRateWatch() para la UI. No lo importa sw.js.

import { formatDataAge } from "./data-freshness.js";

/** Minutos sin actualizar la tasa a partir de los que se avisa al admin. */
export const RATE_STALE_MIN = 30;

/**
 * Fecha (ms) de la tasa de MN del mapa de tasas del estado.
 * @param {Object} rates  mapa { MN: { rateUSD, source, updatedAt } } o array de filas
 * @returns {number|null}
 */
export function rateUpdatedAt(rates) {
  const row = Array.isArray(rates)
    ? (rates || []).find((r) => r && (r.currency === "MN" || r.id === "MN"))
    : rates?.MN;
  const t = typeof row?.updatedAt === "number" ? row.updatedAt : Date.parse(row?.updatedAt) || 0;
  return t > 0 ? t : null;
}

/** Edad (ms) de la tasa de MN, o null si no hay tasa con fecha. */
export function rateAgeMs(rates, now = Date.now()) {
  const t = rateUpdatedAt(rates);
  return t == null ? null : Math.max(0, now - t);
}

/** ¿La fila de MN viene de elToque/API? (una tasa manual no dispara avisos) */
export function isLiveSource(rates) {
  const row = Array.isArray(rates) ? (rates || []).find((r) => r && r.currency === "MN") : rates?.MN;
  return row?.source === "eltoque" || row?.source === "api";
}

/**
 * Chip del indicador de edad: { label, color, css } — verde ≤ 30 min,
 * ámbar > 30 min, gris sin dato. `compact` = para el chip del cobro.
 */
export function rateAgeChip(ageMs, { compact = false } = {}) {
  const base =
    "display:inline-flex;align-items:center;gap:0.25rem;font-weight:700;font-size:0.6875rem;" +
    "padding:0.0625rem 0.5rem;border-radius:999px;white-space:nowrap;vertical-align:middle";
  if (!Number.isFinite(ageMs)) {
    return {
      label: compact ? "tasa sin fecha" : "Sin fecha de tasa",
      css: `${base};background:var(--bg-soft);color:var(--text-muted)`,
      stale: false,
    };
  }
  const stale = ageMs > RATE_STALE_MIN * 60000;
  const txt = formatDataAge(ageMs) || "menos de 1 min";
  return {
    label: compact ? `tasa de hace ${txt}` : `Tasa actualizada hace ${txt}`,
    css: stale
      ? `${base};background:color-mix(in oklab, var(--warning) 18%, transparent);color:var(--warning-foreground)`
      : `${base};background:color-mix(in oklab, var(--primary) 14%, transparent);color:var(--primary)`,
    stale,
  };
}

/** HTML del chip listo para incrustar. */
export function rateAgeChipHtml(ageMs, opts = {}) {
  const chip = rateAgeChip(ageMs, opts);
  return `<span style="${chip.css}">${chip.label}</span>`;
}

/**
 * ¿Toca avisar? Puro para poder testear: avisa solo a admins, solo con
 * fuente viva, solo pasados los 30 min y como máximo 1 vez por hora.
 */
export function shouldWarnRateStale({ role, source, ageMs, lastWarnAt, now = Date.now() }) {
  if (role !== "admin") return false;
  if (source !== "eltoque" && source !== "api") return false;
  if (!Number.isFinite(ageMs) || ageMs <= RATE_STALE_MIN * 60000) return false;
  return !Number.isFinite(lastWarnAt) || now - lastWarnAt >= 60 * 60000;
}

/**
 * Vigilante de la tasa: cada minuto mira la edad de la fila de MN del
 * estado y avisa al admin (toast) si está atrasada. Throttle 1 aviso/hora
 * para no convertir el turno en una alarma. Devuelve el stop().
 */
export function startRateWatch(getStore, toast, { intervalMs = 60000 } = {}) {
  if (typeof window === "undefined") return () => {};
  let lastWarnAt = 0;
  let lastSource = "";
  const tick = () => {
    try {
      const st = getStore().getState();
      const age = rateAgeMs(st.rates);
      const row = st.rates?.MN;
      lastSource = row?.source || "";
      if (!shouldWarnRateStale({ role: st.currentUser?.role, source: lastSource, ageMs: age, lastWarnAt })) return;
      lastWarnAt = Date.now();
      const min = Math.round(age / 60000);
      toast(
        `La tasa del día no se actualiza hace ${formatDataAge(age)} (publicación automática cada 15 min). Revisa el workflow de GitHub o elTOQUE; mientras tanto se cobra con la última tasa conocida.`,
        "warning",
        9000,
      );
      if (min > 2880) console.warn(`[RateAge] tasa con ${min} min de antigüedad`);
    } catch {}
  };
  tick();
  const iv = setInterval(tick, intervalMs);
  return () => clearInterval(iv);
}
