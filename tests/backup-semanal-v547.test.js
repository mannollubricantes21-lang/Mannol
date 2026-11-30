// =====================================================
// v5.47.0 — Backup semanal (Fase 2 del plan): volcado con fecha y
// restauración ensayada. Tests de las partes PURAS del script (el script
// no toca la red al importarse) y de la existencia del workflow.
// =====================================================
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

import {
  RESTORE_ORDER,
  stripSensitive,
  buildBackupDoc,
  backupFileName,
} from "../scripts/backup-semanal.mjs";

const ROOT = resolve(__dirname, "..");

describe("backup semanal — partes puras", () => {
  it("quita los secretos: PIN en claro y token de elToque NO viajan", () => {
    expect(stripSensitive("settings", { id: "global", pin_code: "2611", pin_salt: "s", pin_hash: "h" }))
      .toEqual({ id: "global", pin_salt: "s", pin_hash: "h" });
    expect(stripSensitive("warehouses", { code: "VIB", pin: "2025", pin_salt: "s", pin_hash: "h" }))
      .toEqual({ code: "VIB", pin_salt: "s", pin_hash: "h" });
    expect(stripSensitive("rate_config", { id: "default", api_token: "secreto", markup_usd: 10 }))
      .toEqual({ id: "default", markup_usd: 10 });
    expect(stripSensitive("sales", { id: "s1", total_usd: 40 }).id).toBe("s1"); // resto intacto
  });

  it("buildBackupDoc arma meta con conteos y tablas limpias", () => {
    const doc = buildBackupDoc({
      settings: [{ id: "global", pin_code: "x", pin_salt: "s" }],
      warehouses: [{ id: "w1", code: "VIB" }],
    }, { generatedAt: "2026-11-30T08:00:00.000Z" });
    expect(doc.meta.app).toBe("MANNOL POS");
    expect(doc.meta.kind).toBe("backup");
    expect(doc.meta.generatedAt).toBe("2026-11-30T08:00:00.000Z");
    expect(doc.meta.tables.settings).toBe(1);
    expect(doc.tables.settings[0]).not.toHaveProperty("pin_code");
    expect(doc.tables.warehouses[0].code).toBe("VIB");
    expect(doc.tables.sales).toEqual([]); // las que no vinieron quedan vacías
    // TODA tabla del orden de restauración está presente en el documento
    for (const t of RESTORE_ORDER) expect(Array.isArray(doc.tables[t])).toBe(true);
  });

  it("backupFileName lleva la fecha (UTC)", () => {
    expect(backupFileName(new Date("2026-12-06T08:00:00Z"))).toBe("mannol-backup-2026-12-06.json");
    expect(backupFileName()).toMatch(/^mannol-backup-\d{4}-\d{2}-\d{2}\.json$/);
  });

  it("RESTORE_ORDER respeta las dependencias (padres antes que hijos)", () => {
    const idx = (t) => RESTORE_ORDER.indexOf(t);
    expect(idx("warehouses")).toBeLessThan(idx("settings")); // settings → warehouses
    expect(idx("products")).toBeLessThan(idx("stock"));
    expect(idx("products")).toBeLessThan(idx("sales"));
    expect(idx("warehouses")).toBeLessThan(idx("sales"));
    expect(idx("cards")).toBeLessThan(idx("card_movements"));
    expect(idx("warehouses")).toBeLessThan(idx("stock_transfers"));
    expect(idx("users")).toBeGreaterThan(-1); // y ninguna tabla famosa fuera
    expect(RESTORE_ORDER).not.toContain("pin_attempts"); // registro operativo
    expect(RESTORE_ORDER).not.toContain("web_vitals");
  });

  it("importar el script NO ejecuta la subida (guard de main)", () => {
    // Si el guard fallara, este import habría corrido main() sin secretos y
    // habría hecho process.exit(1) — llegar aquí ya es la prueba.
    expect(RESTORE_ORDER.length).toBeGreaterThan(15);
  });
});

describe("backup semanal — workflow y restauración", () => {
  const wfPath = resolve(ROOT, ".github/workflows/backup-semanal.yml");
  it("el workflow existe: cron semanal, artefacto y avisos de Telegram", () => {
    expect(existsSync(wfPath)).toBe(true);
    const wf = readFileSync(wfPath, "utf8");
    expect(wf).toMatch(/cron: '0 8 \* \* 0'/);
    expect(wf).toMatch(/node scripts\/backup-semanal\.mjs/);
    expect(wf).toMatch(/actions\/upload-artifact@v4/);
    expect(wf).toMatch(/retention-days: 90/);
    expect(wf).toMatch(/if: failure\(\)/);
    expect(wf).toMatch(/if: success\(\)/);
    expect(wf).toMatch(/TELEGRAM_BOT_TOKEN/);
    expect(wf).toMatch(/SUPABASE_SERVICE_ROLE_KEY/);
  });

  it("el script de restauración es idempotente (merge-duplicates) y ordenado", () => {
    const src = readFileSync(resolve(ROOT, "scripts/restaurar-backup.mjs"), "utf8");
    expect(src).toMatch(/merge-duplicates/);
    expect(src).toMatch(/RESTORE_ORDER/);
    expect(src).toMatch(/entorno limpio/); // instrucción de ensayo del plan
  });
});
