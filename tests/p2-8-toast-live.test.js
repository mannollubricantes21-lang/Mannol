// =====================================================
// Tests v5.40.1 — Cierre P2-8 (SC 4.1.2): anuncios de estado
// =====================================================
// La auditoría marcó P2-8 como «DYNAMIC TEST REQUIRED»: confirmar que los
// toasts se anuncian (región live) y qué pasa con unhandledrejection.
// Lo automatizable: markup de la región live en index.html, contenido que
// se anuncia al insertar un toast, y el contrato del error global (se
// graba en el anillo SIN toastear — evita tormentas de avisos con la red
// offline). El anuncio real con lector de pantalla queda protocolizado en
// docs/protocolo-lector-pantalla.md (manual: VoiceOver/NVDA).
import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { toast } from "../js/ui.js";
import { setupErrorReporting, getRecentErrors, clearErrorLog } from "../js/error-report.js";

const INDEX = readFileSync(resolve(__dirname, "../index.html"), "utf8");

describe("P2-8 · región live de toasts (index.html)", () => {
  it("el contenedor declara role=status + aria-live=polite", () => {
    const m = INDEX.match(/<div id="toast-container"[^>]*>/);
    expect(m).toBeTruthy();
    expect(m[0]).toContain('role="status"');
    expect(m[0]).toContain('aria-live="polite"');
  });
});

describe("P2-8 · el toast inserta su texto en la región live", () => {
  beforeEach(() => {
    document.body.innerHTML = `<div id="toast-container" role="status" aria-live="polite"></div>`;
  });

  it("toast() agrega el mensaje (con tipo) como contenido anunciado", () => {
    toast("Venta guardada", "success");
    toast("Sin conexión", "error");
    const container = document.getElementById("toast-container");
    const textos = [...container.querySelectorAll(".toast span")].map((s) => s.textContent);
    expect(textos).toContain("Venta guardada");
    expect(textos).toContain("Sin conexión");
    // estado con texto además de color (regla del lote B3)
    expect(container.querySelectorAll(".toast-success, .toast-error").length).toBe(2);
  });

  it("el toast se retira solo tras duration (el anuncio es transitorio)", () => {
    vi.useFakeTimers();
    try {
      toast("aviso", "info", 3000);
      expect(document.querySelectorAll(".toast").length).toBe(1);
      // toast() usa dos timers anidados: animación a 3000 y remove a 3200
      vi.advanceTimersByTime(3300);
      expect(document.querySelectorAll(".toast").length).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("P2-8 · contrato del error global: se graba, no toastea", () => {
  beforeEach(() => {
    document.body.innerHTML = `<div id="toast-container" role="status" aria-live="polite"></div>`;
    clearErrorLog();
    setupErrorReporting();
  });

  it("unhandledrejection → queda en el anillo (kind promise)", () => {
    const e = new Event("unhandledrejection");
    e.reason = new Error("supabase caído");
    window.dispatchEvent(e);
    const log = getRecentErrors();
    expect(log.some((r) => r.kind === "promise" && r.message.includes("supabase caído"))).toBe(true);
  });

  it("window error → queda en el anillo (kind error)", () => {
    const e = new Event("error");
    e.message = "TypeError: x is not a function";
    window.dispatchEvent(e);
    expect(getRecentErrors().some((r) => r.kind === "error")).toBe(true);
  });

  it("los rechazos globales NO insertan toasts (sin tormenta de avisos)", () => {
    const e = new Event("unhandledrejection");
    e.reason = new Error("fallo de red offline");
    window.dispatchEvent(e);
    expect(document.querySelectorAll("#toast-container .toast").length).toBe(0);
  });
});
