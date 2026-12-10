import { cookies } from "next/headers";
import { connection } from "next/server";
import ExcelJS from "exceljs";
import { db, num } from "@/lib/db";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";
import { fromDbDate, hoyIso, mesActual } from "@/lib/meses";
import { presupuestoDelMes, rangoMeses } from "@/lib/presupuesto";
import { CATEGORIAS, CLASE_LABEL, type Clase } from "@/lib/categorias";
import { getGastoReal, getPresupuestos, getTotalesPorMes } from "@/lib/queries";

const PESOS = '"$"#,##0.00;[Red]-"$"#,##0.00';
const PCT = "0.0%";

/** Fecha "AAAA-MM-DD" → Date local a mediodía (Excel la muestra igual en cualquier huso). */
const fechaXl = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
};

function hoja(wb: ExcelJS.Workbook, nombre: string, columnas: { header: string; key: string; width: number; fmt?: string }[]) {
  const ws = wb.addWorksheet(nombre, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = columns(columnas);
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2B4C6F" } };
  head.alignment = { vertical: "middle" };
  return ws;
}

function columns(cs: { header: string; key: string; width: number; fmt?: string }[]): Partial<ExcelJS.Column>[] {
  return cs.map((c) => ({ header: c.header, key: c.key, width: c.width, style: c.fmt ? { numFmt: c.fmt } : {} }));
}

export async function GET() {
  await connection();
  if (!(await isValidSession((await cookies()).get(SESSION_COOKIE)?.value))) {
    return new Response("No autorizado", { status: 401 });
  }

  const [movs, totales, prestamos, presupuestos, gastoReal] = await Promise.all([
    db.movimiento.findMany({ orderBy: [{ mesResumen: "asc" }, { fecha: "asc" }, { createdAt: "asc" }] }),
    getTotalesPorMes(),
    db.prestamo.findMany({
      include: { cuotas: { orderBy: { numero: "asc" } }, pagos: { orderBy: { fecha: "asc" } } },
      orderBy: { createdAt: "asc" },
    }),
    getPresupuestos(),
    getGastoReal(),
  ]);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Finanzas";
  wb.created = new Date();

  // 1. Movimientos (una fila por movimiento: la tabla para filtrar y hacer tablas dinámicas)
  const wsM = hoja(wb, "Movimientos", [
    { header: "Fecha", key: "fecha", width: 12, fmt: "dd/mm/yyyy" },
    { header: "Mes resumen", key: "mes", width: 12 },
    { header: "Clase", key: "clase", width: 18 },
    { header: "Categoría", key: "categoria", width: 24 },
    { header: "Detalle", key: "detalle", width: 34 },
    { header: "Tipo", key: "tipo", width: 10 },
    { header: "Medio de pago", key: "medio", width: 18 },
    { header: "Moneda", key: "moneda", width: 8 },
    { header: "Monto original", key: "monto", width: 15, fmt: "#,##0.00" },
    { header: "Tipo de cambio", key: "tc", width: 14, fmt: "#,##0.00" },
    { header: "Monto ARS", key: "ars", width: 16, fmt: PESOS },
    { header: "Cuota", key: "cuota", width: 7 },
    { header: "De", key: "de", width: 6 },
    { header: "Fuente", key: "fuente", width: 20 },
  ]);
  for (const m of movs) {
    wsM.addRow({
      fecha: fechaXl(fromDbDate(m.fecha)),
      mes: m.mesResumen,
      clase: CLASE_LABEL[m.clase as Clase] ?? m.clase,
      categoria: m.categoria,
      detalle: m.detalle,
      tipo: m.tipo,
      medio: m.medioPago,
      moneda: m.moneda,
      monto: num(m.monto),
      tc: m.tipoCambio == null ? null : num(m.tipoCambio),
      ars: num(m.montoArs),
      cuota: m.cuotaN,
      de: m.cuotasTotales,
      fuente: m.fuente,
    });
  }
  wsM.autoFilter = { from: "A1", to: { row: 1, column: 14 } };

  // 2. Resumen mensual
  const wsR = hoja(wb, "Resumen mensual", [
    { header: "Mes", key: "mes", width: 10 },
    { header: "Ingresos", key: "ingresos", width: 16, fmt: PESOS },
    { header: "Gastos", key: "gastos", width: 16, fmt: PESOS },
    { header: "Ahorro e inversión", key: "ahorro", width: 18, fmt: PESOS },
    { header: "Sin asignar", key: "queda", width: 16, fmt: PESOS },
    { header: "% ahorrable", key: "tasa", width: 12, fmt: PCT },
  ]);
  for (const t of totales) {
    wsR.addRow({ ...t, tasa: t.ingresos > 0 ? (t.ingresos - t.gastos) / t.ingresos : null });
  }

  // 3. Gastos por categoría × mes (la vista del Excel original)
  const meses = [...new Set(movs.map((m) => m.mesResumen))].sort();
  const wsC = hoja(wb, "Categorías por mes", [
    { header: "Clase", key: "clase", width: 18 },
    { header: "Categoría", key: "categoria", width: 26 },
    ...meses.map((m) => ({ header: m, key: m, width: 13, fmt: PESOS })),
    { header: "Total", key: "total", width: 16, fmt: PESOS },
  ]);
  const acum = new Map<string, Record<string, number>>();
  for (const m of movs) {
    const k = m.categoria;
    const fila = acum.get(k) ?? {};
    fila[m.mesResumen] = (fila[m.mesResumen] ?? 0) + num(m.montoArs);
    acum.set(k, fila);
  }
  for (const c of CATEGORIAS) {
    const fila = acum.get(c.nombre);
    if (!fila) continue;
    const total = Object.values(fila).reduce((a, b) => a + b, 0);
    wsC.addRow({ clase: CLASE_LABEL[c.clase], categoria: c.nombre, ...fila, total });
  }

  // 4. Préstamos, cuotas y pagos anticipados
  const wsP = hoja(wb, "Préstamos", [
    { header: "Préstamo", key: "nombre", width: 20 },
    { header: "Monto original", key: "monto", width: 16, fmt: PESOS },
    { header: "TNA", key: "tna", width: 9, fmt: "0.00%" },
    { header: "Sistema", key: "sistema", width: 11 },
    { header: "Cuotas", key: "plazo", width: 8 },
    { header: "Pagadas", key: "pagadas", width: 9 },
    { header: "Saldo de capital", key: "saldo", width: 17, fmt: PESOS },
    { header: "Interés pendiente", key: "intPend", width: 17, fmt: PESOS },
    { header: "Adelantado", key: "adelantado", width: 15, fmt: PESOS },
    { header: "Interés evitado (costo de oportunidad)", key: "ahorrado", width: 22, fmt: PESOS },
    { header: "Notas", key: "notas", width: 30 },
  ]);
  const wsQ = hoja(wb, "Cuotas préstamos", [
    { header: "Préstamo", key: "prestamo", width: 20 },
    { header: "N°", key: "numero", width: 6 },
    { header: "Vencimiento", key: "venc", width: 12, fmt: "dd/mm/yyyy" },
    { header: "Capital", key: "capital", width: 15, fmt: PESOS },
    { header: "Interés", key: "interes", width: 15, fmt: PESOS },
    { header: "Otros (IVA, seguros)", key: "otros", width: 18, fmt: PESOS },
    { header: "Total", key: "total", width: 15, fmt: PESOS },
    { header: "Pagada", key: "pagada", width: 8 },
    { header: "Fecha de pago", key: "fechaPago", width: 13, fmt: "dd/mm/yyyy" },
  ]);
  const wsA = hoja(wb, "Pagos anticipados", [
    { header: "Préstamo", key: "prestamo", width: 20 },
    { header: "Fecha", key: "fecha", width: 12, fmt: "dd/mm/yyyy" },
    { header: "Monto", key: "monto", width: 15, fmt: PESOS },
    { header: "Modalidad", key: "modalidad", width: 14 },
    { header: "Cuotas menos", key: "menos", width: 12 },
    { header: "Interés evitado (costo de oportunidad)", key: "ahorrado", width: 22, fmt: PESOS },
    { header: "Notas", key: "notas", width: 30 },
  ]);
  for (const p of prestamos) {
    const pend = p.cuotas.filter((q) => !q.pagada);
    wsP.addRow({
      nombre: p.nombre,
      monto: num(p.montoOriginal),
      tna: num(p.tna),
      sistema: p.sistema,
      plazo: p.cuotas.length,
      pagadas: p.cuotas.length - pend.length,
      saldo: pend.reduce((s, q) => s + num(q.capital), 0),
      intPend: pend.reduce((s, q) => s + num(q.interes) + num(q.otros), 0),
      adelantado: p.pagos.reduce((s, x) => s + num(x.monto), 0),
      ahorrado: p.pagos.reduce((s, x) => s + num(x.interesAhorrado), 0),
      notas: p.notas,
    });
    for (const q of p.cuotas) {
      wsQ.addRow({
        prestamo: p.nombre,
        numero: q.numero,
        venc: fechaXl(fromDbDate(q.vencimiento)),
        capital: num(q.capital),
        interes: num(q.interes),
        otros: num(q.otros),
        total: num(q.total),
        pagada: q.pagada ? "Sí" : "No",
        fechaPago: q.fechaPago ? fechaXl(fromDbDate(q.fechaPago)) : null,
      });
    }
    for (const x of p.pagos) {
      wsA.addRow({
        prestamo: p.nombre,
        fecha: fechaXl(fromDbDate(x.fecha)),
        monto: num(x.monto),
        modalidad: x.modalidad,
        menos: x.cuotasMenos,
        ahorrado: x.interesAhorrado == null ? null : num(x.interesAhorrado),
        notas: x.notas,
      });
    }
  }

  // 4b. Presupuesto vs. real (sin pagos anticipados de préstamos)
  if (presupuestos.length > 0) {
    const wsPr = hoja(wb, "Presupuesto vs real", [
      { header: "Mes", key: "mes", width: 10 },
      { header: "Categoría", key: "categoria", width: 26 },
      { header: "Presupuesto", key: "presupuesto", width: 16, fmt: PESOS },
      { header: "Real", key: "real", width: 16, fmt: PESOS },
      { header: "Desvío (+ = te pasaste)", key: "desvio", width: 22, fmt: PESOS },
      { header: "% usado", key: "uso", width: 10, fmt: "0%" },
    ]);
    const real = new Map(gastoReal.map((g) => [`${g.mes}|${g.categoria}`, g.total]));
    const desde = presupuestos.map((p) => p.desdeMes).sort()[0];
    const ultimoConDatos = gastoReal.map((g) => g.mes).sort().at(-1) ?? desde;
    const hasta = [mesActual(), ultimoConDatos].sort().at(-1)!;
    for (const mes of rangoMeses(desde, hasta)) {
      for (const [categoria, pres] of presupuestoDelMes(presupuestos, mes)) {
        const r = real.get(`${mes}|${categoria}`) ?? 0;
        wsPr.addRow({ mes, categoria, presupuesto: pres, real: r, desvio: r - pres, uso: r / pres });
      }
    }
  }

  // 5. Glosario de categorías
  const wsG = hoja(wb, "Glosario", [
    { header: "Clase", key: "clase", width: 18 },
    { header: "Categoría", key: "categoria", width: 26 },
    { header: "Qué incluye", key: "desc", width: 90 },
  ]);
  for (const c of CATEGORIAS) wsG.addRow({ clase: CLASE_LABEL[c.clase], categoria: c.nombre, desc: c.descripcion });

  const buffer = await wb.xlsx.writeBuffer();
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="finanzas-${hoyIso()}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
