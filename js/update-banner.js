// =====================================================
// Update banner — detecta nuevas versiones de la PWA (service worker)
// =====================================================
// Cuando sw.js se actualiza (nueva CACHE_VERSION), el nuevo SW queda
// en estado "installed" esperando a que todas las pestañas se cierren.
// Esta capa muestra un banner "Nueva versión disponible" con botón
// «Actualizar» que activa el SW nuevo al instante (SKIP_WAITING + reload).
//
// Además REGISTRA el service worker si la página no lo hizo (admin.html
// se puede abrir directo sin pasar por index) y revisa periódicamente
// si hay versión nueva mientras la app queda abierta varios días.
// =====================================================

import { icon } from "./ui.js";
import { APP_VERSION } from "./version.js";

let _bannerShown = false;

// =====================================================
// v5.45.0 — Estado de actualización observable
// «Hay versión nueva y este equipo sigue en la anterior».
// update-banner ya detectaba la versión nueva; ahora además lo PUBLICA:
//  · getUpdateState() / subscribeUpdateState(cb) para las pantallas
//    («Estado del equipo», pill global, pie del drawer);
//  · se recuerda en localStorage para sobrevivir recargas;
//  · se limpia solo cuando version.js en el servidor vuelve a coincidir.
// =====================================================
const PENDING_KEY = "mannol-update-pending-v1";
let _updateState = { pending: false, version: null, detectedAt: 0 };
const _updateListeners = new Set();

function readPendingRecord() {
  try {
    const v = JSON.parse(localStorage.getItem(PENDING_KEY) || "null");
    return v && typeof v === "object" && Number.isFinite(v.at) ? v : null;
  } catch {
    return null;
  }
}

function setUpdateState(next) {
  _updateState = next;
  try { window.dispatchEvent(new CustomEvent("mannol:update-state", { detail: _updateState })); } catch {}
  _updateListeners.forEach((cb) => {
    try { cb(_updateState); } catch {}
  });
}

/** Recuerda que hay versión nueva pendiente (conserva la detección más vieja). */
function recordUpdatePending(version) {
  const prev = readPendingRecord();
  const rec = {
    version: version || prev?.version || null,
    at: prev && prev.at > 0 && version === prev.version ? prev.at : Date.now(),
  };
  try { localStorage.setItem(PENDING_KEY, JSON.stringify(rec)); } catch {}
  setUpdateState({ pending: true, version: rec.version, detectedAt: rec.at });
}

/** La app ya está al día (version.js del servidor = la que corre). */
function clearUpdatePending() {
  try { localStorage.removeItem(PENDING_KEY); } catch {}
  if (_updateState.pending) setUpdateState({ pending: false, version: null, detectedAt: 0 });
}

/** Estado actual: { pending, version, detectedAt } — version puede ser null. */
export function getUpdateState() {
  // Al primer pregunta, hidratar desde lo guardado (p. ej. tras recargar)
  if (!_updateState.pending) {
    const rec = readPendingRecord();
    if (rec) _updateState = { pending: true, version: rec.version || null, detectedAt: rec.at };
  }
  return _updateState;
}

/** Suscripción para las pantallas que muestran el aviso. Devuelve el stop. */
export function subscribeUpdateState(cb) {
  _updateListeners.add(cb);
  return () => _updateListeners.delete(cb);
}

// v5.44 — ACTUALIZACIÓN AUTOMÁTICA
// Antes el SW nuevo se quedaba "en espera" hasta que alguien tocaba «Actualizar»;
// en una PWA instalada eso casi nunca pasa (la app no se cierra del todo) y
// recargar la página NO activa el SW en espera → los trabajadores seguían con
// la versión vieja. Ahora la app se actualiza sola, pero solo en un momento
// seguro para no borrar una venta a medias.
const CHECK_EVERY_MS = 10 * 60 * 1000; // revisión periódica mientras está abierta
const MIN_GAP_MS = 30 * 1000;          // no revisar más de 1 vez cada 30 s
let _lastCheck = 0;

/** ¿Se puede recargar ya sin perder trabajo? (carrito vacío y sin ventanas abiertas) */
async function isSafeToReload() {
  try {
    if (document.querySelector("dialog[open], #modal-container > *")) return false;
    const { getStore } = await import("./store.js");
    const st = getStore().getState();
    if (Array.isArray(st.cart) && st.cart.length > 0) return false;
  } catch {}
  return true;
}

/**
 * Activa el SW nuevo en cuanto sea seguro:
 *  · al abrir la app (carrito vacío) → de inmediato;
 *  · con la app en uso → cuando se cierra el cobro/carrito, o al pasar a segundo plano.
 * Si pasan 2 min sin momento seguro, deja el banner manual como respaldo.
 */
function applyUpdateWhenSafe(worker) {
  if (!worker || _applyScheduled) return;
  _applyScheduled = true;
  const go = () => worker.postMessage({ type: "SKIP_WAITING" });
  const started = Date.now();
  const tick = async () => {
    if (document.visibilityState === "hidden" || (await isSafeToReload())) return go();
    if (Date.now() - started > 2 * 60 * 1000) return showUpdateBanner(go);
    setTimeout(tick, 3000);
  };
  tick();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") go();
  });
}
let _applyScheduled = false;

/**
 * Activa el SW nuevo YA (lo usa el aviso visible «Actualizar ahora»).
 * Con carrito/ventanas abiertas avisa y no rompe la venta a medias.
 */
export async function applyUpdateNow() {
  try {
    if (!(await isSafeToReload())) {
      alert("Termina o vacía la venta en curso y vuelve a intentarlo.");
      return;
    }
    const reg = await navigator.serviceWorker.getRegistration("./");
    if (reg?.waiting) {
      reg.waiting.postMessage({ type: "SKIP_WAITING" });
      return; // controllerchange recarga la página
    }
  } catch {}
  await forceUpdate();
}

function showUpdateBanner(onRefresh) {
  if (_bannerShown) return;
  _bannerShown = true;

  let host = document.getElementById("update-banner-container");
  if (!host) {
    host = document.createElement("div");
    host.id = "update-banner-container";
    host.style.cssText =
      "position:fixed;left:50%;transform:translateX(-50%);bottom:calc(1rem + env(safe-area-inset-bottom,0px));" +
      "z-index:1200;width:min(92vw,26rem);";
    document.body.appendChild(host);
  }
  host.innerHTML = `
    <div class="sync-banner sync-banner-offline" role="status" aria-live="polite" style="border-color:var(--primary)">
      <div class="sync-banner-icon">${icon("refresh", 18)}</div>
      <div class="sync-banner-content">
        <div class="sync-banner-title">Nueva versión disponible</div>
        <div class="sync-banner-sub">Toca «Actualizar» para recargar la app con los cambios.</div>
      </div>
      <button id="sw-update-btn" class="btn btn-primary" type="button"
        style="padding:0.4rem 0.8rem;font-size:0.8rem;flex-shrink:0">Actualizar</button>
    </div>
  `;
  host.querySelector("#sw-update-btn").addEventListener("click", () => {
    host.innerHTML = `
      <div class="sync-banner sync-banner-offline">
        <div class="sync-banner-icon">${icon("refresh", 18)}</div>
        <div class="sync-banner-content">
          <div class="sync-banner-title">Actualizando…</div>
        </div>
      </div>
    `;
    onRefresh();
  });
}

/**
 * Botón «Buscar actualización» (soporte): borra las cachés de la app (NO la de datos
 * ni la cola de ventas offline), desregistra el SW y recarga con todo fresco.
 */
export async function forceUpdate() {
  try {
    if (!(await isSafeToReload())) {
      alert("Termina o vacía la venta en curso y vuelve a intentarlo.");
      return;
    }
    if (!navigator.onLine) {
      alert("Sin internet: no se puede buscar la actualización ahora.");
      return;
    }
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("mannol-pos-") && !k.includes("-data-")).map((k) => caches.delete(k)));
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
  } catch {}
  window.location.reload();
}

/**
 * Registra (opcional) el SW y muestra el banner cuando hay una versión nueva.
 * @param {Object} opts - { register: boolean } — true en la página principal de cada app.
 */
export function setupUpdateBanner({ register = false } = {}) {
  if (!("serviceWorker" in navigator) || window.location.protocol === "file:") return;

  // «Buscar actualización» (menú): delegado, así funciona en cualquier vista
  document.addEventListener("click", (e) => {
    if (e.target.closest?.("[data-force-update]")) forceUpdate();
  }, true);

  const activate = (reg) => {
    // Ya había un SW esperando al cargar (p.ej. el usuario recargó tras una actualización)
    if (reg.waiting && navigator.serviceWorker.controller) {
      recordUpdatePending(null); // el número exacto lo pone checkRemoteVersion
      applyUpdateWhenSafe(reg.waiting);
    }
    reg.addEventListener("updatefound", () => {
      const nw = reg.installing;
      if (!nw) return;
      nw.addEventListener("statechange", () => {
        // Solo avisar si ya había un SW controlando (es una actualización, no la 1ª instalación)
        if (nw.state === "installed" && navigator.serviceWorker.controller) {
          recordUpdatePending(null);
          applyUpdateWhenSafe(nw);
        }
      });
    });
    // Revisar si salió una versión nueva: al abrir, al volver a primer plano
    // (PWA que estuvo en segundo plano), al recuperar internet y cada 10 min.
    const check = (force = false) => {
      if (!force && Date.now() - _lastCheck < MIN_GAP_MS) return;
      _lastCheck = Date.now();
      try { reg.update().catch(() => {}); } catch {}
      checkRemoteVersion(reg);
    };
    check(true);
    setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });
    window.addEventListener("online", () => check(true));
    window.addEventListener("focus", () => check());
  };

  /**
   * Respaldo: compara la versión de js/version.js en el servidor con la que corre.
   * Cubre navegadores que no detectan cambios en los módulos que importa sw.js.
   * Si difiere y el SW no produce uno nuevo, limpia cachés y recarga.
   */
  async function checkRemoteVersion(reg) {
    try {
      if (!navigator.onLine) return;
      const res = await fetch(`./js/version.js?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;
      const m = (await res.text()).match(/APP_VERSION\s*=\s*"([^"]+)"/);
      if (!m || m[1] === APP_VERSION) {
        clearUpdatePending(); // este equipo ya quedó al día
        return;
      }
      recordUpdatePending(m[1]); // aviso visible a todos los equipos detrás
      await reg.update().catch(() => {});
      await new Promise((r) => setTimeout(r, 8000)); // dar tiempo a que el SW nuevo se instale
      if (reg.waiting || reg.installing) return; // el camino normal ya se encarga
      if (!(await isSafeToReload())) return;
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("mannol-pos-") && !k.includes("-data-")).map((k) => caches.delete(k)));
      await reg.unregister();
      window.location.reload();
    } catch {}
  }

  if (register) {
    const doRegister = () => {
      // v5.39.5: el SW es módulo ES (importa la versión de js/version.js)
      navigator.serviceWorker.register("./sw.js", { scope: "./", type: "module", updateViaCache: "none" })
        .then(activate)
        .catch((err) => console.warn("[SW] registration failed:", err));
    };
    // v5.13.0: index.html carga app.js con import() dinámico, que casi
    // siempre termina DESPUÉS del evento "load" de la página. Antes el
    // registro esperaba ese evento ya pasado → el service worker NUNCA se
    // registraba y la app no podía abrir sin conexión.
    if (document.readyState === "complete") doRegister();
    else window.addEventListener("load", doRegister, { once: true });
  } else {
    navigator.serviceWorker.getRegistration("./").then((reg) => {
      if (reg) activate(reg);
    });
  }

  // Recargar cuando el nuevo SW tome el control (evita estados mezclados)
  let refreshing = false;
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) {
      hadController = true; // 1ª instalación — no recargar
      return;
    }
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });
}
