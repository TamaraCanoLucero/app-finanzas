import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getGastosPorCategoriaMes, getTotalesPorMes } from "@/lib/queries";
import { mesActual } from "@/lib/meses";
import { Dashboard } from "./Dashboard";

export const metadata: Metadata = { title: "Inicio" };

export default function InicioPage() {
  return (
    <>
      <h1 className="page-title">Resumen</h1>
      <p className="sub">Agrupado por mes de resumen. Montos en pesos (USD convertidos al tipo de cambio de cada gasto).</p>
      <Suspense fallback={<p className="empty">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  await connection();
  const [totales, catMes] = await Promise.all([getTotalesPorMes(), getGastosPorCategoriaMes()]);
  return <Dashboard totales={totales} catMes={catMes} mesInicial={mesActual()} />;
}
