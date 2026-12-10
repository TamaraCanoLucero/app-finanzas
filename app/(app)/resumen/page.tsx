import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getAnticipadosPorMes, getGastoReal, getPorCategoriaMes, getPresupuestos, getTotalesPorMes } from "@/lib/queries";
import { mesActual } from "@/lib/meses";
import { Dashboard } from "./Dashboard";

export const metadata: Metadata = { title: "Resumen" };

export default function ResumenPage() {
  return (
    <>
      <h1 className="page-title">Resumen</h1>
      <p className="sub">Agrupado por mes de resumen. Montos en pesos (USD convertidos al tipo de cambio de cada movimiento).</p>
      <Suspense fallback={<p className="empty">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  await connection();
  const [totales, catMes, presupuestos, gastoReal, anticipados] = await Promise.all([
    getTotalesPorMes(),
    getPorCategoriaMes(),
    getPresupuestos(),
    getGastoReal(),
    getAnticipadosPorMes(),
  ]);
  return (
    <Dashboard
      totales={totales}
      catMes={catMes}
      mesInicial={mesActual()}
      presupuestos={presupuestos}
      gastoReal={gastoReal}
      anticipados={anticipados}
    />
  );
}
