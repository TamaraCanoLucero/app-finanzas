import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getMesesConDatos, getMovimientos, getUltimoTipoCambio } from "@/lib/queries";
import { CATEGORIAS, MONEDAS } from "@/lib/dominio";
import { hoyIso, isMes, mesActual, mesLargo } from "@/lib/meses";
import { pesos } from "@/lib/format";
import { Filtros } from "@/components/Filtros";
import { NuevoMovimiento } from "./NuevoMovimiento";
import { MovimientosList } from "./MovimientosList";

export const metadata: Metadata = { title: "Movimientos" };

export default function MovimientosPage({ searchParams }: PageProps<"/movimientos">) {
  return (
    <>
      <h1 className="page-title">Movimientos</h1>
      <p className="sub">Cada gasto cuenta en el mes del resumen en que se paga, no en el de la compra.</p>
      <Suspense fallback={<p className="empty">Cargando…</p>}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Contenido({ searchParams }: { searchParams: PageProps<"/movimientos">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const actual = mesActual();
  const mesParam = one(sp.mes);
  const mes = mesParam === "todos" ? "" : isMes(mesParam) ? mesParam : actual;
  const categoria = (CATEGORIAS as readonly string[]).includes(one(sp.categoria)) ? one(sp.categoria) : "";
  const moneda = (MONEDAS as readonly string[]).includes(one(sp.moneda)) ? one(sp.moneda) : "";

  const [rows, meses, ultimoTc] = await Promise.all([
    getMovimientos({ mes, categoria, moneda }),
    getMesesConDatos(),
    getUltimoTipoCambio(),
  ]);
  const opcionesMes = [...new Set([actual, ...meses, ...(mes ? [mes] : [])])].sort().reverse();
  const total = rows.reduce((s, r) => s + r.montoArs, 0);
  const sinCat = rows.filter((r) => r.categoria === "Sin Categorizar").length;

  return (
    <>
      <NuevoMovimiento hoy={hoyIso()} ultimoTc={ultimoTc} />

      <Filtros
        filtros={[
          {
            name: "mes",
            label: "Mes de resumen",
            value: mes || "todos",
            options: [{ value: "todos", label: "Todos los meses" }, ...opcionesMes.map((m) => ({ value: m, label: mesLargo(m) }))],
          },
          {
            name: "categoria",
            label: "Categoría",
            value: categoria,
            options: [{ value: "", label: "Todas las categorías" }, ...CATEGORIAS.map((c) => ({ value: c, label: c }))],
          },
          {
            name: "moneda",
            label: "Moneda",
            value: moneda,
            options: [{ value: "", label: "ARS y USD" }, ...MONEDAS.map((m) => ({ value: m, label: m }))],
          },
        ]}
      />

      <div className="kpis" style={{ gridTemplateColumns: "repeat(2, minmax(0,1fr))" }}>
        <div className="kpi">
          <small>Total en pesos</small>
          <strong>{pesos(total)}</strong>
        </div>
        <div className="kpi">
          <small>Movimientos</small>
          <strong>
            {rows.length}
            {sinCat > 0 && <span className="tag warn" style={{ marginLeft: 6 }}>{sinCat} sin categoría</span>}
          </strong>
        </div>
      </div>

      <MovimientosList rows={rows} ultimoTc={ultimoTc} />
    </>
  );
}
