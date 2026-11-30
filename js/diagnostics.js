// =====================================================
// Diagnóstico de equipo — soporte en un toque (v5.45.0)
// =====================================================
// Idea propia que acompaña a las mejoras de soporte de 5.45: cuando algo
// falla en un almacén, el dueño pide «¿con qué versión estás? ¿la tasa
// cuándo? ¿tienes ventas sin subir?» por WhatsApp. Antes había que
// reconstruirlo a mano pieza por pieza. Este módulo junta TODO en una
// pantalla y un texto copiable:
//   · build: versión, hash del commit, «actualizada hace X min»;
//   · actualización: ¿hay versión nueva pendiente en este equipo?;
//   · tasa: edad, fuente, último intento de lectura de tasa.json;
//   · sincronización: ventas en cola, última subida correcta, último error;
//   · entorno: online, service worker, almacenamiento, modo demo.
// Puro lo que se puede (formatReport para tests); la recolección toca
// APIs del navegador. No lo importa sw.js.

import { APP_VERSION, APP_BUILD, APP_HASH } from "./version.js";
import { getBuildInfo } from "./build-info.js";
import { rateAgeMs, isLiveSource, rateAgeChip } from "./rate-age.js";
import { getMirrorTimestamp, getMirrorStatus, isDemo } from "./db.js";
import { getStore } from "./store.js";
import { getPendingSales, getLastSyncOkAt, getLastSyncError } from "./offline-sync.js";
import { getUpdateState } from "./update-banner.js";
import { icon, showModal, toast, copyText, esc } from "./ui.js";
import { formatDataAge } from "./data-freshness.js";
import { formatWhen } from "./currency.js";

/** Edad legible o «—». */
function ageTxt(ms) {
  if (!Number.isFinite(ms)) return "—";
  return formatDataAge(ms) || "menos de 1 min";
}

/**
 * Reúne el estado del equipo. Toda la información es LOCAL (no toca
 * Supabase salvo que isDemo mire la config ya cargada) para que el
 * diagnóstico funcione también sin conexión.
 */
export async function collectDiagnostics(now = Date.now()) {
  const build = getBuildInfo(now);
  const update = getUpdateState();
  const demo = await isDemo().catch(() => false);

  let swState = "sin service worker";
  try {
    const reg = await navigator.serviceWorker?.getRegistration("./");
    if (reg) {
      swState = reg.active ? "activo" : reg.installing ? "instalando" : reg.waiting ? "esperando" : "registrado";
      if (reg.waiting) swState += " · hay versión nueva en espera";
    }
  } catch {}

  let cachesTxt = "—";
  try {
    const keys = await caches.keys();
    cachesTxt = `${keys.length} caché(s)`;
  } catch {}

  const st = (() => { try { return getStore().getState(); } catch { return null; } })() || null;
  const rates = st?.rates || {};
  const rateAge = rateAgeMs(rates, now);
  const tasaTs = getMirrorTimestamp("tasa_json");
  const mirror = getMirrorStatus();
  const pending = (() => {
    try { return getPendingSales().length; } catch { return 0; }
  })();
  const lastOk = (() => { try { return getLastSyncOkAt(); } catch { return null; } })();
  const lastErr = (() => { try { return getLastSyncError(); } catch { return null; } })();

  return {
    at: now,
    version: APP_VERSION,
    hash: APP_HASH,
    buildDate: APP_BUILD,
    buildAgeMs: build ? build.ageMs : null,
    updatePending: !!update.pending,
    updateVersion: update.version || null,
    updateDetectedAt: update.detectedAt || 0,
    demo,
    online: typeof navigator !== "undefined" ? navigator.onLine !== false : true,
    swState,
    cachesTxt,
    rateAgeMs: rateAge,
    rateSource: rates?.MN?.source || "",
    rateLive: isLiveSource(rates),
    rateUsd: Number(rates?.MN?.rateUSD) > 0 ? Math.round(1 / Number(rates.MN.rateUSD)) : null,
    tasaReadAt: tasaTs,
    lastRateSync: st?.settings?.lastRateSync || null,
    pendingSales: pending,
    lastSyncOkAt: lastOk,
    lastError: lastErr ? { code: lastErr.code || "", message: lastErr.message || "", at: lastErr.at, network: !!lastErr.network } : null,
    mirrorQuotaFailedAt: mirror?.quotaFailedAt || 0,
    standalone: typeof matchMedia === "function" && matchMedia("(display-mode: standalone)").matches,
    screen: typeof screen !== "undefined" ? `${screen.width}x${screen.height}` : "—",
  };
}

/** Texto plano copiable (para pegar en el chat de soporte). */
export function formatReport(d) {
  const lines = [
    "MANNOL POS · Diagnóstico de equipo",
    `Versión: ${d.version} (hash ${d.hash} · build ${d.buildDate})`,
    `Actualizada: hace ${ageTxt(d.buildAgeMs)}`,
  ];
  if (d.updatePending) {
    lines.push(`Actualización pendiente: ${d.updateVersion || "sí"} · detectada hace ${ageTxt(nowSafe(d.updateDetectedAt, d.at))}`);
  }
  lines.push(
    `Tasa: ${d.rateUsd ? `${d.rateUsd} MN/USD` : "sin tasa"} · hace ${ageTxt(d.rateAgeMs)} · fuente ${d.rateSource || "—"}${d.rateLive ? " (en vivo)" : " (manual)"}`,
    `Lectura de tasa.json: ${d.tasaReadAt ? `hace ${ageTxt(d.at - d.tasaReadAt)}` : "nunca"}`,
    `Conexión: ${d.online ? "en línea" : "sin conexión"} · modo ${d.demo ? "DEMO" : "producción"}`,
    `Service worker: ${d.swState} · ${d.cachesTxt}`,
    `Ventas sin subir: ${d.pendingSales} · última subida correcta: ${d.lastSyncOkAt ? formatWhen(d.lastSyncOkAt) : "nunca"}`,
  );
  if (d.lastError) {
    lines.push(`Último error de subida: [${d.lastError.code || (d.lastError.network ? "RED" : "ERROR")}] ${d.lastError.message}`);
  }
  if (d.mirrorQuotaFailedAt) {
    lines.push(`Atención: memoria del navegador llena desde ${formatWhen(d.mirrorQuotaFailedAt)}`);
  }
  lines.push(`Pantalla: ${d.screen}${d.standalone ? " · app instalada" : ""}`);
  return lines.join("\n");
}

function nowSafe(ts, fallback) {
  return Number.isFinite(ts) && ts > 0 ? Math.max(0, fallback - ts) : NaN;
}

/** Diálogo «Diagnóstico de equipo» (menú de inicio y drawer del panel). */
export function openDiagnosticsDialog() {
  const close = showModal({
    title: `${icon("activity", 16)} Diagnóstico de equipo`,
    body: `<div id="diag-body" style="display:grid;gap:0.5rem"><p class="text-muted" style="margin:0;font-size:0.875rem">Reuniendo el estado del equipo…</p></div>`,
    footer: `
      <button class="btn btn-outline" id="diag-refresh" type="button">${icon("refresh", 14)} Refrescar</button>
      <button class="btn btn-primary" id="diag-copy" type="button">${icon("copy", 14)} Copiar reporte</button>
    `,
  });
  const container = document.getElementById("modal-container");
  let current = null;

  const row = (label, value) => `
    <div style="display:flex;justify-content:space-between;gap:0.75rem;border:1px solid var(--border);border-radius:var(--radius);padding:0.5rem 0.75rem;font-size:0.8125rem">
      <span class="text-muted">${label}</span><strong style="text-align:right">${value}</strong>
    </div>`;

  const load = async () => {
    const body = container?.querySelector("#diag-body");
    if (!body) return;
    current = await collectDiagnostics();
    const chip = rateAgeChip(current.rateAgeMs);
    body.innerHTML = `
      ${row("Versión", `${esc(current.version)} <span class="text-muted">(${esc(current.hash)})</span>`)}
      ${row("App actualizada", `hace ${ageTxt(current.buildAgeMs)}`)}
      ${current.updatePending
        ? row("Actualización", `<span style="color:var(--warning-foreground)">pendiente ${esc(current.updateVersion || "")}</span>`)
        : row("Actualización", "al día")}
      ${row("Tasa del día", current.rateUsd ? `${current.rateUsd} MN/USD` : "sin tasa")}
      ${row("Edad de la tasa", `<span style="${chip.css}">${chip.label}</span>`)}
      ${row("Fuente de la tasa", `${esc(current.rateSource || "—")}${current.rateLive ? " (en vivo)" : " (fijada a mano)"}`)}
      ${row("Conexión", current.online ? (current.demo ? "en línea · MODO DEMO" : "en línea") : "sin conexión")}
      ${row("Service worker", esc(current.swState))}
      ${row("Ventas sin subir", `${current.pendingSales}${current.lastSyncOkAt ? ` · última subida ${esc(formatWhen(current.lastSyncOkAt))}` : ""}`)}
      ${current.lastError ? row("Último error", `${esc(current.lastError.code || "ERROR")} · ${esc(String(current.lastError.message).slice(0, 60))}`) : ""}
      ${row("App instalada", current.standalone ? "sí" : "no")}
      <p class="text-muted" style="margin:0.25rem 0 0;font-size:0.75rem">«Copiar reporte» deja en el portapapeles todo esto en texto: pégalo en el chat de soporte para saber qué build y qué estado tiene este equipo.</p>
    `;
  };
  container?.querySelector("#diag-refresh")?.addEventListener("click", load);
  container?.querySelector("#diag-copy")?.addEventListener("click", async () => {
    const d = current || (await collectDiagnostics());
    const ok = await copyText(formatReport(d));
    toast(ok === false ? "No se pudo copiar" : "Reporte copiado: pégalo en el chat de soporte", ok === false ? "warning" : "success");
  });
  load();
  return close;
}
