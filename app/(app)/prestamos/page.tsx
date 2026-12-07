import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getCuotasTarjetaFuturas, getPrestamos } from "@/lib/queries";
import { hoyIso, mesActual, mesCorto } from "@/lib/meses";
import { pesos, porcentaje } from "@/lib/format";
import { NuevoPrestamo } from "./NuevoPrestamo";

export const metadata: Metadata = { title: "Préstamos" };

export default function PrestamosPage() {
  return (
    <>
      <h1 className="page-title">Préstamos</h1>
      <p className="sub">Marcá cada cuota cuando se paga (se registra sola como gasto) y cargá los pagos anticipados para ver cuánto interés evitás pagar.</p>
      <Suspense fallback={<p className="empty">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </>
  );
}

const fecha = (iso: string) => iso.split("-").reverse().join("/");

async function Contenido() {
  await connection();
  const mes = mesActual();
  const [prestamos, tarjeta] = await Promise.all([getPrestamos(), getCuotasTarjetaFuturas(mes)]);
  const saldo = prestamos.reduce((s, p) => s + p.saldoCapital, 0);
  const proximoMes = prestamos.reduce((s, p) => s + (p.proxima?.total ?? 0), 0);

  return (
    <>
      {prestamos.length > 0 && (
        <div className="kpis" style={{ gridTemplateColumns: "repeat(2, minmax(0,1fr))" }}>
          <div className="kpi">
            <small>Capital que debés</small>
            <strong>{pesos(saldo)}</strong>
          </div>
          <div className="kpi">
            <small>Próximas cuotas</small>
            <strong>{pesos(proximoMes)}</strong>
          </div>
        </div>
      )}

      <NuevoPrestamo hoy={hoyIso()} />

      {prestamos.length === 0 && <p className="empty">Todavía no cargaste préstamos.</p>}

      {prestamos.map((p) => {
        const avance = p.cuotasTotal ? Math.round((p.cuotasPagadas / p.cuotasTotal) * 100) : 0;
        return (
          <Link key={p.id} href={`/prestamos/${p.id}`} className="card card-pad" style={{ display: "block", marginBottom: 10, color: "inherit", textDecoration: "none" }}>
            <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
              <strong style={{ fontSize: "1.05rem" }}>{p.nombre}</strong>
              <span className="sub" style={{ margin: 0 }}>
                TNA {porcentaje(p.tna)} · {p.sistema}
              </span>
            </div>
            <div className="progress" aria-label={`${avance}% pagado`}>
              <span style={{ width: `${avance}%` }} />
            </div>
            <div className="sub" style={{ margin: 0 }}>
              {p.cuotasPagadas} de {p.cuotasTotal} cuotas pagadas · termina {p.ultimoVencimiento ? mesCorto(p.ultimoVencimiento.slice(0, 7)) : "—"}
            </div>
            <div className="grid-2" style={{ marginTop: 10, fontSize: "0.88rem" }}>
              <div>
                <span className="field-label" style={{ marginBottom: 0 }}>Saldo de capital</span>
                <strong>{pesos(p.saldoCapital)}</strong>
              </div>
              <div>
                <span className="field-label" style={{ marginBottom: 0 }}>Interés que falta pagar</span>
                <strong>{pesos(p.interesPendiente)}</strong>
              </div>
              {p.proxima && (
                <div className="span-2">
                  <span className="field-label" style={{ marginBottom: 0 }}>Próxima cuota</span>
                  {pesos(p.proxima.total)} · vence {fecha(p.proxima.vencimiento)} (n° {p.proxima.numero})
                </div>
              )}
            </div>
          </Link>
        );
      })}

      <h2 className="section">Cuotas de tarjeta ya comprometidas</h2>
      {tarjeta.length === 0 ? (
        <p className="sub">No hay compras en cuotas con tarjeta para los próximos resúmenes.</p>
      ) : (
        <div className="card table-scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>Resumen</th>
                <th className="num">Cuotas</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {tarjeta.map((t) => (
                <tr key={t.mes}>
                  <td>
                    <Link href={`/movimientos?mes=${t.mes}`}>{mesCorto(t.mes)}</Link>
                  </td>
                  <td className="num">{t.cantidad}</td>
                  <td className="num">{pesos(t.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
