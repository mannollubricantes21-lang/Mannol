// =====================================================
// Reinicio de datos de operación (v5.49.0)
// =====================================================
// Admin → «Reiniciar datos»: borra ventas, comisiones, traspasos y demás
// datos de OPERACIÓN para empezar de cero, conservando lo que configura el
// negocio: usuarios, gestores, almacenes, productos, categorías, marcas,
// stock actual, tasas y ajustes.
// La lógica PURA (grupos, orden de borrado seguro por FK, validación de la
// confirmación y el resumen) vive aquí para que tenga red de tests; el
// panel visual está en js/views/data-reset-admin.js, que además genera una
// copia de seguridad obligatoria ANTES de borrar cualquier cosa.
// Nota RLS: las tablas de WIPE_SQL_NEEDED necesitan las policies de borrado
// admin que llegan con v5.49.0 (supabase/reinicio-datos-v549.sql); en una
// base instalada antes, el borrado de esas 5 fallará y el panel muestra el
// SQL para copiar y pegar una sola vez.
// =====================================================

/**
 * Grupos de datos de operación. Cada tabla solo aparece en un grupo;
 * ninguna toca tablas de configuración (users, settings, rates, warehouses,
 * products, categories, brands, stock, managers).
 */
export const WIPE_GROUPS = [
  {
    id: "ventas",
    label: "Ventas y cierres de caja",
    hint: "Todas las ventas y los cierres de caja diarios.",
    defaultOn: true,
    danger: false,
    tables: [
      { table: "daily_closures", label: "cierres de caja" },
      { table: "sales", label: "ventas" },
    ],
  },
  {
    id: "comisiones",
    label: "Comisiones y pagos",
    hint: "Liquidaciones de comisión generadas y pagos hechos a vendedores.",
    defaultOn: true,
    danger: false,
    tables: [
      { table: "commission_payouts", label: "liquidaciones de comisión" },
      { table: "seller_payouts", label: "pagos a vendedores" },
    ],
  },
  {
    id: "tarjetas",
    label: "Tarjetas de cobro y sus movimientos",
    hint: "BORRA los saldos que los clientes deben. Piénsalo antes de marcarlo.",
    defaultOn: false,
    danger: true,
    tables: [
      { table: "card_movements", label: "movimientos de tarjeta" },
      { table: "cards", label: "tarjetas con saldo" },
    ],
  },
  {
    id: "traspasos",
    label: "Traspasos y movimientos de inventario",
    hint: "Historial de traspasos entre almacenes y movimientos de stock. El stock ACTUAL no se toca.",
    defaultOn: true,
    danger: false,
    tables: [
      { table: "transfer_requests", label: "solicitudes de traspaso" },
      { table: "stock_transfers", label: "traspasos" },
      { table: "stock_movements", label: "movimientos de inventario" },
    ],
  },
  {
    id: "telemetria",
    label: "Reportes de errores y telemetría",
    hint: "Panel de errores de los equipos, mediciones de Web Vitals e intentos de PIN bloqueados.",
    defaultOn: false,
    danger: false,
    tables: [
      { table: "error_log", label: "reportes de errores" },
      { table: "web_vitals", label: "mediciones de Web Vitals" },
      { table: "pin_attempts", label: "intentos de PIN bloqueados" },
    ],
  },
];

/**
 * Orden único de borrado, seguro por claves foráneas: primero los hijos
 * (liquidaciones, movimientos, cierres) y después los padres (ventas,
 * tarjetas). buildWipePlan siempre devuelve las tablas en este orden.
 */
export const WIPE_DELETE_ORDER = [
  "commission_payouts",
  "seller_payouts",
  "card_movements",
  "cards",
  "daily_closures",
  "sales",
  "transfer_requests",
  "stock_transfers",
  "stock_movements",
  "error_log",
  "web_vitals",
  "pin_attempts",
];

/**
 * Tablas cuyo borrado necesita la policy nueva de v5.49.0 (en una base
 * instalada antes de esta versión, RLS rechaza el DELETE).
 */
export const WIPE_SQL_NEEDED = ["daily_closures", "transfer_requests", "stock_movements", "web_vitals", "pin_attempts"];

/** SQL exacto que el admin debe pegar UNA vez en Supabase si la base es anterior a v5.49.0. */
export const WIPE_FIX_SQL = `-- v5.49.0 · Policies de borrado para el «Reinicio de datos» (una sola vez)
alter table public.daily_closures   enable row level security;
alter table public.transfer_requests enable row level security;
alter table public.stock_movements  enable row level security;
alter table public.web_vitals       enable row level security;
alter table public.pin_attempts     enable row level security;

create policy "daily_closures_delete_admin" on public.daily_closures
  for delete to authenticated using (public.is_admin());
create policy "transfer_requests_delete_admin" on public.transfer_requests
  for delete to authenticated using (public.is_admin());
create policy "stock_movements_delete_admin" on public.stock_movements
  for delete to authenticated using (public.is_admin());
create policy "web_vitals_delete_admin" on public.web_vitals
  for delete to authenticated using (public.is_admin());
create policy "pin_attempts_delete_admin" on public.pin_attempts
  for delete to authenticated using (public.is_admin());`;

/**
 * Devuelve la lista de tablas a borrar según los grupos marcados,
 * EN EL ORDEN SEGURO (WIPE_DELETE_ORDER). Lanza si no se marcó nada.
 * @param {string[]} selectedIds ids de WIPE_GROUPS marcados por el admin
 * @returns {{table: string, label: string, group: string}[]}
 */
export function buildWipePlan(selectedIds) {
  const chosen = new Set(Array.isArray(selectedIds) ? selectedIds : []);
  if (chosen.size === 0) throw new Error("Marca al menos un grupo de datos para borrar.");
  const labelByTable = new Map();
  const groupByTable = new Map();
  for (const g of WIPE_GROUPS) {
    for (const t of g.tables) {
      if (labelByTable.has(t.table)) throw new Error(`Tabla duplicada en los grupos: ${t.table}`);
      labelByTable.set(t.table, t.label);
      groupByTable.set(t.table, g.id);
    }
  }
  for (const id of chosen) {
    if (!WIPE_GROUPS.some((g) => g.id === id)) throw new Error(`Grupo desconocido: ${id}`);
  }
  return WIPE_DELETE_ORDER.filter((table) => chosen.has(groupByTable.get(table))).map((table) => ({
    table,
    label: labelByTable.get(table),
    group: groupByTable.get(table),
  }));
}

/** La confirmación escrita exige exactamente la palabra BORRAR (se admite en cualquier mayúscula y con espacios). */
export function validateWipeConfirmation(text) {
  return typeof text === "string" && text.trim().toUpperCase() === "BORRAR";
}

/** Texto legible de lo que se va a borrar, para el diálogo y para quedar en la copia. */
export function formatWipeSummary(plan, counts) {
  const parts = plan.map((t) => {
    const n = counts?.[t.table];
    return n === null || n === undefined ? t.label : `${n.toLocaleString("es-CU")} ${t.label}`;
  });
  const kept = "Se conservan: usuarios, gestores, almacenes, productos, stock actual, tasas y ajustes.";
  return `Se va a borrar: ${parts.join(", ")}. ${kept}`;
}

/** Cuenta las filas de cada tabla (head:true no baja datos). Falla suave: null = sin dato. */
export async function fetchTableCounts(sb, tables) {
  const out = {};
  for (const table of tables) {
    try {
      const { count, error } = await sb.from(table).select("id", { count: "exact", head: true });
      out[table] = error ? null : count;
    } catch {
      out[table] = null;
    }
  }
  return out;
}

/**
 * Borra las tablas EN ORDEN. Todas tienen columna id (uuid o texto), así que
 * `id IS NOT NULL` = todas las filas, sin leer nada. (NO usar .neq("id", null): PostgREST lo envía como la cadena "null" y falla en columnas uuid.) onProgress(done, total, table).
 */
export async function wipeTables(sb, tables, { onProgress } = {}) {
  const done = [];
  // Si falla a mitad, el error dice QUÉ ya se borró (no hay transacción: el borrado va tabla por tabla).
  const withDone = (msg) =>
    done.length ? `${msg} Ya se habían borrado: ${done.join(", ")}. La copia de seguridad descargada tiene todo.` : msg;
  for (let i = 0; i < tables.length; i++) {
    const { table } = tables[i];
    try {
      const { error } = await sb.from(table).delete().not("id", "is", null);
      if (error) throw error;
    } catch (err) {
      const msg = String(err?.message || err || "");
      if (/row-level security|permission denied|42501|violates/i.test(msg)) {
        const missing = WIPE_SQL_NEEDED.includes(table) ? table : "esta tabla";
        throw new Error(
          withDone(
            `La base rechazó borrar en ${missing} (falta la policy de v5.49.0). Pega el SQL de la sección de ayuda en Supabase y vuelve a intentarlo.`,
          ),
        );
      }
      throw new Error(withDone(`No se pudo borrar en ${table}: ${msg || "error desconocido"}`));
    }
    done.push(table);
    onProgress?.(i + 1, tables.length, table);
  }
  return done;
}

/** ¿La cola local tiene ventas pendientes de subir? El panel las cuenta para avisar. */
export function describePendingQueue(pending) {
  const n = Array.isArray(pending) ? pending.length : 0;
  if (n === 0) return "";
  return n === 1
    ? "Hay 1 venta sin sincronizar en este equipo: se borrará de la cola local con el resto."
    : `Hay ${n} ventas sin sincronizar en este equipo: se borrarán de la cola local con el resto.`;
}
