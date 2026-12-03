// =====================================================
// Editar una venta ya registrada (v5.52.0) — lógica pura, testeada
// =====================================================
// Desde el Historial se puede corregir una venta: cambiar cantidades, quitar
// productos por error, añadir más y poner/cambiar el gestor y la nota.
//
// Qué se recalcula al guardar (todo en la RPC edit_sale, con lo de aquí):
//   · total de la venta
//   · el cobro (se ajusta proporcionalmente al nuevo total, en sus mismas monedas)
//   · comisión del gestor (su regla) y comisión del vendedor (regla por venta)
//   · el stock (lo hace la RPC en el almacén de la venta)
// Las ventas por caja (mayorista) solo permiten cambiar gestor y nota.
// =====================================================

import { applyVendorRuleToItems, gestorSaleCommission } from "./vendor-rule.js";
import { sumCartCommissions } from "./db.js";
import { camelToSnake } from "./supabase.js";

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** ¿Los productos de esta venta se pueden tocar? (las ventas por caja, no) */
export function saleItemsLocked(sale) {
  return sale?.saleType === "WHOLESALE" || (sale?.items || []).some((i) => i?.isWholesale);
}

/** Mensaje si la venta no se puede editar ahora; null si sí se puede. */
export function saleEditBlock(sale) {
  if (!sale) return "Venta no encontrada";
  if (sale.pendingSync) return "Esta venta aún no se ha subido: espera a que suba (con conexión) para editarla.";
  if (sale.status === "CANCELADA") return "Esta venta está cancelada. Reábrela primero para poder editarla.";
  return null;
}

/** Copia editable de los productos de la venta. */
export function editableItems(sale) {
  return (sale?.items || []).map((i) => {
    const quantity = Number(i.quantity) || 0;
    const unitPrice = Number(i.unitPrice) || 0;
    return { ...i, quantity, unitPrice, subtotal: i.isWholesale ? Number(i.subtotal) || 0 : r2(quantity * unitPrice) };
  });
}

/** Producto del catálogo → línea de venta (igual que al vender). */
export function itemFromProduct(p, quantity = 1) {
  const unitPrice = Number(p.salePrice) || 0;
  return {
    productId: p.id,
    name: p.name,
    brand: p.brand,
    unitPrice,
    quantity,
    subtotal: r2(quantity * unitPrice),
    gestorCommission: p.gestorCommission ?? p.commission ?? 0,
    gestorCommissionCurrency: p.gestorCommissionCurrency ?? p.commissionCurrency ?? "USD",
    vendorCommission: p.vendorCommission ?? 0,
    vendorCommissionCurrency: p.vendorCommissionCurrency ?? "MN",
    ownVendorCommission: !!p.ownVendorCommission,
  };
}

/** Cambia la cantidad de una línea (mínimo 1; para quitarla se usa removeItem). */
export function setItemQuantity(items, index, quantity) {
  const q = Math.max(1, Math.floor(Number(quantity) || 1));
  return items.map((it, i) => (i === index ? { ...it, quantity: q, subtotal: r2(q * (Number(it.unitPrice) || 0)) } : it));
}

export function removeItem(items, index) {
  return items.filter((_, i) => i !== index);
}

/** Añade un producto; si ya está en la venta suma 1 a su cantidad. */
export function addProductToItems(items, product, quantity = 1) {
  const idx = items.findIndex((i) => i.productId === product.id && !i.isWholesale);
  if (idx >= 0) return setItemQuantity(items, idx, (Number(items[idx].quantity) || 0) + quantity);
  return [...items, itemFromProduct(product, quantity)];
}

export function itemsTotal(items) {
  return r2((items || []).reduce((s, i) => s + (Number(i.subtotal) || 0), 0));
}

/**
 * Máximo que se puede poner de un producto: el stock que hay ahora MÁS lo que
 * esta misma venta ya sacó del almacén (si estaba completada, ya está descontado).
 */
export function maxQuantityFor(sale, productId, stockQty) {
  const was = sale?.status === "COMPLETADA"
    ? (sale.items || []).filter((i) => i.productId === productId && !i.isWholesale).reduce((s, i) => s + (Number(i.quantity) || 0), 0)
    : 0;
  return Math.max(0, (Number(stockQty) || 0) + was);
}

/**
 * Ajusta el cobro al nuevo total: cada moneda se escala por nuevoTotal/totalAnterior
 * (en SINGLE queda exactamente el nuevo total; en MULTI se reparte igual que antes).
 * El resto por redondeo va a la última línea para que la suma sea exacta.
 */
export function scalePayments(sale, newTotal) {
  const oldTotal = Number(sale?.totalAmount) || 0;
  const target = r2(newTotal);
  const lines = Array.isArray(sale?.payments) ? sale.payments : [];
  const factor = oldTotal > 0 ? target / oldTotal : 1;

  let payments = lines.map((l) => {
    const cur = l.currency;
    const amount = (Number(l.amount) || 0) * factor;
    return {
      ...l,
      amount: cur === "MN" ? Math.round(amount) : r2(amount),
      amountUSD: r2((Number(l.amountUSD) || 0) * factor),
    };
  });
  if (payments.length) {
    const sum = r2(payments.reduce((s, l) => s + l.amountUSD, 0));
    const diff = r2(target - sum);
    if (diff !== 0) {
      const last = payments.length - 1;
      payments = payments.map((l, i) => (i === last ? { ...l, amountUSD: r2(l.amountUSD + diff) } : l));
    }
  }

  const paid = { USD: 0, MN: 0, EUR: 0, TRANSFERENCIA: 0 };
  if (payments.length) {
    for (const l of payments) if (l.currency in paid) paid[l.currency] += l.amount;
  } else {
    // ventas antiguas sin detalle de pagos: escalar los totales guardados
    paid.USD = r2((Number(sale?.paidUSD) || 0) * factor);
    paid.MN = Math.round((Number(sale?.paidMN) || 0) * factor);
    paid.EUR = r2((Number(sale?.paidEUR) || 0) * factor);
    paid.TRANSFERENCIA = r2((Number(sale?.paidTransfer) || 0) * factor);
  }
  return {
    payments,
    paidUSD: r2(paid.USD),
    paidMN: paid.MN,
    paidEUR: r2(paid.EUR),
    paidTransfer: r2(paid.TRANSFERENCIA),
    transferAmount: paid.TRANSFERENCIA > 0 ? r2(paid.TRANSFERENCIA) : r2((Number(sale?.transferAmount) || 0) * factor),
  };
}

/**
 * Arma los cambios que recibe la RPC edit_sale (claves en snake_case) y un
 * resumen para mostrar antes de guardar.
 * @param {{sale:object, items:object[], manager:object|null, note:string, settings?:object}} p
 * @returns {{ patch: object, preview: {oldTotal:number,total:number,delta:number,gestorUSD:number,gestorMN:number,vendorUSD:number,vendorMN:number,itemsChanged:boolean} }}
 */
export function buildEditPatch({ sale, items, manager, note, settings }) {
  const locked = saleItemsLocked(sale);
  const oldTotal = r2(sale.totalAmount);
  const managerPatch = {
    manager_id: manager?.id || null,
    manager_name: manager?.name || null,
    manager_code: manager?.code || null,
  };
  const cleanNote = String(note ?? "").trim().slice(0, 500) || null;

  if (locked) {
    // Venta por caja: productos y cobro no se tocan; solo gestor (y su comisión) y nota
    const first = (sale.items || [])[0] || {};
    const pct = first.gestorCommissionPercent;
    const g = gestorSaleCommission(manager, { total: oldTotal, saleType: "WHOLESALE", wholesalePct: pct });
    const boxes = Number(sale.boxes) || Number(first.boxes) || 0;
    const perBox = boxes > 0 ? r2(g.usd / boxes) : 0;
    const newItems = (sale.items || []).map((it, i) => (i === 0
      ? { ...it, gestorCommissionPerBox: perBox, gestorCommission: perBox, gestorCommissionCurrency: "USD" }
      : it));
    return {
      patch: {
        ...managerPatch,
        note: cleanNote,
        items: camelToSnake(newItems),
        gestor_commission_usd: g.usd,
        gestor_commission_mn: g.mn,
        gestor_commission_per_box: perBox,
      },
      preview: { oldTotal, total: oldTotal, delta: 0, gestorUSD: g.usd, gestorMN: g.mn, vendorUSD: Number(sale.vendorCommissionUSD) || 0, vendorMN: Number(sale.vendorCommissionMN) || 0, itemsChanged: false },
    };
  }

  const total = itemsTotal(items);
  // Misma regla que al vender (ver doRegister en views/sales.js)
  let { vendorCommissionUSD, vendorCommissionMN } = sumCartCommissions(items);
  const ruled = applyVendorRuleToItems(items.map((i) => ({ ...i })), total, settings?.vendorSaleRule);
  let finalItems = ruled.items;
  if (ruled.vendorUSD !== null) {
    vendorCommissionUSD = r2(ruled.vendorUSD + ruled.fixedUSD);
    vendorCommissionMN = ruled.fixedMN;
  }
  const g = gestorSaleCommission(manager, { total, saleType: "RETAIL" });
  // Sin cambio de total (solo gestor, nota o composición igual) el cobro no se toca
  const totalChanged = total !== oldTotal;
  const pay = totalChanged ? scalePayments(sale, total) : null;

  const same = JSON.stringify((sale.items || []).map((i) => [i.productId, Number(i.quantity)]))
    === JSON.stringify(items.map((i) => [i.productId, Number(i.quantity)]));

  return {
    patch: {
      ...managerPatch,
      note: cleanNote,
      items: camelToSnake(finalItems),
      ...(pay ? {
        total_amount: total,
        total_usd: total,
        payments: camelToSnake(pay.payments),
        paid_usd: pay.paidUSD,
        paid_mn: pay.paidMN,
        paid_eur: pay.paidEUR,
        paid_transfer: pay.paidTransfer,
        transfer_amount: pay.transferAmount,
      } : {}),
      gestor_commission_usd: g.usd,
      gestor_commission_mn: g.mn,
      vendor_commission_usd: vendorCommissionUSD,
      vendor_commission_mn: vendorCommissionMN,
    },
    preview: {
      oldTotal, total, delta: r2(total - oldTotal),
      gestorUSD: g.usd, gestorMN: g.mn, vendorUSD: vendorCommissionUSD, vendorMN: vendorCommissionMN,
      itemsChanged: !same || total !== oldTotal,
    },
  };
}
