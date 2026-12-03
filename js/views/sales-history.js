// =====================================================
// Sales History view — con estados PENDIENTE/COMPLETADA/CANCELADA
// =====================================================

import { getStore } from "../store.js";
import { subscribeSales, updateSaleStatus, updateSaleDate } from "../db.js";
import { salesOfSeller } from "../seller-earnings.js";
import { summarizeSaleItems } from "../sales-stats.js";
import { formatMoney, formatDate, formatDateShort, formatWhen, CURRENCY_LABELS, STATUS_LABELS, skeletonStatCard, skeletonRow } from "../currency.js";
import { toast, icon, showModal, closeModal, esc, copyText, openWhatsApp, confirmDialog } from "../ui.js";
import { buildTicketText, cartFromSale, mnRateLabel, paymentSummary } from "../ticket.js";
import { exportToCSV } from "../csv-export.js";
import { notifySaleCompleted } from "../push-notify.js";

export function mountSalesHistoryView(container, navigate, opts = {}) {
  const store = getStore();
  const user = store.getState().currentUser;
  // v5.51.28: en el panel admin (opts.allWarehouses) se ven las ventas de TODOS los almacenes
  const warehouse = opts.allWarehouses ? null : store.getState().currentWarehouse;
  // v5.21.0: el acceso por PIN ve su historial, pero no anula ni completa
  // (eso lo hace un gestor o el admin)
  const canChangeStatus = user?.role !== "empleado_pin";
  const canSell = user?.role !== "admin" && !!warehouse;
  let sales = [];
  let search = "";
  let statusFilter = "all";
  let whFilter = "all"; // solo sin almacén fijo (panel admin)
  let dateFrom = "";
  let dateTo = "";
  let isLoading = true;
  // Paginación
  const PAGE_SIZE = 50;
  let currentPage = 1;

  function render() {
    if (isLoading) {
      container.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:1rem">
          <div>
            <h1 class="text-2xl font-bold flex items-center gap-2">${icon("receipt", 24)} Historial de ventas</h1>
            <p class="text-sm text-muted">Cargando ventas…</p>
          </div>
          <div class="grid md:grid-cols-3 gap-3">${skeletonStatCard(3)}</div>
          <div class="card">
            <div class="overflow-x-auto">
              <table class="table"><thead><tr><th>Código</th><th>Fecha</th><th>Vendedor</th><th class="text-right">Total</th><th class="text-center">Estado</th></tr></thead>
              <tbody>${skeletonRow(8, 5)}</tbody></table>
            </div>
          </div>
        </div>
      `;
      return;
    }

    const filtered = sales.filter((s) => {
      if (statusFilter !== "all" && s.status !== statusFilter) return false;
      if (!warehouse && whFilter !== "all" && s.warehouseId !== whFilter) return false;
      if (dateFrom) {
        const from = new Date(dateFrom).getTime();
        if (s.createdAt < from) return false;
      }
      if (dateTo) {
        const to = new Date(dateTo).getTime() + 86400000; // include full day
        if (s.createdAt >= to) return false;
      }
      if (search) {
        const q = search.toLowerCase();
        const inNote = (s.note || "").toLowerCase().includes(q);
        const inItems = (s.items || []).some((i) =>
          (i.name || i.productName || "").toLowerCase().includes(q));
        if (!s.code.toLowerCase().includes(q) &&
            !(s.userName || "").toLowerCase().includes(q) &&
            !(s.managerName || "").toLowerCase().includes(q) &&
            !(s.customerName || "").toLowerCase().includes(q) &&
            !inNote && !inItems) return false;
      }
      return true;
    });

    // Paginación: resetear a página 1 si los filtros cambian
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    const pageStart = (currentPage - 1) * PAGE_SIZE;
    const pageEnd = pageStart + PAGE_SIZE;
    const pagedSales = filtered.slice(pageStart, pageEnd);

    const totalCompleted = filtered.filter((s) => s.status === "COMPLETADA").reduce((sum, s) => sum + s.totalAmount, 0);
    const totalCancelled = filtered.filter((s) => s.status === "CANCELADA").reduce((sum, s) => sum + s.totalAmount, 0);
    const totalPending = filtered.filter((s) => s.status === "PENDIENTE").reduce((sum, s) => sum + s.totalAmount, 0);

    container.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:1rem">
          <div>
            <h1 class="text-2xl font-bold flex items-center gap-2">${icon("receipt", 24)} Historial de ventas</h1>
            <p class="text-sm text-muted">${warehouse ? `Almacén: ${esc(warehouse.name)}` : 'Todos los almacenes'} · ${filtered.length} ventas${filtered.length > PAGE_SIZE ? ` (página ${currentPage} de ${totalPages})` : ''}</p>
          </div>

        <div class="grid md:grid-cols-3 gap-3 stat-trio">
          <div class="stat-card">
            <div class="stat-label" style="color:var(--accent)">${icon("check", 14)} Completadas</div>
            <div class="stat-value text-accent">${formatMoney(totalCompleted, "USD")}</div>
            <div class="stat-sub">${filtered.filter((s) => s.status === "COMPLETADA").length} ventas</div>
          </div>
          <div class="stat-card">
            <div class="stat-label" style="color:var(--warning)">${icon("clock", 14)} Pendientes</div>
            <div class="stat-value text-warning">${formatMoney(totalPending, "USD")}</div>
            <div class="stat-sub">${filtered.filter((s) => s.status === "PENDIENTE").length} ventas</div>
          </div>
          <div class="stat-card">
            <div class="stat-label" style="color:var(--danger)">${icon("ban", 14)} Canceladas</div>
            <div class="stat-value text-danger">${formatMoney(totalCancelled, "USD")}</div>
            <div class="stat-sub">${filtered.filter((s) => s.status === "CANCELADA").length} ventas</div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="flex gap-2 flex-wrap hist-filters" style="gap:0.5rem">
              <div style="position:relative;flex:1;min-width:12rem">
                <span style="position:absolute;left:0.75rem;top:50%;transform:translateY(-50%);color:var(--text-muted)" aria-hidden="true">${icon("search", 16)}</span>
                <input class="input" placeholder="Buscar por código, vendedor, gestor, cliente, nota o producto..." id="search-input" value="${search}" style="padding-left:2.25rem" aria-label="Buscar ventas" />
              </div>
              ${!warehouse ? (() => {
                const whs = [...new Map(sales.filter((x) => x.warehouseId).map((x) => [x.warehouseId, x.warehouseName || x.warehouseCode || x.warehouseId])).entries()];
                return `<select class="select" id="wh-filter" style="width:10rem" aria-label="Filtrar por almacén"><option value="all">Todos los almacenes</option>${whs.map(([id, nm]) => `<option value="${esc(id)}" ${whFilter === id ? "selected" : ""}>${esc(nm)}</option>`).join("")}</select>`;
              })() : ""}
              <select class="select" id="status-filter" style="width:9rem" aria-label="Filtrar por estado">
                <option value="all" ${statusFilter === "all" ? "selected" : ""}>Todos</option>
                <option value="COMPLETADA" ${statusFilter === "COMPLETADA" ? "selected" : ""}>Completadas</option>
                <option value="PENDIENTE" ${statusFilter === "PENDIENTE" ? "selected" : ""}>Pendientes</option>
                <option value="CANCELADA" ${statusFilter === "CANCELADA" ? "selected" : ""}>Canceladas</option>
              </select>
              <input type="date" class="input" id="date-from" value="${dateFrom}" aria-label="Fecha desde" style="width:9rem" />
              <input type="date" class="input" id="date-to" value="${dateTo}" aria-label="Fecha hasta" style="width:9rem" />
              <button class="btn btn-outline btn-sm" id="export-csv-btn" title="Exportar ventas filtradas a CSV" aria-label="Exportar a CSV">${icon("download", 14)} CSV</button>
            </div>
          </div>
          <div class="overflow-x-auto">
            <table class="table table-list">
              <thead><tr><th>Código</th><th>Fecha</th><th>Vendedor</th><th>Gestor</th><th class="text-center">Items</th><th class="text-center">Pago</th><th class="text-right">Total</th><th class="text-center">Estado</th><th class="text-right">Acciones</th></tr></thead>
              <tbody>
                ${pagedSales.length === 0 ? `<tr><td colspan="9"><div class="empty-state"><div class="empty-state-icon">${icon("receipt", 24)}</div><p class="empty-state-title">Sin ventas</p><p class="empty-state-desc">No hay ventas que coincidan con los filtros seleccionados.</p></div></td></tr>` :
                  pagedSales.map((s) => `
                    <tr>
                      <td class="text-xs font-mono tl-hide">${esc(s.code)}${s.saleType === "WHOLESALE" ? ` <span class="badge badge-accent" style="font-size:0.5625rem">MAY</span>` : ''}${s.pendingSync ? ` <span class="badge badge-warning badge-pending-sync" style="font-size:0.5625rem" title="Guardada en este equipo · se sube sola">Por subir</span>` : ''}</td>
                      <td class="text-xs tl-hide">${formatDate(s.createdAt)}</td>
                      <td class="text-sm tl-hide">${esc(s.userName || 'Empleado PIN')}${!warehouse && (s.warehouseCode || s.warehouseName) ? ` <span class="badge badge-outline" style="font-size:0.5625rem">${esc(s.warehouseCode || s.warehouseName)}</span>` : ''}</td>
                      <td class="text-sm tl-hide">${esc(s.managerName || '—')}</td>
                      <td class="text-center tl-hide">${s.items.length}</td>
                      <td class="text-center tl-hide"><span class="badge badge-outline">${s.paymentMode === 'MULTI' ? 'Multi' : esc(s.currency || '—')}</span></td>
                      <td class="text-right font-bold tl-hide">${formatMoney(s.totalAmount, "USD")}</td>
                      <td class="text-center tl-hide">
                        <span class="badge ${s.status === 'COMPLETADA' ? 'badge-accent' : s.status === 'CANCELADA' ? 'badge-danger' : 'badge-warning'}" style="font-size:0.5625rem">
                          ${STATUS_LABELS[s.status] || esc(s.status)}
                        </span>
                      </td>
                      <td class="tl-only">
                        <button type="button" class="tl-tile tl-${s.status === 'COMPLETADA' ? 'ok' : s.status === 'CANCELADA' ? 'bad' : 'warn'}" data-view-sale="${esc(s.id)}" title="Ver detalle">
                          ${(() => {
                            const sum = summarizeSaleItems(s.items);
                            if (!sum.name) return `<span class="tl-prod"><span class="tl-prod-name">${esc(s.code)}</span></span>`;
                            return `<span class="tl-prod"><span class="tl-prod-name">${sum.qty > 1 ? `${esc(sum.qty)}× ` : ''}${esc(sum.name)}</span>${sum.more ? `<span class="tl-prod-more">+${sum.more} más</span>` : ''}${sum.brands.length ? `<span class="tl-prod-brand">${esc(sum.brands.join(' · '))}</span>` : ''}</span>`;
                          })()}
                          <span class="tl-top">
                            ${s.saleType === "WHOLESALE" ? `<span class="badge badge-accent tl-mini">MAY</span>` : ''}
                            ${s.pendingSync ? `<span class="badge badge-warning tl-mini badge-pending-sync" title="Guardada en este equipo · se sube sola">Por subir</span>` : ''}
                            <span class="badge badge-outline tl-mini">${s.paymentMode === 'MULTI' ? 'Multi' : s.currency === 'TRANSFERENCIA' ? 'Transf.' : esc(s.currency || '—')}</span>
                            <span class="badge ${s.status === 'COMPLETADA' ? 'badge-accent' : s.status === 'CANCELADA' ? 'badge-danger' : 'badge-warning'} tl-mini">${STATUS_LABELS[s.status] || esc(s.status)}</span>
                            <span class="tl-amount">${formatMoney(s.totalAmount, "USD")}</span>
                          </span>
                          <span class="tl-meta">${formatWhen(s.createdAt)} · ${s.items.length} ${s.items.length === 1 ? 'ítem' : 'ítems'}${s.managerName ? ` · ${esc(s.managerName)}` : ''} · ${esc(s.userName || 'Empleado PIN')}${!warehouse && (s.warehouseCode || s.warehouseName) ? ` · ${esc(s.warehouseCode || s.warehouseName)}` : ''}</span>
                          <span class="tl-chevron" aria-hidden="true">${icon("chevronRight", 16)}</span>
                        </button>
                      </td>
                      <td class="text-right tl-hide">
                        <button class="btn btn-ghost btn-icon btn-sm" data-view-sale="${esc(s.id)}" title="Ver detalle">${icon("eye", 14)}</button>
                        ${canChangeStatus && !s.pendingSync && s.status === 'PENDIENTE' ? `<button class="btn btn-ghost btn-icon btn-sm text-accent" data-complete="${esc(s.id)}" title="Completar">${icon("check", 14)}</button>` : ''}
                        ${canChangeStatus && !s.pendingSync && s.status === 'COMPLETADA' ? `<button class="btn btn-ghost btn-icon btn-sm text-danger" data-cancel="${esc(s.id)}" title="Cancelar">${icon("ban", 14)}</button>` : ''}
                        ${canChangeStatus && !s.pendingSync && s.status === 'CANCELADA' ? `<button class="btn btn-ghost btn-icon btn-sm text-warning" data-reopen="${esc(s.id)}" title="Reabrir">${icon("refresh", 14)}</button>` : ''}
                      </td>
                    </tr>
                  `).join('')
                }
              </tbody>
            </table>
          </div>
          ${totalPages > 1 ? renderPagination(filtered.length, totalPages) : ''}
        </div>
      </div>
    `;

    const searchInput = container.querySelector("#search-input");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        search = e.target.value;
        currentPage = 1;
        render();
        const newInput = container.querySelector("#search-input");
        if (newInput) { newInput.focus(); newInput.setSelectionRange(search.length, search.length); }
      });
    }
    container.querySelector("#wh-filter")?.addEventListener("change", (e) => { whFilter = e.target.value; currentPage = 1; render(); });
    const statusSelect = container.querySelector("#status-filter");
    if (statusSelect) {
      statusSelect.addEventListener("change", (e) => { statusFilter = e.target.value; currentPage = 1; render(); });
    }
    const dateFromInput = container.querySelector("#date-from");
    if (dateFromInput) {
      dateFromInput.addEventListener("change", (e) => { dateFrom = e.target.value; currentPage = 1; render(); });
    }
    const dateToInput = container.querySelector("#date-to");
    if (dateToInput) {
      dateToInput.addEventListener("change", (e) => { dateTo = e.target.value; currentPage = 1; render(); });
    }
    const exportBtn = container.querySelector("#export-csv-btn");
    if (exportBtn) {
      exportBtn.addEventListener("click", () => {
        const rows = filtered.map((s) => ({
          codigo: s.code,
          fecha: formatDate(s.createdAt),
          vendedor: s.userName || 'Empleado PIN',
          gestor: s.managerName || '',
          cliente: s.customerName || '',
          almacen: s.warehouseName || '',
          items: s.items.length,
          moneda: s.currency,
          total_usd: s.totalAmount,
          estado: STATUS_LABELS[s.status] || s.status,
          metodo_pago: s.paymentMethod || '',
          tarjeta: s.cardName || '',
        }));
        exportToCSV(`ventas-${warehouse?.code || 'todos'}`, rows);
        toast(`${rows.length} ventas exportadas`, "success");
      });
    }

    container.querySelectorAll("[data-view-sale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sale = sales.find((s) => s.id === btn.dataset.viewSale);
        if (sale) showSaleDetail(sale);
      });
    });
    container.querySelectorAll("[data-complete]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sale = sales.find((s) => s.id === btn.dataset.complete);
        if (sale) showStatusDialog(sale, "COMPLETADA");
      });
    });
    container.querySelectorAll("[data-cancel]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sale = sales.find((s) => s.id === btn.dataset.cancel);
        if (sale) showStatusDialog(sale, "CANCELADA");
      });
    });
    container.querySelectorAll("[data-reopen]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const sale = sales.find((s) => s.id === btn.dataset.reopen);
        if (sale) {
          try {
            await updateSaleStatus(sale.id, "PENDIENTE", null, user?.id, user?.displayName);
            toast("Venta reabierta", "success");
          } catch (err) {
            toast("Error al reabrir venta", "error");
          }
        }
      });
    });

    // Paginación
    container.querySelectorAll("[data-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = btn.dataset.page;
        if (p === "first") currentPage = 1;
        else if (p === "prev") currentPage = Math.max(1, currentPage - 1);
        else if (p === "next") currentPage = Math.min(totalPages, currentPage + 1);
        else if (p === "last") currentPage = totalPages;
        else currentPage = parseInt(p) || 1;
        render();
        // Scroll a la tabla
        const card = container.querySelector(".card");
        if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  function showSaleDetail(sale) {
    showModal({
      title: `Detalle de venta · ${esc(sale.code)}`,
      size: "lg",
      body: `
        <div style="display:flex;flex-direction:column;gap:0.75rem;font-size:0.875rem">
          <div class="grid grid-cols-2 gap-2">
            <div><div class="label label-xs">Código</div><div class="font-mono text-xs">${esc(sale.code)}</div></div>
            <div><div class="label label-xs">Fecha</div><div class="text-xs">${formatDate(sale.createdAt)}</div></div>
            <div><div class="label label-xs">Vendedor</div><div>${esc(sale.userName || 'Empleado PIN')}</div></div>
            <div><div class="label label-xs">Gestor</div><div>${esc(sale.managerName || '—')} ${sale.managerCode ? `(${esc(sale.managerCode)})` : ''}</div></div>
            <div><div class="label label-xs">Almacén</div><div>${esc(sale.warehouseName || '—')}</div></div>
            <div><div class="label label-xs">Cliente</div><div>${esc(sale.customerName || '—')}</div></div>
            <div><div class="label label-xs">Estado</div><span class="badge ${sale.status === 'COMPLETADA' ? 'badge-accent' : sale.status === 'CANCELADA' ? 'badge-danger' : 'badge-warning'}">${STATUS_LABELS[sale.status] || esc(sale.status)}</span></div>
            <div><div class="label label-xs">Modo de pago</div><div>${esc(sale.paymentMode || '')} · ${esc(sale.currency || '')}</div></div>
          </div>
          ${sale.pendingSync ? `<div class="pending-sync-note">${icon("clock", 14)} <span><strong>Por subir:</strong> guardada en este equipo. Se sube sola a <strong>${esc(sale.warehouseName || sale.warehouseCode || "su almacén")}</strong> al haber conexión. Cuando suba podrás cancelarla o editarla.</span></div>` : ''}
          ${sale.note ? `<div class="text-xs" style="background: var(--bg-soft); padding: 0.5rem; border-radius: var(--radius); border: 1px solid var(--border)"><strong>Nota:</strong> ${esc(sale.note)}</div>` : ''}
          ${sale.cancelReason ? `<div class="text-xs text-danger" style="background: color-mix(in oklab, var(--danger) 10%, transparent); padding: 0.5rem; border-radius: var(--radius); border: 1px solid color-mix(in oklab, var(--danger) 30%, transparent)"><strong>Motivo de cancelación:</strong> ${esc(sale.cancelReason)}</div>` : ''}
          <hr class="separator" />
          <div><div class="label label-xs">Productos (${sale.items.length})</div>
            <div style="display:flex;flex-direction:column;gap:0.25rem;margin-top:0.25rem">
              ${sale.items.map((i) => `
                <div class="flex justify-between text-xs">
                  <span>${esc(i.quantity)}x ${esc(i.name || i.productName)}<span class="text-muted"> · ${esc(i.brand || '')}</span></span>
                  <span>${formatMoney(i.subtotal, "USD")}</span>
                </div>
              `).join('')}
            </div>
          </div>
          <hr class="separator" />
          ${sale.paymentMode === "MULTI" ? `
            <div><div class="label label-xs">Pagos (multi-moneda)</div>
              <div style="display:flex;flex-direction:column;gap:0.25rem;margin-top:0.25rem">
                ${sale.paidUSD > 0 ? `<div class="flex justify-between text-xs"><span>USD:</span><span>${formatMoney(sale.paidUSD, "USD")}</span></div>` : ''}
                ${sale.paidMN > 0 ? `<div class="flex justify-between text-xs"><span>MN${(() => { const l = (sale.payments || []).find((x) => x.currency === "MN"); const t = mnRateLabel(l); return t ? ` <span class="text-muted">(${esc(t)})</span>` : ""; })()}:</span><span>${formatMoney(sale.paidMN, "MN")}</span></div>` : ''}
                ${sale.paidEUR > 0 ? `<div class="flex justify-between text-xs"><span>EUR:</span><span>${formatMoney(sale.paidEUR, "EUR")}</span></div>` : ''}
                ${sale.paidTransfer > 0 ? `<div class="flex justify-between text-xs"><span>Transferencia ${esc(sale.cardName || '')}:</span><span>${formatMoney(sale.paidTransfer, "USD")}</span></div>` : ''}
              </div>
            </div>
          ` : `
            <div><div class="label label-xs">Pago</div>
              <div class="text-xs">
                ${CURRENCY_LABELS[sale.currency] || esc(sale.currency)}: ${esc(paymentSummary(sale, formatMoney).replace(/^\S+ /, ""))}
                ${sale.cardName ? `<br>Tarjeta: ${esc(sale.cardName)} (${esc(sale.cardNumber || '')})` : ''}
                ${sale.transferAmount ? `<br>Monto transferido: ${formatMoney(sale.transferAmount, "USD")}` : ''}
              </div>
            </div>
          `}
          <hr class="separator" />
          <div class="flex justify-between font-bold text-base">
            <span>Total</span>
            <span>${formatMoney(sale.totalAmount, "USD")}</span>
          </div>
        </div>
      `,
      footer: `
        <!-- v5.21.0: compartir el ticket y repetir la venta -->
        <div class="detail-share" style="display:flex;gap:0.375rem;flex-wrap:wrap;width:100%">
          <button class="btn btn-whatsapp btn-sm" type="button" data-detail-action="wa">${icon("whatsapp", 14)} WhatsApp</button>
          <button class="btn btn-outline btn-sm" type="button" data-detail-action="copy">${icon("copy", 14)} Copiar ticket</button>
          ${canSell && (sale.items || []).length ? `<button class="btn btn-outline btn-sm" type="button" data-detail-action="again">${icon("pencil", 14)} Editar venta</button>` : ''}
        </div>
        ${canChangeStatus && !sale.pendingSync && sale.status === 'PENDIENTE' ? `<button class="btn btn-primary" type="button" data-detail-action="complete">${icon("check", 14)} Completar</button>` : ''}
        ${canChangeStatus && !sale.pendingSync && sale.status === 'COMPLETADA' ? `<button class="btn btn-outline text-danger" type="button" data-detail-action="cancel">${icon("ban", 14)} Cancelar venta</button>` : ''}
        ${canChangeStatus && !sale.pendingSync && sale.status === 'CANCELADA' ? `<button class="btn btn-outline text-warning" type="button" data-detail-action="reopen">${icon("refresh", 14)} Reabrir</button>` : ''}
        ${canChangeStatus && !sale.pendingSync ? `<button class="btn btn-outline" type="button" data-detail-action="date">${icon("calendar", 14)} Cambiar fecha</button>` : ''}
        <button class="btn btn-outline" id="close-detail">Cerrar</button>`,
    });
    document.querySelector("#close-detail").addEventListener("click", closeModal);
    // v5.11.0: acciones también desde el detalle (en el móvil la lista no muestra botones)
    document.querySelectorAll("[data-detail-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const action = btn.dataset.detailAction;
        if (action === "wa") { openWhatsApp(buildTicketText(sale, formatMoney)); return; }
        if (action === "copy") {
          const ok = await copyText(buildTicketText(sale, formatMoney));
          toast(ok ? "Ticket copiado" : "No se pudo copiar", ok ? "success" : "warning");
          return;
        }
        closeModal();
        if (action === "again") { sellAgain(sale); return; }
        if (action === "date") { showDateDialog(sale); return; }
        if (action === "complete") showStatusDialog(sale, "COMPLETADA");
        else if (action === "cancel") showStatusDialog(sale, "CANCELADA");
        else if (action === "reopen") {
          try {
            await updateSaleStatus(sale.id, "PENDIENTE", null, user?.id, user?.displayName);
            toast("Venta reabierta", "success");
          } catch (err) {
            toast("Error al reabrir venta", "error");
          }
        }
      });
    });
  }

  // v5.21.0: carga los productos de la venta en el carrito y abre Ventas.
  // v5.52.0: «Editar venta» de verdad — al llegar a Ventas se puede AÑADIR más
  // productos, QUITAR los que estén mal, cambiar cantidades, y se conservan el
  // gestor (o se elige con el botón 👤 si la venta no lo llevó), la fecha y la
  // nota. Las ventas por caja también se pueden editar (producto y cajas).
  function sellAgain(sale) {
    const retail = cartFromSale(sale);
    const wholesaleItem = sale.saleType === "WHOLESALE" ? (sale.items || []).find((i) => i && i.isWholesale) : null;
    if (!warehouse) return;
    if (!retail.length && !wholesaleItem) {
      toast("Esta venta no tiene productos que se puedan cargar", "warning");
      return;
    }
    const key = `mannol-cart-draft-${warehouse.id}`;
    const pad = (n) => String(n).padStart(2, "0");
    const d = new Date(sale.createdAt);
    const saleDateKey = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const go = () => {
      try {
        localStorage.setItem(key, JSON.stringify({
          ts: Date.now(), cart: retail, note: sale.note || "", reprice: true, fromCode: sale.code,
          // v5.52.0: gestor, fecha y modo mayorista de la venta original
          managerId: sale.managerId || "", managerName: sale.managerName || "", managerCode: sale.managerCode || "",
          saleDate: saleDateKey,
          saleType: wholesaleItem ? "WHOLESALE" : "RETAIL",
          wholesale: wholesaleItem ? { productId: wholesaleItem.productId, boxes: Math.max(1, Math.floor(Number(wholesaleItem.boxes) || 1)) } : null,
        }));
      } catch {
        toast("No se pudo preparar la venta", "error");
        return;
      }
      window.dispatchEvent(new CustomEvent("mannol:nav", { detail: { view: "sales" } }));
    };
    let busy = false;
    try {
      const cur = JSON.parse(localStorage.getItem(key) || "null");
      busy = !!(cur && Array.isArray(cur.cart) && cur.cart.length);
    } catch {}
    if (busy) confirmDialog(`Tienes una venta a medias. ¿Reemplazarla por los productos de ${esc(sale.code)}?`, go);
    else go();
  }

  // ===== Paginación =====
  function renderPagination(total, totalPages) {
    // v5.13.0: antes usaba pageStart/pageEnd de render() (fuera de alcance) →
    // ReferenceError y el historial no abría con más de 50 ventas.
    const pageStart = (currentPage - 1) * PAGE_SIZE;
    const pageEnd = pageStart + PAGE_SIZE;
    const pages = [];
    // Mostrar máx 5 botones de página alrededor de la actual
    const windowSize = 5;
    let startPage = Math.max(1, currentPage - Math.floor(windowSize / 2));
    let endPage = Math.min(totalPages, startPage + windowSize - 1);
    startPage = Math.max(1, endPage - windowSize + 1);

    for (let i = startPage; i <= endPage; i++) pages.push(i);

    return `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:0.75rem 1rem;border-top:1px solid var(--border);flex-wrap:wrap;gap:0.5rem">
        <span class="text-xs text-muted">Mostrando ${pageStart + 1}-${Math.min(pageEnd, total)} de ${total}</span>
        <div style="display:flex;gap:0.25rem;align-items:center">
          <button class="btn btn-ghost btn-sm" data-page="first" ${currentPage === 1 ? 'disabled' : ''} aria-label="Primera página">«</button>
          <button class="btn btn-ghost btn-sm" data-page="prev" ${currentPage === 1 ? 'disabled' : ''} aria-label="Página anterior">‹</button>
          ${pages.map((p) => `<button class="btn ${p === currentPage ? 'btn-primary' : 'btn-ghost'} btn-sm" data-page="${p}" aria-label="Página ${p}" aria-current="${p === currentPage ? 'page' : 'false'}">${p}</button>`).join('')}
          <button class="btn btn-ghost btn-sm" data-page="next" ${currentPage === totalPages ? 'disabled' : ''} aria-label="Página siguiente">›</button>
          <button class="btn btn-ghost btn-sm" data-page="last" ${currentPage === totalPages ? 'disabled' : ''} aria-label="Última página">»</button>
        </div>
      </div>
    `;
  }

  // v5.51.28: cambiar la fecha de una venta (conserva la hora; no toca stock)
  function showDateDialog(sale) {
    const pad = (n) => String(n).padStart(2, "0");
    const keyOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
    const todayKey = keyOf(Date.now());
    const close = showModal({
      title: "Cambiar fecha de la venta",
      body: `
        <div style="display:flex;flex-direction:column;gap:0.75rem">
          <p class="text-sm">Venta <code>${esc(sale.code)}</code> · fecha actual: <strong>${esc(formatDate(sale.createdAt))}</strong></p>
          <div>
            <label class="label" for="sale-new-date">Nueva fecha</label>
            <input class="input" type="date" id="sale-new-date" value="${esc(keyOf(sale.createdAt))}" max="${esc(todayKey)}" />
          </div>
          <p class="text-xs text-muted">Solo cambia la fecha (la hora se conserva). El stock, el código y las comisiones no se tocan. Si esa venta ya estaba dentro de un cierre de caja, vuelve a cerrar ese día para actualizarlo.</p>
        </div>
      `,
      footer: `
        <button class="btn btn-outline" id="date-cancel">Cerrar</button>
        <button class="btn btn-primary" id="date-confirm">${icon("check", 14)} Guardar fecha</button>
      `,
    });
    document.querySelector("#date-cancel").addEventListener("click", close);
    document.querySelector("#date-confirm").addEventListener("click", async () => {
      const v = String(document.querySelector("#sale-new-date").value || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v > todayKey) {
        toast("Elige una fecha de hoy o anterior", "error");
        return;
      }
      if (v === keyOf(sale.createdAt)) { close(); return; }
      const [y, m, d] = v.split("-").map(Number);
      const o = new Date(sale.createdAt);
      const next = new Date(y, m - 1, d, o.getHours(), o.getMinutes(), o.getSeconds()).getTime();
      try {
        await updateSaleDate(sale.id, Math.min(next, Date.now()));
        toast(`Fecha cambiada a ${v}`, "success");
        close();
      } catch (err) {
        toast(err.message || "No se pudo cambiar la fecha", "error", 7000);
      }
    });
  }

  function showStatusDialog(sale, newStatus) {
    const isCancel = newStatus === "CANCELADA";
    const close = showModal({
      title: isCancel ? "Cancelar venta" : "Completar venta",
      body: `
        <div style="display:flex;flex-direction:column;gap:0.75rem">
          <p class="text-sm">
            ${isCancel
              ? `Esta acción <strong>${sale.status === "COMPLETADA" ? "devolverá el stock" : "cambiará el estado"}</strong> de la venta <code>${esc(sale.code)}</code>.`
              : `Esta acción <strong>descontará el stock</strong> y marcará la venta <code>${esc(sale.code)}</code> como completada.`
            }
          </p>
          ${isCancel ? `
            <div>
              <label class="label">Motivo de cancelación *</label>
              <input class="input" id="cancel-reason" placeholder="Ej: Error de cobro, devolución..." />
            </div>
          ` : ''}
        </div>
      `,
      footer: `
        <button class="btn btn-outline" id="status-cancel">Cerrar</button>
        <button class="btn ${isCancel ? 'btn-danger' : 'btn-accent'}" id="status-confirm">
          ${isCancel ? icon("ban", 14) : icon("check", 14)}
          Confirmar
        </button>
      `,
    });
    document.querySelector("#status-cancel").addEventListener("click", close);
    document.querySelector("#status-confirm").addEventListener("click", async () => {
      const reason = isCancel ? document.querySelector("#cancel-reason").value.trim() : null;
      if (isCancel && !reason) {
        toast("Indica el motivo de cancelación", "error");
        return;
      }
      try {
        await updateSaleStatus(sale.id, newStatus, reason, user?.id, user?.displayName);
        toast(`Venta ${newStatus === "COMPLETADA" ? "completada" : "cancelada"}`, "success");
        if (newStatus === "COMPLETADA") {
          notifySaleCompleted({
            id: sale.id,
            code: sale.code,
            totalAmount: sale.totalAmount,
            currency: sale.currency,
            items: sale.items,
            warehouseName: sale.warehouseName,
          });
        }
        close();
      } catch (err) {
        toast(err.message || "Error al cambiar estado", "error");
      }
    });
  }

  const unsub = subscribeSales((items) => {
    // v5.51.27: cada perfil ve SOLO sus ventas (el stock sí es compartido del almacén)
    sales = salesOfSeller(items, user, warehouse);
    isLoading = false;
    render();
  }, warehouse ? { warehouseId: warehouse.id } : {});

  render();
  return unsub;
}
