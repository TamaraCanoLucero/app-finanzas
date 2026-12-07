import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getMesesConDatos, getMovimientos, getUltimoTipoCambio } from "@/lib/queries";
import { MONEDAS } from "@/lib/dominio";
import { CATEGORIAS_POR_CLASE, CLASE_LABEL, CLASES, NOMBRES_CATEGORIAS } from "@/lib/categorias";
import { isMes, mesActual, mesLargo } from "@/lib/meses";
import { pesos } from "@/lib/format";
import { Filtros } from "@/components/Filtros";
import { MovimientosList } from "./MovimientosList";

export const metadata: Metadata = { title: "Movimientos" };

export default function MovimientosPage({ searchParams }: PageProps<"/movimientos">) {
  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 4 }}>
        <h1 className="page-title" style={{ margin: 0 }}>
          Movimientos
        </h1>
        <Link href="/cargar" className="btn-secondary">
          ＋ Cargar
        </Link>
      </div>
      <p className="sub">Cada movimiento cuenta en el mes del resumen en que se paga, no en el de la compra.</p>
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
  const clase = (CLASES as readonly string[]).includes(one(sp.clase)) ? one(sp.clase) : "";
  const categoria = NOMBRES_CATEGORIAS.includes(one(sp.categoria)) ? one(sp.categoria) : "";
  const moneda = (MONEDAS as readonly string[]).includes(one(sp.moneda)) ? one(sp.moneda) : "";

  const [rows, meses, ultimoTc] = await Promise.all([
    getMovimientos({ mes, clase, categoria, moneda }),
    getMesesConDatos(),
    getUltimoTipoCambio(),
  ]);
  const opcionesMes = [...new Set([actual, ...meses, ...(mes ? [mes] : [])])].sort().reverse();
  const suma = (cl: string) => rows.filter((r) => r.clase === cl).reduce((s, r) => s + r.montoArs, 0);
  const sinCat = rows.filter((r) => r.categoria === "Sin Categorizar").length;
  const catsFiltro = clase ? CATEGORIAS_POR_CLASE[clase as keyof typeof CATEGORIAS_POR_CLASE] : CATEGORIAS_POR_CLASE.Gasto.concat(CATEGORIAS_POR_CLASE.Ingreso, CATEGORIAS_POR_CLASE.Ahorro);

  return (
    <>
      <Filtros
        filtros={[
          {
            name: "mes",
            label: "Mes de resumen",
            value: mes || "todos",
            options: [{ value: "todos", label: "Todos los meses" }, ...opcionesMes.map((m) => ({ value: m, label: mesLargo(m) }))],
          },
          {
            name: "clase",
            label: "Clase",
            value: clase,
            options: [{ value: "", label: "Todo" }, ...CLASES.map((c) => ({ value: c, label: CLASE_LABEL[c] }))],
          },
          {
            name: "categoria",
            label: "Categoría",
            value: categoria,
            options: [{ value: "", label: "Todas las categorías" }, ...catsFiltro.map((c) => ({ value: c.nombre, label: c.nombre }))],
          },
          {
            name: "moneda",
            label: "Moneda",
            value: moneda,
            options: [{ value: "", label: "ARS y USD" }, ...MONEDAS.map((m) => ({ value: m, label: m }))],
          },
        ]}
      />

      <div className="kpis">
        <div className="kpi">
          <small>Gastos</small>
          <strong>{pesos(suma("Gasto"))}</strong>
        </div>
        <div className="kpi">
          <small>Ingresos</small>
          <strong>{pesos(suma("Ingreso"))}</strong>
        </div>
        <div className="kpi">
          <small>Ahorro</small>
          <strong>{pesos(suma("Ahorro"))}</strong>
        </div>
      </div>
      {sinCat > 0 && (
        <p className="alert info">
          {sinCat === 1 ? "Hay 1 movimiento" : `Hay ${sinCat} movimientos`} sin categoría.{" "}
          <Link href={`/movimientos?mes=${mes || "todos"}&categoria=Sin+Categorizar`}>Revisarlos</Link>
        </p>
      )}

      <MovimientosList rows={rows} ultimoTc={ultimoTc} />
    </>
  );
}
