"use server";

import { refresh } from "next/cache";
import { db, num } from "@/lib/db";
import { requireAuth } from "@/lib/session";
import { isMes } from "@/lib/meses";
import { parseMonto } from "@/lib/numeros";
import { CATEGORIAS_POR_CLASE } from "@/lib/categorias";
import { vigente } from "@/lib/presupuesto";

const PRESUPUESTABLES = new Set(CATEGORIAS_POR_CLASE.Gasto.map((c) => c.nombre));

/**
 * Guarda el presupuesto que rige desde `desdeMes`. Sólo escribe las categorías que cambian
 * respecto de lo que ya regía; si un valor vuelve a ser igual al anterior, borra la fila del mes.
 */
export async function guardarPresupuesto(desdeMes: string, montos: Record<string, string>): Promise<{ error?: string; cambios?: number }> {
  await requireAuth();
  if (!isMes(desdeMes)) return { error: "Mes inválido" };

  const nuevos: [string, number][] = [];
  for (const [categoria, raw] of Object.entries(montos ?? {})) {
    if (!PRESUPUESTABLES.has(categoria)) continue;
    const s = String(raw ?? "").trim();
    const v = s ? parseMonto(s) : "0";
    if (v == null) return { error: `Monto inválido en ${categoria}` };
    const n = Math.round(Number(v) * 100) / 100;
    if (!Number.isFinite(n) || n < 0) return { error: `Monto inválido en ${categoria}` };
    nuevos.push([categoria, n]);
  }

  const existentes = await db.presupuesto.findMany();
  const defs = existentes.map((r) => ({ categoria: r.categoria, desdeMes: r.desdeMes, monto: num(r.monto) }));
  const anteriores = defs.filter((d) => d.desdeMes < desdeMes);

  const ops = [];
  for (const [categoria, monto] of nuevos) {
    const actual = vigente(defs, categoria, desdeMes);
    if (Math.abs(actual - monto) < 0.005) continue;
    const previo = vigente(anteriores, categoria, desdeMes);
    if (Math.abs(previo - monto) < 0.005) {
      ops.push(db.presupuesto.deleteMany({ where: { categoria, desdeMes } }));
    } else {
      ops.push(
        db.presupuesto.upsert({
          where: { categoria_desdeMes: { categoria, desdeMes } },
          create: { categoria, desdeMes, monto: monto.toFixed(2) },
          update: { monto: monto.toFixed(2) },
        }),
      );
    }
  }
  if (ops.length) await db.$transaction(ops);
  refresh();
  return { cambios: ops.length };
}
