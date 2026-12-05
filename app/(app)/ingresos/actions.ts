"use server";

import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/session";
import { isMes } from "@/lib/meses";
import { parseMonto } from "@/lib/numeros";
import { matchCatalogo, TIPOS } from "@/lib/dominio";

export type IngresoState = { error?: string; ok?: number };

export async function crearIngreso(_prev: IngresoState, fd: FormData): Promise<IngresoState> {
  await requireAuth();
  const mes = String(fd.get("mes") ?? "");
  if (!isMes(mes)) return { error: "Mes inválido" };
  const tipo = matchCatalogo(TIPOS, fd.get("tipo"));
  if (!tipo) return { error: "Tipo inválido" };
  const montoArs = parseMonto(String(fd.get("montoArs") ?? ""));
  if (montoArs == null) return { error: "Monto inválido" };
  const detalle = String(fd.get("detalle") ?? "").trim().slice(0, 200) || null;
  await db.ingresoMensual.create({ data: { mes, tipo, montoArs, detalle } });
  refresh();
  return { ok: Date.now() };
}

export async function borrarIngreso(id: string): Promise<void> {
  await requireAuth();
  await db.ingresoMensual.deleteMany({ where: { id: String(id) } });
  refresh();
}
