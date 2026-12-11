// =====================================================
// Tests v5.53.0 — Escáner: el lector nativo ya no es el
// único motor (un teléfono dejó de leer los QR y otro sí)
// =====================================================
// Regresión: createEngine() devolvía el nativo (BarcodeDetector) siempre
// que existiera, aunque no trajera qr_code o dejara de devolver códigos —
// la cámara quedaba abierta sin leer nada y ZXing nunca se intentaba.
// Ahora: sin qr_code se salta al ZXing; si el nativo no lee nada en 4 s
// cambia solo al respaldo; y hay botón «Otro lector» para cambiar a mano.
// Además la cámara vuelve a 720p (lo que funcionaba antes de la v5.50.0).
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { openScanner } from "../js/barcode-scanner.js";

const ROOT = resolve(__dirname, "..");
const scannerSrc = readFileSync(resolve(ROOT, "js/barcode-scanner.js"), "utf8");

describe("v5.53.0: escáner con cambio de motor", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    document.documentElement.classList.remove("scanner-open");
  });

  it("la cámara se pide a 720p ideal (no 1080p)", () => {
    expect(scannerSrc).toContain('width: { ideal: 1280 }, height: { ideal: 720 }');
    expect(scannerSrc).not.toContain("width: { ideal: 1920 }");
  });

  it("el nativo se salta si no trae qr_code (los productos son QR)", () => {
    expect(scannerSrc).toContain('if (!supported.includes("qr_code")) return null;');
  });

  it("si el nativo no lee nada en 4 s, cambia solo a ZXing", () => {
    expect(scannerSrc).toContain("NATIVE_NO_DETECT_SWITCH_MS = 4000");
    expect(scannerSrc).toContain("switchEngine()");
    expect(scannerSrc).toContain('engine?.kind === "native"');
  });

  it("el reintento con imagen invertida de ZXing no es en todos los fotogramas", () => {
    expect(scannerSrc).toContain("ZXING_INVERT_EVERY = 3");
    expect(scannerSrc).toContain("frameNo % ZXING_INVERT_EVERY !== 0");
  });

  it("hay botón «Otro lector» en el escáner y no rompe sin cámara", () => {
    const scanner = openScanner({ title: "Escanear prueba", onCode: () => {} });
    const dlg = document.querySelector("dialog.scanner-overlay");
    const btn = dlg.querySelector(".scanner-engine");
    expect(btn).not.toBeNull();
    expect(btn.textContent).toContain("Otro lector");
    // Sin cámara ni stream, tocarlo no debe romper el escáner.
    btn.dispatchEvent(new Event("click", { bubbles: true }));
    expect(document.querySelector("dialog.scanner-overlay")).not.toBeNull();
    scanner.close();
    expect(document.querySelector("dialog.scanner-overlay")).toBeNull();
  });
});
