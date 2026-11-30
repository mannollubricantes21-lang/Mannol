// =====================================================
// v5.47.0 — Los errores de JavaScript SUBEN a Supabase (Fase 2 del plan)
// El anillo local de error-report.js ahora encola y sube por lotes a la
// tabla error_log (Admin → Errores). La subida NUNCA molesta al flujo:
// si falla, el error queda en el equipo y se reintenta.
// =====================================================
import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const { uploadMock } = vi.hoisted(() => ({ uploadMock: vi.fn(async () => true) }));
vi.mock("../js/db.js", () => ({ uploadErrorEntries: uploadMock }));

import {
  recordError,
  flushPending,
  getPendingErrorCount,
  clearErrorLog,
  getRecentErrors,
} from "../js/error-report.js";
import { APP_VERSION } from "../js/version.js";

const ROOT = resolve(__dirname, "..");
const PENDING_KEY = "mannol-error-pending-v1";
const pendingInLS = () => JSON.parse(localStorage.getItem(PENDING_KEY) || "[]");

describe("subida de errores a Supabase (v5.47)", () => {
  beforeEach(() => {
    localStorage.clear();
    clearErrorLog();
    uploadMock.mockClear();
    uploadMock.mockResolvedValue(true);
  });

  it("recordError encola con versión del app y dedupe consecutivo", () => {
    recordError(new Error("boom"), "runtime", "app.js", 10);
    recordError(new Error("boom"), "runtime", "app.js", 10);
    expect(getPendingErrorCount()).toBe(1);
    const [e] = pendingInLS();
    expect(e.count).toBe(2);
    expect(e.message).toBe("boom");
    expect(e.appVersion).toBe(APP_VERSION); // viene de js/version.js
    expect(getRecentErrors().at(-1).message).toBe("boom");
  });

  it("flushPending sube por lotes y vacía la cola de pendientes", async () => {
    for (let i = 0; i < 25; i++) recordError(new Error(`err-${i}`), "runtime", "", 0);
    expect(getPendingErrorCount()).toBe(25);
    const { sent, left } = await flushPending();
    expect(sent).toBe(25);
    expect(left).toBe(0);
    expect(getPendingErrorCount()).toBe(0);
    // lotes de 20 máximo
    expect(uploadMock.mock.calls.every((c) => c[0].length <= 20)).toBe(true);
  });

  it("si la subida falla, los errores SIGUEN en el equipo para reintentar", async () => {
    uploadMock.mockResolvedValue(false);
    recordError(new Error("offline"), "promise", "", 0);
    const { sent, left } = await flushPending();
    expect(sent).toBe(0);
    expect(left).toBe(1);
    expect(getPendingErrorCount()).toBe(1);
  });

  it("sin pendientes, flushPending no toca nada", async () => {
    const r = await flushPending();
    expect(r).toEqual({ sent: 0, left: 0 });
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("clearErrorLog borra también los pendientes de subida", () => {
    recordError(new Error("x"), "runtime", "", 0);
    expect(getPendingErrorCount()).toBe(1);
    clearErrorLog();
    expect(getPendingErrorCount()).toBe(0);
    expect(pendingInLS()).toEqual([]);
  });

  it("la tabla error_log queda protegida: inserta cualquiera, lee solo admin", () => {
    const sql = readFileSync(resolve(ROOT, "supabase/instalar.sql"), "utf8");
    expect(sql).toMatch(/create table if not exists public\.error_log/);
    expect(sql).toMatch(/create policy "error_log_insert_anyone" on public\.error_log\s*\n\s*for insert to anon, authenticated/);
    expect(sql).toMatch(/create policy "error_log_admin_read" on public\.error_log\s*\n\s*for select to authenticated using \(public\.is_admin\(\)\)/);
    expect(sql).not.toMatch(/create policy "error_log_[^"]*" on public\.error_log\s*\n\s*for select to anon/);
  });

  it("el panel Admin → Errores existe y está en el menú", () => {
    const panel = readFileSync(resolve(ROOT, "js/views/error-panel.js"), "utf8");
    const admin = readFileSync(resolve(ROOT, "js/views/admin.js"), "utf8");
    expect(panel).toMatch(/mountErrorPanel/);
    expect(admin).toMatch(/id: "errores", label: "Errores"/);
    // v5.48.0: el panel se importa dinámicamente (carga diferida, Fase 3)
    expect(admin).toMatch(/const \{ mountErrorPanel \} = await import\("\.\/error-panel\.js"\)/);
  });
});
