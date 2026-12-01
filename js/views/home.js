// =====================================================
// Home view — MANNOL public landing
// Muestra: tarjeta «Tasas del día», CTA admin, botón «Forzar actualización»,
// lista de almacenes
// v5.49.3: se quitó la tarjeta «Tasas del día» — RETIRADA en v5.51.0 por
// petición del negocio: la quita fue un error de interpretación, lo que había
// que sacar del menú ☰ eran las opciones técnicas (conectar Supabase,
// diagnóstico, rendimiento), no las tasas.
// v5.51.0: menú ☰ limpio para el personal: tasas, instalar, tema, pantalla
// completa y forzar actualización. La configuración de Supabase queda en el
// panel admin (se necesita una vez por equipo y ahí pertenece).
// =====================================================

import { getStore } from "../store.js";
import { listWarehouses, subscribeRates, syncElToqueRates, getSettings, fetchPublishedTasa } from "../db.js";
import { toast, icon, esc, showModal, brandMark, warehouseColor } from "../ui.js";
import { APP_VERSION } from "../version.js";
import { buildFooterLine } from "../build-info.js"; // v5.45.0: «actualizada hace X min»
import { rateAgeChipHtml, rateAgeMs } from "../rate-age.js"; // v5.45.0/v5.51.0: edad de la tasa
import { getUpdateState } from "../update-banner.js"; // v5.45.0: aviso de versión nueva
import { isSupabaseConfiguredAsync } from "../supabase.js";
import { canPromptInstall, promptInstall, isStandalone, isIosSafari } from "../pwa-install.js";

// v5.10.0: tasas del inicio en un solo sitio
// v5.43.0: exportada — la cabecera del almacén (dashboard.js) usa el mismo cálculo
// v5.49.3: la vista de inicio ya no pinta las tasas (tarjeta retirada), pero el
// cálculo queda aquí porque lo comparten el dashboard y el menú de inicio.
export function getHomeRates(state) {
  const mnRate = state.rates["MN"];
  const eurRate = state.rates["EUR"];
  // v5.39.0: sin tasa real se muestra «—» (antes salían 320 / 345 inventados)
  const usdInMN = mnRate && mnRate.rateUSD > 0 ? (1 / mnRate.rateUSD) : null;
  const eurInMN = (mnRate && mnRate.rateUSD > 0 && eurRate && eurRate.rateUSD > 0)
    ? (eurRate.rateUSD / mnRate.rateUSD)
    : null;
  const markupPct = state.settings?.elToqueMarkup > 0 ? state.settings.elToqueMarkup : 0;
  return { usdInMN, eurInMN, markupPct, mnRate, eurRate };
}

export function renderHomeView(navigate) {
  const store = getStore();
  const state = store.getState();
  const warehouses = state._warehouses || [];
  const isOnline = navigator.onLine;
  const syncing = state._syncing;
  const user = state.currentUser;
  const supabaseConfigured = state._supabaseConfigured;
  // v5.51.0: tarjeta «Tasas del día» — mismo cálculo y fuente que la cabecera
  // de cada almacén (dashboard.js): real = elToque/api · manual = tasa fijada
  const rates = getHomeRates(state);
  const rateSrcReal = (r) => r?.source === "api" || r?.source === "eltoque";
  const usdReal = rateSrcReal(state.rates?.["MN"]);
  const eurReal = rateSrcReal(state.rates?.["EUR"]);
  // v5.4.0: banner de configuración descartable (persistido por dispositivo)
  const setupBannerDismissed = (() => {
    try { return localStorage.getItem("mannol_setup_banner_dismissed") === "1"; } catch { return false; }
  })();

  return `
    <div class="mobile-shell">
      <!-- Diagonal background (mantenemos el estilo MANNOL de zona inferior oscura) -->
      <div class="bg-diagonal"></div>

      <!-- ===== Premium header ===== -->
      <header class="premium-header">
        <div class="premium-header-inner">
          <button class="premium-header-btn" data-action="open-drawer" aria-label="Menú">
            ${icon("menu", 20)}
          </button>
          <div class="flex items-center gap-2 min-w-0">
            <div class="brand-logo brand-logo--mark" id="home-logo" style="cursor: pointer; user-select: none;" title="MANNOL" role="button" tabindex="0" aria-label="Logo MANNOL">
              ${brandMark()}
            </div>
            <div class="min-w-0">
              <h1 class="font-bold text-base truncate" style="margin:0;line-height:1.2;letter-spacing:-0.01em">MANNOL</h1>
              <p class="text-xs text-muted truncate" style="margin:0;line-height:1.2">
                ${user ? `${esc(user.displayName)}` : 'Aceites y lubricantes'}
              </p>
            </div>
          </div>
          <div class="flex items-center gap-1">
            <button class="premium-header-btn" data-action="refresh" aria-label="Refrescar" ${syncing ? "disabled" : ""}>
              ${syncing ? `<span class="animate-spin" style="display:inline-block">${icon("refresh", 18)}</span>` : icon("refresh", 18)}
            </button>
            <button class="premium-header-btn" data-action="toggle-theme" aria-label="Cambiar tema">
              ${state.theme === 'dark' ? icon("sun", 18) : icon("moon", 18)}
            </button>
          </div>
        </div>
      </header>

      <!-- ===== Premium main ===== -->
      <main class="premium-home-main">
        <!-- v5.8 (móvil): se quitó el hero "MANNOL POS" — repetía logo y nombre del header
             y empujaba los almacenes fuera de la primera pantalla. El estado sin conexión
             ya lo muestra el indicador .offline-badge. -->

        <!-- ===== Acceso rápido al panel admin (v5.1.4, solo admin) ===== -->
        ${user && user.role === 'admin' ? `
          <section class="premium-fade-in premium-fade-in-delay-1">
            <a href="./admin.html" class="premium-cta-btn" style="display:flex;align-items:center;justify-content:center;gap:0.5rem;width:100%;text-decoration:none;font-weight:700">
              ${icon("shield", 16)}
              <span>Abrir panel admin</span>
              ${icon("arrowRight", 14)}
            </a>
          </section>
        ` : ''}

        <!-- ===== Setup banner (si Supabase no está configurado; descartable v5.4.0) ===== -->
        ${!supabaseConfigured && !setupBannerDismissed ? `
          <section class="premium-setup-banner premium-fade-in premium-fade-in-delay-1">
            <div class="premium-setup-banner-content">
              <div class="premium-setup-banner-header">
                <div class="premium-setup-banner-icon">${icon("droplet", 20)}</div>
                <div style="flex:1;min-width:0">
                  <h3 class="premium-setup-banner-title">Conecta Supabase en este dispositivo</h3>
                  <p class="premium-setup-banner-desc">
                    Estás en <strong>modo demo</strong>: los datos no se guardan en la nube.
                    Revisa que <code>js/supabase-config.js</code> tenga la URL y la clave de tu proyecto.
                  </p>
                </div>
                <button class="btn btn-ghost btn-sm" data-action="dismiss-setup" aria-label="Ocultar banner" title="Ocultar este banner">${icon("x", 16)}</button>
              </div>
              <p class="premium-setup-banner-hint"><button class="btn btn-ghost btn-sm" data-action="dismiss-setup" style="padding:0 0.25rem;font-size:0.6875rem;color:var(--text-muted)">No volver a mostrar</button></p>
            </div>
          </section>
        ` : ''}

        <!-- v5.51.0: la tarjeta «Tasas del día» VUELVE al inicio (la retirada
             en v5.49.3 fue un error de interpretación del pedido: lo que el
             negocio quería fuera del menú ☰ eran las opciones de conexión y
             diagnóstico, NO las tasas). Mismo cálculo que la cabecera de cada
             almacén (getHomeRates) + chip de frescura y fuente real/manual. -->
        <section class="premium-fade-in premium-fade-in-delay-2" aria-label="Tasas del día">
          <h3 class="premium-section-title home-rates-title">Tasas del día ${rateAgeChipHtml(rateAgeMs(state.rates), { compact: true })}</h3>
          <div class="home-rates" role="status">
            <div class="rate-card rate-card-usd">
              <div class="rate-card-top"><span class="rate-card-cur">USD</span><i class="whh-rate-src ${usdReal ? "is-real" : "is-manual"}">${usdReal ? "real" : "manual"}</i></div>
              <div class="rate-value">${rates.usdInMN ? rates.usdInMN.toFixed(2) : "—"}</div>
              <div class="rate-sub">MN por dólar</div>
            </div>
            <div class="rate-card rate-card-eur">
              <div class="rate-card-top"><span class="rate-card-cur">EUR</span><i class="whh-rate-src ${eurReal ? "is-real" : "is-manual"}">${eurReal ? "real" : "manual"}</i></div>
              <div class="rate-value">${rates.eurInMN ? rates.eurInMN.toFixed(2) : "—"}</div>
              <div class="rate-sub">MN por euro</div>
            </div>
          </div>
        </section>

        <section class="premium-fade-in premium-fade-in-delay-2">
          <button class="btn btn-outline btn-lg home-force-update" type="button" data-force-update>
            ${icon("refresh", 18)}
            <span>Forzar actualización</span>
          </button>
        </section>

        <!-- ===== Almacenes ===== -->
        <section class="premium-fade-in premium-fade-in-delay-3">
          <div class="premium-section-header">
            <h3 class="premium-section-title">Almacenes</h3>
            <span class="premium-section-count">${warehouses.length}</span>
          </div>
          ${warehouses.length > 0 ? `<p class="home-hint">Toca un almacén para entrar con su PIN</p>` : ''}
          ${warehouses.length > 0 && !isOnline && supabaseConfigured ? `<p class="home-hint home-hint-offline">${icon("wifiOff", 12)} Sin conexión · almacenes guardados en este equipo. Puedes entrar y vender: las ventas se suben solas al volver internet.</p>` : ''}
          ${warehouses.length === 0 ? (state._warehousesUnavailable ? `
            <div class="premium-card" style="padding:2rem 1rem;text-align:center">
              <div class="premium-empty-icon">${icon("wifiOff", 24)}</div>
              <p class="premium-empty-title">Sin conexión y sin datos guardados</p>
              <p class="premium-empty-desc">Abre la app <strong>una vez con internet</strong> en este equipo: se guardan los almacenes, productos y precios, y a partir de ahí funciona sin conexión.</p>
              <button class="btn btn-outline btn-sm mt-3" data-action="retry-warehouses" type="button">${icon("refresh", 14)} Reintentar</button>
            </div>
          ` : `
            <div class="premium-card" style="padding:2rem 1rem;text-align:center">
              <div class="premium-empty-icon">${icon("building", 24)}</div>
              <p class="premium-empty-title">Sin almacenes</p>
              <p class="premium-empty-desc">Iniciá sesión como admin para crear almacenes.</p>
            </div>
          `) : `
            <div class="wh-list">
              ${warehouses.map((w) => {
                const isOwn = user && user.role === 'warehouse' && user.warehouseId === w.id;
                const tel = (w.phone || "").replace(/[^\d+]/g, "");
                return `
                  <div class="wh-row ${isOwn ? 'wh-row-own' : ''}">
                    <div class="wh-row-icon" style="--wh:${warehouseColor(w)}">${esc(w.code || "")}</div>
                    <div class="wh-row-body">
                      <div class="wh-row-title">
                        <span class="wh-row-name">${esc(w.name)}</span>
                        ${isOwn ? `<span class="wh-row-tag">Tu local</span>` : ''}
                    </div>
                      ${w.address ? `<div class="wh-row-sub">${icon("mapPin", 12)}<span>${esc(w.address)}</span></div>` : ''}
                    </div>
                    <!-- v5.39.4 (WCAG 4.1.2/axe nested-interactive): botón real estirado en vez de
                         role=button en el contenedor, que anidaba el enlace de llamar -->
                    <button class="wh-row-enter" type="button" data-enter-warehouse="${esc(w.id)}" aria-label="Entrar al almacén ${esc(w.name)} con PIN"></button>
                    ${tel ? `<a class="wh-row-call" href="tel:${esc(tel)}" aria-label="Llamar a ${esc(w.name)} (${esc(w.phone)})">${icon("phone", 18)}</a>` : ''}
                    <span class="wh-row-chev" aria-hidden="true">${icon("chevronRight", 18)}</span>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </section>
      </main>

      <!-- Bottom navigation placeholder (filled by app.js) -->
      <nav class="bottom-nav" id="bottom-nav"></nav>

      <!-- Drawer placeholder -->
      <div id="drawer-mount"></div>
    </div>
  `;
}

export function mountHomeView(container, navigate) {
  const store = getStore();

  // Load settings + warehouses + rates + supabase status
  // Track subscriptions/promises for cleanup to avoid memory leaks on re-mount
  let settingsPromise = null;
  let warehousesPromise = null;
  let mounted = true;

  // Check Supabase config status (async) and re-render when known
  isSupabaseConfiguredAsync().then((configured) => {
    if (!mounted) return;
    store.setState({ _supabaseConfigured: configured });
    render();
  }).catch(() => {
    if (!mounted) return;
    store.setState({ _supabaseConfigured: false });
    render();
  });

  // v5.49.3: se quitó getRateConfig()/_rateMarkup — solo alimentaba la nota de
  // margen de la tarjeta «Tasas del día» retirada (ningún otro módulo lo leía).

  settingsPromise = getSettings().then((s) => {
    if (!mounted) return;
    store.setSettings(s);
    render();
  }).catch(() => {});

  warehousesPromise = listWarehouses().then(async (list) => {
    if (!mounted) return;
    // v5.13.0: con la nube configurada NUNCA se muestran almacenes de prueba.
    // Antes, sin conexión la lista llegaba vacía y aparecían "Víbora", "Lisa"…
    // de demostración (PIN 2025): las ventas hechas ahí subían sin almacén.
    if ((!list || list.length === 0) && (await isSupabaseConfiguredAsync().catch(() => false))) {
      if (!mounted) return;
      store.setState({ _warehouses: [], _warehousesUnavailable: navigator.onLine === false || !list });
      render();
      return;
    }
    store.setState({ _warehousesUnavailable: false });
    // Si Supabase no está configurado o no hay almacenes, usar datos demo
    if (!list || list.length === 0) {
      const demoWarehouses = [
        { id: "demo-1", name: "Víbora", code: "VIB", address: "Obispo #45, Habana Vieja", phone: "+53 7 866-2020", active: true, pin: "2025", hasPin: true },
        { id: "demo-2", name: "Lisa", code: "LIS", address: "Av. 51 #7308, La Lisa", phone: "+53 7 855-3030", active: true, pin: "2025", hasPin: true },
        { id: "demo-3", name: "Playa", code: "PLY", address: "Calle 70 #1108, Miramar", phone: "+53 7 855-4040", active: true, pin: "2025", hasPin: true },
        { id: "demo-4", name: "Centro Habana", code: "CHB", address: "Galiano #258, Centro Habana", phone: "+53 7 866-5050", active: true, pin: "2025", hasPin: true },
      ];
      store.setState({ _warehouses: demoWarehouses });
    } else {
      store.setState({ _warehouses: list.filter((w) => w.active !== false) });
    }
    render();
  }).catch(() => {});

  const unsubRates = subscribeRates((rates) => {
    if (!mounted) return;
    store.setRates(rates);
    render();
  });

  function render() {
    container.innerHTML = renderHomeView(navigate);
    wireEvents();
  }

  function wireEvents() {
    // ===== Easter egg: 3 clicks en el logo → acceso admin =====
    const logo = container.querySelector("#home-logo");
    if (logo) {
      let clickCount = 0;
      let clickTimer = null;
      const handleLogoClick = () => {
        clickCount++;
        if (clickTimer) clearTimeout(clickTimer);
        if (clickCount >= 3) {
          clickCount = 0;
          // Pequeña animación de confirmación
          logo.style.transform = "scale(1.2)";
          logo.style.transition = "transform 0.2s";
          setTimeout(() => { logo.style.transform = ""; }, 200);
          toast("Acceso admin", "info", 1000);
          navigate("login");
        } else {
          clickTimer = setTimeout(() => { clickCount = 0; }, 800);
        }
      };
      logo.addEventListener("click", handleLogoClick);
      logo.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleLogoClick();
        }
      });
    }

    // Navigation buttons
    container.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => navigate(btn.dataset.nav));
    });

    // Refresh button
    const refreshBtn = container.querySelector('[data-action="refresh"]');
    if (refreshBtn) {
      refreshBtn.addEventListener("click", handleSyncRates);
    }

    // v5.13.0: reintentar cargar los almacenes (sin conexión y sin datos guardados)
    container.querySelector('[data-action="retry-warehouses"]')?.addEventListener("click", () => location.reload());

    // Theme toggle
    const themeBtn = container.querySelector('[data-action="toggle-theme"]');
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        const current = store.getState().theme;
        const next = current === 'dark' ? 'light' : 'dark';
        store.setTheme(next);
        render();
      });
    }

    // Enter warehouse → PIN view (v5.8: toda la fila es táctil; el botón de llamar no la dispara)
    const enterWarehouse = (wid) => {
      const w = (store.getState()._warehouses || []).find((x) => x.id === wid);
      if (w) {
        store.setState({ _selectedWarehouse: w });
        navigate("pin");
      }
    };
    container.querySelectorAll("[data-enter-warehouse]").forEach((btn) => {
      // v5.39.4: [data-enter-warehouse] es ahora un <button> nativo (Enter/Espacio gratis)
      btn.addEventListener("click", () => enterWarehouse(btn.dataset.enterWarehouse));
    });

    // Menú ☰ (v5.8: antes disparaba un evento "open-drawer" que nadie escuchaba)
    // v5.49.3: el conversor y sus atajos de tasas se retiraron junto con la
    // tarjeta «Tasas del día» (openConverter eliminado).
    const drawerBtn = container.querySelector('[data-action="open-drawer"]');
    if (drawerBtn) {
      drawerBtn.addEventListener("click", openHomeMenu);
    }

    // v5.4.0: ocultar el banner de configuración de forma persistente
    container.querySelectorAll('[data-action="dismiss-setup"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        try { localStorage.setItem("mannol_setup_banner_dismissed", "1"); } catch {}
        toast("Aviso ocultado", "info", 2500);
        render();
      });
    });
  }

  // v5.49.3: openConverter (conversor USD/EUR/MN) se retiró — solo se abría
  // desde la tarjeta «Tasas del día» que el negocio pidió quitar del inicio.
  // Las tasas y su margen siguen consultables en ☰ → «Estado de las tasas»
  // y se ven en la cabecera de cada almacén (dashboard.js).

  // v5.40: botón «Instalar la app» del menú — prompt nativo en Chromium,
  // instrucciones manuales en iOS (no dispara beforeinstallprompt).
  async function handleInstallClick() {
    if (canPromptInstall()) {
      const outcome = await promptInstall();
      if (outcome === "aceptada") toast("success", "App instalada ✅ Ya la tenés en tu pantalla de inicio");
      else if (outcome === "rechazada") toast("info", "Podés instalarla después desde este mismo menú");
      else toast("warning", "Ahora no se puede instalar — probá desde el menú del navegador");
      return;
    }
    if (isIosSafari()) { openInstallHelp(); return; }
    toast("info", "Tu navegador no ofrece instalación en este momento");
  }

  function openInstallHelp() {
    const close = showModal({
      title: `${icon("smartphone", 16)} Instalar la app`,
      body: `
        <p style="margin:0 0 0.5rem;font-size:0.875rem">En iPhone/iPad (Safari):</p>
        <ol style="margin:0 0 0.75rem;padding-left:1.25rem;font-size:0.875rem;display:grid;gap:0.25rem">
          <li>Toca el botón <strong>Compartir</strong> (cuadrado con flecha ↑).</li>
          <li>Elige <strong>«Añadir a pantalla de inicio»</strong>.</li>
          <li>Confirma con <strong>Añadir</strong>.</li>
        </ol>
        <p class="text-muted" style="margin:0;font-size:0.75rem">Con la app instalada abre directo, a pantalla completa y sin barra del navegador.</p>
      `,
      footer: `<button class="btn btn-primary" id="ih-done" type="button">Entendido</button>`,
    });
    document.getElementById("modal-container")?.querySelector("#ih-done")?.addEventListener("click", close);
  }

  // v5.51.0: el diálogo de rendimiento/velocidad (openTelemetryDialog) se
  // retiró junto con su opción del menú ☰ — herramienta de soporte, no del
  // personal. Las muestras siguen recogiéndose (telemetry.js) para el admin.

  function openHomeMenu() {
    const st = store.getState();
    const canFs = !!(document.fullscreenEnabled && document.documentElement.requestFullscreen);
    // v5.40: instalar la PWA (Chromium con prompt o iOS con instrucciones)
    const canInstall = !isStandalone() && (canPromptInstall() || isIosSafari());
    // v5.51.0 (pedido del negocio): fuera del menú ☰ las opciones técnicas que
    // confundían al personal — la conexión de Supabase, el diagnóstico de
    // equipo y el rendimiento. La conexión de Supabase se configura
    // una vez por equipo (js/supabase-config.js publicado por el servidor) y
    // el panel admin sigue teniendo lo técnico.
    const close = showModal({
      title: "Menú",
      body: `
        <div class="home-menu">
          <button class="drawer-item" data-menu="rates">${icon("refresh", 18)}<span style="flex:1;text-align:left">Actualizar tasas del día</span></button>
          <button class="drawer-item" data-menu="rate-status">${icon("coins", 18)}<span style="flex:1;text-align:left">Estado de las tasas</span></button>
          ${canInstall ? `<button class="drawer-item" data-menu="instalar">${icon("smartphone", 18)}<span style="flex:1;text-align:left">Instalar la app</span></button>` : ""}
          <button class="drawer-item" data-menu="theme">${st.theme === "dark" ? icon("sun", 18) : icon("moon", 18)}<span style="flex:1;text-align:left">${st.theme === "dark" ? "Tema claro" : "Tema oscuro"}</span></button>
          ${canFs ? `<button class="drawer-item" data-menu="fullscreen">${icon("smartphone", 18)}<span style="flex:1;text-align:left">${document.fullscreenElement ? "Salir de pantalla completa" : "Pantalla completa (kiosko)"}</span></button>` : ""}
          <button class="drawer-item" data-force-update type="button">${icon("refresh", 18)}<span style="flex:1;text-align:left">Forzar actualización</span></button>
          ${(() => {
            const up = getUpdateState();
            if (!up.pending) return "";
            const haceMin = Math.max(1, Math.round((Date.now() - up.detectedAt) / 60000));
            return `<p class="home-menu-version" style="color:var(--warning-foreground)">⚠ Hay versión nueva${up.version ? ` ${esc(up.version)}` : ""} · este equipo sigue en v${APP_VERSION} (hace ${haceMin} min)</p>`;
          })()}
          <p class="home-menu-version">${esc(buildFooterLine())}</p>
        </div>
      `,
    });
    document.querySelectorAll(".home-menu [data-menu]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.dataset.menu;
        close();
        if (action === "rates") handleSyncRates();
        else if (action === "rate-status") openRateStatusDialog();
        else if (action === "instalar") handleInstallClick();
        else if (action === "theme") {
          store.setTheme(store.getState().theme === "dark" ? "light" : "dark");
          render();
        } else if (action === "fullscreen") {
          if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
          else document.exitFullscreen?.().catch(() => {});
        }
      });
    });
  }

  // v5.39.5: estado de la tasa publicada (tasa.json + elToque): valor, edad,
  // fuente y umbral de frescura — sin tener que abrir herramientas de desarrollo.
  function openRateStatusDialog() {
    const close = showModal({
      title: `${icon("coins", 16)} Estado de las tasas`,
      body: `<div id="rate-status-body" style="display:grid;gap:0.625rem"><p class="text-muted" style="margin:0;font-size:0.875rem">Leyendo tasa.json…</p></div>`,
      footer: `
        <button class="btn btn-outline" id="rs-reread" type="button">Releer tasa.json</button>
        <button class="btn btn-primary" id="rs-done" type="button">Cerrar</button>
      `,
    });
    const container = document.getElementById("modal-container");

    const hace = (ms) => {
      if (!Number.isFinite(ms) || ms < 0) return "—";
      const min = Math.round(ms / 60000);
      if (min < 60) return `${min} min`;
      const h = Math.round(min / 60);
      if (h < 48) return `${h} h`;
      return `${Math.round(h / 24)} días`;
    };
    // Colores con contraste AA medido (v5.39.3): blanco sobre primary 4.82:1,
    // warning-foreground sobre warning y blanco sobre danger 4.78:1.
    const chip = (edadMs) => {
      const base = "font-weight:700;font-size:0.75rem;padding:0.1875rem 0.625rem;border-radius:999px;white-space:nowrap";
      if (Number.isFinite(edadMs) && edadMs <= 48 * 3600000) return `<span style="background:var(--primary);color:#fff;${base}">Al día</span>`;
      if (Number.isFinite(edadMs) && edadMs <= 7 * 86400000) return `<span style="background:var(--warning);color:var(--warning-foreground);${base}">Desactualizada</span>`;
      return `<span style="background:var(--danger);color:#fff;${base}">Vencida</span>`;
    };

    const load = async () => {
      const body = container?.querySelector("#rate-status-body");
      if (!body) return;
      let t = null;
      try { t = await fetchPublishedTasa(); } catch {}
      if (!t || !(t.usd > 0)) {
        body.innerHTML = `
          <p style="margin:0;font-weight:700">Sin tasa publicada todavía</p>
          <p class="text-muted" style="margin:0;font-size:0.875rem">El script de publicación (secreto <code>ELTOQUE_API_KEY</code>) escribe <code>tasa.json</code> junto a la app y la app lo lee con respaldo local. En modo demo no hay datos que mostrar.</p>`;
        return;
      }
      const edad = Date.now() - (t.updatedAt || 0);
      // v5.45.0: además del estado de publicación (48 h / 7 d), el chip de
      // frescura del ciclo automático: la tasa se publica cada 15 min —
      // más de 30 min sin novedad = el workflow probablemente falló.
      // v5.51.0: rateAgeChipHtml (misma lógica, HTML listo)
      const chipFrescura = rateAgeChipHtml(edad, { compact: false });
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem">
          <span style="font-weight:700">Tasa publicada</span> ${chip(edad)}
        </div>
        <div style="display:flex;justify-content:space-between;gap:0.5rem"><span>USD → MN</span><strong>${esc(String(t.usd))} MN</strong></div>
        <div style="display:flex;justify-content:space-between;gap:0.5rem"><span>EUR → MN</span><strong>${t.eur > 0 ? `${esc(String(t.eur))} MN` : "—"}</strong></div>
        <div style="display:flex;justify-content:space-between;gap:0.5rem"><span>Publicada</span><span>${hace(edad)} atrás (${esc(new Date(t.updatedAt).toLocaleDateString("es"))})</span></div>
        <div style="display:flex;justify-content:space-between;gap:0.5rem"><span>Ciclo automático (15 min)</span>${chipFrescura}</div>
        <div style="display:flex;justify-content:space-between;gap:0.5rem"><span>Fuente</span><span>${esc(t.source || "elToque")} · tasa.json</span></div>
        <p class="text-muted" style="margin:0;font-size:0.8125rem">Las tasas salen de elToque y se publican en <code>tasa.json</code> al lado de la app; el POS las lee con respaldo local sin conexión. Sin publicar en más de 48 h se marcan «Desactualizada» y en más de 7 días «Vencida»; más de 30 min en el ciclo automático se avisa al admin.</p>
      `;
    };
    load();
    container?.querySelector("#rs-reread")?.addEventListener("click", load);
    container?.querySelector("#rs-done")?.addEventListener("click", () => close());
  }

  // v5.51.0: el diálogo de conexión con Supabase (openConexionDialog) se
  // retiró junto con su opción del menú ☰ — el negocio lo pidió explícitamente.
  // La conexión la aporta js/supabase-config.js que publica el servidor (con
  // respaldo en el panel admin); un equipo sin conexión sigue en modo demo.

  async function handleSyncRates() {
    const store = getStore();
    store.setState({ _syncing: true });
    render();
    try {
      const fresh = await syncElToqueRates(store.getState().settings.elToqueMarkup);
      store.setRates(fresh);
      store.setSettings({ lastRateSync: Date.now() });
      toast(`Tasas sincronizadas (${fresh.length} monedas)`, "success");
    } catch (err) {
      toast("No se pudieron sincronizar las tasas de elToque", "error");
    } finally {
      store.setState({ _syncing: false });
      render();
    }
  }

  // Initial render
  render();

  return () => {
    mounted = false;
    if (unsubRates) {
      try { unsubRates(); } catch {}
    }
  };
}
