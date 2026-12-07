import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getPrestamo } from "@/lib/queries";
import { hoyIso } from "@/lib/meses";
import { pesos, porcentaje } from "@/lib/format";
import { Cronograma, DatosPrestamo, PagoAnticipado, PegarCronograma, ProximaCuota } from "./Detalle";

export const metadata: Metadata = { title: "Préstamo" };

export default function PrestamoPage({ params }: PageProps<"/prestamos/[id]">) {
  return (
    <>
      <p style={{ margin: "0 0 8px" }}>
        <Link href="/prestamos" className="btn-link" style={{ paddingLeft: 0 }}>
          ← Préstamos
        </Link>
      </p>
      <Suspense fallback={<p className="empty">Cargando…</p>}>
        <Contenido params={params} />
      </Suspense>
    </>
  );
}

const fecha = (iso: string) => iso.split("-").reverse().join("/");

async function Contenido({ params }: { params: PageProps<"/prestamos/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const p = await getPrestamo(id);
  if (!p) notFound();
  const hoy = hoyIso();
  const pendientes = p.cuotas.filter((q) => !q.pagada);

  return (
    <>
      <h1 className="page-title">{p.nombre}</h1>
      <p className="sub">
        {pesos(p.montoOriginal)} · TNA {porcentaje(p.tna)} · sistema {p.sistema}
        {p.ivaInteres ? " · con IVA sobre interés" : ""} · {p.cuotasTotal} cuotas
      </p>

      <div className="kpis">
        <div className="kpi">
          <small>Saldo de capital</small>
          <strong>{pesos(p.saldoCapital)}</strong>
        </div>
        <div className="kpi">
          <small>Interés pendiente</small>
          <strong>{pesos(p.interesPendiente)}</strong>
        </div>
        <div className="kpi">
          <small>Cuotas pagadas</small>
          <strong>
            {p.cuotasPagadas}/{p.cuotasTotal}
          </strong>
        </div>
      </div>
      {p.ahorroAnticipos > 0 && (
        <p className="good-box" style={{ marginBottom: 14 }}>
          Con {pesos(p.anticipado)} adelantados ya evitaste pagar <strong>{pesos(p.ahorroAnticipos)}</strong> de intereses (costo de oportunidad, no es ahorro en mano).
        </p>
      )}

      {p.proxima && <ProximaCuota cuota={p.proxima} hoy={hoy} />}

      {pendientes.length > 0 && (
        <PagoAnticipado
          prestamoId={p.id}
          hoy={hoy}
          pendientes={pendientes}
          tna={p.tna}
          sistema={p.sistema}
          ivaInteres={p.ivaInteres}
        />
      )}

      {p.pagos.length > 0 && (
        <>
          <h2 className="section">Pagos anticipados</h2>
          <div className="card table-scroll" style={{ marginBottom: 16 }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th className="num">Monto</th>
                  <th>Modalidad</th>
                  <th className="num">Interés evitado</th>
                </tr>
              </thead>
              <tbody>
                {p.pagos.map((x) => (
                  <tr key={x.id}>
                    <td>{fecha(x.fecha)}</td>
                    <td className="num">{pesos(x.monto)}</td>
                    <td>
                      {x.modalidad}
                      {x.cuotasMenos ? ` (−${x.cuotasMenos} cuotas)` : ""}
                    </td>
                    <td className="num">{x.interesAhorrado == null ? "—" : pesos(x.interesAhorrado)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h2 className="section">Cronograma</h2>
      <Cronograma cuotas={p.cuotas} />

      <PegarCronograma prestamoId={p.id} />
      <DatosPrestamo
        p={{ id: p.id, nombre: p.nombre, tna: p.tna, ivaInteres: p.ivaInteres, notas: p.notas }}
        pagos={p.pagos.map((x) => ({ id: x.id, label: `${fecha(x.fecha)} · ${pesos(x.monto)}` }))}
      />
    </>
  );
}
