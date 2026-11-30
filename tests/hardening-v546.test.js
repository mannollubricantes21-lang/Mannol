import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// v5.46.0 — Fase 1 del plan de mejoras: Checks de endurecimiento estáticos.
// Si alguien reintroduce el PIN de fábrica, abre la escritura de tasas a
// cualquier usuario o desconecta la puerta de tests del CI, esta suite falla.

const ROOT = resolve(__dirname, "..");
const read = (p) => readFileSync(resolve(ROOT, p), "utf8");

describe("endurecimiento v5.46 — SQL", () => {
  const sqlRaw = read("supabase/instalar.sql");
  // Solo DDL: sin líneas de comentario (ahí SÍ se documenta el porqué del cambio)
  const sql = sqlRaw.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");

  it("nadie vuelve a crear el PIN de fábrica '2025' como default", () => {
    expect(sql).not.toMatch(/default\s+'2025'/i);
  });

  it("settings.pin_code es nullable (migración presente para bases existentes)", () => {
    expect(sql).toMatch(/alter table public\.settings alter column pin_code drop not null/i);
    // la definición de la tabla ya no es NOT NULL
    const i = sql.indexOf("create table if not exists public.settings");
    expect(i).toBeGreaterThanOrEqual(0);
    const head = sql.slice(i, i + 600);
    expect(head).toMatch(/pin_code text,/);
    expect(head).not.toMatch(/pin_code text not null/);
  });

  it("rates solo se escribe con is_admin() (insert y update)", () => {
    expect(sql).not.toMatch(/create policy "rates_write_authed"/);
    expect(sql).not.toMatch(/create policy "rates_update_authed"/);
    // la policy de escritura exige admin, no solo usuario activo
    expect(sql).toMatch(/create policy "rates_write_admin" on public\.rates\s*\n\s*for insert to authenticated with check \(public\.is_admin\(\)\)/);
    expect(sql).toMatch(/create policy "rates_update_admin" on public\.rates\s*\n\s*for update to authenticated using \(public\.is_admin\(\)\) with check \(public\.is_admin\(\)\)/);
    // y ninguna policy de rates vuelve a usar solo is_active_user()
    const ratesBlock = sql.slice(sql.indexOf("create table if not exists public.rates"));
    expect(ratesBlock).not.toMatch(/create policy "rates_[^"]*" on public\.rates[^;]*is_active_user/);
  });

  it("el script sigue siendo idempotente (drop policy if exists antes de cada create)", () => {
    const creates = sql.match(/create policy "rates_(write|update)_admin"[^;]*;/g) || [];
    expect(creates.length).toBeGreaterThanOrEqual(2); // definición base + sección v5.46
    for (const c of creates) {
      const before = sql.slice(Math.max(0, sql.indexOf(c) - 300), sql.indexOf(c));
      expect(before).toMatch(/drop policy if exists/);
    }
  });
});

describe("endurecimiento v5.46 — CI/CD", () => {
  it("existe un workflow de tests que ejecuta vitest", () => {
    const wf = read(".github/workflows/tests.yml");
    expect(wf).toMatch(/npx vitest run/);
    expect(wf).toMatch(/pull_request/);
  });

  it("el bump de versión tiene la puerta de tests delante", () => {
    const wf = read(".github/workflows/version-bump.yml");
    expect(wf).toMatch(/needs: tests/);
    expect(wf).toMatch(/npx vitest run/);
    // el stamp solo corre si los tests pasaron (o si es bump manual documentado)
    expect(wf).toMatch(/needs\.tests\.result == 'success' \|\| github\.event_name == 'workflow_dispatch'/);
  });

  it("el workflow de la tasa avisa por Telegram cuando falla", () => {
    const wf = read(".github/workflows/tasa-eltoque.yml");
    expect(wf).toMatch(/if: failure\(\)/);
    expect(wf).toMatch(/sendMessage/);
    expect(wf).toMatch(/TELEGRAM_BOT_TOKEN/);
  });
});

describe("endurecimiento v5.46 — PIN en la UI", () => {
  it("ninguna vista anuncia más el PIN de fábrica como 'por defecto'", () => {
    expect(read("js/views/settings.js")).not.toMatch(/PIN por defecto: 2025/i);
    const admin = read("js/views/admin.js");
    expect(admin).not.toMatch(/placeholder="2025"/);
    // los dos diálogos (cambiar PIN y alta/edición de almacén) rechazan 2025
    expect((admin.match(/ya no se permite: elige otro/g) || []).length).toBeGreaterThanOrEqual(2);
  });

  it("el PIN global vacío no se simula como 2025 en el panel de ajustes", () => {
    const db = read("js/db.js");
    const adminFn = db.slice(db.indexOf("export async function getSettingsAdmin"));
    const body = adminFn.slice(0, adminFn.indexOf("/**", 10) === -1 ? 2200 : adminFn.indexOf("/**", 10));
    expect(body).toMatch(/merged\.pinCode = ""/);
  });

  it("la copia de seguridad no transporta PIN ni token", () => {
    const backup = read("js/backup.js");
    expect(backup).toMatch(/NUNCA incluye pin_code/);
    const db = read("js/db.js");
    const extras = db.slice(db.indexOf("export async function listBackupExtras"));
    expect(extras).not.toMatch(/pin_code|pin_salt|pin_hash|api_token/);
  });
});
