"use server";

import { refresh } from "next/cache";
import { db, num } from "@/lib/db";
import { requireAuth } from "@/lib/session";
import { fromDbDate, isFechaIso, toDbDate } from "@/lib/meses";
import { parseMonto } from "@/lib/numeros";
import { parseTna } from "@/lib/format";
import { matchCatalogo, MEDIOS_PAGO, SISTEMAS_AMORTIZACION } from "@/lib/dominio";
import { generarCronograma, parsearCronograma, recalcularPorPrepago, type CuotaCalc, type Sistema } from "@/lib/prestamos";

type Res = { error?: string };

/** "10/01/2027" o "2027-01-10" → "2027-01-10". */
function parseFecha(s: string): string | null {
  const t = s.trim();
  const m = t.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (!m) return isFechaIso(t) ? t : null;
  const iso = `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return isFechaIso(iso) ? iso : null;
}

const cuotaDb = (q: CuotaCalc) => ({
  numero: q.numero,
  vencimiento: toDbDate(q.vencimiento),
  capital: q.capital.toFixed(2),
  interes: q.interes.toFixed(2),
  otros: q.otros.toFixed(2),
  total: q.total.toFixed(2),
});

export type PrestamoInput = {
  nombre: string;
  montoOriginal: string;
  tna: string;
  sistema: string;
  plazoCuotas: string;
  fechaPrimeraCuota: string;
  ivaInteres: boolean;
  cuotasPagadas?: string;
  notas: string;
};

function validarPrestamo(i: PrestamoInput) {
  const nombre = i.nombre.trim().slice(0, 80);
  if (!nombre) return { error: "Poné un nombre (ej.: BNA)" } as const;
  const monto = parseMonto(i.montoOriginal);
  if (monto == null || Number(monto) <= 0) return { error: "Monto original inválido" } as const;
  const tna = parseTna(i.tna);
  if (tna == null || tna === "invalido") return { error: "TNA inválida (ej.: 45 o 45%)" } as const;
  const sistema = matchCatalogo(SISTEMAS_AMORTIZACION, i.sistema) ?? "Francés";
  const plazo = Number(i.plazoCuotas);
  if (!Number.isInteger(plazo) || plazo < 1 || plazo > 480) return { error: "Plazo inválido (cantidad de cuotas)" } as const;
  const fecha = parseFecha(i.fechaPrimeraCuota);
  if (!fecha) return { error: "Fecha de la primera cuota inválida" } as const;
  const pagadas = i.cuotasPagadas?.trim() ? Number(i.cuotasPagadas) : 0;
  if (!Number.isInteger(pagadas) || pagadas < 0 || pagadas > plazo) return { error: "Cuotas ya pagadas inválidas" } as const;
  return {
    data: { nombre, monto: Number(monto), tna, sistema: sistema as Sistema, plazo, fecha, pagadas, iva: Boolean(i.ivaInteres), notas: i.notas.trim().slice(0, 500) || null },
  } as const;
}

export async function crearPrestamo(input: PrestamoInput): Promise<Res & { id?: string }> {
  await requireAuth();
  const v = validarPrestamo(input);
  if ("error" in v) return { error: v.error };
  const d = v.data;
  const cuotas = generarCronograma({ monto: d.monto, tna: d.tna, sistema: d.sistema, plazo: d.plazo, primerVencimiento: d.fecha, ivaInteres: d.iva });
  const p = await db.prestamo.create({
    data: {
      nombre: d.nombre,
      montoOriginal: d.monto.toFixed(2),
      tna: d.tna.toFixed(4),
      sistema: d.sistema,
      plazoCuotas: d.plazo,
      fechaPrimeraCuota: toDbDate(d.fecha),
      ivaInteres: d.iva,
      notas: d.notas,
      // Las cuotas ya pagadas antes de usar la app se marcan sin crear gastos (ya están en el histórico).
      cuotas: { create: cuotas.map((q) => ({ ...cuotaDb(q), pagada: q.numero <= d.pagadas, fechaPago: q.numero <= d.pagadas ? toDbDate(q.vencimiento) : null })) },
    },
  });
  refresh();
  return { id: p.id };
}

export async function actualizarDatosPrestamo(id: string, input: { nombre: string; tna: string; ivaInteres: boolean; notas: string }): Promise<Res> {
  await requireAuth();
  const nombre = input.nombre.trim().slice(0, 80);
  if (!nombre) return { error: "Falta el nombre" };
  const tna = parseTna(input.tna);
  if (tna == null || tna === "invalido") return { error: "TNA inválida" };
  await db.prestamo.update({
    where: { id: String(id) },
    data: { nombre, tna: tna.toFixed(4), ivaInteres: Boolean(input.ivaInteres), notas: input.notas.trim().slice(0, 500) || null },
  });
  refresh();
  return {};
}

export async function borrarPrestamo(id: string): Promise<void> {
  await requireAuth();
  // Los gastos ya generados por cuotas pagadas quedan en Movimientos (son plata que salió).
  await db.prestamo.deleteMany({ where: { id: String(id) } });
  refresh();
}

/** Marca/desmarca una cuota. Al marcarla pagada se registra el gasto en "Gastos Financieros". */
export async function marcarCuota(cuotaId: string, pagada: boolean, opts?: { fechaPago?: string; medioPago?: string }): Promise<Res> {
  await requireAuth();
  const q = await db.cuotaPrestamo.findUnique({
    where: { id: String(cuotaId) },
    include: { prestamo: { select: { nombre: true, _count: { select: { cuotas: true } } } }, movimiento: { select: { id: true } } },
  });
  if (!q) return { error: "La cuota ya no existe" };

  if (!pagada) {
    await db.$transaction([
      db.movimiento.deleteMany({ where: { cuotaPrestamoId: q.id } }),
      db.cuotaPrestamo.update({ where: { id: q.id }, data: { pagada: false, fechaPago: null } }),
    ]);
    refresh();
    return {};
  }

  const fecha = opts?.fechaPago && isFechaIso(opts.fechaPago) ? opts.fechaPago : fromDbDate(q.vencimiento);
  const medio = matchCatalogo(MEDIOS_PAGO, opts?.medioPago) ?? "Débito Automático";
  const total = q.total.toString();
  await db.$transaction([
    db.cuotaPrestamo.update({ where: { id: q.id }, data: { pagada: true, fechaPago: toDbDate(fecha) } }),
    db.movimiento.deleteMany({ where: { cuotaPrestamoId: q.id } }),
    db.movimiento.create({
      data: {
        fecha: toDbDate(fecha),
        mesResumen: fecha.slice(0, 7),
        clase: "Gasto",
        detalle: `Cuota ${q.numero}/${q.prestamo._count.cuotas} · ${q.prestamo.nombre}`,
        categoria: "Gastos Financieros",
        tipo: "Fijo",
        medioPago: medio,
        moneda: "ARS",
        monto: total,
        montoArs: total,
        fuente: "Préstamos",
        cuotaPrestamoId: q.id,
      },
    }),
  ]);
  refresh();
  return {};
}

/** Ajusta una cuota a mano (para que coincida con lo que cobra el banco). */
export async function editarCuota(cuotaId: string, v: { vencimiento: string; capital: string; interes: string; otros: string }): Promise<Res> {
  await requireAuth();
  const venc = parseFecha(v.vencimiento);
  if (!venc) return { error: "Vencimiento inválido" };
  const [capital, interes, otros] = [v.capital, v.interes, v.otros || "0"].map((x) => parseMonto(x));
  if (capital == null || interes == null || otros == null) return { error: "Importe inválido" };
  const total = (Math.round((Number(capital) + Number(interes) + Number(otros)) * 100) / 100).toFixed(2);
  await db.$transaction([
    db.cuotaPrestamo.update({
      where: { id: String(cuotaId) },
      data: { vencimiento: toDbDate(venc), capital, interes, otros, total },
    }),
    // Si ya estaba pagada, el gasto registrado se corrige también.
    db.movimiento.updateMany({ where: { cuotaPrestamoId: String(cuotaId) }, data: { monto: total, montoArs: total } }),
  ]);
  refresh();
  return {};
}

/** Reemplaza el cronograma por uno pegado (Excel o PDF del banco). Las cuotas pagadas se respetan. */
export async function importarCronograma(prestamoId: string, texto: string): Promise<Res & { cantidad?: number }> {
  await requireAuth();
  const r = parsearCronograma(texto, parseMonto, parseFecha);
  if ("error" in r) return { error: r.error };
  const p = await db.prestamo.findUnique({ where: { id: String(prestamoId) }, include: { cuotas: true } });
  if (!p) return { error: "El préstamo ya no existe" };
  const existentes = new Map(p.cuotas.map((q) => [q.numero, q]));
  const nuevos = new Set(r.cuotas.map((q) => q.numero));
  const ops = [];
  for (const q of r.cuotas) {
    const e = existentes.get(q.numero);
    if (e) {
      ops.push(db.cuotaPrestamo.update({ where: { id: e.id }, data: cuotaDb(q) }));
      if (e.pagada) ops.push(db.movimiento.updateMany({ where: { cuotaPrestamoId: e.id }, data: { monto: q.total.toFixed(2), montoArs: q.total.toFixed(2) } }));
    } else {
      ops.push(db.cuotaPrestamo.create({ data: { ...cuotaDb(q), prestamoId: p.id } }));
    }
  }
  const sobran = p.cuotas.filter((q) => !nuevos.has(q.numero) && !q.pagada).map((q) => q.id);
  ops.push(db.cuotaPrestamo.deleteMany({ where: { id: { in: sobran } } }));
  ops.push(db.prestamo.update({ where: { id: p.id }, data: { plazoCuotas: Math.max(...r.cuotas.map((q) => q.numero)) } }));
  await db.$transaction(ops);
  refresh();
  return { cantidad: r.cuotas.length };
}

/**
 * Pago anticipado (cancelación parcial): baja el capital, recalcula las cuotas pendientes
 * y registra la salida de plata como egreso: Gasto → "Extraordinarios".
 * El interés que se deja de pagar es un costo evitado (costo de oportunidad): se guarda en el pago, no suma como ahorro.
 */
export async function registrarPagoAnticipado(
  prestamoId: string,
  v: { fecha: string; monto: string; modalidad: string; medioPago: string; notas: string },
): Promise<Res & { ahorro?: number; cuotasMenos?: number }> {
  await requireAuth();
  const fecha = parseFecha(v.fecha);
  if (!fecha) return { error: "Fecha inválida" };
  const monto = parseMonto(v.monto);
  if (monto == null || Number(monto) <= 0) return { error: "Monto inválido" };
  const modalidad = v.modalidad === "Reducir cuota" ? "Reducir cuota" : "Reducir plazo";
  const p = await db.prestamo.findUnique({ where: { id: String(prestamoId) }, include: { cuotas: true } });
  if (!p) return { error: "El préstamo ya no existe" };

  const pendientes = p.cuotas
    .filter((q) => !q.pagada)
    .map((q) => ({ id: q.id, numero: q.numero, vencimiento: fromDbDate(q.vencimiento), capital: num(q.capital), interes: num(q.interes), otros: num(q.otros), total: num(q.total) }));
  if (pendientes.length === 0) return { error: "No quedan cuotas pendientes" };
  const saldo = pendientes.reduce((s, q) => s + q.capital, 0);
  if (Number(monto) > saldo + 0.005) return { error: `El monto supera el saldo de capital (${saldo.toLocaleString("es-AR")})` };

  const r = recalcularPorPrepago({ pendientes, monto: Number(monto), tna: num(p.tna), sistema: p.sistema as Sistema, modalidad, ivaInteres: p.ivaInteres });
  const medio = matchCatalogo(MEDIOS_PAGO, v.medioPago) ?? "Transferencia";

  await db.$transaction(async (tx) => {
    const pago = await tx.pagoAnticipado.create({
      data: {
        prestamoId: p.id,
        fecha: toDbDate(fecha),
        monto,
        modalidad,
        interesAhorrado: r.ahorro.toFixed(2),
        cuotasMenos: r.cuotasMenos,
        notas: v.notas.trim().slice(0, 300) || null,
      },
    });
    await tx.cuotaPrestamo.deleteMany({ where: { id: { in: pendientes.map((q) => q.id) } } });
    if (r.nuevas.length) await tx.cuotaPrestamo.createMany({ data: r.nuevas.map((q) => ({ ...cuotaDb(q), prestamoId: p.id })) });
    await tx.movimiento.create({
      data: {
        fecha: toDbDate(fecha),
        mesResumen: fecha.slice(0, 7),
        clase: "Gasto",
        detalle: `Pago anticipado · ${p.nombre}`,
        categoria: "Extraordinarios",
        tipo: "Variable",
        medioPago: medio,
        moneda: "ARS",
        monto,
        montoArs: monto,
        fuente: "Préstamos",
        pagoAnticipadoId: pago.id,
      },
    });
  });
  refresh();
  return { ahorro: r.ahorro, cuotasMenos: r.cuotasMenos };
}

/** Borra el registro del pago (y su movimiento). El cronograma NO vuelve atrás: corregilo pegando el del banco. */
export async function borrarPagoAnticipado(pagoId: string): Promise<void> {
  await requireAuth();
  await db.$transaction([
    db.movimiento.deleteMany({ where: { pagoAnticipadoId: String(pagoId) } }),
    db.pagoAnticipado.deleteMany({ where: { id: String(pagoId) } }),
  ]);
  refresh();
}
