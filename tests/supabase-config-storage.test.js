// =====================================================
// Tests v5.39.5 — mejoras de configuración y de release:
//  · #1 credenciales: el trío get/save/clear de la config Supabase en
//    localStorage y sus validaciones.
//  · #3 CACHE_VERSION automático: sw.js deriva el nombre de caché de la
//    versión de la app y se registra como módulo ES (nada de "vNN" a mano).
// =====================================================
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { resolve, dirname } from "node:path";

import {
  getStoredSupabaseConfig,
  saveStoredSupabaseConfig,
  clearStoredSupabaseConfig,
  SUPABASE_CONFIG_STORAGE_KEY,
} from "../js/supabase.js";

const ROOT = resolve(__dirname, "..");

describe("config de Supabase en este equipo (v5.39.5)", () => {
  beforeEach(() => {
    clearStoredSupabaseConfig();
  });

  it("guarda y recupera la configuración", () => {
    expect(saveStoredSupabaseConfig("https://mi-proy.supabase.co", "sb_publishable_abc")).toBe(true);
    const cfg = getStoredSupabaseConfig();
    expect(cfg).toEqual({ url: "https://mi-proy.supabase.co", anonKey: "sb_publishable_abc" });
  });

  it("clear deja el equipo sin configuración", () => {
    saveStoredSupabaseConfig("https://mi-proy.supabase.co", "k");
    expect(clearStoredSupabaseConfig()).toBe(true);
    expect(getStoredSupabaseConfig()).toBeNull();
    expect(localStorage.getItem(SUPABASE_CONFIG_STORAGE_KEY)).toBeNull();
  });

  it("una config incompleta se lee como null (no rompe la app)", () => {
    localStorage.setItem(SUPABASE_CONFIG_STORAGE_KEY, JSON.stringify({ url: "https://x.supabase.co" }));
    expect(getStoredSupabaseConfig()).toBeNull();
    localStorage.setItem(SUPABASE_CONFIG_STORAGE_KEY, "no-es-json");
    expect(getStoredSupabaseConfig()).toBeNull();
  });
});

describe("CACHE_VERSION derivado de la versión (v5.39.5)", () => {
  const sw = readFileSync(resolve(ROOT, "sw.js"), "utf8");
  const banner = readFileSync(resolve(ROOT, "js/update-banner.js"), "utf8");

  it("sw.js importa la versión única de la verdad y no tiene versión a mano", () => {
    expect(sw).toContain('import { APP_VERSION, APP_BUILD } from "./js/version.js"');
    // v5.45.0: la caché lleva también el hash del build (cambia en cada push)
    expect(sw).toContain("`mannol-pos-${APP_VERSION}(${APP_BUILD})-${SW_HASH}`");
    expect(sw).toMatch(/const SW_HASH = "[^"]+"/);
    expect(sw).not.toMatch(/mannol-pos-supabase-v\d+/); // ya no hay contador manual
  });

  it("el registro del SW usa type: module (requisito de SW-E module)", () => {
    expect(banner).toContain('type: "module"');
  });
});

describe("config de Supabase en el repo (v5.44)", () => {
  // GitHub Pages sirve js/supabase-config.js directamente (no hay paso de build),
  // así que DEBE estar en git. Lo que no puede haber es una clave privada.
  it("js/supabase-config.js está en git y no está en .gitignore", () => {
    // Solo se consulta git si este directorio ES el repo (tiene .git propio):
    // probado dentro de otro repo (p. ej. el zip descomprimido en una carpeta
    // que cuelga de un repo) git respondería contra el repo de arriba.
    let out = "js/supabase-config.js"; // sin .git (zip) basta con que el archivo exista
    try {
      if (existsSync(resolve(ROOT, ".git"))) {
        out = execSync("git ls-files js/supabase-config.js", { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
      }
    } catch {}
    expect(out).toBe("js/supabase-config.js");
    expect(existsSync(resolve(ROOT, "js/supabase-config.js"))).toBe(true);
    const ignore = readFileSync(resolve(ROOT, ".gitignore"), "utf8");
    expect(ignore.split("\n").some((l) => l.trim() === "js/supabase-config.js")).toBe(false);
  });

  it("solo lleva la clave publishable/anon (nunca service_role ni sb_secret)", () => {
    // se ignoran los comentarios (el archivo explica qué NO subir)
    const cfg = readFileSync(resolve(ROOT, "js/supabase-config.js"), "utf8").replace(/^\s*\/\/.*$/gm, "");
    expect(cfg).not.toMatch(/service_role|sb_secret_/);
    expect(cfg).toMatch(/sb_publishable_|eyJ/);
  });
});
