import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getGastoReal, getPresupuestos } from "@/lib/queries";
import { mesActual } from "@/lib/meses";
import { Editor } from "./Editor";

export const metadata: Metadata = { title: "Presupuesto" };

export default function PresupuestoPage() {
  return (
    <>
      <Link href="/resumen" className="btn-link" style={{ paddingLeft: 0 }}>
        ← Resumen
      </Link>
      <h1 className="page-title">Presupuesto mensual</h1>
      <p className="sub">
        Cuánto pensás gastar por mes en cada categoría. Rige desde el mes que elijas en adelante, hasta que lo cambies: los meses anteriores
        conservan su presupuesto. Dejá vacío lo que no quieras presupuestar.
      </p>
      <Suspense fallback={<p className="empty">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  await connection();
  const [defs, real] = await Promise.all([getPresupuestos(), getGastoReal()]);
  return <Editor defs={defs} real={real} mesInicial={mesActual()} />;
}
