import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getIngresos } from "@/lib/queries";
import { mesActual } from "@/lib/meses";
import { IngresosList, NuevoIngreso } from "./Ingresos";

export const metadata: Metadata = { title: "Ingresos" };

export default function IngresosPage() {
  return (
    <>
      <h1 className="page-title">Ingresos</h1>
      <p className="sub">Carga mensual en pesos. Se usan para calcular cuánto “queda” cada mes en el resumen.</p>
      <Suspense fallback={<p className="empty">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  await connection();
  const rows = await getIngresos();
  return (
    <>
      <NuevoIngreso mes={mesActual()} />
      <IngresosList rows={rows} />
    </>
  );
}
