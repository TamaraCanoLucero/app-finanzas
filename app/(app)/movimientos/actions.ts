"use server";

import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/session";
import { toDbDate } from "@/lib/meses";
import { expandirCuotas, validarMovimiento, type MovimientoData, type MovimientoInput } from "@/lib/dominio";

function toDb(d: MovimientoData) {
  return { ...d, fecha: toDbDate(d.fecha) };
}

export type RegistroResult = { error?: string; ids?: string[] };

/** Alta desde la carga rápida. Con `generarCuotas` crea una fila por cuota (regla #1). */
export async function registrarMovimiento(input: MovimientoInput & { generarCuotas?: boolean }): Promise<RegistroResult> {
  await requireAuth();
  const r = validarMovimiento(input);
  if ("error" in r) return { error: r.error };
  const filas = input.generarCuotas ? expandirCuotas(r.data) : [r.data];
  const creados = await db.$transaction(filas.map((f) => db.movimiento.create({ data: toDb(f), select: { id: true } })));
  refresh();
  return { ids: creados.map((c) => c.id) };
}

/** "Deshacer" del aviso de guardado. */
export async function deshacerRegistro(ids: string[]): Promise<void> {
  await requireAuth();
  await db.movimiento.deleteMany({ where: { id: { in: ids.map(String) }, cuotaPrestamoId: null, pagoAnticipadoId: null } });
  refresh();
}

export async function actualizarMovimiento(id: string, input: MovimientoInput): Promise<{ error?: string }> {
  await requireAuth();
  const actual = await db.movimiento.findUnique({ where: { id: String(id) } });
  if (!actual) return { error: "El movimiento ya no existe" };
  if (actual.cuotaPrestamoId || actual.pagoAnticipadoId) return { error: "Este movimiento viene de Préstamos: editalo desde ahí." };
  const r = validarMovimiento(input);
  if ("error" in r) return { error: r.error };
  await db.movimiento.update({ where: { id: String(id) }, data: toDb(r.data) });
  refresh();
  return {};
}

export async function borrarMovimiento(id: string): Promise<{ error?: string }> {
  await requireAuth();
  const actual = await db.movimiento.findUnique({ where: { id: String(id) } });
  if (actual?.cuotaPrestamoId || actual?.pagoAnticipadoId) return { error: "Este movimiento viene de Préstamos: desmarcá la cuota o borrá el pago desde ahí." };
  await db.movimiento.deleteMany({ where: { id: String(id) } });
  refresh();
  return {};
}
