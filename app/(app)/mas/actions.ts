"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { SESSION_COOKIE } from "@/lib/auth";
import { requireAuth } from "@/lib/session";
import { db } from "@/lib/db";
import { fromDbDate, toDbDate } from "@/lib/meses";
import { parseCsv, fechaCsv, mesCsv } from "@/lib/csv";
import { validarMovimiento, type MovimientoData } from "@/lib/dominio";

export async function cerrarSesion(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export type ImportResult = { errores?: string[]; importados?: number; repetidos?: number };

const clave = (m: { fecha: string; mesResumen: string; detalle: string; montoArs: string; cuotaN: number | null }) =>
  [m.fecha, m.mesResumen, m.detalle.toLowerCase(), Number(m.montoArs).toFixed(2), m.cuotaN ?? ""].join("|");

/**
 * Importa movimientos desde un CSV (mismas columnas que data/movimientos.csv).
 * Valida todo antes de escribir; si una fila falla no se importa nada.
 * Las filas idénticas a un movimiento ya cargado se saltean, así se puede importar dos veces sin duplicar.
 */
export async function importarMovimientos(texto: string): Promise<ImportResult> {
  await requireAuth();
  const filas = parseCsv(String(texto ?? ""));
  if (filas.length === 0) return { errores: ["No encontré filas. La primera línea tiene que ser el encabezado."] };
  if (filas.length > 3000) return { errores: ["Máximo 3000 filas por vez."] };

  const errores: string[] = [];
  const datos: MovimientoData[] = [];
  filas.forEach((r, i) => {
    const v = validarMovimiento({
      fecha: fechaCsv(r.fecha ?? ""),
      mesResumen: mesCsv(r.mesResumen ?? ""),
      clase: r.clase || null,
      detalle: r.detalle ?? "",
      categoria: r.categoria,
      tipo: r.tipo || null,
      medioPago: r.medioPago ?? "",
      moneda: r.moneda || "ARS",
      monto: r.monto ?? "",
      tipoCambio: r.tipoCambio,
      cuotaN: r.cuotaN,
      cuotasTotales: r.cuotasTotales,
      fuente: r.fuente || "Importado",
    });
    if ("error" in v) errores.push(`Fila ${i + 2}: ${v.error}`);
    else datos.push(v.data);
  });
  if (errores.length) return { errores: errores.slice(0, 30) };

  const meses = [...new Set(datos.map((d) => d.mesResumen))];
  const existentes = await db.movimiento.findMany({
    where: { mesResumen: { in: meses } },
    select: { fecha: true, mesResumen: true, detalle: true, montoArs: true, cuotaN: true },
  });
  const ya = new Set(existentes.map((e) => clave({ ...e, fecha: fromDbDate(e.fecha), montoArs: e.montoArs.toString() })));
  const nuevos = datos.filter((d) => {
    const k = clave(d);
    if (ya.has(k)) return false;
    ya.add(k);
    return true;
  });
  if (nuevos.length) await db.movimiento.createMany({ data: nuevos.map((d) => ({ ...d, fecha: toDbDate(d.fecha) })) });
  refresh();
  return { importados: nuevos.length, repetidos: datos.length - nuevos.length };
}
