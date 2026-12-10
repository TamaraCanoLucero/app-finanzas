import "server-only";
import { db, num } from "@/lib/db";
import { fromDbDate } from "@/lib/meses";
import type { CuotaCalc, Sistema } from "@/lib/prestamos";
import type { PresupuestoDef } from "@/lib/presupuesto";

// ─── Movimientos ────────────────────────────────────────────

export type MovimientoRow = {
  id: string;
  fecha: string;
  mesResumen: string;
  clase: string;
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
  /** Generado desde Préstamos: se edita allá, no acá. */
  origenPrestamo: boolean;
};

export type FiltroMov = { mes?: string; clase?: string; categoria?: string; moneda?: string; take?: number };

type MovDb = Awaited<ReturnType<typeof db.movimiento.findFirstOrThrow>>;

function toRow(r: MovDb): MovimientoRow {
  return {
    id: r.id,
    fecha: fromDbDate(r.fecha),
    mesResumen: r.mesResumen,
    clase: r.clase,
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
    origenPrestamo: Boolean(r.cuotaPrestamoId || r.pagoAnticipadoId),
  };
}

export async function getMovimientos(f: FiltroMov): Promise<MovimientoRow[]> {
  const rows = await db.movimiento.findMany({
    where: {
      ...(f.mes ? { mesResumen: f.mes } : {}),
      ...(f.clase ? { clase: f.clase } : {}),
      ...(f.categoria ? { categoria: f.categoria } : {}),
      ...(f.moneda ? { moneda: f.moneda } : {}),
    },
    orderBy: [{ mesResumen: "desc" }, { fecha: "desc" }, { createdAt: "desc" }],
    take: f.take ?? 3000,
  });
  return rows.map(toRow);
}

/** Los últimos cargados (por fecha de carga), para confirmar en la pantalla de registro. */
export async function getUltimosCargados(n = 6): Promise<MovimientoRow[]> {
  const rows = await db.movimiento.findMany({ orderBy: { createdAt: "desc" }, take: n });
  return rows.map(toRow);
}

/** Meses (mesResumen) con datos, del más nuevo al más viejo. */
export async function getMesesConDatos(): Promise<string[]> {
  const m = await db.movimiento.findMany({ distinct: ["mesResumen"], select: { mesResumen: true } });
  return m.map((x) => x.mesResumen).sort().reverse();
}

/** Último tipo de cambio usado en un movimiento USD (para precargar formularios). */
export async function getUltimoTipoCambio(): Promise<number | null> {
  const r = await db.movimiento.findFirst({
    where: { moneda: "USD", tipoCambio: { not: null } },
    orderBy: [{ fecha: "desc" }, { createdAt: "desc" }],
    select: { tipoCambio: true },
  });
  return r?.tipoCambio == null ? null : num(r.tipoCambio);
}

export type Sugerencia = { detalle: string; clase: string; categoria: string; medioPago: string; tipo: string };

/**
 * Detalles ya usados con su última clasificación: al escribir "Coto" la carga rápida
 * propone sola la categoría y el medio de pago de la última vez.
 */
export async function getSugerencias(): Promise<Sugerencia[]> {
  const rows = await db.movimiento.findMany({
    where: { cuotaPrestamoId: null, pagoAnticipadoId: null },
    orderBy: { createdAt: "desc" },
    take: 1500,
    select: { detalle: true, clase: true, categoria: true, medioPago: true, tipo: true },
  });
  const vistos = new Map<string, Sugerencia>();
  for (const r of rows) {
    const key = r.detalle.trim().toLowerCase();
    if (!vistos.has(key)) vistos.set(key, r);
  }
  return [...vistos.values()].slice(0, 300);
}

// ─── Totales mensuales (siempre por mesResumen) ─────────────

export type TotalMes = { mes: string; ingresos: number; gastos: number; ahorro: number; queda: number };

export async function getTotalesPorMes(): Promise<TotalMes[]> {
  const rows = await db.movimiento.groupBy({ by: ["mesResumen", "clase"], _sum: { montoArs: true } });
  const map = new Map<string, TotalMes>();
  for (const r of rows) {
    const t = map.get(r.mesResumen) ?? { mes: r.mesResumen, ingresos: 0, gastos: 0, ahorro: 0, queda: 0 };
    const v = num(r._sum.montoArs);
    if (r.clase === "Ingreso") t.ingresos += v;
    else if (r.clase === "Ahorro") t.ahorro += v;
    else t.gastos += v;
    map.set(r.mesResumen, t);
  }
  return [...map.values()]
    .map((t) => ({ ...t, queda: t.ingresos - t.gastos - t.ahorro }))
    .sort((a, b) => a.mes.localeCompare(b.mes));
}

export type CatMes = { mes: string; clase: string; categoria: string; total: number };

export async function getPorCategoriaMes(): Promise<CatMes[]> {
  const rows = await db.movimiento.groupBy({ by: ["mesResumen", "clase", "categoria"], _sum: { montoArs: true } });
  return rows.map((r) => ({ mes: r.mesResumen, clase: r.clase, categoria: r.categoria, total: num(r._sum.montoArs) }));
}

// ─── Préstamos ──────────────────────────────────────────────

export type CuotaRow = CuotaCalc & { id: string; pagada: boolean; fechaPago: string | null };

export type PagoRow = {
  id: string;
  fecha: string;
  monto: number;
  modalidad: string;
  interesAhorrado: number | null;
  cuotasMenos: number | null;
  notas: string | null;
};

export type PrestamoResumen = {
  id: string;
  nombre: string;
  montoOriginal: number;
  tna: number;
  sistema: Sistema;
  plazoCuotas: number;
  fechaPrimeraCuota: string;
  ivaInteres: boolean;
  notas: string | null;
  saldoCapital: number; // capital de las cuotas no pagadas
  cuotasPagadas: number;
  cuotasTotal: number;
  interesPendiente: number; // interés + otros de las cuotas no pagadas
  interesPagado: number;
  anticipado: number;
  ahorroAnticipos: number;
  proxima: CuotaRow | null;
  ultimoVencimiento: string | null;
};

type PrestamoDb = Awaited<ReturnType<typeof db.prestamo.findFirstOrThrow>> & {
  cuotas: Awaited<ReturnType<typeof db.cuotaPrestamo.findFirstOrThrow>>[];
  pagos: Awaited<ReturnType<typeof db.pagoAnticipado.findFirstOrThrow>>[];
};

function cuotaRow(q: PrestamoDb["cuotas"][number]): CuotaRow {
  return {
    id: q.id,
    numero: q.numero,
    vencimiento: fromDbDate(q.vencimiento),
    capital: num(q.capital),
    interes: num(q.interes),
    otros: num(q.otros),
    total: num(q.total),
    pagada: q.pagada,
    fechaPago: q.fechaPago ? fromDbDate(q.fechaPago) : null,
  };
}

function resumir(p: PrestamoDb): PrestamoResumen & { cuotas: CuotaRow[]; pagos: PagoRow[] } {
  const cuotas = p.cuotas.map(cuotaRow).sort((a, b) => a.numero - b.numero);
  const pend = cuotas.filter((q) => !q.pagada);
  const pag = cuotas.filter((q) => q.pagada);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const pagos = p.pagos
    .map((x) => ({
      id: x.id,
      fecha: fromDbDate(x.fecha),
      monto: num(x.monto),
      modalidad: x.modalidad,
      interesAhorrado: x.interesAhorrado == null ? null : num(x.interesAhorrado),
      cuotasMenos: x.cuotasMenos,
      notas: x.notas,
    }))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  return {
    id: p.id,
    nombre: p.nombre,
    montoOriginal: num(p.montoOriginal),
    tna: num(p.tna),
    sistema: p.sistema as Sistema,
    plazoCuotas: p.plazoCuotas,
    fechaPrimeraCuota: fromDbDate(p.fechaPrimeraCuota),
    ivaInteres: p.ivaInteres,
    notas: p.notas,
    saldoCapital: r2(pend.reduce((s, q) => s + q.capital, 0)),
    cuotasPagadas: pag.length,
    cuotasTotal: cuotas.length,
    interesPendiente: r2(pend.reduce((s, q) => s + q.interes + q.otros, 0)),
    interesPagado: r2(pag.reduce((s, q) => s + q.interes + q.otros, 0)),
    anticipado: r2(pagos.reduce((s, x) => s + x.monto, 0)),
    ahorroAnticipos: r2(pagos.reduce((s, x) => s + (x.interesAhorrado ?? 0), 0)),
    proxima: pend[0] ?? null,
    ultimoVencimiento: cuotas.at(-1)?.vencimiento ?? null,
    cuotas,
    pagos,
  };
}

export async function getPrestamos(): Promise<PrestamoResumen[]> {
  const ps = await db.prestamo.findMany({ include: { cuotas: true, pagos: true }, orderBy: { createdAt: "asc" } });
  return ps.map((p) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { cuotas, pagos, ...resumen } = resumir(p);
    return resumen;
  });
}

export async function getPrestamo(id: string) {
  const p = await db.prestamo.findUnique({ where: { id }, include: { cuotas: true, pagos: true } });
  return p ? resumir(p) : null;
}

/** Cuotas de tarjeta ya comprometidas en resúmenes futuros (compras en cuotas). */
export async function getCuotasTarjetaFuturas(desdeMes: string): Promise<{ mes: string; total: number; cantidad: number }[]> {
  const rows = await db.movimiento.groupBy({
    by: ["mesResumen"],
    where: { medioPago: "Crédito", clase: "Gasto", mesResumen: { gte: desdeMes }, cuotasTotales: { gt: 1 } },
    _sum: { montoArs: true },
    _count: true,
  });
  return rows
    .map((r) => ({ mes: r.mesResumen, total: num(r._sum.montoArs), cantidad: r._count }))
    .sort((a, b) => a.mes.localeCompare(b.mes));
}

// ─── Presupuesto ────────────────────────────────────────────

export async function getPresupuestos(): Promise<PresupuestoDef[]> {
  const rows = await db.presupuesto.findMany({ orderBy: [{ categoria: "asc" }, { desdeMes: "asc" }] });
  return rows.map((r) => ({ categoria: r.categoria, desdeMes: r.desdeMes, monto: num(r.monto) }));
}

/**
 * Gasto "real" por categoría y mes para comparar contra el presupuesto:
 * sin los pagos anticipados de préstamos (son voluntarios, no un desvío).
 */
export async function getGastoReal(where: { desde?: string; hasta?: string } = {}): Promise<CatMes[]> {
  const rows = await db.movimiento.groupBy({
    by: ["mesResumen", "categoria"],
    where: {
      clase: "Gasto",
      pagoAnticipadoId: null,
      ...(where.desde || where.hasta ? { mesResumen: { ...(where.desde ? { gte: where.desde } : {}), ...(where.hasta ? { lte: where.hasta } : {}) } } : {}),
    },
    _sum: { montoArs: true },
  });
  return rows.map((r) => ({ mes: r.mesResumen, clase: "Gasto", categoria: r.categoria, total: num(r._sum.montoArs) }));
}

/** Pagos anticipados de préstamos por mes (se muestran aparte del presupuesto). */
export async function getAnticipadosPorMes(): Promise<{ mes: string; total: number }[]> {
  const rows = await db.movimiento.groupBy({
    by: ["mesResumen"],
    where: { pagoAnticipadoId: { not: null } },
    _sum: { montoArs: true },
  });
  return rows.map((r) => ({ mes: r.mesResumen, total: num(r._sum.montoArs) }));
}
