// =====================================================
// Tests v5.49.0 — Reinicio de datos de operación
// La lógica pura de js/data-reset.js: grupos, orden seguro de borrado,
// validación de la confirmación y resumen. El panel visual solo reúne
// estas piezas; aquí va la red que evita un borrado equivocado.
// =====================================================
import { describe, it, expect, vi } from "vitest";
import {
  WIPE_GROUPS,
  WIPE_DELETE_ORDER,
  WIPE_SQL_NEEDED,
  buildWipePlan,
  validateWipeConfirmation,
  formatWipeSummary,
  fetchTableCounts,
  wipeTables,
  describePendingQueue,
} from "../js/data-reset.js";

const ALL_TABLES = WIPE_GROUPS.flatMap((g) => g.tables.map((t) => t.table));
const CONFIG_TABLES = ["users", "settings", "rates", "rate_config", "warehouses", "products", "categories", "subcategories", "brands", "stock", "managers"];

describe("grupos del reinicio (js/data-reset.js)", () => {
  it("cada tabla aparece en UN solo grupo y todas están en el orden seguro", () => {
    expect(new Set(ALL_TABLES).size).toBe(ALL_TABLES.length);
    for (const t of ALL_TABLES) expect(WIPE_DELETE_ORDER).toContain(t);
    expect(WIPE_DELETE_ORDER.length).toBe(ALL_TABLES.length);
  });

  it("ningún grupo toca tablas de configuración ni el inventario", () => {
    for (const t of ALL_TABLES) expect(CONFIG_TABLES).not.toContain(t);
    expect(ALL_TABLES).toContain("sales");
    expect(ALL_TABLES).toContain("commission_payouts");
  });

  it("los grupos con riesgo de dinero van marcados como danger y desmarcados por defecto", () => {
    const tarjetas = WIPE_GROUPS.find((g) => g.id === "tarjetas");
    expect(tarjetas.danger).toBe(true);
    expect(tarjetas.defaultOn).toBe(false);
  });
});

describe("buildWipePlan", () => {
  it("devuelve las tablas de los grupos marcados EN EL ORDEN SEGURO", () => {
    const plan = buildWipePlan(["ventas", "comisiones"]);
    const tables = plan.map((t) => t.table);
    const ordered = tables.filter((t) => WIPE_DELETE_ORDER.indexOf(t) >= 0);
    expect(tables).toEqual([...new Set(ordered)].sort((a, b) => WIPE_DELETE_ORDER.indexOf(a) - WIPE_DELETE_ORDER.indexOf(b)));
    expect(tables).toContain("sales");
    expect(tables).not.toContain("cards"); // grupo tarjetas NO marcado
  });

  it("las tarjetas solo entran si el admin marca el grupo peligroso", () => {
    const plan = buildWipePlan(["tarjetas"]);
    expect(plan.map((t) => t.table)).toEqual(["card_movements", "cards"]);
  });

  it("sin selección lanza con mensaje claro; ids desconocidos también", () => {
    expect(() => buildWipePlan([])).toThrow(/al menos un grupo/);
    expect(() => buildWipePlan(["no-existe"])).toThrow(/desconocido/);
  });
});

describe("validateWipeConfirmation", () => {
  it("acepta BORRAR en cualquier mayúscula y con espacios", () => {
    expect(validateWipeConfirmation("BORRAR")).toBe(true);
    expect(validateWipeConfirmation("  borrar ")).toBe(true);
    expect(validateWipeConfirmation("Borrar")).toBe(true);
  });
  it("rechaza cualquier otra cosa", () => {
    expect(validateWipeConfirmation("")).toBe(false);
    expect(validateWipeConfirmation("BORRAR ")).toBe(true);
    expect(validateWipeConfirmation("borrar todo")).toBe(false);
    expect(validateWipeConfirmation("si")).toBe(false);
    expect(validateWipeConfirmation(null)).toBe(false);
    expect(validateWipeConfirmation(undefined)).toBe(false);
  });
});

describe("formatWipeSummary", () => {
  it("incluye los conteos y lo que se conserva", () => {
    const plan = buildWipePlan(["ventas"]);
    const txt = formatWipeSummary(plan, { sales: 1234, daily_closures: 56 });
    expect(txt).toMatch(/1[.,\s]234 ventas/); // separador de miles según el ICU del entorno
    expect(txt).toMatch(/56 cierres de caja/);
    expect(txt).toMatch(/Se conservan/);
    expect(txt).toMatch(/stock actual/);
  });
  it("sin conteo usa solo la etiqueta", () => {
    const txt = formatWipeSummary([{ table: "sales", label: "ventas" }], {});
    expect(txt).toMatch(/Se va a borrar: ventas/);
  });
});

describe("describePendingQueue", () => {
  it("avisa con la cantidad de ventas locales sin sincronizar", () => {
    expect(describePendingQueue([])).toBe("");
    expect(describePendingQueue([{ id: "a" }])).toMatch(/1 venta sin sincronizar/);
    expect(describePendingQueue([{ id: "a" }, { id: "b" }, { id: "c" }])).toMatch(/3 ventas sin sincronizar/);
    expect(describePendingQueue(undefined)).toBe("");
  });
});

describe("wipeTables con Supabase simulado", () => {
  // Cliente mínimo: from(table).delete().not("id","is",null) → se registra la llamada
  function fakeSb(failOn = null) {
    const calls = [];
    return {
      calls,
      from(table) {
        return {
          delete() {
            return {
              not(_col, _op, _v) {
                if (_op !== "is" || _v !== null) return Promise.resolve({ error: { message: "filtro inesperado" } });
                calls.push(table);
                if (failOn === table) return Promise.resolve({ error: { message: "new row violates row-level security policy" } });
                return Promise.resolve({ error: null });
              },
            };
          },
        };
      },
    };
  }

  it("borra en orden y reporta progreso tabla por tabla", async () => {
    const sb = fakeSb();
    const plan = buildWipePlan(["ventas", "comisiones"]);
    const onProgress = vi.fn();
    const done = await wipeTables(sb, plan, { onProgress });
    expect(done).toEqual(plan.map((t) => t.table));
    // las liquidaciones de comisión ANTES que las ventas (orden FK)
    expect(sb.calls.indexOf("commission_payouts")).toBeLessThan(sb.calls.indexOf("sales"));
    expect(sb.calls.indexOf("daily_closures")).toBeLessThan(sb.calls.indexOf("sales"));
    expect(onProgress).toHaveBeenCalledTimes(plan.length);
    expect(onProgress).toHaveBeenLastCalledWith(plan.length, plan.length, "sales");
  });

  it("un fallo de RLS explica el SQL de una sola vez y NO borra lo que sigue", async () => {
    const sb = fakeSb("daily_closures");
    const plan = buildWipePlan(["ventas"]);
    await expect(wipeTables(sb, plan)).rejects.toThrow(/policy de v5.49.0/);
    expect(sb.calls).toEqual(["daily_closures"]); // se detiene: sales nunca se tocó
  });

  it("si falla a mitad, el error lista lo que ya se borró", async () => {
    const sb = fakeSb("sales");
    const plan = buildWipePlan(["ventas"]);
    await expect(wipeTables(sb, plan)).rejects.toThrow(/Ya se habían borrado: daily_closures/);
  });

  it("un error genérico nombra la tabla culpable", async () => {
    const sb = { from: () => ({ delete: () => ({ not: () => Promise.resolve({ error: { message: "network timeout" } }) }) }) };
    await expect(wipeTables(sb, buildWipePlan(["ventas"]))).rejects.toThrow(/daily_closures/);
  });
});

describe("fetchTableCounts con Supabase simulado", () => {
  it("cuenta con head:true y falla suave (null) si una tabla no está", async () => {
    const sb = {
      from(table) {
        if (table === "sales") return { select: () => Promise.resolve({ count: 42, error: null }) };
        return { select: () => Promise.resolve({ count: null, error: { message: "relation does not exist" } }) };
      },
    };
    const counts = await fetchTableCounts(sb, ["sales", "web_vitals"]);
    expect(counts).toEqual({ sales: 42, web_vitals: null });
  });
});

describe("cierre de la v5.49: las 5 tablas sin policy vieja están en el SQL de una vez", () => {
  it("WIPE_SQL_NEEDED cubre exactamente las tablas que necesitaban policy", () => {
    expect(new Set(WIPE_SQL_NEEDED)).toEqual(new Set(["daily_closures", "transfer_requests", "stock_movements", "web_vitals", "pin_attempts"]));
    // y ninguna tabla del reinicio quedó fuera del SQL salvo las que ya tenían delete admin
    const withOldPolicy = ALL_TABLES.filter((t) => !WIPE_SQL_NEEDED.includes(t));
    expect(withOldPolicy.sort()).toEqual(["card_movements", "cards", "commission_payouts", "error_log", "sales", "seller_payouts", "stock_transfers"]);
  });
});
