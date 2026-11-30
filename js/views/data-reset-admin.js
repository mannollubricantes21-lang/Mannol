// =====================================================
// Admin → Seguridad → Reiniciar datos (v5.49.0)
// Borra ventas, comisiones y demás datos de operación para empezar de
// cero. Cadena de seguridad: (1) genera y DESCARGA una copia completa
// en Excel antes de borrar, (2) exige marcar cada grupo que se borra,
// (3) exige escribir BORRAR, (4) borra en orden seguro por FK y vacía
// la cola offline local. La configuración (usuarios, almacenes,
// productos, stock, tasas, ajustes) NO se toca.
// =====================================================
import { listWarehouses, listProducts, listAllStockAcrossWarehouses, listManagers, listSalesInRange, listDailyClosures, listBackupExtras } from "../db.js";
import { getSupabase } from "../supabase.js";
import { buildBackupSheets } from "../backup.js";
import { downloadXlsx } from "../xlsx-lite.js";
import { clearQueue, readQueue } from "../offline-queue.js";
import { WIPE_GROUPS, buildWipePlan, validateWipeConfirmation, formatWipeSummary, fetchTableCounts, wipeTables, describePendingQueue, WIPE_FIX_SQL } from "../data-reset.js";
import { toast, icon } from "../ui.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function mountDataResetPanel(content) {
  content.innerHTML = `
    <div class="card bk">
      <div class="card-header"><h3 class="card-title">${icon("trash", 16)} Reiniciar datos de operación</h3></div>
      <div class="card-content" style="display:flex;flex-direction:column;gap:0.875rem">
        <p class="text-sm" style="margin:0;max-width:62ch">Borra los datos de <strong>operación</strong> para empezar de cero: ventas, cierres de caja, comisiones, traspasos y lo demás que marques abajo. <strong>Se conservan</strong> los usuarios, gestores, almacenes, productos, categorías, marcas, el stock actual, las tasas y los ajustes. Antes de borrar nada, la app descarga sola una copia completa en Excel a esta computadora — guárdala en otro sitio (correo, Drive, memoria) porque el borrado <strong>no se puede deshacer</strong>.</p>

        <div id="dr-groups" style="display:flex;flex-direction:column;gap:0.5rem">
          ${WIPE_GROUPS.map((g) => `
            <label class="text-sm" style="display:flex;gap:0.6rem;align-items:flex-start;padding:0.55rem 0.7rem;border:1px solid ${g.danger ? "var(--warning, #a68950)" : "var(--border, #e2e0d8)"};border-radius:8px;cursor:pointer">
              <input type="checkbox" id="dr-g-${g.id}" ${g.defaultOn ? "checked" : ""} style="margin-top:0.15rem" />
              <span style="flex:1"><strong>${esc(g.label)}</strong> <span class="text-muted text-xs" id="dr-count-${g.id}"></span><br /><span class="text-xs text-muted">${esc(g.hint)}</span></span>
            </label>`).join("")}
        </div>

        <div style="display:flex;gap:0.75rem;flex-wrap:wrap;align-items:flex-end">
          <div style="flex:1;min-width:220px">
            <label class="label label-xs" for="dr-confirm">Para habilitar el botón, escribe BORRAR</label>
            <input class="input" type="text" id="dr-confirm" placeholder="BORRAR" autocomplete="off" />
          </div>
          <label class="text-xs" style="display:flex;gap:0.5rem;align-items:center;padding-bottom:0.45rem">
            <input type="checkbox" id="dr-ack" />
            <span>Entiendo que es irreversible y que la copia quedará solo en esta computadora</span>
          </label>
        </div>

        <div><button type="button" class="btn btn-primary" id="dr-go" disabled>${icon("trash", 16)} Descargar copia y borrar</button></div>
        <p class="text-xs text-muted" id="dr-pending" aria-live="polite" style="margin:0"></p>
        <p class="text-xs" id="dr-status" aria-live="polite" style="margin:0;min-height:1.2em"></p>

        <details>
          <summary class="text-xs text-muted" style="cursor:pointer">¿La base fue instalada antes de la v5.49.0? (SQL de una sola vez)</summary>
          <p class="text-xs text-muted" style="margin:0.5rem 0">Si al borrar aparece un error de «row-level security», pega esto una vez en el SQL Editor de Supabase (también está en el archivo supabase/reinicio-datos-v549.sql):</p>
          <pre id="dr-sql" class="text-xs" style="white-space:pre-wrap;background:var(--bg-soft,#f4f3ee);padding:0.75rem;border-radius:8px;max-height:200px;overflow:auto">${esc(WIPE_FIX_SQL)}</pre>
          <button type="button" class="btn btn-secondary btn-sm" id="dr-copy">${icon("copy", 14)} Copiar SQL</button>
        </details>
      </div>
    </div>`;

  const $ = (s) => content.querySelector(s);
  const selectedIds = () => WIPE_GROUPS.filter((g) => $(`#dr-g-${g.id}`)?.checked).map((g) => g.id);

  // ---- Conteos por tabla (suave: si una falla, «s/n») ----
  const allTables = WIPE_GROUPS.flatMap((g) => g.tables.map((t) => t.table));
  fetchTableCountsFrom(getSupabase, allTables);

  async function fetchTableCountsFrom(getSb, tables) {
    try {
      const sb = await getSb();
      const counts = await fetchTableCounts(sb, tables);
      for (const g of WIPE_GROUPS) {
        const parts = g.tables.map((t) => `${t.label}: ${counts[t.table] === null || counts[t.table] === undefined ? "s/n" : (counts[t.table] || 0).toLocaleString("es-CU")}`);
        const el = $(`#dr-count-${g.id}`);
        if (el) el.textContent = `(${parts.join(" · ")})`;
      }
    } catch {
      for (const g of WIPE_GROUPS) {
        const el = $(`#dr-count-${g.id}`);
        if (el) el.textContent = "(sin conexión para contar)";
      }
    }
  }

  // ---- Habilitar el botón: ≥1 grupo marcado + BORRAR + casilla ----
  function refreshButton() {
    let plan = null;
    try {
      plan = buildWipePlan(selectedIds());
    } catch {}
    const ok = !!plan && validateWipeConfirmation($("#dr-confirm").value) && $("#dr-ack").checked;
    $("#dr-go").disabled = !ok;
  }
  content.addEventListener("change", (e) => {
    if (e.target.matches("input[type=checkbox]")) refreshButton();
  });
  $("#dr-confirm").addEventListener("input", refreshButton);
  refreshButton();

  // Pendientes de la cola local (aviso honesto)
  try {
    const pendingTxt = describePendingQueue(readQueue());
    if (pendingTxt) $("#dr-pending").textContent = pendingTxt;
  } catch {}

  $("#dr-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(WIPE_FIX_SQL);
      toast("SQL copiado", "success");
    } catch {
      toast("No se pudo copiar: selecciona el texto y copia a mano", "error");
    }
  });

  // ---- El botón grande: copia obligatoria → borrado ----
  $("#dr-go").addEventListener("click", async () => {
    const status = $("#dr-status");
    const btn = $("#dr-go");
    let plan;
    try {
      plan = buildWipePlan(selectedIds());
    } catch (err) {
      toast(err?.message || "Marca al menos un grupo", "error");
      return;
    }
    if (!validateWipeConfirmation($("#dr-confirm").value)) return;
    btn.disabled = true;
    try {
      // PASO 1 — copia completa (todo el esquema, desde el principio)
      status.textContent = "Paso 1 de 2: generando la copia de seguridad…";
      const today = new Date();
      const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const from = new Date("2024-01-01T00:00:00").getTime();
      const to = new Date(`${ymd(today)}T00:00:00`).getTime() + 86400000;
      const [warehouses, products, stock, managers, sales, closures, extras] = await Promise.all([
        listWarehouses(), listProducts(), listAllStockAcrossWarehouses(), listManagers(),
        listSalesInRange({ from, to }), listDailyClosures({ limit: 5000 }), listBackupExtras(),
      ]);
      if (sales === null) throw new Error("Sin conexión para leer las ventas: no se puede generar la copia. No se borró nada.");
      const sheets = buildBackupSheets({ warehouses, products, stock, managers, sales, closures, from, to, now: Date.now(), ...extras });
      downloadXlsx(`mannol-copia-antes-de-reiniciar-${ymd(today)}.xlsx`, sheets);

      // PASO 2 — borrado en orden seguro + cola local vacía
      status.textContent = "Paso 2 de 2: borrando… (0/" + plan.length + ")";
      const sb = await getSupabase();
      const done = await wipeTables(sb, plan, {
        onProgress: (n, total, table) => { status.textContent = `Paso 2 de 2: borrando… (${n}/${total}) ${table}`; },
      });
      try {
        await clearQueue();
      } catch {}
      status.textContent = "Listo. " + formatWipeSummary(plan, {}) + " La copia quedó descargada en esta computadora.";
      toast("Datos de operación borrados (" + done.length + " tablas)", "success");
      fetchTableCountsFrom(getSupabase, allTables); // refresca conteos (deben quedar en 0)
    } catch (err) {
      status.textContent = "";
      toast("No se borró nada nuevo: " + (err?.message || "error"), "error", 9000);
    } finally {
      btn.disabled = false;
      refreshButton();
    }
  });
}
