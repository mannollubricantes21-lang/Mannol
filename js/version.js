// =====================================================
// Versión de la app — única fuente de verdad
// =====================================================
// Se muestra en el pie del menú lateral (drawer) para poder
// verificar de un vistazo qué build está cargada en el
// dispositivo. Al publicar una nueva versión, actualizar
// APP_VERSION y APP_BUILD aquí (y el CACHE_VERSION de sw.js).
//
// v5.45.0: APP_HASH lo estampa el workflow de GitHub Actions
// (scripts/bump-version.mjs --auto) en cada push: es el commit
// corto de git. Sirve para soporte — «¿con qué build estás?» —
// sin depender de la fecha del build. Local vale "dev".
// =====================================================

export const APP_VERSION = "5.51.13";
export const APP_BUILD = "2026-12-01";
export const APP_HASH = "dev";
export const APP_LABEL = `MANNOL POS v${APP_VERSION} · build ${APP_BUILD}`;

console.info(`[MANNOL] ${APP_LABEL}`);
