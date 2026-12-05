"use server";

import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/session";
import { isFechaIso, mesActual, toDbDate } from "@/lib/meses";
import { parseMonto } from "@/lib/numeros";
import { parseTna } from "@/lib/format";
import { matchCatalogo, TIPOS_DEUDA } from "@/lib/dominio";

export type DeudaInput = Record<
  "acreedor" | "tipoDeuda" | "saldoArs" | "saldoUsd" | "tna" | "cuotaMinima" | "cuotasRestantes" | "fechaFinEstimada" | "notas",
  string
>;

function validar(i: DeudaInput) {
  const acreedor = i.acreedor.trim().slice(0, 120);
  if (!acreedor) return { error: "Falta el acreedor" } as const;
  const tipoDeuda = matchCatalogo(TIPOS_DEUDA, i.tipoDeuda) ?? "A confirmar";

  const opt = (raw: string, label: string) => {
    if (!raw.trim()) return { v: null };
    const p = parseMonto(raw);
    return p == null ? { error: `${label} inválido` } : { v: p };
  };
  const saldoArs = opt(i.saldoArs, "Saldo ARS");
  const saldoUsd = opt(i.saldoUsd, "Saldo USD");
  const cuotaMinima = opt(i.cuotaMinima, "Cuota mínima");
  for (const x of [saldoArs, saldoUsd, cuotaMinima]) if ("error" in x) return { error: x.error } as const;

  const tna = parseTna(i.tna);
  if (tna === "invalido") return { error: "TNA inválida (ej.: 77 o 77%)" } as const;

  let cuotasRestantes: number | null = null;
  if (i.cuotasRestantes.trim()) {
    cuotasRestantes = Number(i.cuotasRestantes);
    if (!Number.isInteger(cuotasRestantes) || cuotasRestantes < 0) return { error: "Cuotas restantes inválidas" } as const;
  }
  const fecha = i.fechaFinEstimada.trim();
  if (fecha && !isFechaIso(fecha)) return { error: "Fecha de fin inválida" } as const;

  return {
    data: {
      acreedor,
      tipoDeuda,
      saldoArs: (saldoArs as { v: string | null }).v,
      saldoUsd: (saldoUsd as { v: string | null }).v,
      tna: tna == null ? null : tna.toFixed(4),
      cuotaMinima: (cuotaMinima as { v: string | null }).v,
      cuotasRestantes,
      fechaFinEstimada: fecha ? toDbDate(fecha) : null,
      notas: i.notas.trim().slice(0, 1000) || null,
    },
  } as const;
}

/** Guarda la foto del mes actual (una por deuda y mes) para comparar el mes que viene. */
async function snapshot(deudaId: string, d: { saldoArs: string | null; saldoUsd: string | null; tna: string | null }) {
  const mes = mesActual();
  const data = { saldoArs: d.saldoArs, saldoUsd: d.saldoUsd, tna: d.tna };
  await db.deudaHistorial.upsert({
    where: { deudaId_mes: { deudaId, mes } },
    create: { deudaId, mes, ...data },
    update: data,
  });
}

export async function crearDeuda(input: DeudaInput): Promise<{ error?: string }> {
  await requireAuth();
  const r = validar(input);
  if ("error" in r) return { error: r.error };
  const d = await db.deuda.create({ data: r.data });
  await snapshot(d.id, r.data);
  refresh();
  return {};
}

export async function actualizarDeuda(id: string, input: DeudaInput): Promise<{ error?: string }> {
  await requireAuth();
  const r = validar(input);
  if ("error" in r) return { error: r.error };
  await db.deuda.update({ where: { id: String(id) }, data: r.data });
  await snapshot(String(id), r.data);
  refresh();
  return {};
}

export async function borrarDeuda(id: string): Promise<void> {
  await requireAuth();
  await db.deuda.deleteMany({ where: { id: String(id) } });
  refresh();
}
