import "server-only";
import { db, num, numOrNull } from "@/lib/db";
import { fromDbDate, addMeses, mesLargo } from "@/lib/meses";
import { pesos, porcentaje } from "@/lib/format";
import { ordenAvalancha } from "@/lib/avalancha";

// ─── Movimientos ────────────────────────────────────────────

export type MovimientoRow = {
  id: string;
  fecha: string;
  mesResumen: string;
  detalle: string;
  categoria: string;
  tipo: string;
  medioPago: string;
  moneda: string;
  monto: string;
  tipoCambio: string | null;
  montoArs: number;
  cuotaN: number | null;
  cuotasTotales: number | null;
  fuente: string | null;
};

export type FiltroMov = { mes?: string; categoria?: string; moneda?: string };

export async function getMovimientos(f: FiltroMov): Promise<MovimientoRow[]> {
  const rows = await db.movimiento.findMany({
    where: {
      ...(f.mes ? { mesResumen: f.mes } : {}),
      ...(f.categoria ? { categoria: f.categoria } : {}),
      ...(f.moneda ? { moneda: f.moneda } : {}),
    },
    orderBy: [{ mesResumen: "desc" }, { fecha: "desc" }, { createdAt: "desc" }],
    take: 2000,
  });
  return rows.map((r) => ({
    id: r.id,
    fecha: fromDbDate(r.fecha),
    mesResumen: r.mesResumen,
    detalle: r.detalle,
    categoria: r.categoria,
    tipo: r.tipo,
    medioPago: r.medioPago,
    moneda: r.moneda,
    monto: r.monto.toString(),
    tipoCambio: r.tipoCambio?.toString() ?? null,
    montoArs: num(r.montoArs),
    cuotaN: r.cuotaN,
    cuotasTotales: r.cuotasTotales,
    fuente: r.fuente,
  }));
}

/** Meses (mesResumen) con datos en movimientos o ingresos, del más nuevo al más viejo. */
export async function getMesesConDatos(): Promise<string[]> {
  const [m, i] = await Promise.all([
    db.movimiento.findMany({ distinct: ["mesResumen"], select: { mesResumen: true } }),
    db.ingresoMensual.findMany({ distinct: ["mes"], select: { mes: true } }),
  ]);
  return [...new Set([...m.map((x) => x.mesResumen), ...i.map((x) => x.mes)])].sort().reverse();
}

/** Último tipo de cambio usado en un movimiento USD (para precargar formularios y el simulador). */
export async function getUltimoTipoCambio(): Promise<number | null> {
  const r = await db.movimiento.findFirst({
    where: { moneda: "USD", tipoCambio: { not: null } },
    orderBy: [{ fecha: "desc" }, { createdAt: "desc" }],
    select: { tipoCambio: true },
  });
  return numOrNull(r?.tipoCambio);
}

// ─── Totales mensuales (siempre por mesResumen) ─────────────

export type TotalMes = { mes: string; ingresos: number; gastos: number; queda: number };

export async function getTotalesPorMes(): Promise<TotalMes[]> {
  const [gastos, ingresos] = await Promise.all([
    db.movimiento.groupBy({ by: ["mesResumen"], _sum: { montoArs: true } }),
    db.ingresoMensual.groupBy({ by: ["mes"], _sum: { montoArs: true } }),
  ]);
  const map = new Map<string, TotalMes>();
  const get = (mes: string) => map.get(mes) ?? map.set(mes, { mes, ingresos: 0, gastos: 0, queda: 0 }).get(mes)!;
  for (const g of gastos) get(g.mesResumen).gastos = num(g._sum.montoArs);
  for (const i of ingresos) get(i.mes).ingresos = num(i._sum.montoArs);
  return [...map.values()]
    .map((t) => ({ ...t, queda: t.ingresos - t.gastos }))
    .sort((a, b) => a.mes.localeCompare(b.mes));
}

export type CatMes = { mes: string; categoria: string; total: number };

export async function getGastosPorCategoriaMes(): Promise<CatMes[]> {
  const rows = await db.movimiento.groupBy({ by: ["mesResumen", "categoria"], _sum: { montoArs: true } });
  return rows.map((r) => ({ mes: r.mesResumen, categoria: r.categoria, total: num(r._sum.montoArs) }));
}

// ─── Deuda ──────────────────────────────────────────────────

export type DeudaRow = {
  id: string;
  acreedor: string;
  tipoDeuda: string;
  saldoArs: number | null;
  saldoUsd: number | null;
  tna: number | null;
  cuotaMinima: number | null;
  cuotasRestantes: number | null;
  fechaFinEstimada: string | null;
  notas: string | null;
  updatedAt: string;
  prioridad: number | null; // 1 = mayor TNA. Null si no tiene tasa cargada.
  alertas: string[];
};

/**
 * Regla de negocio #3: prioridad = ranking descendente por TNA, calculado en cada lectura
 * (así siempre refleja la última tasa). Las alertas comparan con la foto del mes anterior.
 */
export async function getDeudas(mesActual: string): Promise<DeudaRow[]> {
  const mesAnterior = addMeses(mesActual, -1);
  const deudas = await db.deuda.findMany({
    include: { historial: { where: { mes: { lt: mesActual } }, orderBy: { mes: "desc" }, take: 1 } },
  });
  const conTasa = ordenAvalancha(
    deudas.filter((d) => d.tna != null).map((d) => ({ id: d.id, tna: num(d.tna), saldo: num(d.saldoArs) })),
  );
  const prioridad = new Map(conTasa.map((d, i) => [d.id, i + 1]));

  const rows = deudas.map((d): DeudaRow => {
    const prev = d.historial[0];
    const alertas: string[] = [];
    if (prev) {
      const cuando = prev.mes === mesAnterior ? "del mes pasado" : `de ${mesLargo(prev.mes)}`;
      if (d.tna != null && prev.tna != null && num(d.tna) > num(prev.tna)) {
        alertas.push(`La TNA subió de ${porcentaje(num(prev.tna))} a ${porcentaje(num(d.tna))} respecto ${cuando}.`);
      }
      if (d.saldoArs != null && prev.saldoArs != null && num(d.saldoArs) > num(prev.saldoArs) + 0.5) {
        alertas.push(`El saldo en pesos creció de ${pesos(num(prev.saldoArs))} a ${pesos(num(d.saldoArs))} respecto ${cuando}.`);
      }
      if (d.saldoUsd != null && prev.saldoUsd != null && num(d.saldoUsd) > num(prev.saldoUsd) + 0.005) {
        alertas.push(`El saldo en dólares creció respecto ${cuando}.`);
      }
    }
    return {
      id: d.id,
      acreedor: d.acreedor,
      tipoDeuda: d.tipoDeuda,
      saldoArs: numOrNull(d.saldoArs),
      saldoUsd: numOrNull(d.saldoUsd),
      tna: numOrNull(d.tna),
      cuotaMinima: numOrNull(d.cuotaMinima),
      cuotasRestantes: d.cuotasRestantes,
      fechaFinEstimada: d.fechaFinEstimada ? fromDbDate(d.fechaFinEstimada) : null,
      notas: d.notas,
      updatedAt: d.updatedAt.toISOString(),
      prioridad: prioridad.get(d.id) ?? null,
      alertas,
    };
  });
  return rows.sort((a, b) => (a.prioridad ?? 999) - (b.prioridad ?? 999) || a.acreedor.localeCompare(b.acreedor));
}

// ─── Ingresos ───────────────────────────────────────────────

export type IngresoRow = { id: string; mes: string; tipo: string; montoArs: number; detalle: string | null };

export async function getIngresos(): Promise<IngresoRow[]> {
  const rows = await db.ingresoMensual.findMany({ orderBy: [{ mes: "desc" }, { tipo: "asc" }] });
  return rows.map((r) => ({ id: r.id, mes: r.mes, tipo: r.tipo, montoArs: num(r.montoArs), detalle: r.detalle }));
}
