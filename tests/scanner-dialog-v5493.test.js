// =====================================================
// Tests v5.49.3 — El escáner de códigos de barras es un <dialog> nativo
// =====================================================
// Antes era un <div> con z-index 3000: los modales de la app usan
// <dialog>.showModal() de ui.js, que vive en la «top layer» del navegador,
// POR ENCIMA de cualquier z-index. Al abrir el lector desde «Nuevo / Editar
// producto» (un modal) se quedaba por detrás y no dejaba usarlo.
// Ahora el escáner es también un <dialog> y comparte esa misma top layer:
// la última que se abre siempre queda delante del modal que lo llamó.
// jsdom no implementa showModal() → aquí corre el fallback (atributo open),
// el mismo que usa ui.js; el camino nativo se cubre con el test de código.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { openScanner, canUseCamera } from "../js/barcode-scanner.js";

const ROOT = resolve(__dirname, "..");
const scannerSrc = readFileSync(resolve(ROOT, "js/barcode-scanner.js"), "utf8");
const css = readFileSync(resolve(ROOT, "css/mobile-ux.css"), "utf8");

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("v5.49.3: escáner como <dialog> nativo", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    document.documentElement.classList.remove("scanner-open");
  });

  it("openScanner crea un <dialog> visible (fallback jsdom) y close() lo deja limpio", () => {
    const scanner = openScanner({ title: "Escanear prueba", onCode: () => {} });
    const dlg = document.querySelector("dialog.scanner-overlay");
    expect(dlg).toBeInstanceOf(HTMLDialogElement);
    expect(dlg.hasAttribute("open")).toBe(true); // polyfill: sin showModal() en jsdom
    expect(dlg.getAttribute("aria-label")).toBe("Escanear prueba");
    expect(document.documentElement.classList.contains("scanner-open")).toBe(true);
    scanner.close();
    expect(document.querySelector("dialog.scanner-overlay")).toBeNull();
    expect(document.documentElement.classList.contains("scanner-open")).toBe(false);
  });

  it("Escape cierra SOLO el escáner (y deja la página sin la clase scanner-open)", () => {
    openScanner({ onCode: () => {} });
    expect(document.querySelector("dialog.scanner-overlay")).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(document.querySelector("dialog.scanner-overlay")).toBeNull();
    expect(document.documentElement.classList.contains("scanner-open")).toBe(false);
  });

  it("sin cámara (jsdom), ofrece escribir el código a mano y ese código llega a onCode", async () => {
    expect(canUseCamera()).toBe(false);
    const onCode = vi.fn((code) => ({ ok: true, message: `leído ${code}` }));
    openScanner({ onCode });
    await tick(); // el arranque de la cámara es asíncrono
    const dlg = document.querySelector("dialog.scanner-overlay");
    const form = dlg.querySelector(".scanner-manual");
    expect(form.hidden).toBe(false); // aparece el formulario manual
    const input = form.querySelector("input");
    input.value = "ABC123";
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await tick();
    expect(onCode).toHaveBeenCalledWith("ABC123", "manual");
  });

  it("el código abre con showModal() cuando existe, y el CSS resetea el estilo UA del dialog", () => {
    expect(scannerSrc).toContain('document.createElement("dialog")');
    expect(scannerSrc).toContain("showModal()");
    // Reset UA: margin: 0 — sin él, margin:auto + inset:0 encoge la caja del video
    expect(css).toMatch(/dialog\.scanner-overlay\s*\{[^}]*margin:\s*0/);
    expect(css).toContain("dialog.scanner-overlay::backdrop");
  });
});
