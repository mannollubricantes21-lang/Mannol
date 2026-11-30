#!/usr/bin/env node
// =====================================================
// v5.47.0 — RESTAURAR un backup generado por backup-semanal.mjs
// =====================================================
// Uso:  node scripts/restaurar-backup.mjs backups/mannol-backup-2026-12-06.json
// Requiere SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (del entorno o .env cargado).
//
// Ensáyalo UNA VEZ en un entorno limpio antes de confiar (criterio del plan):
//   1. Proyecto nuevo en Supabase → SQL Editor → pegar TODO supabase/instalar.sql.
//   2. Exportar los secretos y correr este script con el archivo del backup.
//   3. Entrar a la app con un usuario restaurado y revisar ventas/stock/tasas.
//
// Notas:
//  · Upsert idempotente (merge-duplicates): se puede repetir sin duplicar.
//  · Los PIN en claro NO viajan en el backup (pin_code/pin a null): los
//    logins por PIN funcionan con pin_salt/pin_hash; si algún almacén solo
//    tenía el PIN viejo sin hash, el admin debe volver a fijarle el PIN.
//  · pin_attempts y web_vitals NO se restauran (son registro operativo).
// =====================================================
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { RESTORE_ORDER } from "./backup-semanal.mjs";

const url = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const file = process.argv[2];

if (!url || !key) {
  console.error("Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
if (!file) {
  console.error("Uso: node scripts/restaurar-backup.mjs <archivo.json>");
  process.exit(1);
}

const doc = JSON.parse(readFileSync(resolve(process.cwd(), file), "utf8"));
if (doc?.meta?.kind !== "backup" || !doc.tables) {
  console.error("El archivo no parece un backup de MANNOL POS.");
  process.exit(1);
}

const missing = Object.keys(doc.tables).filter((t) => !RESTORE_ORDER.includes(t));
if (missing.length > 0) console.warn(`(tablas del backup desconocidas, se omiten: ${missing.join(", ")})`);

let totalRows = 0;
for (const table of RESTORE_ORDER) {
  const rows = doc.tables[table];
  if (!Array.isArray(rows) || rows.length === 0) {
    console.log(`  ${table}: 0 fila(s) — nada que restaurar`);
    continue;
  }
  const res = await fetch(`${url}/rest/v1/${table}?on_conflict=id`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    console.error(`  ${table}: HTTP ${res.status} ${await res.text().catch(() => "")}`);
    console.error("La restauración SE DETUVO aquí. Revisa la tabla y vuelve a correr (es idempotente).");
    process.exit(1);
  }
  totalRows += rows.length;
  console.log(`  ${table}: ${rows.length} fila(s) restauradas`);
}

const sinHash = (doc.tables.warehouses || []).filter((w) => w && !w.pin_hash && !w.pin_salt).map((w) => w.code).filter(Boolean);
console.log(`Restauración OK: ${totalRows} fila(s) en ${RESTORE_ORDER.length} tablas.`);
if (sinHash.length > 0) {
  console.warn(`ATENCIÓN: estos almacenes vinieron sin hash de PIN — vuelve a fijarles el PIN desde Admin: ${sinHash.join(", ")}`);
}
