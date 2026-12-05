"use server";

import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/session";
import { toDbDate } from "@/lib/meses";
import { expandirCuotas, validarMovimiento, type MovimientoData, type MovimientoInput } from "@/lib/dominio";

export type MovFormState = { error?: string; ok?: number; creados?: number };

function toDb(d: MovimientoData) {
  return { ...d, fecha: toDbDate(d.fecha) };
}

function inputFrom(fd: FormData): MovimientoInput {
  const g = (k: string) => {
    const v = fd.get(k);
    return v == null ? null : String(v);
  };
  return {
    fecha: g("fecha") ?? "",
    mesResumen: g("mesResumen") ?? "",
    detalle: g("detalle") ?? "",
    categoria: g("categoria"),
    tipo: g("tipo") ?? "",
    medioPago: g("medioPago") ?? "",
    moneda: g("moneda") ?? "",
    monto: g("monto") ?? "",
    tipoCambio: g("tipoCambio"),
    cuotaN: g("cuotaN"),
    cuotasTotales: g("cuotasTotales"),
    fuente: g("fuente"),
  };
}

export async function crearMovimiento(_prev: MovFormState, fd: FormData): Promise<MovFormState> {
  await requireAuth();
  const r = validarMovimiento(inputFrom(fd));
  if ("error" in r) return { error: r.error };
  const filas = fd.get("generarCuotas") === "on" ? expandirCuotas(r.data) : [r.data];
  await db.movimiento.createMany({ data: filas.map(toDb) });
  refresh();
  return { ok: Date.now(), creados: filas.length };
}

export async function actualizarMovimiento(id: string, input: MovimientoInput): Promise<{ error?: string }> {
  await requireAuth();
  const r = validarMovimiento(input);
  if ("error" in r) return { error: r.error };
  await db.movimiento.update({ where: { id: String(id) }, data: toDb(r.data) });
  refresh();
  return {};
}

export async function borrarMovimiento(id: string): Promise<void> {
  await requireAuth();
  await db.movimiento.deleteMany({ where: { id: String(id) } });
  refresh();
}
