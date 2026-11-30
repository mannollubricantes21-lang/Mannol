// =====================================================
// Admin → Errores (v5.47.0) — Fase 2 del plan: soporte remoto
// Los errores de JavaScript de TODOS los equipos suben a error_log
// (js/error-report.js) y aquí el admin los ve con su frecuencia,
// su versión y el archivo donde pasaron. Sin consola ni viajes.
// =====================================================
import { listErrorLog, clearOldErrorLog } from "../db.js";
import { getPendingErrorCount } from "../error-report.js";
import { listWebVitals, getP75ByBuild } from "../telemetry.js"; // v5.48.0: p75 por versión
import { toast, icon, esc, confirmDialog } from "../ui.js";
import { formatWhen } from "../currency.js";

const KIND_LABEL = { runtime: "Runtime", promise: "Promesa", manual: "Manual" };
const fmtP75 = (m, v) => (v == null ? "sin datos" : m === "LCP" ? `${(v / 1000).toFixed(2)} s` : m === "INP" ? `${Math.round(v)} ms` : v.toFixed(3));

function groupErrors(list) {
  const map = new Map();
  for (const e of list) {
    const key = `${e.kind}|${e.message}|${e.app_version || ""}`;
    const g = map.get(key);
    if (g) {
      g.count += Number(e.count) || 1;
      g.teams.add(e.user_agent || "");
      if (new Date(e.last_seen) > new Date(g.lastSeen)) g.lastSeen = e.last_seen;
      if (new Date(e.first_seen) < new Date(g.firstSeen)) g.firstSeen = e.first_seen;
    } else {
      map.set(key, {
        kind: e.kind,
        message: e.message,
        source: e.source || "",
        line: e.line || 0,
        appVersion: e.app_version || "?",
        appHash: e.app_hash || "",
        count: Number(e.count) || 1,
        firstSeen: e.first_seen,
        lastSeen: e.last_seen,
        teams: new Set(e.user_agent ? [e.user_agent] : []),
      });
    }
  }
  return [...map.values()].sort((a, b) => new Date(b.lastSeen) - new Date(a.lastSeen));
}

export function mountErrorPanel(content) {
  content.innerHTML = `
    <div class="card">
      <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap">
        <h3 class="card-title">${icon("alertTriangle", 16)} Errores reportados por los equipos</h3>
        <div class="flex items-center gap-2">
          <select class="select" id="err-version" style="max-width:12rem"><option value="">Todas las versiones</option></select>
          <button type="button" class="btn btn-outline btn-sm" id="err-refresh">${icon("refresh", 13)} Actualizar</button>
        </div>
      </div>
      <div class="card-content" style="display:flex;flex-direction:column;gap:0.75rem">
        <p class="text-sm" style="margin:0;max-width:70ch">Cada equipo sube aquí sus errores de JavaScript <strong>solo</strong> cuando se conecta (tabla <code>error_log</code>; los datos de ventas no viajan por aquí). Si un equipo se queda «raro», este panel dice qué falla, desde cuándo y en qué versión — antes había que pedir captura de consola por teléfono.</p>
        <p class="text-xs text-muted" style="margin:0" id="err-pending"></p>
        <div id="err-body" style="min-height:4rem"><div class="spinner spinner-sm"></div></div>
        <div class="flex justify-between items-center" style="gap:0.5rem;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm text-danger" id="err-clean">${icon("trash", 13)} Borrar los de más de 30 días</button>
          <span class="text-xs text-muted" id="err-total"></span>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header" style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap">
        <h3 class="card-title">${icon("activity", 16)} Rendimiento de campo — Web Vitals p75 por versión</h3>
        <button type="button" class="btn btn-outline btn-sm" id="vit-refresh">${icon("refresh", 13)} Actualizar</button>
      </div>
      <div class="card-content" style="display:flex;flex-direction:column;gap:0.75rem">
        <p class="text-sm" style="margin:0;max-width:70ch">El p75 real de LCP/INP/CLS que sube cada equipo con sesión iniciada (tabla <code>web_vitals</code>). Es la comparación «antes/después» de la carga diferida de vistas: lo acumulado hasta v5.47 es el «antes»; lo que sumen las versiones nuevas, el «después».</p>
        <div id="vit-body" style="min-height:3rem"><div class="spinner spinner-sm"></div></div>
      </div>
    </div>`;

  const $ = (s) => content.querySelector(s);
  let all = null; // null = no se pudo leer

  const render = () => {
    const pending = getPendingErrorCount();
    $("#err-pending").textContent = pending > 0
      ? `Este equipo tiene ${pending} error(es) aún sin subir (saldrán solo al tener conexión).`
      : "Este equipo no tiene errores pendientes de subir.";

    const body = $("#err-body");
    if (all === null) {
      body.innerHTML = `<p class="text-sm" style="color:var(--danger,#B3261E);margin:0">No se pudo leer el registro: falta ejecutar el SQL v5.47 (tabla <code>error_log</code>) o no hay sesión de administrador.</p>`;
      $("#err-total").textContent = "";
      return;
    }
    if (all.length === 0) {
      body.innerHTML = `<p class="text-sm text-muted" style="margin:0">Sin errores reportados. Cuando un equipo falle, aparecerá aquí solo.</p>`;
      $("#err-total").textContent = "";
      return;
    }

    const versionFilter = $("#err-version").value;
    const filtered = versionFilter ? all.filter((e) => (e.app_version || "?") === versionFilter) : all;
    const groups = groupErrors(filtered);

    // selector de versiones (una sola vez)
    const sel = $("#err-version");
    const versions = [...new Set(all.map((e) => e.app_version || "?"))].sort();
    if (sel.options.length - 1 !== versions.length) {
      sel.innerHTML = `<option value="">Todas las versiones</option>` + versions.map((v) => `<option value="${esc(v)}">v${esc(v)}</option>`).join("");
      sel.value = versionFilter;
      if (![...sel.options].some((o) => o.value === versionFilter)) sel.value = "";
    }

    body.innerHTML = `
      <div style="overflow-x:auto">
        <table style="width:100%;border-collapse:collapse;font-size:0.8125rem">
          <thead>
            <tr style="text-align:left;border-bottom:2px solid var(--border)">
              <th style="padding:0.375rem 0.5rem">Error</th>
              <th style="padding:0.375rem 0.5rem">Tipo</th>
              <th style="padding:0.375rem 0.5rem">Veces</th>
              <th style="padding:0.375rem 0.5rem">Equipos</th>
              <th style="padding:0.375rem 0.5rem">Última vez</th>
              <th style="padding:0.375rem 0.5rem">Versión</th>
              <th style="padding:0.375rem 0.5rem">Origen</th>
            </tr>
          </thead>
          <tbody>
            ${groups.map((g) => `
              <tr style="border-bottom:1px solid var(--border);vertical-align:top">
                <td style="padding:0.375rem 0.5rem;max-width:26rem;word-break:break-word">${esc(g.message)}</td>
                <td style="padding:0.375rem 0.5rem"><span class="badge ${g.kind === "promise" ? "badge-warning" : "badge-danger"}">${esc(KIND_LABEL[g.kind] || g.kind)}</span></td>
                <td style="padding:0.375rem 0.5rem;text-align:right">${g.count}</td>
                <td style="padding:0.375rem 0.5rem;text-align:right">${g.teams.size}</td>
                <td style="padding:0.375rem 0.5rem;white-space:nowrap">${esc(formatWhen(new Date(g.lastSeen).getTime()))}</td>
                <td style="padding:0.375rem 0.5rem;white-space:nowrap">v${esc(g.appVersion)}${g.appHash ? ` <span class="text-muted text-xs">(${esc(g.appHash)})</span>` : ""}</td>
                <td style="padding:0.375rem 0.5rem;max-width:12rem;word-break:break-all" class="text-xs text-muted">${esc(g.source ? `${g.source.split("/").pop()}${g.line ? `:${g.line}` : ""}` : "—")}</td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;
    $("#err-total").textContent = `${groups.length} grupo(s) de errores · ${filtered.length} fila(s) · mostrando los últimos 200`;
  };

  const load = async () => {
    $("#err-body").innerHTML = `<div class="spinner spinner-sm"></div>`;
    all = await listErrorLog({ limit: 200 });
    render();
  };

  $("#err-refresh").addEventListener("click", () => load());
  $("#err-version").addEventListener("change", () => render());
  $("#err-clean").addEventListener("click", () => {
    confirmDialog("¿Borrar del registro los errores con más de 30 días? Los recientes se quedan.", async () => {
      const n = await clearOldErrorLog(30);
      if (n < 0) toast("No se pudo limpiar (¿sin sesión de admin?)", "error");
      else {
        toast(n === 0 ? "No había errores tan viejos" : `${n} fila(s) borradas`, "success");
        await load();
      }
    });
  });

  // v5.48.0: p75 por versión — la comparación «antes/después» del lazy-load
  const renderVitals = (webRows) => {
    const byBuild = getP75ByBuild(webRows);
    const body = $("#vit-body");
    const builds = Object.entries(byBuild);
    if (builds.length === 0) {
      body.innerHTML = `<p class="text-sm text-muted" style="margin:0">Aún no hay muestras de Web Vitals. Se acumulan solas cuando el personal usa la app con sesión iniciada.</p>`;
      return;
    }
    body.innerHTML = `
      <div style="overflow-x:auto">
        <table style="width:100%;border-collapse:collapse;font-size:0.8125rem">
          <thead>
            <tr style="text-align:left;border-bottom:2px solid var(--border)">
              <th style="padding:0.375rem 0.5rem">Versión (build)</th>
              <th style="padding:0.375rem 0.5rem">LCP p75 <span class="text-muted text-xs">(≤ 2,5 s)</span></th>
              <th style="padding:0.375rem 0.5rem">INP p75 <span class="text-muted text-xs">(≤ 200 ms)</span></th>
              <th style="padding:0.375rem 0.5rem">CLS p75 <span class="text-muted text-xs">(≤ 0,1)</span></th>
              <th style="padding:0.375rem 0.5rem;text-align:right">Muestras</th>
            </tr>
          </thead>
          <tbody>
            ${builds.map(([build, v]) => `
              <tr style="border-bottom:1px solid var(--border)">
                <td style="padding:0.375rem 0.5rem;white-space:nowrap"><strong>v${esc(build)}</strong></td>
                <td style="padding:0.375rem 0.5rem">${fmtP75("LCP", v.LCP.p75)}</td>
                <td style="padding:0.375rem 0.5rem">${fmtP75("INP", v.INP.p75)}</td>
                <td style="padding:0.375rem 0.5rem">${fmtP75("CLS", v.CLS.p75)}</td>
                <td style="padding:0.375rem 0.5rem;text-align:right">${v.__n}</td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>`;
  };
  const loadVitals = async () => {
    $("#vit-body").innerHTML = `<div class="spinner spinner-sm"></div>`;
    renderVitals(await listWebVitals(600));
  };
  $("#vit-refresh").addEventListener("click", () => loadVitals());

  load();
  loadVitals();
}
