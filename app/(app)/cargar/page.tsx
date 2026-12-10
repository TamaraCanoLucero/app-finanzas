import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { getGastoReal, getPresupuestos, getSugerencias, getTotalesPorMes, getUltimoTipoCambio, getUltimosCargados } from "@/lib/queries";
import { addMeses, hoyIso, mesActual, mesLargo } from "@/lib/meses";
import { infoCategoria } from "@/lib/categorias";
import { pesos } from "@/lib/format";
import { CargaRapida } from "./CargaRapida";

export const metadata: Metadata = { title: "Cargar" };

export default function CargarPage() {
  return (
    <Suspense fallback={<p className="empty">Cargando…</p>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  await connection();
  const hoy = hoyIso();
  const ayer = new Date(Date.parse(`${hoy}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const mes = mesActual();

  const [ultimoTc, sugerencias, ultimos, totales, uso, ultimoGasto, presupuestos, gastoReal] = await Promise.all([
    getUltimoTipoCambio(),
    getSugerencias(),
    getUltimosCargados(5),
    getTotalesPorMes(),
    db.movimiento.groupBy({ by: ["categoria"], _count: true }),
    db.movimiento.findFirst({
      where: { clase: "Gasto", cuotaPrestamoId: null },
      orderBy: { createdAt: "desc" },
      select: { medioPago: true },
    }),
    getPresupuestos(),
    // Lo que se puede estar cargando: del mes pasado a los próximos (tarjeta = mes siguiente).
    getGastoReal({ desde: addMeses(mes, -2), hasta: addMeses(mes, 3) }),
  ]);
  const gastado: Record<string, Record<string, number>> = {};
  for (const g of gastoReal) (gastado[g.mes] ??= {})[g.categoria] = g.total;
  const usoCategorias = Object.fromEntries(uso.map((u) => [u.categoria, u._count]));
  const esteMes = totales.find((t) => t.mes === mes);

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
        <h1 className="page-title" style={{ margin: 0 }}>
          Cargar
        </h1>
        {esteMes && (
          <span className="sub" style={{ margin: 0, textAlign: "right" }}>
            {mesLargo(mes)}: gastaste <strong>{pesos(esteMes.gastos)}</strong>
          </span>
        )}
      </div>

      <CargaRapida
        hoy={hoy}
        ayer={ayer}
        ultimoTc={ultimoTc}
        ultimoMedio={ultimoGasto?.medioPago ?? "Débito"}
        sugerencias={sugerencias}
        usoCategorias={usoCategorias}
        presupuestos={presupuestos}
        gastado={gastado}
      />

      {ultimos.length > 0 && (
        <section style={{ marginTop: 22 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 className="section" style={{ margin: "0 0 8px" }}>
              Últimos cargados
            </h2>
            <Link href="/movimientos?mes=todos" className="btn-link">
              Ver todos →
            </Link>
          </div>
          <div className="card">
            {ultimos.map((m) => (
              <div key={m.id} className="mov">
                <span className="det">
                  {infoCategoria(m.categoria)?.emoji ?? "•"} {m.detalle}
                </span>
                <span className={m.clase === "Gasto" ? "amt" : "amt neg"}>
                  {m.clase === "Gasto" ? "" : m.clase === "Ingreso" ? "+ " : "→ "}
                  {pesos(m.montoArs)}
                </span>
                <span className="meta">
                  {m.categoria} · {m.medioPago}
                  {m.cuotasTotales ? ` · cuota ${m.cuotaN}/${m.cuotasTotales}` : ""}
                </span>
                <span className="meta" style={{ textAlign: "right" }}>
                  {m.fecha.split("-").reverse().join("/")}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
