// Importa los datos exportados del Excel (CSV) a la base.
//
//   npm run db:seed                      → usa data/*.csv (o data/ejemplo/*.csv si no hay)
//   npm run db:seed -- --dir data/otro   → otra carpeta
//   npm run db:seed -- --reset           → borra todo antes de importar
//
// Archivos (todos opcionales):
//   movimientos.csv  fecha;mesResumen;[clase];detalle;categoria;tipo;medioPago;moneda;monto;tipoCambio;cuotaN;cuotasTotales;fuente
//                    Sin columna clase, se deduce de la categoría (Ingreso Fijo → Ingreso, S&P500 → Ahorro…).
//   ingresos.csv     mes;tipo;montoArs;detalle   (formato viejo: se carga como movimientos de clase Ingreso)
//   prestamos.csv    nombre;montoOriginal;tna;sistema;plazoCuotas;fechaPrimeraCuota;ivaInteres;cuotasPagadas;notas
//                    El cronograma se calcula. Las cuotas ya pagadas no generan gastos (ya están en el histórico).
// Separador "," o ";" (se detecta solo). Montos en formato AR o US. Fechas AAAA-MM-DD o DD/MM/AAAA.
// Valida TODO antes de escribir: si una fila tiene error, no se importa nada y se lista qué corregir.
//
// Usa `pg` directo (no el cliente Prisma) para poder correr con `node --experimental-strip-types`.

import "dotenv/config";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { validarMovimiento, matchCatalogo, TIPOS, SISTEMAS_AMORTIZACION, SIN_CATEGORIZAR, type MovimientoData } from "../lib/dominio.ts";
import { generarCronograma, type Sistema } from "../lib/prestamos.ts";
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

// ─── Lectura y validación ───────────────────────────────────

const args = process.argv.slice(2);
const reset = args.includes("--reset");
const dirArg = args.includes("--dir") ? args[args.indexOf("--dir") + 1] : null;
const ARCHIVOS = ["movimientos.csv", "ingresos.csv", "prestamos.csv"];
const dir = dirArg ?? (ARCHIVOS.some((f) => existsSync(join("data", f))) ? "data" : join("data", "ejemplo"));
const leer = (f: string) => (existsSync(join(dir, f)) ? parseCsv(readFileSync(join(dir, f), "utf8")) : null);

const errores: string[] = [];
const movs: MovimientoData[] = [];

(leer("movimientos.csv") ?? []).forEach((r, i) => {
  const v = validarMovimiento({
    fecha: fecha(r.fecha ?? ""),
    mesResumen: mes(r.mesResumen ?? ""),
    clase: r.clase || null,
    detalle: r.detalle,
    categoria: r.categoria,
    tipo: r.tipo || null,
    medioPago: r.medioPago,
    moneda: r.moneda,
    monto: r.monto,
    tipoCambio: r.tipoCambio,
    cuotaN: r.cuotaN,
    cuotasTotales: r.cuotasTotales,
    fuente: r.fuente,
  });
  if ("error" in v) errores.push(`movimientos.csv fila ${i + 2}: ${v.error}`);
  else movs.push(v.data);
});

(leer("ingresos.csv") ?? []).forEach((r, i) => {
  const m = mes(r.mes ?? "");
  const tipo = matchCatalogo(TIPOS, r.tipo) ?? "Fijo";
  if (!isMes(m)) return void errores.push(`ingresos.csv fila ${i + 2}: mes inválido`);
  const v = validarMovimiento({
    fecha: `${m}-01`,
    mesResumen: m,
    clase: "Ingreso",
    detalle: r.detalle || "Ingreso",
    categoria: tipo === "Fijo" ? "Ingreso Fijo" : "Ingreso Variable",
    tipo,
    medioPago: "Transferencia",
    moneda: "ARS",
    monto: r.montoArs,
    fuente: "ingresos.csv",
  });
  if ("error" in v) errores.push(`ingresos.csv fila ${i + 2}: ${v.error}`);
  else movs.push(v.data);
});

type PrestamoSeed = { nombre: string; monto: number; tna: number; sistema: Sistema; plazo: number; fecha: string; iva: boolean; pagadas: number; notas: string | null };
const prestamos: PrestamoSeed[] = [];

(leer("prestamos.csv") ?? []).forEach((r, i) => {
  const err = (m: string) => void errores.push(`prestamos.csv fila ${i + 2}: ${m}`);
  if (!r.nombre) return err("falta nombre");
  const monto = parseMonto(r.montoOriginal);
  if (monto == null || Number(monto) <= 0) return err("montoOriginal inválido");
  // TNA: acepta 0,77 · 77 · 77% (más de 1 se interpreta como porcentaje).
  const tnaRaw = (r.tna ?? "").replace("%", "").trim();
  const tnaNum = tnaRaw ? parseMonto(tnaRaw) : "0";
  if (tnaNum == null) return err("tna inválida");
  const tna = Number(tnaNum) > 1 ? Number(tnaNum) / 100 : Number(tnaNum);
  const sistema = matchCatalogo(SISTEMAS_AMORTIZACION, r.sistema || "Francés");
  if (!sistema) return err(`sistema desconocido (usar ${SISTEMAS_AMORTIZACION.join(", ")})`);
  const plazo = Number(r.plazoCuotas);
  if (!Number.isInteger(plazo) || plazo < 1 || plazo > 600) return err("plazoCuotas inválido");
  const f = fecha(r.fechaPrimeraCuota ?? "");
  if (!isFechaIso(f)) return err("fechaPrimeraCuota inválida");
  const pagadas = r.cuotasPagadas ? Number(r.cuotasPagadas) : 0;
  if (!Number.isInteger(pagadas) || pagadas < 0 || pagadas > plazo) return err("cuotasPagadas inválido");
  const iva = /^(s[ií]|true|1|x)$/i.test(r.ivaInteres ?? "");
  prestamos.push({ nombre: r.nombre, monto: Number(monto), tna, sistema, plazo, fecha: f, iva, pagadas, notas: r.notas || null });
});

if (existsSync(join(dir, "deuda.csv"))) {
  console.warn("Aviso: deuda.csv es del formato viejo y se ignora. Pasá los préstamos a prestamos.csv.");
}

console.log(`Carpeta: ${dir}`);
if (errores.length) {
  console.error(`\n${errores.length} fila(s) con error. No se importó nada:\n  ` + errores.join("\n  "));
  process.exit(1);
}

// ─── Escritura ──────────────────────────────────────────────

const client = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  const { rows: cuenta } = await client.query(`SELECT (SELECT count(*) FROM "Movimiento") + (SELECT count(*) FROM "Prestamo") AS n`);
  if (Number(cuenta[0].n) > 0 && !reset) {
    throw new Error("La base ya tiene datos. Corré con --reset para reemplazarlos (borra todo).");
  }
  if (reset) await client.query(`TRUNCATE "Movimiento", "PagoAnticipado", "CuotaPrestamo", "Prestamo"`);

  for (const m of movs) {
    await client.query(
      `INSERT INTO "Movimiento" (id, fecha, "mesResumen", clase, detalle, categoria, tipo, "medioPago", moneda, monto, "tipoCambio", "montoArs", "cuotaN", "cuotasTotales", fuente)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [randomUUID(), m.fecha, m.mesResumen, m.clase, m.detalle, m.categoria, m.tipo, m.medioPago, m.moneda, m.monto, m.tipoCambio, m.montoArs, m.cuotaN, m.cuotasTotales, m.fuente],
    );
  }
  for (const p of prestamos) {
    const id = randomUUID();
    await client.query(
      `INSERT INTO "Prestamo" (id, nombre, "montoOriginal", tna, sistema, "plazoCuotas", "fechaPrimeraCuota", "ivaInteres", notas, "updatedAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, now())`,
      [id, p.nombre, p.monto.toFixed(2), p.tna.toFixed(4), p.sistema, p.plazo, p.fecha, p.iva, p.notas],
    );
    const cuotas = generarCronograma({ monto: p.monto, tna: p.tna, sistema: p.sistema, plazo: p.plazo, primerVencimiento: p.fecha, ivaInteres: p.iva });
    for (const q of cuotas) {
      const pagada = q.numero <= p.pagadas;
      await client.query(
        `INSERT INTO "CuotaPrestamo" (id, "prestamoId", numero, vencimiento, capital, interes, otros, total, pagada, "fechaPago")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [randomUUID(), id, q.numero, q.vencimiento, q.capital.toFixed(2), q.interes.toFixed(2), q.otros.toFixed(2), q.total.toFixed(2), pagada, pagada ? q.vencimiento : null],
      );
    }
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
  const n = (c: string) => movs.filter((m) => m.clase === c).length;
  const sinCat = movs.filter((m) => m.categoria === SIN_CATEGORIZAR).length;
  console.log(`Importados: ${n("Gasto")} gastos, ${n("Ingreso")} ingresos, ${n("Ahorro")} de ahorro e inversión, ${prestamos.length} préstamo(s).`);
  if (sinCat) console.log(`Ojo: ${sinCat} movimiento(s) quedaron como "${SIN_CATEGORIZAR}" (categoría vacía o desconocida en el CSV).`);
}
