import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getDeudas, getUltimoTipoCambio } from "@/lib/queries";
import { mesActual } from "@/lib/meses";
import { Simulador } from "./Simulador";

export const metadata: Metadata = { title: "Plan de cancelación" };

export default function PlanPage() {
  return (
    <>
      <h1 className="page-title">Plan de cancelación</h1>
      <p className="sub">
        Avalancha: pagás el mínimo de todo y cada peso extra va a la deuda con mayor TNA. Compará contra pagar sólo los mínimos.
      </p>
      <Suspense fallback={<p className="empty">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  await connection();
  const mes = mesActual();
  const [deudas, tc] = await Promise.all([getDeudas(mes), getUltimoTipoCambio()]);
  return (
    <Simulador
      mesActual={mes}
      tcInicial={tc}
      deudas={deudas.map((d) => ({
        id: d.id,
        acreedor: d.acreedor,
        saldoArs: d.saldoArs,
        saldoUsd: d.saldoUsd,
        tna: d.tna,
        cuotaMinima: d.cuotaMinima,
      }))}
    />
  );
}
