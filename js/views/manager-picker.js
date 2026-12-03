// =====================================================
// Selector de gestor con botones (v5.52.0)
// =====================================================
// Antes el gestor se elegía en un <select> escondido en «Gestor, fecha y nota».
// Ahora son botones grandes que usan el color principal de la app (el que se
// elige en Apariencia → var(--primary)). Se usan en:
//   · la pantalla de venta (botón con forma de persona arriba + sección plegable)
//   · el diálogo «Editar venta» del Historial
// =====================================================

import { esc, icon, showModal } from "../ui.js";

/** Gestores activos, ordenados por nombre. */
export function activeManagers(managers) {
  return (Array.isArray(managers) ? managers : [])
    .filter((m) => m && m.active !== false)
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
}

/** Nombre corto para el botón de arriba (primera palabra, máx. 12 letras). */
export function managerShortName(m) {
  const first = String(m?.name || "").trim().split(/\s+/)[0] || "";
  return first.length > 12 ? `${first.slice(0, 11)}…` : first;
}

/**
 * Botones de gestores. El elegido se pinta con el color principal.
 * Cada botón lleva data-manager-pick="<id>" ("" = sin gestor).
 */
export function managerChipsHtml(managers, selectedId) {
  const list = activeManagers(managers);
  const sel = selectedId || "";
  const chip = (id, label, sub, active, withIcon) => `
    <button type="button" class="gestor-chip${active ? " is-active" : ""}" data-manager-pick="${esc(id)}" aria-pressed="${active ? "true" : "false"}">
      ${withIcon ? icon("user", 16) : ""}
      <span class="gestor-chip-name">${esc(label)}</span>
      ${sub ? `<span class="gestor-chip-sub">${esc(sub)}</span>` : ""}
      ${active ? `<span class="gestor-chip-check">${icon("check", 14)}</span>` : ""}
    </button>`;
  if (!list.length) {
    return `<p class="text-sm text-muted">No hay gestores registrados. El admin los crea en Admin → Gestores.</p>`;
  }
  return `<div class="gestor-chips" role="group" aria-label="Gestor que refirió">
    ${chip("", "Sin gestor", "", sel === "", false)}
    ${list.map((m) => chip(m.id, m.name || "—", m.code ? `(${m.code})` : "", sel === m.id, true)).join("")}
  </div>`;
}

/** Conecta los botones de `root`: llama onPick(id) con "" para «Sin gestor». */
export function bindManagerChips(root, onPick) {
  if (!root) return;
  root.querySelectorAll("[data-manager-pick]").forEach((btn) => {
    btn.addEventListener("click", () => onPick(btn.getAttribute("data-manager-pick") || ""));
  });
}

/** Ventana para elegir gestor (se cierra sola al tocar uno). */
export function openManagerPicker({ managers, selectedId, onPick }) {
  const close = showModal({
    title: "Gestor que refirió",
    body: `<div data-gestor-picker>${managerChipsHtml(managers, selectedId)}</div>`,
    footer: `<button class="btn btn-outline" type="button" data-gestor-close>Cerrar</button>`,
  });
  const dlg = document.querySelector("[data-gestor-picker]");
  bindManagerChips(dlg, (id) => { close(); onPick(id); });
  document.querySelector("[data-gestor-close]")?.addEventListener("click", close);
  return close;
}
