// =====================================================
// Update notice — aviso visible de versión nueva (v5.45.0)
// =====================================================
// Complemento del banner de update-banner (que solo aparece cuando la
// auto-actualización NO puede recargar). Este aviso se ve en TODOS los
// equipos mientras corren una versión vieja — aunque sigan trabajando
// sin problemas — para que nadie se quede atrás sin saberlo:
//   «Nueva versión 5.45.0 · este equipo sigue en 5.44.0 · hace 12 min»
// con botón «Actualizar ahora» (seguro: respeta la venta a medias).
//
// El estado lo publica update-banner.js (getUpdateState/subscribeUpdateState),
// que ya lo recuerda en localStorage — el mismo «estado del equipo» que usa
// la pantalla Estado del equipo.
//
// Se monta una vez por página (app.js / admin-app.js): pill fija abajo a la
// izquierda, sin robar foco (role="status", aria-live="polite").

import { icon, escapeHtml } from "../ui.js";
import { APP_VERSION } from "../version.js";
import { getUpdateState, subscribeUpdateState, applyUpdateNow } from "../update-banner.js";

const esc = (v) => escapeHtml(String(v ?? ""));

function hace(ms) {
  if (!Number.isFinite(ms) || ms < 0) return "";
  const min = Math.floor(ms / 60000);
  if (min < 1) return "menos de 1 min";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ${String(min % 60).padStart(2, "0")} min`;
  return `${Math.floor(h / 24)} d`;
}

/** Línea de texto del aviso (exportada para tests). */
export function updateNoticeText(state, now = Date.now()) {
  const nueva = state?.version ? `Nueva versión ${state.version}` : "Nueva versión disponible";
  const desde = state?.detectedAt ? ` · detectada hace ${hace(now - state.detectedAt)}` : "";
  return `${nueva} · este equipo sigue en ${APP_VERSION}${desde}`;
}

/** Monta la pill fija. Devuelve el stop() para desmontar (lo usan los tests). */
export function mountUpdateNotice() {
  if (typeof document === "undefined") return () => {};
  let host = document.getElementById("update-notice");
  if (!host) {
    host = document.createElement("div");
    host.id = "update-notice";
    host.setAttribute("role", "status");
    host.setAttribute("aria-live", "polite");
    host.style.cssText =
      "position:fixed;left:0.75rem;bottom:calc(0.75rem + env(safe-area-inset-bottom,0px));z-index:1150;" +
      "max-width:min(92vw,24rem);display:none";
    document.body.appendChild(host);
  }

  const render = (state) => {
    if (!state?.pending) {
      host.style.display = "none";
      host.innerHTML = "";
      return;
    }
    host.style.display = "block";
    host.innerHTML = `
      <div class="sync-banner sync-banner-offline" style="border-color:var(--warning)">
        <div class="sync-banner-icon">${icon("refresh", 18)}</div>
        <div class="sync-banner-content">
          <div class="sync-banner-title">${esc(updateNoticeText(state))}</div>
          <div class="sync-banner-sub">La app se actualiza sola en cuanto cierre la venta en curso.</div>
        </div>
        <button class="btn btn-outline btn-sm" type="button" data-update-now
          style="padding:0.4rem 0.7rem;font-size:0.75rem;flex-shrink:0">Actualizar</button>
      </div>
    `;
    host.querySelector("[data-update-now]")?.addEventListener("click", () => applyUpdateNow());
  };

  render(getUpdateState());
  const unsub = subscribeUpdateState(render);
  // Re-render del tiempo al volver a primer plano (la edad envejece)
  const onVisible = () => render(getUpdateState());
  document.addEventListener("visibilitychange", onVisible);
  const iv = setInterval(() => {
    if (getUpdateState().pending) render(getUpdateState());
  }, 60000);
  return () => {
    unsub();
    document.removeEventListener("visibilitychange", onVisible);
    clearInterval(iv);
  };
}
