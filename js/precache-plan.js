// =====================================================
// Plan de precache por rol (v5.48.0) — Fase 3 del plan de mejoras
// =====================================================
// UNA SOLA FUENTE DE VERDAD para lo que cada dispositivo descarga:
//  · CORE_ASSETS: lo que se precachea al INSTALAR el SW — el grafo estático
//    de app.js y admin-app.js (el casco con el que la app abre y pide
//    sesión). Con la carga diferida de vistas (import dinámico), el core
//    bajó de ~60 a ~49 módulos: el teléfono del vendedor ya no descarga el
//    código de administración al arrancar.
//  · ROLE_ASSETS: lo que se precachea al iniciar sesión según el rol —
//    garantiza el MODO AVIÓN en cada vista del rol aunque nunca la haya
//    abierto (criterio de aceptación del plan). Lo que no está en ninguna
//    lista se guarda solo la primera vez que se usa (el SW rellena la
//    caché en cada fetch con conexión).
//
// sw.js importa este módulo (ES module, como version.js). El test
// tests/precache-plan-v548.test.js comprueba que TODO módulo alcanzable
// (imports estáticos + dinámicos) está en core ∪ alguna lista de rol.
// =====================================================

export const CORE_ASSETS = [
  "js/admin-app.js",
  "js/app.js",
  "js/appearance.js",
  "js/auth.js",
  "js/build-info.js",
  "js/catalog-facets.js",
  "js/charts.js",
  "js/components/sync-banner.js",
  "js/components/update-notice.js",
  "js/csv-export.js",
  "js/currency.js",
  "js/data-freshness.js",
  "js/db.js",
  "js/demo-data.js",
  "js/diagnostics.js",
  "js/error-report.js",
  "js/github-storage.js",
  "js/global-search.js",
  "js/offline-queue.js",
  "js/offline-sync.js",
  "js/payment-utils.js",
  "js/pin-rate-limit.js",
  "js/pin-utils.js",
  "js/push-notify.js",
  "js/pwa-install.js",
  "js/rate-age.js",
  "js/rate-mode.js",
  "js/register-guard.js", // v5.52.2: guarda contra doble registro de una venta
  "js/sale-edit.js", // v5.52.0: editar venta (lo usa el Historial)
  "js/sales-stats.js",
  "js/seller-earnings.js",
  "js/store.js",
  // vendor y configuración: se cargan por URL, el grafo no los ve
  "js/supabase.js",
  "js/supabase-js.min.js", // v5.13.0: librería local (abre sin conexión)
  "js/zxing.min.js", // v5.53.1: lector de respaldo del escáner, guardado al instalar (antes solo se guardaba al primer uso: sin conexión la primera vez no había respaldo)
  "js/supabase-config.js", // la config real (404 tolerado si no existe)
  "js/supabase-config.example.js",
  "js/github-config.example.js",
  "js/github-config.js", // la config real de fotos (404 tolerado)
  "js/telemetry.js",
  "js/types.js",
  "js/ui.js",
  "js/update-banner.js",
  "js/vendor-rule.js",
  "js/version.js",
  "js/views/admin.js",
  "js/views/appearance-dialog.js",
  "js/views/dashboard.js",
  "js/views/home.js",
  "js/views/manager-picker.js", // v5.52.0: gestor con botones (venta e historial)
  "js/views/pin-login.js",
  "js/views/user-login.js",
  "js/views/warehouse-interior.js", // ESTÁTICO: venta por PIN al instante
  "js/wholesale-config.js",
];

// Vistas perezosas del dashboard (js/views/dashboard.js LAZY_VIEWS) + los
// paneles externos de admin.html, cada una CON sus dependencias transitivas
// que no están en el core (calculado con el grafo de imports estáticos).
// El reparto por rol sale de DRAWER_ITEMS y DRAWER_ADMIN_ITEMS
// (js/views/dashboard.js) y de NAV_SECTIONS (admin.js). Los módulos que se
// cargan con import dinámico en tiempo de USO (warmup de db.js) no van acá:
// el SW los guarda al primer uso. EXCEPCIÓN v5.53.1: js/zxing.min.js SÍ va
// en CORE_ASSETS (arriba): es el lector de respaldo del escáner y si solo
// se guardara al primer uso, un teléfono sin conexión y con el lector nativo
// roto se quedaba sin ningún lector la primera vez que escaneaba.
export const ROLE_ASSETS = {
  // admin usa la app de vendedores (drawer) Y el panel admin.html
  admin: [
    "js/backup.js",
    "js/barcode-scanner.js",
    "js/data-reset.js", // v5.49.0: reinicio de datos de operación
    "js/image-upload.js",
    "js/product-form.js",
    "js/ticket.js",
    "js/views/backup-admin.js",
    "js/views/data-reset-admin.js", // v5.49.0
    "js/views/catalog.js",
    "js/views/commissions.js",
    "js/views/error-panel.js",
    "js/views/managers.js",
    "js/views/product-dialog.js",
    "js/views/sales-history.js",
    "js/views/sales.js",
    "js/views/settings.js",
    "js/views/stock.js",
    "js/views/team-status.js",
    "js/views/transfers.js",
    "js/views/users.js",
    "js/views/wholesale-admin.js",
    "js/viscosity.js",
    "js/xlsx-lite.js",
  ],
  gestor: [
    "js/barcode-scanner.js",
    "js/image-upload.js",
    "js/ticket.js",
    "js/views/catalog.js",
    "js/views/managers.js",
    "js/views/sales-history.js",
    "js/views/sales.js",
    "js/views/stock.js",
    "js/views/team-status.js",
  ],
  vendedor: [
    "js/barcode-scanner.js",
    "js/ticket.js",
    "js/views/managers.js",
    "js/views/sales-history.js",
    "js/views/sales.js",
    "js/views/team-status.js",
  ],
  warehouse: [
    "js/barcode-scanner.js",
    "js/ticket.js",
    "js/views/managers.js",
    "js/views/sales-history.js",
    "js/views/sales.js",
    "js/views/stock.js",
    "js/views/team-status.js",
    "js/views/transfers.js",
  ],
  // empleado_pin: el interior del almacén (venta) es CORE/estático; le
  // siguen las vistas del «Más» y de la barra inferior
  empleado_pin: [
    "js/barcode-scanner.js",
    "js/ticket.js",
    "js/views/sales-history.js",
    "js/views/sales.js",
    "js/views/stock.js",
    "js/views/team-status.js",
  ],
};

/** Lista de URLs (relativas a la raíz, con ./) a precachear para un rol. */
export function rolePrecacheList(role) {
  return (ROLE_ASSETS[role] || []).map((p) => `./${p}`);
}

/**
 * Avisa al service worker que precachee las vistas del rol de la sesión.
 * Seguro en cualquier contexto (tests, file://, sin SW): no hace nada.
 * Se llama al ARRANCAR (sesión restaurada) y al iniciar sesión — el SW
 * ignora listas vacías, así que no hay que saber si ya se envió.
 */
export function notifyRolePrecache(role) {
  try {
    if (typeof navigator === "undefined" || !navigator.serviceWorker) return;
    const urls = rolePrecacheList(role);
    if (urls.length === 0) return;
    const send = (sw) => sw?.postMessage({ type: "precache-role", role, urls });
    if (navigator.serviceWorker.controller) {
      send(navigator.serviceWorker.controller);
    } else {
      navigator.serviceWorker.ready.then((reg) => send(reg.active || reg.waiting || reg.installing)).catch(() => {});
    }
  } catch {}
}
