// Importa los datos exportados del Excel (CSV) a la base.
//
//   npm run db:seed                      → usa data/*.csv (o data/ejemplo/*.csv si no hay)
//   npm run db:seed -- --dir data/otro   → otra carpeta
//   npm run db:seed -- --reset           → borra todo antes de importar
//
// Archivos (todos opcionales): movimientos.csv, deuda.csv, ingresos.csv.
// Separador "," o ";" (se detecta solo). Montos en formato AR o US. Fechas AAAA-MM-DD o DD/MM/AAAA.
// Valida TODO antes de escribir: si una fila tiene error, no se importa nada y se lista qué corregir.
//
// Usa `pg` directo (no el cliente Prisma) para poder correr con `node --experimental-strip-types`.

import "dotenv/config";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { validarMovimiento, matchCatalogo, TIPOS, TIPOS_DEUDA, SIN_CATEGORIZAR } from "../lib/dominio.ts";
import { parseMonto } from "../lib/numeros.ts";
import { isMes, isFechaIso } from "../lib/meses.ts";

// ─── CSV ────────────────────────────────────────────────────

function parseCsv(text: string): Record<string, string>[] {
  text = text.replace(/^﻿/, "");
  const firstLine = text.slice(0, text.indexOf("\n") >>> 0);
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const [header, ...data] = rows.filter((r) => r.some((c) => c.trim()));
  if (!header) return [];
  const keys = header.map((h) => h.trim());
  return data.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

/** "03/11/2026" → "2026-11-03"; "2026-11-03" queda igual. */
function fecha(raw: string): string {
  const m = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (!m) return raw.slice(0, 10);
  const y = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

/** "2026-11", "11/2026", "2026-11-01", "01/11/2026" → "2026-11". */
function mes(raw: string): string {
  const s = raw.trim();
  if (/^\d{4}-\d{1,2}$/.test(s)) {
    const [y, m] = s.split("-");
    return `${y}-${m.padStart(2, "0")}`;
  }
  const mmYYYY = s.match(/^(\d{1,2})[/-](\d{4})$/);
  if (mmYYYY) return `${mmYYYY[2]}-${mmYYYY[1].padStart(2, "0")}`;
  return fecha(s).slice(0, 7);
}

// ─── Main ───────────────────────────────────────────────────

const args = process.argv.slice(2);
const reset = args.includes("--reset");
const dirArg = args.includes("--dir") ? args[args.indexOf("--dir") + 1] : null;
const dir = dirArg ?? (["movimientos.csv", "deuda.csv", "ingresos.csv"].some((f) => existsSync(join("data", f))) ? "data" : join("data", "ejemplo"));
const leer = (f: string) => (existsSync(join(dir, f)) ? parseCsv(readFileSync(join(dir, f), "utf8")) : null);

const errores: string[] = [];

const movs = (leer("movimientos.csv") ?? []).map((r, i) => {
  const v = validarMovimiento({
    fecha: fecha(r.fecha ?? ""),
    mesResumen: mes(r.mesResumen ?? ""),
    detalle: r.detalle,
    categoria: r.categoria,
    tipo: r.tipo,
    medioPago: r.medioPago,
    moneda: r.moneda,
    monto: r.monto,
    tipoCambio: r.tipoCambio,
    cuotaN: r.cuotaN,
    cuotasTotales: r.cuotasTotales,
    fuente: r.fuente,
  });
  if ("error" in v) {
    errores.push(`movimientos.csv fila ${i + 2}: ${v.error}`);
    return null;
  }
  return v.data;
});

const deudas = (leer("deuda.csv") ?? []).map((r, i) => {
  const err = (m: string) => (errores.push(`deuda.csv fila ${i + 2}: ${m}`), null);
  if (!r.acreedor) return err("falta acreedor");
  const opt = (k: string) => (r[k] ? parseMonto(r[k]) : null);
  for (const k of ["saldoArs", "saldoUsd", "cuotaMinima"]) if (r[k] && parseMonto(r[k]) == null) return err(`${k} inválido`);
  // TNA: acepta 0,77 · 77 · 77% (más de 1 se interpreta como porcentaje).
  const tnaRaw = (r.tna ?? "").replace("%", "").trim();
  let tna = tnaRaw ? parseMonto(tnaRaw) : null;
  if (tnaRaw && tna == null) return err("tna inválida");
  if (tna != null && Number(tna) > 1) tna = (Number(tna) / 100).toFixed(4);
  const fin = r.fechaFinEstimada ? fecha(r.fechaFinEstimada) : null;
  if (fin && !isFechaIso(fin)) return err("fechaFinEstimada inválida");
  return {
    acreedor: r.acreedor,
    tipoDeuda: matchCatalogo(TIPOS_DEUDA, r.tipoDeuda) ?? "A confirmar",
    saldoArs: opt("saldoArs"),
    saldoUsd: opt("saldoUsd"),
    tna,
    cuotaMinima: opt("cuotaMinima"),
    cuotasRestantes: r.cuotasRestantes ? Number(r.cuotasRestantes) : null,
    fechaFinEstimada: fin,
    notas: r.notas || null,
  };
});

const ingresos = (leer("ingresos.csv") ?? []).map((r, i) => {
  const m = mes(r.mes ?? "");
  const tipo = matchCatalogo(TIPOS, r.tipo) ?? "Fijo";
  const monto = parseMonto(r.montoArs);
  if (!isMes(m)) return (errores.push(`ingresos.csv fila ${i + 2}: mes inválido`), null);
  if (monto == null) return (errores.push(`ingresos.csv fila ${i + 2}: montoArs inválido`), null);
  return { mes: m, tipo, montoArs: monto, detalle: r.detalle || null };
});

console.log(`Carpeta: ${dir}`);
if (errores.length) {
  console.error(`\n${errores.length} fila(s) con error. No se importó nada:\n  ` + errores.join("\n  "));
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  const { rows: cuenta } = await client.query(
    `SELECT (SELECT count(*) FROM "Movimiento") + (SELECT count(*) FROM "Deuda") + (SELECT count(*) FROM "IngresoMensual") AS n`,
  );
  if (Number(cuenta[0].n) > 0 && !reset) {
    throw new Error("La base ya tiene datos. Corré con --reset para reemplazarlos (borra todo).");
  }
  if (reset) await client.query(`TRUNCATE "Movimiento", "DeudaHistorial", "Deuda", "IngresoMensual"`);

  for (const m of movs) {
    if (!m) continue;
    await client.query(
      `INSERT INTO "Movimiento" (id, fecha, "mesResumen", detalle, categoria, tipo, "medioPago", moneda, monto, "tipoCambio", "montoArs", "cuotaN", "cuotasTotales", fuente)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [randomUUID(), m.fecha, m.mesResumen, m.detalle, m.categoria, m.tipo, m.medioPago, m.moneda, m.monto, m.tipoCambio, m.montoArs, m.cuotaN, m.cuotasTotales, m.fuente],
    );
  }
  const mesHoy = new Date().toISOString().slice(0, 7);
  for (const d of deudas) {
    if (!d) continue;
    const id = randomUUID();
    await client.query(
      `INSERT INTO "Deuda" (id, acreedor, "tipoDeuda", "saldoArs", "saldoUsd", tna, "cuotaMinima", "cuotasRestantes", "fechaFinEstimada", notas, "updatedAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, now())`,
      [id, d.acreedor, d.tipoDeuda, d.saldoArs, d.saldoUsd, d.tna, d.cuotaMinima, d.cuotasRestantes, d.fechaFinEstimada, d.notas],
    );
    await client.query(`INSERT INTO "DeudaHistorial" (id, "deudaId", mes, "saldoArs", "saldoUsd", tna) VALUES ($1,$2,$3,$4,$5,$6)`, [
      randomUUID(), id, mesHoy, d.saldoArs, d.saldoUsd, d.tna,
    ]);
  }
  for (const i of ingresos) {
    if (!i) continue;
    await client.query(`INSERT INTO "IngresoMensual" (id, mes, tipo, "montoArs", detalle) VALUES ($1,$2,$3,$4,$5)`, [
      randomUUID(), i.mes, i.tipo, i.montoArs, i.detalle,
    ]);
  }
  await client.query("COMMIT");
} catch (e) {
  await client.query("ROLLBACK");
  console.error(`\nError: ${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}

if (!process.exitCode) {
  const sinCat = movs.filter((m) => m?.categoria === SIN_CATEGORIZAR).length;
  console.log(`Importados: ${movs.length} movimientos, ${deudas.length} deudas, ${ingresos.length} ingresos.`);
  if (sinCat) console.log(`Ojo: ${sinCat} movimiento(s) quedaron como "${SIN_CATEGORIZAR}" (categoría vacía o desconocida en el CSV).`);
}
