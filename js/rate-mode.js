// =====================================================
// Modo de tasa manual (v5.47.0) — funciones PURAS (testeables)
// =====================================================
// Admin → Tasas permite escribir la tasa del día A MANO (USD y EUR en MN).
// Históricamente esos valores solo servían de último recurso; con el toggle
// «Usar estas tasas aunque elToque responda» (rate_config.force_manual) el
// admin puede fijarlas como tasa VIGENTE, p. ej. cuando elToque se cae o
// publica una tasa que no corresponde.
//
// Reglas que NO cambian:
//  · Los valores de fábrica (320 / 345) NUNCA son una tasa real: un campo
//    vacío o con 320 equivale a «sin tasa manual».
//  · El margen de Admin → Tasas (+10/+20 MN o %) se aplica IGUAL sobre la
//    tasa manual que sobre la del API — así el negocio no deja de ganar.
//
// v5.52.0: el margen es SOLO para el USD. El EUR se cobra con el precio
// exacto que publica elToque (o el escrito a mano), SIN excedente: el campo
// markup_eur queda a 0 y se ignora en todo el cálculo.
// =====================================================

/** Aplica el margen configurado a una tasa cruda. null si la tasa no vale. */
export function applyMarkup(rawRate, mode, markup) {
  if (!rawRate || rawRate <= 0 || !Number.isFinite(rawRate)) return null;
  if (mode === "PERCENT") return rawRate * (1 + markup / 100);
  return rawRate + markup; // FIXED
}

const okRate = (v) => Number.isFinite(v) && v > 100 && v < 3000;

// v5.39.0: 320 / 345 son los valores de fábrica de «tasa manual» y 305 / 332
// los de ejemplo: nunca son una tasa real. Antes se cobraba con ellos (320 + 10
// = 330 MN cuando el USD real ya estaba en ~980).
export const FACTORY_MANUAL = { usd: 320, eur: 345 };

/** Una tasa manual SOLO cuenta si es real (no de fábrica, no absurda). */
export function realManual(v, factory) {
  return okRate(Number(v)) && Number(v) !== factory ? Number(v) : null;
}

/**
 * ¿El modo manual está ACTIVO? Solo si el admin activó el interruptor Y puso
 * una tasa USD real (sin USD manual no hay nada que fijar).
 * @param {{forceManual?: boolean, manualUsdRate?: number|null}|null|undefined} cfg
 */
export function manualOverrideActive(cfg) {
  return !!(cfg?.forceManual && realManual(cfg.manualUsdRate, FACTORY_MANUAL.usd));
}

/**
 * Tasas manuales VIGENTES ya con margen aplicado (para cobrar y para mostrar).
 * null si no hay una tasa USD manual real — el que llama usa el flujo normal.
 * v5.52.0: el margen solo toca al USD; el EUR va crudo (sin excedente).
 * @returns {{usd:number, eur:number, rawUsd:number, rawEur:number|null}|null}
 */
export function computeManualUsdEur(cfg) {
  if (!manualOverrideActive(cfg)) return null;
  const rawUsd = realManual(cfg.manualUsdRate, FACTORY_MANUAL.usd);
  const rawEur = realManual(cfg.manualEurRate, FACTORY_MANUAL.eur);
  const usd = applyMarkup(rawUsd, cfg.markupMode, cfg.markupUsd);
  if (!usd) return null;
  const eur = rawEur || usd; // v5.52.0: EUR sin margen; si no hay EUR manual, cae al USD
  return { usd, eur, rawUsd, rawEur };
}
