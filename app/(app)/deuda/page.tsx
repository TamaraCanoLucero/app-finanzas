import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getDeudas } from "@/lib/queries";
import { mesActual } from "@/lib/meses";
import { pesos, monto } from "@/lib/format";
import { DeudaList } from "./DeudaList";

export const metadata: Metadata = { title: "Deuda" };

export default function DeudaPage() {
  return (
    <>
      <h1 className="page-title">Deuda</h1>
      <p className="sub">
        Ordenada por prioridad de pago: primero la de mayor TNA (método avalancha). Actualizá saldos y tasas cada mes con el
        resumen: si una tasa sube o un saldo crece, aparece un aviso.
      </p>
      <Suspense fallback={<p className="empty">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  await connection();
  const rows = await getDeudas(mesActual());
  const totalArs = rows.reduce((s, d) => s + (d.saldoArs ?? 0), 0);
  const totalUsd = rows.reduce((s, d) => s + (d.saldoUsd ?? 0), 0);
  const minimos = rows.reduce((s, d) => s + (d.cuotaMinima ?? 0), 0);
  const alertas = rows.reduce((s, d) => s + d.alertas.length, 0);

  return (
    <>
      <div className="kpis">
        <div className="kpi">
          <small>Total ARS</small>
          <strong>{pesos(totalArs)}</strong>
        </div>
        <div className="kpi">
          <small>Total USD</small>
          <strong>US$ {monto(totalUsd)}</strong>
        </div>
        <div className="kpi">
          <small>Mínimos/mes</small>
          <strong>{pesos(minimos)}</strong>
        </div>
      </div>
      {alertas > 0 && <p className="alert">⚠ {alertas === 1 ? "Hay 1 aviso" : `Hay ${alertas} avisos`} en tus deudas (ver abajo).</p>}
      {rows.length > 0 && (
        <p className="sub">
          <Link href="/plan">Ver plan de cancelación →</Link>
        </p>
      )}
      <DeudaList rows={rows} />
    </>
  );
}
