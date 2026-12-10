"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CatMes, TotalMes } from "@/lib/queries";
import { CATEGORIAS_POR_CLASE } from "@/lib/categorias";
import { mesCorto, mesLargo } from "@/lib/meses";
import { pesos, pesosCorto } from "@/lib/format";
import type { PresupuestoDef } from "@/lib/presupuesto";
import { PresupuestoVsReal } from "./PresupuestoVsReal";

// Paleta categórica validada (orden fijo, nunca ciclado). Ver skill dataviz / palette.md.
const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"];
const OTRAS = "#9c9c9c";
const GRID = "#eeece4";
const AXIS = "#6e6e64";
const TOP_TORTA = 5; // más de 5 porciones no se leen: el resto va a "Otras"

const tickStyle = { fontSize: 11, fill: AXIS };
const legendText = (v: string) => <span style={{ color: "#1f2420" }}>{v}</span>;

function Tip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color?: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      {label && <strong style={{ display: "block", marginBottom: 2 }}>{label}</strong>}
      {payload.map((p) => (
        <div key={p.name}>
          <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: p.color, marginRight: 6 }} />
          {p.name}: {pesos(p.value)}
        </div>
      ))}
    </div>
  );
}

function sumarPorCategoria(catMes: CatMes[], clase: string, enPeriodo: (m: string) => boolean) {
  const map = new Map<string, number>();
  for (const c of catMes) if (c.clase === clase && enPeriodo(c.mes)) map.set(c.categoria, (map.get(c.categoria) ?? 0) + c.total);
  return [...map.entries()]
    .map(([categoria, total]) => ({ categoria, total }))
    .filter((x) => Math.abs(x.total) >= 0.005)
    .sort((a, b) => b.total - a.total);
}

type Props = {
  totales: TotalMes[];
  catMes: CatMes[];
  mesInicial: string;
  presupuestos: PresupuestoDef[];
  gastoReal: CatMes[];
  anticipados: { mes: string; total: number }[];
};

export function Dashboard({ totales, catMes, mesInicial, presupuestos, gastoReal, anticipados }: Props) {
  const anios = useMemo(() => [...new Set([...totales.map((t) => t.mes.slice(0, 4)), mesInicial.slice(0, 4)])].sort().reverse(), [totales, mesInicial]);
  const [anio, setAnio] = useState(mesInicial.slice(0, 4));
  const [mes, setMes] = useState<string>(mesInicial); // "" = todo el año
  const [catSel, setCatSel] = useState<string>("");

  const mesesDelAnio = useMemo(() => {
    const s = new Set(totales.filter((t) => t.mes.startsWith(anio)).map((t) => t.mes));
    if (mesInicial.startsWith(anio)) s.add(mesInicial);
    return [...s].sort();
  }, [totales, anio, mesInicial]);

  const enPeriodo = useMemo(() => (m: string) => (mes ? m === mes : m.startsWith(anio)), [mes, anio]);
  const gastosCat = useMemo(() => sumarPorCategoria(catMes, "Gasto", enPeriodo), [catMes, enPeriodo]);
  const ahorroCat = useMemo(() => sumarPorCategoria(catMes, "Ahorro", enPeriodo), [catMes, enPeriodo]);

  const torta = useMemo(() => {
    const positivos = gastosCat.filter((c) => c.total > 0);
    const top = positivos.slice(0, TOP_TORTA).map((c, i) => ({ name: c.categoria, value: c.total, color: SERIES[i] }));
    const resto = positivos.slice(TOP_TORTA).reduce((s, c) => s + c.total, 0);
    return resto > 0 ? [...top, { name: "Otras", value: resto, color: OTRAS }] : top;
  }, [gastosCat]);

  const tot = totales
    .filter((t) => enPeriodo(t.mes))
    .reduce((a, t) => ({ ingresos: a.ingresos + t.ingresos, gastos: a.gastos + t.gastos, ahorro: a.ahorro + t.ahorro }), { ingresos: 0, gastos: 0, ahorro: 0 });
  const queda = tot.ingresos - tot.gastos - tot.ahorro;
  const tasaAhorro = tot.ingresos > 0 ? (tot.ingresos - tot.gastos) / tot.ingresos : null;

  const evolucion = totales.filter((t) => t.mes.startsWith(anio)).map((t) => ({ ...t, label: mesCorto(t.mes) }));
  const evolCat = useMemo(
    () =>
      catSel
        ? mesesDelAnio.map((m) => ({
            label: mesCorto(m),
            total: catMes.filter((c) => c.mes === m && c.categoria === catSel).reduce((s, c) => s + c.total, 0),
          }))
        : [],
    [catSel, mesesDelAnio, catMes],
  );

  const periodo = mes ? mesLargo(mes) : `todo ${anio}`;

  return (
    <>
      <div className="filters">
        <select
          className="select"
          aria-label="Año"
          value={anio}
          onChange={(e) => {
            setAnio(e.target.value);
            setMes("");
          }}
        >
          {anios.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select className="select" aria-label="Mes" value={mes} onChange={(e) => setMes(e.target.value)}>
          <option value="">Todo el año</option>
          {mesesDelAnio.map((m) => (
            <option key={m} value={m}>
              {mesLargo(m)}
            </option>
          ))}
        </select>
      </div>

      <div className="kpis" style={{ gridTemplateColumns: "repeat(2, minmax(0,1fr))" }}>
        <div className="kpi">
          <small>Ingresos</small>
          <strong>{pesos(tot.ingresos)}</strong>
        </div>
        <div className="kpi">
          <small>Gastos</small>
          <strong>{pesos(tot.gastos)}</strong>
        </div>
        <div className="kpi">
          <small>Ahorro e inversión</small>
          <strong>{pesos(tot.ahorro)}</strong>
          {tasaAhorro != null && <small>Podrías ahorrar el {Math.round(tasaAhorro * 100)}% de lo que entra</small>}
        </div>
        <div className={queda < 0 ? "kpi neg" : "kpi"}>
          <small>Sin asignar</small>
          <strong>{pesos(queda)}</strong>
          <small>Ingresos − gastos − ahorro</small>
        </div>
      </div>
      {tot.ingresos === 0 && tot.gastos > 0 && (
        <p className="alert info">Todavía no hay ingresos cargados para {periodo}: “Sin asignar” sale negativo hasta que los cargues.</p>
      )}

      <PresupuestoVsReal
        defs={presupuestos}
        real={gastoReal}
        anticipados={anticipados}
        mes={mes}
        anio={anio}
        mesActual={mesInicial}
        periodo={periodo}
      />

      <section className="card chart-card">
        <h3>Gastos por categoría · {periodo}</h3>
        {gastosCat.length === 0 ? (
          <p className="empty">Sin gastos en este período.</p>
        ) : (
          <ResponsiveContainer width="100%" height={Math.max(160, gastosCat.length * 30 + 30)}>
            <BarChart data={gastosCat} layout="vertical" margin={{ left: 4, right: 16 }} barCategoryGap={2}>
              <CartesianGrid horizontal={false} stroke={GRID} />
              <XAxis type="number" tickFormatter={pesosCorto} tick={tickStyle} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="categoria" width={118} tick={tickStyle} axisLine={false} tickLine={false} interval={0} />
              <Tooltip content={<Tip />} cursor={{ fill: "rgba(0,0,0,0.04)" }} />
              <Bar dataKey="total" name="Gasto" fill={SERIES[0]} radius={[0, 4, 4, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </section>

      {torta.length > 0 && (
        <section className="card chart-card">
          <h3>Distribución de gastos · {periodo}</h3>
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie data={torta} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" stroke="#ffffff" strokeWidth={2} isAnimationActive={false}>
                {torta.map((t) => (
                  <Cell key={t.name} fill={t.color} />
                ))}
              </Pie>
              <Tooltip content={<Tip />} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} formatter={legendText} />
            </PieChart>
          </ResponsiveContainer>
        </section>
      )}

      {ahorroCat.length > 0 && (
        <section className="card card-pad" style={{ marginBottom: 16 }}>
          <h3 style={{ fontSize: "0.9rem", margin: "0 0 6px" }}>Ahorro e inversión · {periodo}</h3>
          <table className="tbl">
            <tbody>
              {ahorroCat.map((c) => (
                <tr key={c.categoria}>
                  <td>{c.categoria}</td>
                  <td className="num">{pesos(c.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section className="card chart-card">
        <h3>Evolución mensual · {anio}</h3>
        {evolucion.length === 0 ? (
          <p className="empty">Sin datos en {anio}.</p>
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={evolucion} margin={{ left: 0, right: 16, top: 8 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="label" tick={tickStyle} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={pesosCorto} tick={tickStyle} axisLine={false} tickLine={false} width={48} />
              <Tooltip content={<Tip />} />
              <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} formatter={legendText} />
              <Line dataKey="ingresos" name="Ingresos" stroke={SERIES[0]} strokeWidth={2} dot={{ r: 4 }} />
              <Line dataKey="gastos" name="Gastos" stroke={SERIES[1]} strokeWidth={2} dot={{ r: 4 }} />
              <Line dataKey="ahorro" name="Ahorro e inversión" stroke={SERIES[2]} strokeWidth={2} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </section>

      <section className="card chart-card">
        <div className="row" style={{ padding: "0 8px 8px 12px", justifyContent: "space-between" }}>
          <h3 style={{ margin: 0 }}>Evolución de una categoría · {anio}</h3>
          <select className="select" style={{ maxWidth: 220, minHeight: 36, fontSize: "0.88rem" }} value={catSel} onChange={(e) => setCatSel(e.target.value)}>
            <option value="">Elegí una categoría…</option>
            {(["Gasto", "Ingreso", "Ahorro"] as const).map((cl) => (
              <optgroup key={cl} label={cl === "Ahorro" ? "Ahorro e inversión" : cl + "s"}>
                {CATEGORIAS_POR_CLASE[cl].map((c) => (
                  <option key={c.nombre}>{c.nombre}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        {catSel && (
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={evolCat} margin={{ left: 0, right: 16, top: 8 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="label" tick={tickStyle} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={pesosCorto} tick={tickStyle} axisLine={false} tickLine={false} width={48} />
              <Tooltip content={<Tip />} />
              <Line dataKey="total" name={catSel} stroke={SERIES[0]} strokeWidth={2} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </section>

      {gastosCat.length > 0 && (
        <details className="card">
          <summary>Ver tabla de gastos · {periodo}</summary>
          <div className="table-scroll" style={{ padding: "4px 10px 10px" }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Categoría</th>
                  <th className="num">Total</th>
                  <th className="num">% del gasto</th>
                </tr>
              </thead>
              <tbody>
                {gastosCat.map((c) => (
                  <tr key={c.categoria}>
                    <td>{c.categoria}</td>
                    <td className="num">{pesos(c.total)}</td>
                    <td className="num">{tot.gastos ? Math.round((c.total / tot.gastos) * 100) : 0}%</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td className="num">{pesos(tot.gastos)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </details>
      )}
    </>
  );
}
