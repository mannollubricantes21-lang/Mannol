// =====================================================
// Copia de seguridad en Excel (v5.34.0)
//
// Admin → Configuración → Copia de seguridad: un .xlsx con una hoja por cosa
// (ventas, detalle, productos, stock, almacenes, gestores, cierres). La parte
// que arma las hojas es pura (se prueba sin navegador); la descarga está en
// el panel del admin.
// =====================================================
import { saleVendorCommission, sellerModeOf } from "./seller-earnings.js";
import { wholesaleConfigOf } from "./wholesale-config.js";

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
// v5.53.2: fecha/hora SIEMPRE en hora de La Habana, no en la hora local del
// equipo que exporta. Antes usaba getHours()/getDate() locales: la misma
// venta salía con horas distintas según la zona horaria del teléfono o la
// computadora, y los tests solo pasaban en UTC (en esta VM, UTC-4, daban
// 08:00 donde el test esperaba 12:00). En el teléfono de Yan no cambia
// nada — La Habana ya era su hora local — pero la copia ya no depende del
// equipo. hourCycle h23: la medianoche es 00:00, no 24:00.
const havanaFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Havana",
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const fecha = (ms) => {
  const t = typeof ms === "number" ? ms : Date.parse(ms);
  if (!Number.isFinite(t)) return "";
  const parts = havanaFmt.formatToParts(new Date(t));
  const get = (type) => parts.find((p) => p.type === type)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
};
const ESTADO = { COMPLETADA: "Completada", PENDIENTE: "Por confirmar", CANCELADA: "Cancelada" };

/**
 * @param {object} d  { warehouses, products, stock, managers, sales, closures, from, to, now,
 *   // v5.46.0 — esquema completo (todas opcionales; si falta una, su hoja sale con cabecera sola):
 *   users, settings, rates, rateConfig, cards, cardMovements,
 *   stockTransfers, transferRequests, commissionPayouts, sellerPayouts }
 * @returns {{ name: string, rows: any[][] }[]}
 */
export function buildBackupSheets(d = {}) {
  const warehouses = d.warehouses || [];
  const products = d.products || [];
  const sales = [...(d.sales || [])].sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
  const whName = (id) => warehouses.find((w) => w.id === id)?.name || "";
  const prodName = (id) => products.find((p) => p.id === id)?.name || "";

  const ventas = [["Código", "Fecha", "Almacén", "Vendedor", "Tipo", "Estado", "Gestor", "Pago", "Total USD",
    "Pagado USD", "Pagado MN", "Transferencia", "Vendedor gana USD", "Vendedor gana MN", "Gestor gana USD", "Gestor gana MN", "Pomos"]];
  const detalle = [["Código venta", "Fecha", "Almacén", "Producto", "Marca", "Cantidad", "Precio", "Subtotal", "Cajas", "Precio caja"]];
  for (const s of sales) {
    const items = Array.isArray(s.items) ? s.items : [];
    const v = saleVendorCommission(s);
    ventas.push([
      s.code || s.id, fecha(s.createdAt), s.warehouseName || whName(s.warehouseId), s.userName || "",
      s.saleType === "WHOLESALE" ? "Por caja" : "Normal", ESTADO[s.status] || s.status || "",
      s.managerName || "", s.isMultiCurrency ? "Mixto" : (s.currency || ""), r2(s.totalAmount ?? s.totalUSD),
      r2(s.paidUSD), r2(s.paidMN), r2(s.paidTransfer),
      r2(v.usd), r2(v.mn), r2(s.gestorCommissionUSD), r2(s.gestorCommissionMN),
      items.reduce((a, it) => a + (Number(it.quantity) || 0), 0),
    ]);
    for (const it of items) {
      detalle.push([
        s.code || s.id, fecha(s.createdAt), s.warehouseName || whName(s.warehouseId),
        it.name || it.productName || prodName(it.productId), it.brand || "", Number(it.quantity) || 0,
        r2(it.unitPrice), r2(it.subtotal ?? (Number(it.unitPrice) || 0) * (Number(it.quantity) || 0)),
        it.isWholesale ? Number(it.boxes) || "" : "", it.isWholesale ? r2(it.pricePerBox) : "",
      ]);
    }
  }

  const productos = [["Producto", "Marca", "SKU", "Categoría", "Costo USD", "Precio USD", "Stock mínimo", "Activo",
    "Comisión propia vendedor", "Pomos por caja", "Mínimo cajas", "Precio caja USD", "Gestor % caja"]];
  for (const p of [...products].sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
    const w = wholesaleConfigOf(p);
    productos.push([
      p.name, p.brand || "", p.sku || "", p.categoryName || "", r2(p.costPrice), r2(p.salePrice), Number(p.minStock) || 0,
      p.active === false ? "No" : "Sí",
      p.ownVendorCommission ? `${p.vendorCommission} ${p.vendorCommissionCurrency || "MN"}/u` : "",
      w ? w.unitsPerBox : "", w ? w.minBoxes : "", w ? w.pricePerBox : "", w ? w.gestorPct : "",
    ]);
  }

  const stock = [["Almacén", "Producto", "Cantidad"]];
  for (const st of [...(d.stock || [])].sort((a, b) => `${a.warehouseName || whName(a.warehouseId)}${prodName(a.productId)}`.localeCompare(`${b.warehouseName || whName(b.warehouseId)}${prodName(b.productId)}`))) {
    stock.push([st.warehouseName || whName(st.warehouseId), st.productName || prodName(st.productId), Number(st.quantity) || 0]);
  }

  const almacenes = [["Almacén", "Código", "Dirección", "Teléfono", "Activo", "Vendedores"]];
  for (const w of warehouses) {
    const two = sellerModeOf(w) !== "one";
    almacenes.push([w.name, w.code, w.address || "", w.phone || "", w.active === false ? "No" : "Sí",
      [w.sellerName, two ? w.sellerWeekendName : null].filter(Boolean).join(" y ")]);
  }

  const gestores = [["Gestor", "Código", "Teléfono", "Comisión", "Activo"]];
  for (const m of d.managers || []) {
    gestores.push([m.name, m.code || "", m.phone || "",
      (m.commissionType || "PERCENT") === "PERCENT" ? `${m.commission ?? 5}%` : `${m.commission} ${m.commissionCurrency || "USD"} por venta`,
      m.active === false ? "No" : "Sí"]);
  }

  const cierres = [["Fecha", "Almacén", "Ventas", "Pomos", "Total USD", "Hecho por"]];
  for (const c of [...(d.closures || [])].sort((a, b) => String(a.closureDate).localeCompare(String(b.closureDate)))) {
    cierres.push([c.closureDate, c.warehouseName || whName(c.warehouseId), Number(c.salesCount) || 0, Number(c.unitsSold) || 0,
      r2(c.totalUSD ?? c.totalUsd), c.createdByName || ""]);
  }

  // ===== v5.46.0 — esquema completo =====
  const users = d.users || [];
  const settingsRow = Array.isArray(d.settings) ? d.settings[0] : null;
  const ratesRows = d.rates || [];
  const rateCfg = Array.isArray(d.rateConfig) ? d.rateConfig[0] : null;
  const cards = d.cards || [];
  const cardMovs = d.cardMovements || [];
  const cardName = (id) => cards.find((c) => c.id === id)?.name || "";
  const transfers = d.stockTransfers || [];
  const treqs = d.transferRequests || [];
  const payouts = d.commissionPayouts || [];
  const sellerPays = d.sellerPayouts || [];
  const managerName = (id) => (d.managers || []).find((m) => m.id === id)?.name || "";

  const usuarios = [["Usuario", "Nombre", "Email", "Rol", "Almacén", "Activo"]];
  for (const u of [...users].sort((a, b) => String(a.username).localeCompare(String(b.username)))) {
    usuarios.push([u.username || "", u.displayName || u.display_name || "", u.email || "",
      u.role || "", u.warehouseName || u.warehouseCode || "", u.active === false ? "No" : "Sí"]);
  }

  // Ajustes como pares clave/valor. NUNCA incluye pin_code / pin_salt / pin_hash:
  // el PIN no viaja en la copia (no se puede reconstruir desde el hash y no debe
  // quedar en claro en un Excel que viaja por correo o Drive).
  const ajustes = [["Ajuste", "Valor"]];
  if (settingsRow) {
    ajustes.push(
      ["Nombre del negocio", settingsRow.businessName || ""],
      ["Sincronización elToque habilitada", settingsRow.elToqueEnabled === false ? "No" : "Sí"],
      ["Margen elToque", settingsRow.elToqueMarkup ?? ""],
      ["Recargos del pago mixto", Array.isArray(settingsRow.mixSurchargeOptions) ? settingsRow.mixSurchargeOptions.join(", ") : ""],
      ["Recargo del pago mixto por defecto", settingsRow.mixSurchargeDefault ?? ""],
      ["Redirección de fin de semana", settingsRow.weekendRedirectEnabled ? "Sí" : "No"],
      ["Última sincronización de tasa", settingsRow.lastRateSync ? fecha(settingsRow.lastRateSync) : ""],
    );
  }

  const tasas = [["Moneda", "Tasa (USD)", "Fuente", "Actualizada"]];
  for (const r of ratesRows) {
    tasas.push([r.currency || r.id || "", r2(r.rateUSD), r.source || "", r.updatedAt ? fecha(r.updatedAt) : ""]);
  }

  const configTasas = [["Modo de margen", "Margen USD", "Tasa manual USD",
    "Última tasa USD", "Auto-sincronización", "Última sincronización"]];
  if (rateCfg) {
    configTasas.push([
      rateCfg.markupMode || "", rateCfg.markupUsd ?? "",
      rateCfg.manualUsdRate ?? "",
      rateCfg.lastUsdRate ?? "",
      rateCfg.autoSync === false ? "No" : "Sí",
      rateCfg.lastSyncAt ? fecha(rateCfg.lastSyncAt) : "",
    ]);
  }

  const tarjetas = [["Nombre", "Banco", "Últimos 4", "Saldo inicial", "Moneda", "Activa"]];
  for (const c of cards) {
    tarjetas.push([c.name || "", c.bank || "", c.last4 || "", r2(c.initialBalance), c.balanceCurrency || "", c.active === false ? "No" : "Sí"]);
  }

  const movsTarjeta = [["Fecha", "Tarjeta", "Tipo", "Monto", "Moneda", "Nota", "Hecho por"]];
  for (const m of cardMovs) {
    movsTarjeta.push([m.createdAt ? fecha(m.createdAt) : "", cardName(m.cardId), m.movementType || "",
      r2(m.amount), m.currency || "", m.note || "", m.userName || ""]);
  }

  const traspasos = [["Código", "Producto", "Cantidad", "Origen", "Destino", "Estado", "Solicitó", "Procesó", "Fecha", "Nota"]];
  for (const t of transfers) {
    traspasos.push([t.code || t.id, t.productName || prodName(t.productId), Number(t.quantity) || 0,
      whName(t.fromWarehouseId), whName(t.toWarehouseId), t.status || "",
      t.requestedByName || "", t.processedByName || "",
      fecha(t.processedAt || t.createdAt || ""), t.note || ""]);
  }

  const solTraspasos = [["Código", "Producto", "Cantidad", "Origen", "Destino", "Estado", "Solicitó", "Resolvió", "Creada", "Nota"]];
  for (const t of treqs) {
    solTraspasos.push([t.code || t.id, t.productName || prodName(t.productId), Number(t.quantity) || 0,
      whName(t.fromWarehouseId), whName(t.toWarehouseId), t.status || "",
      t.requestedByName || "", t.resolvedByName || "",
      t.createdAt ? fecha(t.createdAt) : "", t.note || ""]);
  }

  const pagosGestores = [["Gestor", "Año", "Mes", "Pagado el", "Pagado por"]];
  for (const p of payouts) {
    pagosGestores.push([managerName(p.managerId), p.year ?? "", p.month ?? "",
      p.paidAt ? fecha(p.paidAt) : "", String(p.paidBy || "")]);
  }

  const pagosVendedores = [["Almacén", "Turno", "Vendedor", "Año", "Mes", "USD", "MN", "Pagado el", "Pagado por"]];
  for (const p of sellerPays) {
    pagosVendedores.push([whName(p.warehouseId), p.shiftKey || "", p.sellerName || "",
      p.year ?? "", p.month ?? "", r2(p.amountUsd), r2(p.amountMn),
      p.paidAt ? fecha(p.paidAt) : "", String(p.paidBy || "")]);
  }

  const ok = sales.filter((s) => s.status !== "CANCELADA");
  const resumen = [
    ["Copia de seguridad MANNOL", ""],
    ["Hecha el", fecha(d.now || Date.now())],
    ["Ventas desde", d.from ? fecha(d.from).slice(0, 10) : "—"],
    ["Ventas hasta", d.to ? fecha(d.to - 1).slice(0, 10) : "—"],
    ["Ventas (sin canceladas)", ok.length],
    ["Total vendido USD", r2(ok.reduce((a, s) => a + (Number(s.totalAmount ?? s.totalUSD) || 0), 0))],
    ["Productos", products.length],
    ["Almacenes", warehouses.length],
    ["Gestores", (d.managers || []).length],
    ["Usuarios", users.length],
    ["Tarjetas", cards.length],
    ["Movimientos de tarjeta", cardMovs.length],
    ["Traspasos", transfers.length],
    ["Solicitudes de traspaso", treqs.length],
    ["Pagos de gestores", payouts.length],
    ["Pagos de vendedores", sellerPays.length],
  ];

  return [
    { name: "Resumen", rows: resumen },
    { name: "Ventas", rows: ventas },
    { name: "Detalle de ventas", rows: detalle },
    { name: "Productos", rows: productos },
    { name: "Stock", rows: stock },
    { name: "Almacenes", rows: almacenes },
    { name: "Gestores", rows: gestores },
    { name: "Cierres de caja", rows: cierres },
    // v5.46.0 — esquema completo
    { name: "Usuarios", rows: usuarios },
    { name: "Ajustes", rows: ajustes },
    { name: "Tasas", rows: tasas },
    { name: "Config tasas", rows: configTasas },
    { name: "Tarjetas", rows: tarjetas },
    { name: "Movimientos de tarjeta", rows: movsTarjeta },
    { name: "Traspasos", rows: traspasos },
    { name: "Solicitudes traspaso", rows: solTraspasos },
    { name: "Pagos gestores", rows: pagosGestores },
    { name: "Pagos vendedores", rows: pagosVendedores },
  ];
}
