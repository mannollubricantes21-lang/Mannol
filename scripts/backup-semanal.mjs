#!/usr/bin/env node
// =====================================================
// v5.47.0 — BACKUP SEMANAL (Fase 2 del plan: «hay un volcado semanal con
// fecha y una restauración ensayada»)
// =====================================================
// Corre en GitHub Actions (backup-semanal.yml, domingos 08:00 UTC) con los
// mismos secretos que el workflow de la tasa: SUPABASE_URL +
// SUPABASE_SERVICE_ROLE_KEY (service role salta RLS y lee TODAS las tablas).
//
// Qué hace:
//   1. Exporta cada tabla por la REST API (paginado) — SOLO datos de negocio.
//   2. Quita los secretos que no deben viajar: settings.pin_code,
//      warehouses.pin (PIN en claro) y rate_config.api_token. Los pares
//      pin_salt/pin_hash SÍ viajan: con ellos los logins por PIN siguen
//      funcionando tras una restauración.
//   3. Guarda el JSON en Supabase Storage (bucket privado «backups», con
//      fecha en el nombre) y lo deja en backups/ para el artefacto de Actions.
//
// Restaurar: scripts/restaurar-backup.mjs <archivo.json>
// (ensaya la restauración una vez en entorno limpio antes de confiar, como
// pide el plan).
// =====================================================
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Orden de restauración: primero lo que otros tables referencian
// (settings → warehouses; stock/sales → productos y almacenes; etc.)
export const RESTORE_ORDER = [
  "rate_config", "rates", "warehouses", "settings", "users", "managers",
  "cards", "categories", "subcategories", "brands", "products",
  "stock", "stock_movements", "sales", "commission_payouts",
  "transfer_requests", "daily_closures", "card_movements",
  "stock_transfers", "seller_payouts",
];

const PAGE = 5000;

/** Quita los secretos que NO deben viajar en el volcado. Puro. */
export function stripSensitive(table, row) {
  const out = { ...row };
  if (table === "settings") delete out.pin_code; // el PIN en claro no viaja
  if (table === "warehouses") delete out.pin;
  if (table === "rate_config") delete out.api_token;
  return out;
}

/** Nombre de archivo con fecha (UTC). Puro. */
export function backupFileName(date = new Date()) {
  const d = date.toISOString().slice(0, 10);
  return `mannol-backup-${d}.json`;
}

/** Arma el documento del backup. Puro. */
export function buildBackupDoc(tablesByRows, { generatedAt = new Date().toISOString() } = {}) {
  const tables = {};
  const counts = {};
  for (const t of RESTORE_ORDER) {
    const rows = tablesByRows[t] || [];
    tables[t] = rows.map((r) => stripSensitive(t, r));
    counts[t] = rows.length;
  }
  return { meta: { app: "MANNOL POS", kind: "backup", generatedAt, tables: counts }, tables };
}

function env() {
  const url = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !key) {
    console.error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY (secrets del repo).");
    process.exit(1);
  }
  return { url, key };
}

const headers = (key) => ({
  apikey: key,
  Authorization: `Bearer ${key}`,
  Accept: "application/json",
});

async function exportTable(url, key, table) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const res = await fetch(`${url}/rest/v1/${table}?select=*&limit=${PAGE}&offset=${from}`, { headers: headers(key) });
    if (!res.ok) throw new Error(`${table}: HTTP ${res.status} ${await res.text().catch(() => "")}`);
    const page = await res.json();
    if (!Array.isArray(page)) throw new Error(`${table}: respuesta sin filas`);
    rows.push(...page);
    if (page.length < PAGE) break;
    if (from > 2_000_000) throw new Error(`${table}: demasiado grande, revisar paginado`); // cinturón
  }
  return rows;
}

async function ensureBucket(url, key) {
  const res = await fetch(`${url}/storage/v1/bucket`, {
    method: "POST",
    headers: { ...headers(key), "Content-Type": "application/json" },
    body: JSON.stringify({ id: "backups", name: "backups", public: false, file_size_limit: 52428800 }),
  });
  // 400 «already exists» está bien; otros errores también se toleran: el
  // bucket puede haberse creado a mano con otra configuración.
  if (!res.ok) console.warn(`bucket backups: HTTP ${res.status} (¿ya existe? seguimos)`);
}

async function uploadToStorage(url, key, fileName, doc) {
  const res = await fetch(`${url}/storage/v1/object/backups/${fileName}`, {
    method: "POST",
    headers: { ...headers(key), "Content-Type": "application/json", "x-upsert": "true" },
    body: JSON.stringify(doc),
  });
  if (!res.ok && res.status !== 409) {
    throw new Error(`Storage: HTTP ${res.status} ${await res.text().catch(() => "")}`);
  }
}

async function main() {
  const { url, key } = env();
  const tables = {};
  for (const t of RESTORE_ORDER) {
    const rows = await exportTable(url, key, t);
    tables[t] = rows;
    console.log(`  ${t}: ${rows.length} fila(s)`);
  }
  const doc = buildBackupDoc(tables);
  const fileName = backupFileName();

  const outDir = resolve(ROOT, "backups");
  mkdirSync(outDir, { recursive: true });
  const outPath = resolve(outDir, fileName);
  writeFileSync(outPath, JSON.stringify(doc));
  const kb = Math.round((JSON.stringify(doc).length || 0) / 1024);

  await ensureBucket(url, key);
  await uploadToStorage(url, key, fileName, doc);
  console.log(`Backup OK: ${fileName} (${kb} KB) → Storage «backups» + artefacto de Actions`);
}

// Solo corre si lo invocan directo (los tests importan las funciones puras)
const isMain = (() => {
  try {
    return !!process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
  } catch {
    return false;
  }
})();
if (isMain) {
  main().catch((err) => {
    console.error("Backup semanal FALLÓ:", err?.message || err);
    process.exit(1);
  });
}
