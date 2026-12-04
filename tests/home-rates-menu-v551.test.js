// =====================================================
// Tests v5.51.0 — Tasas del día vuelven al inicio + menú ☰ sin opciones técnicas
// =====================================================
// El negocio lo pidió en dos veces y se mezclaron los pedidos:
//   · v5.49.3 quitó la tarjeta «Tasas del día» del inicio — era un error de
//     interpretación: la tarjeta VUELVE (v5.51.0).
//   · Lo que había que sacar era del menú ☰ las opciones técnicas que
//     confundían al personal: «Conexión de datos (Supabase)», «Diagnóstico de
//     equipo (soporte)» y «Rendimiento (velocidad real)».
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(__dirname, "..");
const homeSrc = readFileSync(resolve(ROOT, "js/views/home.js"), "utf8");
const stylesSrc = readFileSync(resolve(ROOT, "css/styles.css"), "utf8");

describe("v5.51.0: tarjeta «Tasas del día» restaurada en el inicio", () => {
  it("el inicio pinta la tarjeta USD (sin euro desde v5.52.1) con su cálculo compartido", () => {
    expect(homeSrc).toContain("Tasas del día");
    expect(homeSrc).toContain("rate-card-usd");
    expect(homeSrc).not.toContain("rate-card-eur"); // el euro se quitó de la app
    // mismo cálculo que la cabecera del almacén (dashboard.js usa getHomeRates)
    expect(homeSrc).toContain("const rates = getHomeRates(state);");
    // fuente visible en cada tarjeta: real (elToque/api) o manual
    expect(homeSrc).toContain('r?.source === "api" || r?.source === "eltoque"');
    // chip de frescura de la tasa (v5.45.0) junto al título
    expect(homeSrc).toContain("rateAgeChipHtml(rateAgeMs(state.rates)");
  });

  it("el CSS de la tarjeta sigue disponible (grid y reutilización de .rate-card)", () => {
    expect(stylesSrc).toContain(".home-rates {");
    expect(stylesSrc).toContain(".rate-card {");
    expect(stylesSrc).toContain(".rate-card-usd {");
    expect(stylesSrc).toContain(".rate-card-eur {");
  });

  it("dashboard.js mantiene las tasas en la cabecera del almacén (no se toca)", () => {
    const dashSrc = readFileSync(resolve(ROOT, "js/views/dashboard.js"), "utf8");
    expect(dashSrc).toContain('from "./home.js"'); // importa getHomeRates
    expect(dashSrc).toContain("Tasas del día");
  });
});

describe("v5.51.0: menú ☰ del inicio sin opciones técnicas", () => {
  it("fuera «Conexión de datos (Supabase)», «Diagnóstico» y «Rendimiento»", () => {
    expect(homeSrc).not.toContain("Conexión de datos");
    expect(homeSrc).not.toContain("Diagnóstico de equipo");
    expect(homeSrc).not.toContain("Rendimiento (velocidad real)");
    expect(homeSrc).not.toContain('data-menu="conexion"');
    expect(homeSrc).not.toContain('data-menu="diagnostico"');
    expect(homeSrc).not.toContain('data-menu="rendimiento"');
    // y su código muerto se fue con ellas
    expect(homeSrc).not.toContain("function openConexionDialog");
    expect(homeSrc).not.toContain("function openTelemetryDialog");
    expect(homeSrc).not.toContain("openDiagnosticsDialog");
  });

  it("quedan las opciones del personal: tasas, instalar, tema, pantalla completa, actualizar", () => {
    expect(homeSrc).toContain('data-menu="rates"');
    expect(homeSrc).toContain('data-menu="rate-status"');
    expect(homeSrc).toContain('data-menu="instalar"');
    expect(homeSrc).toContain('data-menu="theme"');
    expect(homeSrc).toContain('data-menu="fullscreen"');
    expect(homeSrc).toContain("data-force-update");
  });
});
