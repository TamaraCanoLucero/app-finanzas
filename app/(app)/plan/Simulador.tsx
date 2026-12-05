"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { minimoEstimado, ordenAvalancha, simular, type DeudaSim } from "@/lib/avalancha";
import { addMeses, mesCorto } from "@/lib/meses";
import { parseMonto } from "@/lib/numeros";
import { duracion, pesos, pesosCorto, porcentaje } from "@/lib/format";

export type DeudaPlan = {
  id: string;
  acreedor: string;
  saldoArs: number | null;
  saldoUsd: number | null;
  tna: number | null;
  cuotaMinima: number | null;
};

const C_MIN = "#f47230";
const C_AVA = "#257de0";

export function Simulador({ deudas, tcInicial, mesActual }: { deudas: DeudaPlan[]; tcInicial: number | null; mesActual: string }) {
  const [extraTxt, setExtraTxt] = useState("");
  const [tcTxt, setTcTxt] = useState(tcInicial ? String(tcInicial).replace(".", ",") : "");
  const extra = Math.max(0, Number(parseMonto(extraTxt) ?? 0));
  const tc = Number(parseMonto(tcTxt) ?? 0);
  const hayUsd = deudas.some((d) => (d.saldoUsd ?? 0) > 0);

  const sims: DeudaSim[] = useMemo(
    () =>
      deudas
        .map((d) => {
          const saldo = (d.saldoArs ?? 0) + (d.saldoUsd ?? 0) * tc;
          const tna = d.tna ?? 0;
          const estimado = d.cuotaMinima == null || d.cuotaMinima <= 0;
          return { id: d.id, nombre: d.acreedor, saldo, tna, minimo: estimado ? minimoEstimado(saldo, tna) : d.cuotaMinima!, minimoEstimado: estimado };
        })
        .filter((d) => d.saldo > 0),
    [deudas, tc],
  );

  const min = useMemo(() => simular(sims, "minimos"), [sims]);
  const ava = useMemo(() => simular(sims, "avalancha", extra), [sims, extra]);

  if (sims.length === 0) return <p className="empty">Cargá tus deudas con saldo en la pestaña Deuda para simular.</p>;

  const totalMin = sims.reduce((s, d) => s + d.minimo, 0);
  const ahorroInteres = min.meses == null ? null : min.interesTotal - ava.interesTotal;
  const ahorroMeses = min.meses != null && ava.meses != null ? min.meses - ava.meses : null;

  const largo = Math.max(min.saldoPorMes.length, ava.saldoPorMes.length);
  const paso = Math.max(1, Math.ceil(largo / 60)); // no más de ~60 puntos
  const serie = [];
  for (let i = 0; i < largo; i += paso) {
    serie.push({
      label: mesCorto(addMeses(mesActual, i)),
      minimos: min.saldoPorMes[Math.min(i, min.saldoPorMes.length - 1)],
      avalancha: ava.saldoPorMes[Math.min(i, ava.saldoPorMes.length - 1)],
    });
  }

  return (
    <>
      <section className="card card-pad" style={{ marginBottom: 16 }}>
        <div className="grid-2">
          <label>
            <span className="field-label">Extra por mes para deuda (ARS)</span>
            <input className="input" inputMode="decimal" value={extraTxt} onChange={(e) => setExtraTxt(e.target.value)} placeholder="50.000" />
          </label>
          {hayUsd && (
            <label>
              <span className="field-label">Tipo de cambio para deudas en USD</span>
              <input className="input" inputMode="decimal" value={tcTxt} onChange={(e) => setTcTxt(e.target.value)} />
            </label>
          )}
        </div>
        <p className="sub" style={{ margin: "10px 0 0" }}>
          Presupuesto avalancha: {pesos(totalMin)} de mínimos + {pesos(extra)} extra = <strong>{pesos(totalMin + extra)}/mes</strong>. Cuando
          cancelás una deuda, su mínimo pasa a la siguiente.
        </p>
        {hayUsd && !tc && <p className="form-error">Falta el tipo de cambio: las deudas en USD se están contando en $ 0.</p>}
      </section>

      <div className="kpis" style={{ gridTemplateColumns: "repeat(2, minmax(0,1fr))" }}>
        <div className="kpi">
          <small>Sólo mínimos</small>
          <strong>{duracion(min.meses)}</strong>
          <small>{min.meses == null ? "el mínimo no cubre los intereses" : `${pesos(min.interesTotal)} de interés`}</small>
        </div>
        <div className="kpi">
          <small>Avalancha {extra > 0 ? `+ ${pesos(extra)}` : "(sin extra)"}</small>
          <strong>{duracion(ava.meses)}</strong>
          <small>{ava.meses == null ? "no alcanza: subí el extra" : `${pesos(ava.interesTotal)} de interés`}</small>
        </div>
      </div>

      {ahorroInteres != null && ava.meses != null && (ahorroInteres > 1 || (ahorroMeses ?? 0) > 0) && (
        <p className="alert info" style={{ background: "var(--good-soft)", color: "var(--good)" }}>
          Con avalancha terminás {ahorroMeses ? `${duracion(ahorroMeses)} antes` : "en el mismo plazo"} y te ahorrás{" "}
          <strong>{pesos(ahorroInteres)}</strong> de intereses.
        </p>
      )}
      {min.meses == null && ava.meses != null && (
        <p className="alert info" style={{ background: "var(--good-soft)", color: "var(--good)" }}>
          Pagando sólo mínimos la deuda no se termina nunca; con avalancha la cancelás en {duracion(ava.meses)}.
        </p>
      )}

      <section className="card chart-card">
        <h3>Deuda total pendiente</h3>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={serie} margin={{ left: 0, right: 16, top: 8 }}>
            <CartesianGrid vertical={false} stroke="#eeece4" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#6e6e64" }} axisLine={false} tickLine={false} minTickGap={24} />
            <YAxis tickFormatter={pesosCorto} tick={{ fontSize: 11, fill: "#6e6e64" }} axisLine={false} tickLine={false} width={48} />
            <Tooltip formatter={(v) => pesos(Number(v))} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
            <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: "#1f2420" }}>{v}</span>} />
            <Line dataKey="minimos" name="Sólo mínimos" stroke={C_MIN} strokeWidth={2} dot={false} />
            <Line dataKey="avalancha" name="Avalancha" stroke={C_AVA} strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </section>

      <h2 className="section">Orden de ataque</h2>
      <div className="card table-scroll">
        <table className="tbl">
          <thead>
            <tr>
              <th>#</th>
              <th>Deuda</th>
              <th className="num">TNA</th>
              <th className="num">Saldo</th>
              <th className="num">Mínimo</th>
              <th className="num">Se cancela</th>
            </tr>
          </thead>
          <tbody>
            {ordenAvalancha(sims).map((d, i) => {
              const m = ava.cancelacion[d.id];
              return (
                <tr key={d.id}>
                  <td>{i + 1}</td>
                  <td>{d.nombre}</td>
                  <td className="num">{porcentaje(d.tna)}</td>
                  <td className="num">{pesos(d.saldo)}</td>
                  <td className="num">
                    {pesos(d.minimo)}
                    {d.minimoEstimado && <span title="Sin cuota mínima cargada: se estimó interés + 3% del saldo"> *</span>}
                  </td>
                  <td className="num">{m == null ? "—" : mesCorto(addMeses(mesActual, m))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {sims.some((d) => d.minimoEstimado) && (
        <p className="sub" style={{ marginTop: 8 }}>
          * Sin cuota mínima cargada: se estimó como interés del mes + 3% del saldo. Cargala en Deuda para un cálculo exacto.
        </p>
      )}
      <p className="sub" style={{ marginTop: 8 }}>
        Supuestos: interés mensual = TNA/12 sobre el saldo, tasas y tipo de cambio constantes, sin nuevos consumos. Deudas sin TNA
        se cuentan sin interés.
      </p>
    </>
  );
}
