"use client";

import { useMemo } from "react";
import Link from "next/link";
import { infoCategoria } from "@/lib/categorias";
import { mesCorto } from "@/lib/meses";
import { pesos } from "@/lib/format";
import { comparar, rangoMeses, type PresupuestoDef } from "@/lib/presupuesto";
import type { CatMes } from "@/lib/queries";

type Props = {
  defs: PresupuestoDef[];
  real: CatMes[];
  anticipados: { mes: string; total: number }[];
  /** Mes elegido, o "" para todo el año. */
  mes: string;
  anio: string;
  mesActual: string;
  periodo: string;
};

const pct = (n: number) => `${Math.round(n * 100)}%`;

export function PresupuestoVsReal({ defs, real, anticipados, mes, anio, mesActual, periodo }: Props) {
  const realPorMes = useMemo(() => {
    const m = new Map<string, Map<string, number>>();
    for (const r of real) {
      const fila = m.get(r.mes) ?? new Map<string, number>();
      fila.set(r.categoria, (fila.get(r.categoria) ?? 0) + r.total);
      m.set(r.mes, fila);
    }
    return m;
  }, [real]);
  const realDe = (m: string) => realPorMes.get(m) ?? new Map<string, number>();

  // Todo el año: de enero al mes actual (o a diciembre si es un año ya cerrado o futuro).
  const hastaAnio = anio === mesActual.slice(0, 4) ? mesActual : `${anio}-12`;
  const meses = mes ? [mes] : rangoMeses(`${anio}-01`, hastaAnio);
  const comp = comparar(defs, meses, realDe);
  const anticipado = anticipados.filter((a) => meses.includes(a.mes)).reduce((s, a) => s + a.total, 0);

  const evolucion: { mes: string; presupuesto: number; real: number; desvio: number; acum: number }[] = [];
  for (const m of rangoMeses(`${anio}-01`, hastaAnio)) {
    const c = comparar(defs, [m], realDe);
    if (c.presupuesto <= 0) continue;
    const acum = (evolucion.at(-1)?.acum ?? 0) + c.desvio;
    evolucion.push({ mes: m, presupuesto: c.presupuesto, real: c.real, desvio: c.desvio, acum });
  }

  if (defs.length === 0) {
    return (
      <section className="card card-pad" style={{ marginBottom: 16 }}>
        <h3 style={{ fontSize: "0.9rem", margin: "0 0 4px" }}>Presupuesto vs. real</h3>
        <p className="sub" style={{ marginBottom: 10 }}>
          Definí cuánto pensás gastar por mes en cada categoría y acá vas a ver los desvíos.
        </p>
        <Link href="/resumen/presupuesto" className="btn-secondary">
          Definir presupuesto
        </Link>
      </section>
    );
  }

  const pasado = comp.desvio > 0.5;

  return (
    <>
      <section className="card" style={{ marginBottom: 16 }}>
        <div className="row card-pad" style={{ justifyContent: "space-between", paddingBottom: 8 }}>
          <h3 style={{ fontSize: "0.9rem", margin: 0 }}>Presupuesto vs. real · {periodo}</h3>
          <Link href="/resumen/presupuesto" className="btn-link">
            Editar
          </Link>
        </div>

        {comp.filas.length === 0 ? (
          <p className="empty" style={{ paddingTop: 4 }}>No hay presupuesto para este período.</p>
        ) : (
          <>
            <div className="kpis" style={{ padding: "0 12px", marginBottom: 10 }}>
              <div className="kpi">
                <small>Presupuesto</small>
                <strong>{pesos(comp.presupuesto)}</strong>
              </div>
              <div className="kpi">
                <small>Real</small>
                <strong>{pesos(comp.real)}</strong>
                <small>{pct(comp.real / comp.presupuesto)} usado</small>
              </div>
              <div className={pasado ? "kpi neg" : "kpi pos"}>
                <small>Desvío</small>
                <strong>
                  {pasado ? "+" : "−"}
                  {pesos(Math.abs(comp.desvio))}
                </strong>
                <small>{pasado ? "te pasaste" : "a favor"}</small>
              </div>
            </div>

            <div style={{ borderTop: "1px solid var(--line-soft)" }}>
              {comp.filas.map((f) => (
                <div key={f.categoria} className={`pres-row est-${f.estado}`}>
                  <div className="top">
                    <strong>
                      {infoCategoria(f.categoria)?.emoji} {f.categoria}
                    </strong>
                    <span>
                      {pesos(f.real)} <span style={{ color: "var(--muted)" }}>de {pesos(f.presupuesto)}</span>
                    </span>
                  </div>
                  <div className="pres-bar" role="img" aria-label={`${pct(f.uso)} del presupuesto`}>
                    <span style={{ width: `${Math.min(100, Math.max(0, f.uso * 100))}%` }} />
                  </div>
                  <div className="bot">
                    <span>{pct(f.uso)}</span>
                    <span className="desv">{f.desvio > 0.5 ? `te pasaste ${pesos(f.desvio)}` : `quedan ${pesos(-f.desvio)}`}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {anticipado > 0.5 && (
          <div className="pres-nota">
            Pagos anticipados de préstamos: {pesos(anticipado)}. Están en Extraordinarios pero no cuentan contra el presupuesto.
          </div>
        )}
        {comp.sinPresupuesto.length > 0 && (
          <div className="pres-nota" style={{ borderBottom: "none", borderRadius: "0 0 12px 12px" }}>
            Sin presupuesto: {comp.sinPresupuesto.map((s) => `${s.categoria} ${pesos(s.real)}`).join(" · ")}
          </div>
        )}
      </section>

      {evolucion.length > 1 && (
        <details className="card" style={{ marginBottom: 16 }}>
          <summary>Evolución del desvío · {anio}</summary>
          <div className="table-scroll" style={{ padding: "4px 10px 10px" }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Mes</th>
                  <th className="num">Presupuesto</th>
                  <th className="num">Real</th>
                  <th className="num">Desvío</th>
                  <th className="num">Acumulado</th>
                </tr>
              </thead>
              <tbody>
                {evolucion.map((e) => (
                  <tr key={e.mes}>
                    <td>{mesCorto(e.mes)}</td>
                    <td className="num">{pesos(e.presupuesto)}</td>
                    <td className="num">{pesos(e.real)}</td>
                    <td className="num" style={{ color: e.desvio > 0.5 ? "var(--danger)" : "var(--good)" }}>
                      {e.desvio > 0.5 ? "+" : "−"}
                      {pesos(Math.abs(e.desvio))}
                    </td>
                    <td className="num" style={{ color: e.acum > 0.5 ? "var(--danger)" : "var(--good)" }}>
                      {e.acum > 0.5 ? "+" : "−"}
                      {pesos(Math.abs(e.acum))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint">Desvío positivo (rojo) = gastaste más de lo presupuestado.</p>
          </div>
        </details>
      )}
    </>
  );
}
