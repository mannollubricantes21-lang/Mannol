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
  it("sw.js SW_HASH estampado (v5.45.0: cambia en cada push con el workflow)", () => {
    const hash = read("sw.js").match(/const SW_HASH = "([^"]+)"/)[1];
    expect(hash).toMatch(/^dev$|^[0-9a-f]{7,12}$/);
    const vj = read("js/version.js").match(/APP_HASH = "([^"]+)"/)[1];
    expect(hash).toBe(vj); // el mismo hash en sw.js y version.js
  });
  it("?v= de los CSS en index.html y admin.html = versión", () => {
    for (const f of ["index.html", "admin.html"]) {
      const vs = [...read(f).matchAll(/\.css\?v=([\d.]+)/g)].map((m) => m[1]);
      expect(vs.length).toBeGreaterThan(0);
      vs.forEach((v) => expect(v).toBe(appVersion));
    }
  });
  it("scripts/bump-version.mjs estampa versión + hash (v5.45.0)", () => {
    const script = read("scripts/bump-version.mjs");
    expect(script).toContain("--auto");
    expect(script).toContain("APP_HASH");
    expect(script).toContain("SW_HASH");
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

describe("aviso de versión nueva a todos los equipos (v5.45.0)", () => {
  const banner = read("js/update-banner.js");
  const notice = read("js/components/update-notice.js");
  const team = read("js/views/team-status.js");
  it("update-banner publica el estado de actualización", () => {
    expect(banner).toContain("getUpdateState");
    expect(banner).toContain("subscribeUpdateState");
    expect(banner).toContain("recordUpdatePending");
    expect(banner).toContain("clearUpdatePending");
  });
  it("la pill global se monta en la app y en el admin", () => {
    expect(read("js/app.js")).toContain("mountUpdateNotice");
    expect(read("js/admin-app.js")).toContain("mountUpdateNotice");
    expect(notice).toContain("updateNoticeText");
  });
  it("«Estado del equipo» muestra la tarjeta de versión", () => {
    expect(team).toContain("Versión de la app");
    expect(team).toContain("applyUpdateNow");
  });
});
