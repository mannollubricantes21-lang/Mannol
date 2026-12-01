// =====================================================
// Dashboard view — Mobile shell with bottom nav + FAB + drawer
// Includes all views: dashboard, sales, stock, managers, commissions, transfers, admin, catalog, users, settings, history
// =====================================================

import { getStore, applyTheme } from "../store.js";
import { getAppearance, saveAppearance, applyAppearance, sellerSlotOf } from "../appearance.js";
import { openAppearanceDialog } from "./appearance-dialog.js";
import { APP_VERSION } from "../version.js";
import { buildFooterLine } from "../build-info.js"; // v5.45.0: «actualizada hace X min»
import { openDiagnosticsDialog } from "../diagnostics.js"; // v5.45.0: soporte en un toque
import { getUpdateState } from "../update-banner.js"; // v5.45.0: aviso de versión nueva
import { subscribeSales, listWarehouses, listManagers, listCards, listCategories, listSalesInRange } from "../db.js";
import { computeClosureStats, buildClosureShareText } from "../sales-stats.js"; // v5.18.0: «Cierre de hoy»
import { computeSellerEarnings, renderSellerEarningsCard, monthRange, salesOfSeller } from "../seller-earnings.js";
import { logout } from "../auth.js";
import { formatMoney, formatDate, formatDateShort, skeletonCard, skeletonStatCard } from "../currency.js";
import { toast, icon, esc, brandMark } from "../ui.js";
import { recordError } from "../error-report.js"; // v5.48.0: fallo de import → al panel de errores
import { notifyRolePrecache } from "../precache-plan.js"; // v5.48.0: precache por rol (cubre sesiones PIN)
import { barChart, donutChart, legend, COLORS } from "../charts.js";
// v5.48.0 (Fase 3): CARGA DIFERIDA de vistas — cada pestaña trae su módulo
// solo cuando se abre (import dinámico). El interior del almacén (venta por
// PIN) queda ESTÁTICO a propósito: es la pantalla que hay que abrir al
// instante, con o sin conexión. El service worker precachea por rol (ver
// js/precache-plan.js) para que el modo avión funcione desde el primer día,
// y cualquier módulo nuevo se guarda en caché la primera vez que se usa.
const LAZY_VIEWS = {
  "sales": () => import("./sales.js").then((m) => m.mountSalesView),
  "team-status": () => import("./team-status.js").then((m) => m.mountTeamStatusView),
  "history": () => import("./sales-history.js").then((m) => m.mountSalesHistoryView),
  "stock": () => import("./stock.js").then((m) => m.mountStockView),
  "managers": () => import("./managers.js").then((m) => m.mountManagersView),
  "commissions": () => import("./commissions.js").then((m) => m.mountCommissionsView),
  "transfers": () => import("./transfers.js").then((m) => m.mountTransfersView),
  "catalog": () => import("./catalog.js").then((m) => m.mountCatalogView),
  "users": () => import("./users.js").then((m) => m.mountUsersView),
  "settings": () => import("./settings.js").then((m) => m.mountSettingsView),
};
import { warehouseColor } from "../ui.js";
import { createSyncBanner } from "../components/sync-banner.js";
import { getHomeRates } from "./home.js"; // v5.43.0: tasas en la cabecera del almacén
// v5.48.0: ESTÁTICO a propósito — la venta por PIN debe abrir al instante,
// incluso la primera vez sin conexión (la carga diferida NO aplica acá).
import { mountWarehouseInterior, exitWarehouse } from "./warehouse-interior.js";


// v5.11.0: en el teléfono las gráficas van más bajas (menos desplazamiento)
const isPhone = () => typeof matchMedia === "function" && matchMedia("(max-width: 767.98px)").matches;
// v5.13.2 (PC): desde 1024 px el menú lateral queda FIJO. Antes solo aparecía al
// tocar ☰ y el contenido dejaba su hueco vacío a la izquierda (sin navegación visible).
const DESKTOP_MQ = "(min-width: 1024px)";
const isDesktop = () => typeof matchMedia === "function" && matchMedia(DESKTOP_MQ).matches;
const NAV_ITEMS = [
  { id: "dashboard", label: "Inicio", icon: "home" },
  { id: "sales", label: "Ventas", icon: "cart", hideForRoles: ["admin"] },
  { id: "stock", label: "Inventario", icon: "boxes" },
  // v5.20.0: antes «Más» abría el mismo menú que ☰ (arriba). Ahora es un
  // acceso directo útil: Historial (o «Estado» para el acceso por PIN).
  // v5.21.0: el acceso por PIN también tiene Historial (compartir ticket,
  // «Vender de nuevo»); «Estado del equipo» sigue en el menú ☰.
  { id: "history", label: "Historial", icon: "receipt" },
];
// v5.27.0: dentro del almacén (acceso por PIN) UNA sola navegación:
// Hoy · Inventario · [Vender] · Caja · Más. Las secciones del almacén son
// vistas «wi-*» que pintan el interior en esa sección.
const PIN_NAV_ITEMS = [
  { id: "dashboard", label: "Hoy", icon: "home" },
  { id: "wi-inv", label: "Inventario", icon: "boxes" },
  { id: "wi-caja", label: "Caja", icon: "wallet" },
  { id: "more", label: "Más", icon: "more" },
];
const WI_SECTION = { dashboard: "hoy", "wi-inv": "inv", "wi-caja": "caja" };
const isPinUser = (u) => u?.role === "empleado_pin";
const navItemsFor = (role) => NAV_ITEMS.filter((item) =>
  (!item.hideForRoles || !item.hideForRoles.includes(role)) &&
  (!item.onlyForRoles || item.onlyForRoles.includes(role)));

const DRAWER_ITEMS = [
  { id: "dashboard", label: "Inicio", icon: "home", roles: ["admin", "gestor", "vendedor", "warehouse", "empleado_pin"] },
  { id: "sales", label: "Ventas", icon: "cart", roles: ["gestor", "vendedor", "warehouse", "empleado_pin"] },
  { id: "stock", label: "Inventario", icon: "boxes", roles: ["admin", "gestor", "warehouse", "empleado_pin"] },
  // v5.18.0: «¿ya se subió mi venta?» — última subida, errores y ventas en espera
  { id: "team-status", label: "Estado del equipo", icon: "activity", roles: ["admin", "gestor", "vendedor", "warehouse", "empleado_pin"] },
  { id: "managers", label: "Gestores", icon: "users", roles: ["admin", "gestor", "vendedor", "warehouse"] },
  { id: "history", label: "Historial", icon: "receipt", roles: ["admin", "gestor", "vendedor", "warehouse", "empleado_pin"] },
  { id: "catalog", label: "Catálogo", icon: "tags", roles: ["admin", "gestor"] },
];

// El admin no debería ver este drawer (es redirigido a admin.html automáticamente).
// Se mantiene la lista por compatibilidad con el type-check, pero en la práctica
// DRAWER_ADMIN_ITEMS ya no incluye el botón "Panel admin" — el admin va a admin.html directo.
const DRAWER_ADMIN_ITEMS = [
  { id: "commissions", label: "Comisiones", icon: "wallet", roles: ["admin"] },
  { id: "transfers", label: "Transferencias", icon: "creditCard", roles: ["admin", "warehouse"] },
  { id: "users", label: "Usuarios", icon: "userCog", roles: ["admin"] },
];

// Título de la sección actual (en PC la barra superior muestra la sección; el logo ya está en el menú)
function sectionLabel(id) {
  if (id === "wi-inv") return "Inventario";
  if (id === "wi-caja") return "Caja";
  return [...DRAWER_ITEMS, ...DRAWER_ADMIN_ITEMS].find((i) => i.id === id)?.label || "Inicio";
}

// Subtítulo del header: nombre de persona + almacén (sin repetir el código
// si ya viene en el displayName; muestra el nombre del local, no el código).
function headerSubtitle(user, warehouse) {
  const base = user?.displayName || user?.role || "";
  if (!warehouse) return base;
  const b = base.toLowerCase();
  const name = (warehouse.name || "").toLowerCase();
  const code = (warehouse.code || "").toLowerCase();
  if (name && b.includes(name)) return base;
  if (code && b.includes(code)) return base;
  return `${base} · ${warehouse.name || warehouse.code}`;
}

export function mountDashboardView(container, navigate) {
  const store = getStore();
  // v5.48.0: al entrar (incluidas sesiones PIN que no pasan por subscribeAuth)
  // pide al SW las vistas del rol — modo avión garantizado.
  notifyRolePrecache(store.getState().currentUser?.role);
  let activeView = "dashboard";
  let cleanup = null;
  let drawerOpen = false;
  let bannerCleanup = null;

  const params = new URLSearchParams(window.location.search);
  const urlView = params.get("view");
  const urlTab = params.get("tab");
  if (urlTab) activeView = urlTab;
  else if (urlView) activeView = urlView;

  // Pre-load catalogs
  Promise.all([listWarehouses(), listManagers(), listCards(), listCategories()]).then(([wh, mg, cards, cats]) => {
    store.setState({ _warehouses: wh, managers: mg, cards: cards, categories: cats });
  }).catch(() => {});

  function renderShell() {
    const state = store.getState();
    const user = state.currentUser;
    if (!user) { navigate("home"); return; }

    const warehouse = state.currentWarehouse;

    const pin = isPinUser(user) && !!warehouse;
    const navList = pin ? PIN_NAV_ITEMS : navItemsFor(user.role);
    const navBtn = (item) => `
                <button class="nav-btn ${activeView === item.id ? 'active' : ''}" data-nav="${item.id}" aria-current="${activeView === item.id ? 'page' : 'false'}">${icon(item.icon, 20)}<span class="nav-btn-label">${item.label}</span></button>`;
    // v5.43.0: tasas del día en la misma cabecera del almacén — mismo cálculo
    // que el inicio (getHomeRates) y la fuente visible en cada chip
    // (real = api/elToque · manual = tasa fijada a mano)
    const rates = getHomeRates(state);
    const rateSrcReal = (r) => r?.source === "api" || r?.source === "eltoque";
    const rateChip = (k, val, real) => `
            <span class="whh-rate"><span class="whh-rate-k">${k}</span><b>${val ? val.toFixed(2) : "—"}</b><i class="whh-rate-src ${real ? "is-real" : "is-manual"}">${real ? "real" : "manual"}</i></span>`;
    const pinHeader = pin ? `
        <header class="app-header app-header--wh" style="--wh:${warehouseColor(warehouse)}">
          <div class="app-header-inner">
            <span class="whh-code" aria-hidden="true">${esc(warehouse.code || "")}</span>
            <div class="whh-title">
              <h1 class="whh-name">${esc(warehouse.name)}</h1>
              <p class="whh-sub">${[user.sellerName, warehouse.address].filter(Boolean).map(esc).join(" · ") || "Acceso por PIN"}</p>
            </div>
            <span class="whh-net" id="whh-net" role="status"></span>
          </div>
          <div class="whh-rates" role="status" aria-label="Tasas del día">
            ${rateChip("USD", rates.usdInMN, rateSrcReal(state.rates?.["MN"]))}
            ${rateChip("EUR", rates.eurInMN, rateSrcReal(state.rates?.["EUR"]))}
          </div>
        </header>` : "";

    container.innerHTML = `
      <div class="mobile-shell${pin ? " is-pin" : ""}">
        <div class="bg-diagonal"></div>
        ${pinHeader}
        ${pin ? "" : `
        <header class="app-header">
          <div class="app-header-inner">
            <div class="flex items-center gap-2">
              <button class="btn btn-ghost btn-icon" id="open-drawer-btn" aria-label="Abrir menú lateral" title="Menú">${icon("menu", 20)}</button>
              <div class="flex items-center gap-2 min-w-0">
                <div class="brand-logo brand-logo--mark app-header-logo">${brandMark()}</div>
                <div class="min-w-0" style="line-height: 1.2;">
                  <h1 class="font-bold text-base truncate" style="margin:0"><span class="app-header-brand">MANNOL</span><span class="app-header-section" id="app-header-section">${esc(sectionLabel(activeView))}</span></h1>
                  <p class="text-xs text-muted truncate" style="margin:0">${headerSubtitle(user, warehouse)}</p>
                </div>
              </div>
            </div>
            <div class="flex items-center gap-1">
              <button class="btn btn-ghost btn-icon" id="search-trigger-btn" aria-label="Búsqueda global (Ctrl+K)" title="Buscar (Ctrl+K)">${icon("search", 18)}</button>
              <button class="btn btn-ghost btn-icon" id="refresh-btn" aria-label="Refrescar datos" title="Refrescar">${icon("refresh", 18)}</button>
              <button class="btn btn-ghost btn-icon" id="theme-btn" aria-label="Cambiar tema claro/oscuro" title="Tema">${state.theme === 'dark' ? icon("sun", 18) : icon("moon", 18)}</button>
            </div>
          </div>
        </header>`}

        <main class="mobile-main">
          <div id="sync-banner-mount"></div>
          <div id="dashboard-content"></div>
        </main>

        <nav class="bottom-nav" aria-label="Navegación principal">
          <div style="position:relative">
            ${user.role !== "admin" ? `<button class="fab" id="fab-sell" aria-label="Vender — registrar nueva venta" title="Registrar venta">${icon("cart", 24)}${pin ? `<span class="fab-label">Vender</span>` : ""}</button>` : ''}
            <div class="bottom-nav-bar">
              ${navList.slice(0, 2).map(navBtn).join('')}
              <div class="flex items-center justify-center"></div>
              ${navList.slice(2).map(navBtn).join('')}
            </div>
          </div>
        </nav>

        <div id="drawer-container"></div>
      </div>
    `;

    container.querySelectorAll(".nav-btn[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const v = btn.dataset.nav;
        if (v === "more") openDrawer();
        else goTo(v);
      });
    });

    container.querySelector("#fab-sell")?.addEventListener("click", () => goTo("sales"));
    container.querySelector("#open-drawer-btn")?.addEventListener("click", openDrawer);
    container.querySelector("#refresh-btn")?.addEventListener("click", () => {
      const btn = container.querySelector("#refresh-btn");
      btn.innerHTML = `<div class="spinner spinner-sm"></div>`;
      setTimeout(() => { btn.innerHTML = icon("refresh", 18); if (cleanup) try { cleanup(); } catch {} renderActiveView(); }, 500);
    });
    container.querySelector("#search-trigger-btn")?.addEventListener("click", () => {
      if (window.__openGlobalSearch) window.__openGlobalSearch();
    });
    if (pin) syncNetDot();
    container.querySelector("#theme-btn")?.addEventListener("click", toggleTheme);

    renderActiveView();

    // Inicializar sync banner (estado de cola offline)
    // Limpiar el anterior si existe (evita memory leak de subscriptions)
    const bannerMount = container.querySelector("#sync-banner-mount");
    if (bannerMount) {
      if (bannerCleanup) { try { bannerCleanup(); } catch {} }
      bannerCleanup = createSyncBanner(bannerMount);
    }

    renderDrawer(); // en PC queda fijo a la izquierda
  }

  // Tema claro/oscuro (barra superior o, en el almacén, el menú «Más»)
  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : store.getState().theme;
    const next = current === 'dark' ? 'light' : 'dark';
    store.setTheme(next);
    // v5.25.0: si el almacén fija su fondo, el botón lo cambia y lo recuerda
    const wh = store.getState().currentWarehouse;
    if (wh) {
      const slot = sellerSlotOf(store.getState().currentUser);
      const ap = getAppearance(wh.id, slot);
      if (ap.background !== "app") saveAppearance(wh.id, { ...ap, background: next }, slot);
      applyAppearance(getAppearance(wh.id, slot), applyTheme, next);
    }
    renderShell();
  }

  // v5.27.0: punto de conexión en la cabecera del almacén (sustituye a ⟳)
  function syncNetDot() {
    const el = container.querySelector("#whh-net");
    if (!el) return;
    const on = navigator.onLine !== false;
    el.className = `whh-net ${on ? "is-on" : "is-off"}`;
    el.innerHTML = `<i></i>${on ? "En línea" : "Sin red"}`;
  }

  // v5.20.0: cambiar de sección dejando rastro en el historial, para que el
  // botón «atrás» del teléfono vuelva a Inicio en vez de salir de la app.
  // Inicio ⇄ sección: una entrada; sección → sección: se reemplaza.
  function goTo(view) {
    if (!view) return;
    // v5.27.0: secciones del almacén (Hoy / Inventario / Caja) sin recargar
    const pinNow = isPinUser(store.getState().currentUser);
    if (pinNow && WI_SECTION[view]) {
      try { sessionStorage.setItem("mannol-wi-section", WI_SECTION[view]); } catch {}
      if (WI_SECTION[activeView] && view !== activeView) {
        try {
          const url = new URL(window.location.href);
          url.searchParams.set("view", "dashboard");
          if (view === "dashboard") url.searchParams.delete("tab"); else url.searchParams.set("tab", view);
          // v5.35.0: una sección NO es una pantalla apilada (mannolTab): si lo
          // fuera, «Vender» desde Caja no apilaba y «Volver» salía de la app
          window.history.replaceState(view === "dashboard" ? {} : { mannolSection: view }, "", url.toString());
        } catch {}
        activeView = view;
        window.dispatchEvent(new CustomEvent("mannol:wi-section", { detail: { section: WI_SECTION[view] } }));
        try { window.scrollTo({ top: 0 }); } catch {}
        updateNavActive();
        return;
      }
    }
    const pushed = !!window.history.state?.mannolTab;
    if (view === "dashboard" && pushed) {
      window.history.back(); // el popstate (mannol:tab) pinta Inicio
      return;
    }
    if (view !== activeView) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("view", "dashboard");
        if (view === "dashboard") url.searchParams.delete("tab");
        else url.searchParams.set("tab", view);
        const state = view === "dashboard" ? {} : { mannolTab: view };
        if (view !== "dashboard" && !pushed && (activeView === "dashboard" || WI_SECTION[activeView])) window.history.pushState(state, "", url.toString());
        else window.history.replaceState(state, "", url.toString());
      } catch {}
    }
    activeView = view;
    renderActiveView();
    updateNavActive();
  }

  function updateNavActive() {
    container.querySelectorAll(".nav-btn[data-nav]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.nav === activeView);
      btn.setAttribute("aria-current", btn.dataset.nav === activeView ? "page" : "false");
    });
    // v5.8 (móvil): el CSS usa este atributo para ocultar el FAB en Ventas
    const shell = container.querySelector(".mobile-shell");
    if (shell) shell.dataset.activeView = activeView;
    syncSectionUI();
  }

  // Menú fijo (PC) y título de la barra superior al cambiar de sección
  function syncSectionUI() {
    container.querySelectorAll(".drawer-item[data-drawer-nav]").forEach((btn) => {
      const on = btn.dataset.drawerNav === activeView;
      btn.classList.toggle("active", on);
      if (on) btn.setAttribute("aria-current", "page"); else btn.removeAttribute("aria-current");
    });
    const title = container.querySelector("#app-header-section");
    if (title) title.textContent = sectionLabel(activeView);
  }

  function openDrawer() { drawerOpen = true; renderDrawer(); }
  function closeDrawer() { drawerOpen = false; renderDrawer(); }

  function renderDrawer() {
    const dc = container.querySelector("#drawer-container");
    if (!dc) return;
    const state = store.getState();
    const user = state.currentUser;
    const docked = isDesktop() && !!user;
    const shellEl = container.querySelector(".mobile-shell");
    if (shellEl) shellEl.classList.toggle("has-dock", docked);
    if (!drawerOpen && !docked) { dc.innerHTML = ""; return; }
    const warehouse = state.currentWarehouse;
    const pinMode = isPinUser(user) && !!warehouse;
    // v5.27.0: en el almacén el menú es «Más»: solo lo que NO está en la barra
    // de abajo (en PC, sin barra, lleva también las secciones y «Vender»).
    const allowedDrawer = pinMode
      ? [
          ...(docked ? [
            { id: "dashboard", label: "Hoy", icon: "home" },
            { id: "wi-inv", label: "Inventario", icon: "boxes" },
            { id: "wi-caja", label: "Caja", icon: "wallet" },
            { id: "sales", label: "Vender", icon: "cart" },
          ] : []),
          { id: "history", label: "Historial de ventas", icon: "clock" },
          { id: "team-status", label: "¿Se subieron mis ventas?", icon: "activity" },
          { id: "stock", label: "Tabla de inventario", icon: "listTree" },
        ]
      : DRAWER_ITEMS.filter((i) => i.roles.includes(user.role));
    const allowedAdmin = DRAWER_ADMIN_ITEMS.filter((i) => i.roles.includes(user.role));

    dc.innerHTML = `
      ${docked ? "" : `<div class="drawer-overlay" id="drawer-overlay"></div>`}
      <aside class="drawer${docked ? " drawer--docked" : ""}" aria-label="Menú">
        <div class="drawer-header">
          <div class="brand-logo brand-logo--mark">${brandMark()}</div>
          <div class="min-w-0" style="flex:1">
            <p class="font-bold" style="margin:0">MANNOL</p>
            <p class="text-xs text-muted truncate" style="margin:0">${user.displayName}</p>
          </div>
          ${docked ? "" : `<button class="btn btn-ghost btn-icon" id="close-drawer" aria-label="Cerrar menú" title="Cerrar">${icon("x", 18)}</button>`}
        </div>
        <div class="drawer-body">
          ${pinMode ? "" : `<div class="card-dark" style="background: var(--bg-soft); color: var(--text); border-color: var(--border); border-radius: var(--radius-lg); padding: 0.75rem; margin-bottom: 0.75rem; display: flex; align-items: center; gap: 0.75rem;">
            <div class="brand-logo" style="background: var(--primary-tint); color: var(--primary)">${user.role === 'admin' ? icon("shield", 18) : icon("store", 18)}</div>
            <div style="flex:1; min-width: 0;">
              <p class="text-sm font-semibold truncate" style="margin:0">${user.displayName}</p>
              <p class="text-xs text-muted" style="margin:0">${user.role === 'admin' ? 'Administrador' : (warehouse?.code || 'Local')}</p>
            </div>
            <span class="badge badge-outline" style="font-size: 0.5625rem">${user.role.toUpperCase()}</span>
          </div>`}
          <div style="display:flex;flex-direction:column;gap:0.25rem">
            ${allowedDrawer.map((item) => `<button class="drawer-item ${activeView === item.id ? 'active' : ''}" data-drawer-nav="${item.id}"${activeView === item.id ? ' aria-current="page"' : ''}>${icon(item.icon, 16)}<span style="flex:1;text-align:left">${item.label}</span></button>`).join('')}
          </div>
          ${allowedAdmin.length > 0 ? `
            <div class="separator"></div>
            <p class="text-xs text-muted" style="text-transform:uppercase;letter-spacing:0.05em;padding:0 0.75rem;margin-bottom:0.5rem">Administración</p>
            <div style="display:flex;flex-direction:column;gap:0.25rem">
              ${allowedAdmin.map((item) => `<button class="drawer-item ${activeView === item.id ? 'active' : ''}" data-drawer-nav="${item.id}">${icon(item.icon, 16)}<span style="flex:1;text-align:left">${item.label}</span></button>`).join('')}
            </div>
          ` : ''}
        </div>
        <div class="drawer-footer">
          ${pinMode ? `
            <button class="drawer-item" id="pin-search-btn" style="margin-bottom:0.25rem">${icon("search", 16)}<span style="flex:1;text-align:left">Buscar</span></button>
            <button class="drawer-item" id="pin-refresh-btn" style="margin-bottom:0.25rem">${icon("refresh", 16)}<span style="flex:1;text-align:left">Actualizar datos</span></button>
            <button class="drawer-item" id="pin-theme-btn" style="margin-bottom:0.25rem">${state.theme === "dark" ? icon("sun", 16) : icon("moon", 16)}<span style="flex:1;text-align:left">${state.theme === "dark" ? "Modo claro" : "Modo oscuro"}</span></button>` : ""}
          ${warehouse ? `<button class="drawer-item" id="appearance-btn" style="margin-bottom:0.25rem">${icon("palette", 16)}<span style="flex:1;text-align:left">${sellerSlotOf(store.getState().currentUser) ? "Mi apariencia" : `Apariencia de ${esc(warehouse.name)}`}</span></button>` : ""}
          ${canFullscreen() ? `<button class="drawer-item" id="fullscreen-btn" style="margin-bottom:0.25rem">${icon("smartphone", 16)}<span style="flex:1;text-align:left">${document.fullscreenElement ? "Salir de pantalla completa" : "Pantalla completa (kiosko)"}</span></button>` : ""}
          <button class="drawer-item" id="diagnostics-btn" style="margin-bottom:0.25rem">${icon("activity", 16)}<span style="flex:1;text-align:left">Diagnóstico de equipo (soporte)</span></button>
          <button class="btn btn-ghost btn-block" id="logout-btn" aria-label="${pinMode ? "Salir del almacén" : "Cerrar sesión"}" style="justify-content:flex-start;color:var(--danger)">${icon("logout", 14)} ${pinMode ? "Salir del almacén" : "Cerrar sesión"}</button>
          <button class="btn btn-ghost btn-block" data-force-update type="button" style="justify-content:flex-start">${icon("refresh", 14)} Forzar actualización</button>
          ${(() => {
            const up = getUpdateState();
            if (!up.pending) return "";
            const haceMin = Math.max(1, Math.round((Date.now() - up.detectedAt) / 60000));
            return `<p class="text-xs text-center mt-1" style="color:var(--warning-foreground);margin:0.25rem 0 0">⚠ Versión nueva${up.version ? ` ${esc(up.version)}` : ""} · este equipo sigue en v${APP_VERSION} (hace ${haceMin} min)</p>`;
          })()}
          <p class="text-xs text-muted text-center mt-2" style="margin-top:0.5rem">${esc(buildFooterLine())}${pinMode ? "" : " · Acceso por PIN de almacén"}</p>
          ${pinMode && !docked ? "" : `<div class="drawer-shortcuts" style="margin-top:0.75rem;padding:0.5rem 0.75rem;background:var(--bg-soft);border-radius:var(--radius);font-size:0.625rem;color:var(--text-muted);display:flex;flex-direction:column;gap:0.25rem">
            <div style="font-weight:600;color:var(--text-soft);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:0.25rem">Atajos</div>
            <div style="display:flex;justify-content:space-between"><span>Buscar</span><span><kbd>Ctrl</kbd>+<kbd>K</kbd></span></div>
            <div style="display:flex;justify-content:space-between"><span>Nueva venta</span><kbd>N</kbd></div>
            <div style="display:flex;justify-content:space-between"><span>Dashboard</span><kbd>H</kbd></div>
            <div style="display:flex;justify-content:space-between"><span>Inventario</span><kbd>I</kbd></div>
            <div style="display:flex;justify-content:space-between"><span>Historial</span><kbd>V</kbd></div>
            <div style="display:flex;justify-content:space-between"><span>Gestores</span><kbd>G</kbd></div>
          </div>`}
        </div>
      </aside>
    `;

    dc.querySelector("#appearance-btn")?.addEventListener("click", () => {
      closeDrawer();
      openAppearanceDialog(store.getState().currentWarehouse, () => renderShell());
    });
    dc.querySelector("#fullscreen-btn")?.addEventListener("click", () => {
      toggleFullscreen();
      closeDrawer();
    });
    dc.querySelector("#diagnostics-btn")?.addEventListener("click", () => {
      closeDrawer();
      openDiagnosticsDialog();
    });
    dc.querySelector("#drawer-overlay")?.addEventListener("click", closeDrawer);
    dc.querySelector("#close-drawer")?.addEventListener("click", closeDrawer);
    dc.querySelector("#pin-search-btn")?.addEventListener("click", () => { closeDrawer(); window.__openGlobalSearch?.(); });
    dc.querySelector("#pin-refresh-btn")?.addEventListener("click", () => {
      closeDrawer();
      if (cleanup) try { cleanup(); } catch {}
      renderActiveView();
      toast("Datos actualizados", "success");
    });
    dc.querySelector("#pin-theme-btn")?.addEventListener("click", () => { drawerOpen = false; toggleTheme(); });
    dc.querySelector("#logout-btn").addEventListener("click", async () => {
      if (pinMode) { closeDrawer(); exitWarehouse(store, store.getState().currentWarehouse, navigate); return; }
      await logout();
      toast("Sesión cerrada", "info");
      navigate("home");
    });
    dc.querySelectorAll("[data-drawer-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeDrawer();
        goTo(btn.dataset.drawerNav);
      });
    });
  }

  // v5.48.0: guard de generación — si el usuario cambia de sección mientras
  // llega el módulo (import dinámico), el render viejo NO pisa el nuevo.
  let viewGeneration = 0;

  async function renderActiveView() {
    const myGen = ++viewGeneration;
    if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
    const content = container.querySelector("#dashboard-content");
    if (!content) return;
    const shell = container.querySelector(".mobile-shell");
    if (shell) shell.dataset.activeView = activeView;
    // Al cambiar de sección, volver arriba (antes se quedaba a mitad de página)
    try { window.scrollTo({ top: 0 }); } catch {}

    try {
      // Si es empleado_pin, mostrar interior del almacén en lugar del overview
      const user = store.getState().currentUser;
      const isPinEmployee = user?.role === "empleado_pin";
      const isWiView = activeView === "dashboard" || !!WI_SECTION[activeView];
      if (isPinEmployee && WI_SECTION[activeView]) {
        try { sessionStorage.setItem("mannol-wi-section", WI_SECTION[activeView]); } catch {}
      }
      const viewToRender = (isWiView && isPinEmployee) ? "warehouse-interior" : activeView;

      // v5.48.0: el módulo de la vista llega por import dinámico (precachado
      // por rol; la primera vez con conexión se guarda solo en la caché)
      const lazyMount = LAZY_VIEWS[viewToRender];
      if (lazyMount) {
        const mount = await lazyMount();
        if (myGen !== viewGeneration) return; // ya hay otra vista montándose
        cleanup = mount(content, navigate);
        return;
      }

      switch (viewToRender) {
        case "dashboard": cleanup = mountOverview(content, navigate); break;
        case "warehouse-interior": cleanup = mountWarehouseInterior(content, navigate); break;
        case "admin":
          // Admin se abre en su propio HTML (admin.html) para no cargar
          // todo el código de admin en la app de vendedores.
          window.location.href = "./admin.html";
          break;
        default: content.innerHTML = '<div class="empty-state">Vista no encontrada</div>';
      }
    } catch (err) {
      console.error("renderActiveView failed:", err);
      if (myGen !== viewGeneration) return;
      recordError(err, "runtime", "views/dashboard.js", 0);
      content.innerHTML = `<div class="empty-state">Error al abrir la vista: ${esc(err.message)}. Toca «Actualizar datos» en el menú para reintentar (con conexión se descarga y queda guardada).</div>`;
    }
  }

  function mountOverview(content, navigate) {
    const store = getStore();
    const user = store.getState().currentUser;
    const warehouse = store.getState().currentWarehouse;
    let sales = [];
    let isLoading = true;
    // v5.14.0: lo que lleva ganado el vendedor (monto fijo por producto).
    // Solo vendedores de almacén: los gestores cobran aparte (porcentaje).
    const showEarnings = !!warehouse && ["warehouse", "vendedor"].includes(user?.role);
    let sellerWh = warehouse;
    let prevSales = null;
    let prevLoading = false;
    let earnOpen = false;
    if (showEarnings) {
      listWarehouses().then((ws) => {
        const me = ws.find((w) => w.id === warehouse.id);
        if (me) { sellerWh = { ...warehouse, ...me }; if (!isLoading) renderOverview(); }
      }).catch(() => {});
      const r = monthRange(Date.now(), -1);
      prevLoading = true;
      listSalesInRange({ warehouseId: warehouse.id, from: r.from, to: r.to })
        .then((list) => { prevSales = list ? salesOfSeller(list, user, warehouse) : list; })
        .catch(() => {})
        .finally(() => { prevLoading = false; if (!isLoading) renderOverview(); });
    }

    function renderOverview() {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayStart = today.getTime();
      const todaySales = sales.filter((s) => s.createdAt >= todayStart && s.status === "COMPLETADA");
      const todayTotal = todaySales.reduce((sum, s) => sum + s.totalAmount, 0);
      const todayUnits = todaySales.reduce((sum, s) => sum + s.items.reduce((a, i) => a + i.quantity, 0), 0);
      const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).getTime();
      const monthSales = sales.filter((s) => s.createdAt >= monthStart && s.status === "COMPLETADA");
      const monthTotal = monthSales.reduce((sum, s) => sum + s.totalAmount, 0);

      // By currency
      const byCurrency = { USD: 0, MN: 0, EUR: 0, TRANSFERENCIA: 0 };
      for (const s of todaySales) {
        if (s.currency) byCurrency[s.currency] = (byCurrency[s.currency] || 0) + s.totalAmount;
      }

      if (isLoading) {
        content.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:1rem">
            <div>
              <h1 class="text-2xl font-bold">Hola, ${user.displayName}</h1>
              <p class="text-sm text-muted" style="margin-top:0.25rem">
                Rol: <span class="badge badge-outline">${user.role}</span>
                ${warehouse ? ` · Almacén: <span class="badge badge-accent">${warehouse.name}</span>` : ""}
              </p>
            </div>
            <div class="grid md:grid-cols-2 gap-3">
              ${skeletonStatCard(2)}
            </div>
            <div class="card">
              <div class="card-header"><h2 class="card-title">Cargando ventas…</h2></div>
              <div class="card-content">
                ${skeletonCard(3)}
              </div>
            </div>
          </div>
        `;
        return;
      }

      content.innerHTML = `
        <div class="overview-grid">
          <div class="overview-header" style="grid-column: 1 / -1">
            <h1>Hola, ${user.displayName}</h1>
            <div class="meta">
              <span>Rol: <strong>${user.role}</strong></span>
              ${warehouse ? `<span>· Almacén: <strong>${warehouse.name}</strong></span>` : ""}
            </div>
          </div>

          <div class="kpi-row" style="grid-column: 1 / -1">
            <div class="stat-card">
              <div class="stat-label">${icon("receipt", 16)} Ventas de hoy</div>
              <div class="stat-value">${formatMoney(todayTotal, "USD")}</div>
              <div class="stat-sub">${todaySales.length} transacciones · ${todayUnits} unidades</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">${icon("trendingUp", 16)} Ventas del mes</div>
              <div class="stat-value">${formatMoney(monthTotal, "USD")}</div>
              <div class="stat-sub">${monthSales.length} transacciones</div>
            </div>
          </div>

          ${buildTodayClosureCard(todaySales, warehouse)}

          ${showEarnings ? `<div class="overview-earn" style="grid-column: 1 / -1">${renderSellerEarningsCard(
            computeSellerEarnings(sales, { warehouse: sellerWh }),
            prevSales ? computeSellerEarnings(prevSales, { warehouse: sellerWh, offset: -1 }) : null,
            { open: earnOpen, prevLoading },
          )}</div>` : ""}

          ${sales.length > 0 ? `
            <div class="charts-row" style="grid-column: 1 / -1">
              <div class="card">
                <div class="card-header"><h2 class="card-title">${icon("trendingUp", 14)} Ventas últimos 7 días</h2></div>
                <div class="card-content">
                  <div class="bar-chart-wrap">${barChart(buildLast7DaysData(sales), { height: isPhone() ? 132 : 180, formatValue: (v) => formatMoney(v, "USD") })}</div>
                </div>
              </div>
              <div class="card">
                <div class="card-header"><h2 class="card-title">${icon("wallet", 14)} Hoy por moneda</h2></div>
                <div class="card-content">
                  <div class="donut-wrap">${buildCurrencyDonut(todaySales)}</div>
                </div>
              </div>
            </div>

            <div class="card top-products-card" style="grid-column: 1 / -1">
              <div class="card-header"><h2 class="card-title">${icon("tags", 14)} Top 5 productos más vendidos (30 días)</h2></div>
              <div class="card-content">
                ${buildTopProducts(sales, 30)}
              </div>
            </div>
          ` : ''}

          <div class="card" style="grid-column: 1 / -1">
            <div class="card-header"><h2 class="card-title">${icon("receipt", 14)} Ventas recientes</h2></div>
            <div class="card-content">
              ${sales.length === 0 ? `
                <div class="empty-state">
                  <div class="empty-state-icon">${icon("receipt", 24)}</div>
                  <p class="empty-state-title">No hay ventas todavía</p>
                  <p class="empty-state-desc">Cuando registres una venta, aparecerá aquí automáticamente.</p>
                </div>
              ` : `
                <div style="display:flex;flex-direction:column;gap:0.5rem;max-height:24rem;overflow-y:auto">
                  ${sales.slice(0, 10).map((s) => `
                    <div class="flex items-center justify-between border rounded p-2 text-sm tile" style="border-color:var(--border)">
                      <div>
                        <div class="font-medium">${esc(s.code)} · ${esc(s.managerName || s.userName || '—')}</div>
                        <div class="text-xs text-muted">${s.items.length} items · ${formatDate(s.createdAt)}</div>
                      </div>
                      <div class="text-right">
                        <div class="font-bold">${formatMoney(s.totalAmount, "USD")}</div>
                        <span class="badge ${s.status === "COMPLETADA" ? "badge-accent" : s.status === "CANCELADA" ? "badge-danger" : "badge-warning"}" style="font-size:0.625rem">${esc(s.status)}</span>
                      </div>
                    </div>
                  `).join('')}
                </div>
              `}
            </div>
          </div>
        </div>
      `;
      content.querySelector("[data-earn-details]")?.addEventListener("toggle", (e) => { earnOpen = e.currentTarget.open; });
      wireTodayClosureCard(todaySales, warehouse);
    }

    // ===== v5.18.0: «Cierre de caja con un toque» =====
    // Tarjeta con el total de HOY por moneda (los mismos números que el
    // cierre del interior del almacén) + botón para compartirlo por
    // WhatsApp (o copiarlo). Sin navegaciones: los números quedan a la vista.
    function buildTodayClosureCard(todaySales, warehouse) {
      if (todaySales.length === 0) return "";
      const stats = computeClosureStats(todaySales, {});
      const CURR_FMT = { USD: "USD", MN: "MN", EUR: "EUR", TRANSFERENCIA: "USD" };
      const CURR_LABEL = { USD: "USD", MN: "MN", EUR: "EUR", TRANSFERENCIA: "Transf." };
      const CURR_COLOR = { USD: "var(--accent-usd)", MN: "var(--accent-mn)", EUR: "var(--accent-eur)", TRANSFERENCIA: "var(--accent-transfer)" };
      const activeCurrs = ["USD", "MN", "EUR", "TRANSFERENCIA"]
        .filter((c) => stats.byCurrency[c].count > 0 || stats.byCurrency[c].amount > 0);
      return `
        <div class="card" style="grid-column: 1 / -1">
          <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap">
            <h2 class="card-title flex items-center gap-1">${icon("wallet", 14)} Cierre de hoy${warehouse?.name ? ` · ${esc(warehouse.name)}` : ""}</h2>
            <button class="btn btn-outline btn-sm" id="closure-share-btn">${icon("whatsapp", 13)} Compartir</button>
          </div>
          <div class="card-content" style="padding:0.625rem 0.75rem 0.75rem">
            <div style="display:flex;flex-wrap:wrap;gap:0.375rem">
              ${activeCurrs.map((c) => `
                <span class="curr-chip">
                  <span class="curr-dot" style="background:${CURR_COLOR[c]}"></span>
                  <strong class="text-xs" style="color:${CURR_COLOR[c]}">${CURR_LABEL[c]}</strong>
                  <strong class="text-xs">${formatMoney(stats.byCurrency[c].amount, CURR_FMT[c])}</strong>
                  <span class="text-muted" style="font-size:0.625rem">· ${stats.byCurrency[c].count}</span>
                </span>
              `).join("")}
            </div>
            <p class="text-xs text-muted" style="margin:0.4375rem 0 0">
              ${icon("receipt", 11)} ${stats.salesCount} venta(s) · ${stats.unitsSold} unidades · total ${formatMoney(stats.totalUSD, "USD")}
            </p>
          </div>
        </div>
      `;
    }

    function wireTodayClosureCard(todaySales, warehouse) {
      const btn = content.querySelector("#closure-share-btn");
      if (!btn) return;
      const stats = computeClosureStats(todaySales, {});
      btn.addEventListener("click", async () => {
        const txt = buildClosureShareText({
          warehouseName: warehouse?.name || "",
          warehouseCode: warehouse?.code || "",
          dateMs: Date.now(),
          stats,
          fmt: formatMoney,
        });
        if (navigator.share) {
          try {
            await navigator.share({ title: "Cierre de hoy · MANNOL", text: txt });
            return;
          } catch (err) {
            if (err?.name === "AbortError") return;
          }
        }
        try {
          await navigator.clipboard.writeText(txt);
          toast("Cierre copiado: pégalo en WhatsApp", "success");
        } catch {
          toast("No se pudo copiar el cierre", "warning");
        }
      });
    }

    function buildLast7DaysData(sales) {
      const days = [];
      const now = new Date();
      now.setHours(0, 0, 0, 0);
      for (let i = 6; i >= 0; i--) {
        const day = new Date(now);
        day.setDate(day.getDate() - i);
        const next = new Date(day);
        next.setDate(next.getDate() + 1);
        const total = sales
          .filter((s) => s.createdAt >= day.getTime() && s.createdAt < next.getTime() && s.status === "COMPLETADA")
          .reduce((sum, s) => sum + s.totalAmount, 0);
        days.push({
          label: day.toLocaleDateString("es-ES", { weekday: "short" }).charAt(0).toUpperCase() + day.toLocaleDateString("es-ES", { weekday: "short" }).slice(1, 3),
          value: total,
        });
      }
      return days;
    }

    function buildCurrencyDonut(todaySales) {
      const byCurrency = { USD: 0, MN: 0, EUR: 0, TRANSFERENCIA: 0 };
      for (const s of todaySales) {
        if (s.currency) byCurrency[s.currency] = (byCurrency[s.currency] || 0) + s.totalAmount;
      }
      const data = [
        { label: "USD", value: byCurrency.USD, color: COLORS.usd },
        { label: "MN", value: byCurrency.MN, color: COLORS.mn },
        { label: "EUR", value: byCurrency.EUR, color: COLORS.eur },
        { label: "Transferencia", value: byCurrency.TRANSFERENCIA, color: COLORS.transfer },
      ].filter((d) => d.value > 0);
      const total = data.reduce((s, d) => s + d.value, 0);
      if (total === 0) return `<p class="text-xs text-muted">Sin ventas hoy</p>`;
      return `
        <div style="flex-shrink:0">
          ${donutChart(data, { size: isPhone() ? 116 : 140, thickness: isPhone() ? 14 : 16, centerLabel: formatMoney(total, "USD").replace('$', ''), centerSubLabel: "total" })}
        </div>
        <div style="flex:1;min-width:8rem">
          ${legend(data.map((d) => ({ label: d.label, value: formatMoney(d.value, d.label), color: d.color })))}
        </div>
      `;
    }

    function buildTopProducts(sales, daysBack) {
      const cutoff = Date.now() - daysBack * 86400000;
      const productCounts = {};
      for (const s of sales) {
        if (s.status !== "COMPLETADA") continue;
        if (s.createdAt < cutoff) continue;
        for (const item of s.items) {
          const key = item.productId;
          if (!productCounts[key]) {
            productCounts[key] = { name: item.productName, brand: item.brand, units: 0, revenue: 0 };
          }
          productCounts[key].units += item.quantity;
          productCounts[key].revenue += item.subtotal || (item.unitPrice * item.quantity);
        }
      }
      const top = Object.values(productCounts)
        .sort((a, b) => b.units - a.units)
        .slice(0, 5);
      if (top.length === 0) return `<p class="text-xs text-muted">Sin ventas completadas en los últimos ${daysBack} días</p>`;
      return top.map((p, i) => `
        <div class="top-product-item">
          <div class="top-product-rank ${i === 0 ? 'top-1' : i === 1 ? 'top-2' : i === 2 ? 'top-3' : ''}">${i + 1}</div>
          <div style="flex:1; min-width: 0;">
            <div class="text-sm font-medium truncate">${p.name}</div>
            <div class="text-xs text-muted">${p.brand || ''} · ${p.units} unidades</div>
          </div>
          <div class="text-right">
            <div class="text-sm font-bold">${formatMoney(p.revenue, "USD")}</div>
          </div>
        </div>
      `).join('');
    }

    renderOverview();

    if (!warehouse) {
      isLoading = false;
      renderOverview();
      return () => {};
    }
    const unsub = subscribeSales((items) => {
      // v5.51.27: cada perfil ve solo sus ventas (el stock sigue siendo compartido)
      sales = salesOfSeller(items, user, sellerWh || warehouse);
      isLoading = false;
      renderOverview();
    }, { warehouseId: warehouse.id });
    return unsub;
  }

  renderShell();

  // ===== Keyboard shortcuts =====
  function onKeydown(e) {
    // Escape cierra el drawer (v5.17)
    if (e.key === "Escape" && drawerOpen) {
      const docked = isDesktop() && !!getStore().getState().currentUser;
      if (!docked) { e.preventDefault(); closeDrawer(); }
      return;
    }
    // Ignore if typing in an input
    const tag = (e.target.tagName || "").toLowerCase();
    if (["input", "textarea", "select"].includes(tag)) return;
    if (e.target.isContentEditable) return;
    // Ignore if modifier keys other than Alt are pressed
    if (e.ctrlKey || e.metaKey) return;

    const key = e.key.toLowerCase();
    // v5.13.0: los atajos respetan los mismos permisos que el menú (antes un
    // empleado con PIN abría Historial o Gestores con "v"/"g").
    const shortcuts = { n: "sales", h: "dashboard", i: "stock", v: "history", g: "managers" };
    const view = shortcuts[key];
    if (!view) return;
    const role = getStore().getState().currentUser?.role;
    const item = DRAWER_ITEMS.find((i) => i.id === view);
    if (!item || !item.roles.includes(role)) return;
    e.preventDefault();
    goTo(view);
  }
  document.addEventListener("keydown", onKeydown);

  // v5.20.0: «atrás» del teléfono / navegador (app.js avisa con mannol:tab)
  // y el botón «Volver» de las secciones (mannol:nav).
  const onTabPop = (e) => {
    const v = e.detail?.view || "dashboard";
    if (v === activeView) return;
    activeView = v;
    renderActiveView();
    updateNavActive();
  };
  const onNavRequest = (e) => goTo(e.detail?.view || "dashboard");
  window.addEventListener("mannol:tab", onTabPop);
  window.addEventListener("mannol:nav", onNavRequest);
  window.addEventListener("online", syncNetDot);
  window.addEventListener("offline", syncNetDot);

  // PC ↔ móvil (redimensionar ventana / girar tablet): fijar o soltar el menú
  const desktopMq = typeof matchMedia === "function" ? matchMedia(DESKTOP_MQ) : null;
  const onDesktopChange = () => { drawerOpen = false; renderDrawer(); };
  desktopMq?.addEventListener?.("change", onDesktopChange);

  return () => {
    if (cleanup) { try { cleanup(); } catch {} }
    if (bannerCleanup) { try { bannerCleanup(); } catch {} }
    document.removeEventListener("keydown", onKeydown);
    window.removeEventListener("mannol:tab", onTabPop);
    window.removeEventListener("mannol:nav", onNavRequest);
    window.removeEventListener("online", syncNetDot);
    window.removeEventListener("offline", syncNetDot);
    desktopMq?.removeEventListener?.("change", onDesktopChange);
  };
}

// ===== v5.8 (móvil): pantalla completa desde el menú =====
// Reemplaza al botón flotante de "kiosko", que tapaba la pestaña Inicio.
// En iPhone (Safari) no existe la Fullscreen API, así que ni se muestra.
function canFullscreen() {
  return !!(document.fullscreenEnabled && document.documentElement.requestFullscreen);
}
function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}
