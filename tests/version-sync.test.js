// La versión vive en 4 sitios; si se desincronizan, el SW no detecta cambios o el CSS queda viejo.
// Se cambian todos juntos con: npm run bump -- X.Y.Z
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(__dirname, "..");
const read = (f) => readFileSync(resolve(ROOT, f), "utf8");
const appVersion = read("js/version.js").match(/APP_VERSION = "([^"]+)"/)[1];

describe("versión sincronizada", () => {
  it("package.json = js/version.js", () => {
    expect(JSON.parse(read("package.json")).version).toBe(appVersion);
  });
  it("sw.js SW_STAMP = versión (hace que sw.js cambie en cada release)", () => {
    expect(read("sw.js").match(/const SW_STAMP = "([^"]+)"/)[1]).toBe(appVersion);
  });
  it("?v= de los CSS en index.html y admin.html = versión", () => {
    for (const f of ["index.html", "admin.html"]) {
      const vs = [...read(f).matchAll(/\.css\?v=([\d.]+)/g)].map((m) => m[1]);
      expect(vs.length).toBeGreaterThan(0);
      vs.forEach((v) => expect(v).toBe(appVersion));
    }
  });
});

describe("auto-actualización (v5.44)", () => {
  const sw = read("sw.js");
  const banner = read("js/update-banner.js");
  it("el precache salta la caché HTTP", () => expect(sw).toContain('cache: "reload"'));
  it("el SW se registra sin caché HTTP", () => expect(banner).toContain('updateViaCache: "none"'));
  it("activa solo el SW nuevo cuando es seguro", () => {
    expect(banner).toContain("applyUpdateWhenSafe");
    expect(banner).toContain("isSafeToReload");
  });
  it("revisa al volver a primer plano y al recuperar internet", () => {
    expect(banner).toContain('visibilityState === "visible"');
    expect(banner).toContain('"online"');
  });
});
