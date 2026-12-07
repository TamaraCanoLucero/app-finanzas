"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { CuotaRow } from "@/lib/queries";
import { recalcularPorPrepago, type Sistema } from "@/lib/prestamos";
import { MEDIOS_PAGO } from "@/lib/dominio";
import { parseMonto } from "@/lib/numeros";
import { monto as fmt, pesos } from "@/lib/format";
import {
  actualizarDatosPrestamo,
  borrarPagoAnticipado,
  borrarPrestamo,
  editarCuota,
  importarCronograma,
  marcarCuota,
  registrarPagoAnticipado,
} from "../actions";

const fecha = (iso: string) => iso.split("-").reverse().join("/");

// ─── Próxima cuota ──────────────────────────────────────────

export function ProximaCuota({ cuota, hoy }: { cuota: CuotaRow; hoy: string }) {
  const [pending, start] = useTransition();
  const [medio, setMedio] = useState("Débito Automático");
  const [error, setError] = useState<string | null>(null);
  const vencida = cuota.vencimiento < hoy;
  return (
    <section className="card card-pad" style={{ marginBottom: 14, borderColor: vencida ? "var(--danger)" : undefined }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <span className="field-label" style={{ marginBottom: 0 }}>
            Próxima cuota (n° {cuota.numero}) · {vencida ? "venció" : "vence"} el {fecha(cuota.vencimiento)}
          </span>
          <strong style={{ fontSize: "1.4rem" }}>{pesos(cuota.total)}</strong>
          <div className="hint" style={{ margin: 0 }}>
            Capital {pesos(cuota.capital)} · interés {pesos(cuota.interes)}
            {cuota.otros ? ` · otros ${pesos(cuota.otros)}` : ""}
          </div>
        </div>
      </div>
      <div className="pill-row" style={{ margin: "10px 0" }}>
        {MEDIOS_PAGO.filter((m) => m !== "Crédito").map((m) => (
          <button key={m} type="button" className="pill" aria-pressed={medio === m} onClick={() => setMedio(m)}>
            {m}
          </button>
        ))}
      </div>
      {error && <p className="form-error">{error}</p>}
      <button
        type="button"
        className="btn-primary"
        style={{ width: "100%" }}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await marcarCuota(cuota.id, true, { fechaPago: vencida ? cuota.vencimiento : hoy, medioPago: medio });
            setError(r.error ?? null);
          })
        }
      >
        {pending ? "Guardando…" : "✓ Marcar como pagada"}
      </button>
      <p className="hint">Se registra sola como gasto en “Gastos Financieros” del mes en que la pagás.</p>
    </section>
  );
}

// ─── Pago anticipado con simulación en vivo ─────────────────

export function PagoAnticipado({
  prestamoId,
  hoy,
  pendientes,
  tna,
  sistema,
  ivaInteres,
}: {
  prestamoId: string;
  hoy: string;
  pendientes: CuotaRow[];
  tna: number;
  sistema: Sistema;
  ivaInteres: boolean;
}) {
  const [monto, setMonto] = useState("");
  const [modalidad, setModalidad] = useState<"Reducir plazo" | "Reducir cuota">("Reducir plazo");
  const [f, setF] = useState(hoy);
  const [medio, setMedio] = useState("Transferencia");
  const [notas, setNotas] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const montoNum = Number(parseMonto(monto) ?? 0);
  const saldo = pendientes.reduce((s, q) => s + q.capital, 0);

  const sim = useMemo(() => {
    if (!(montoNum > 0)) return null;
    const args = { pendientes, monto: montoNum, tna, sistema, ivaInteres };
    return {
      plazo: recalcularPorPrepago({ ...args, modalidad: "Reducir plazo" }),
      cuota: recalcularPorPrepago({ ...args, modalidad: "Reducir cuota" }),
    };
  }, [montoNum, pendientes, tna, sistema, ivaInteres]);
  const elegido = sim ? (modalidad === "Reducir plazo" ? sim.plazo : sim.cuota) : null;

  return (
    <details className="card" style={{ marginBottom: 14 }}>
      <summary>✂️ Adelantar capital (pago anticipado)</summary>
      <div className="card-pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <p className="hint" style={{ margin: 0 }}>
          Escribí cuánto podrías adelantar y mirá cuánto interés evitás pagar antes de confirmar. Es un egreso (va a Extraordinarios) que te ahorra costo futuro. Saldo de capital: {pesos(saldo)}.
        </p>
        <div className="grid-2">
          <label>
            <span className="field-label">Monto a adelantar</span>
            <input className="input" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="200.000" />
          </label>
          <label>
            <span className="field-label">Fecha</span>
            <input className="input" type="date" value={f} onChange={(e) => setF(e.target.value)} />
          </label>
        </div>
        {sistema !== "Americano" && (
          <div className="seg sm" style={{ gridTemplateColumns: "1fr 1fr", marginBottom: 0 }}>
            {(["Reducir plazo", "Reducir cuota"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={modalidad === m} onClick={() => setModalidad(m)}>
                {m}
              </button>
            ))}
          </div>
        )}
        {sim && elegido && (
          <div className="good-box">
            {montoNum > saldo + 0.005 ? (
              <>El monto supera el saldo de capital.</>
            ) : elegido.nuevas.length === 0 ? (
              <>Cancelás el préstamo completo y evitás pagar <strong>{pesos(elegido.ahorro)}</strong> de intereses.</>
            ) : (
              <>
                Evitás pagar <strong>{pesos(elegido.ahorro)}</strong> de intereses
                {elegido.cuotasMenos > 0 ? (
                  <> y terminás <strong>{elegido.cuotasMenos} cuotas antes</strong></>
                ) : (
                  <>; la cuota baja de {pesos(elegido.cuotaAntes ?? 0)} a <strong>{pesos(elegido.cuotaDespues ?? 0)}</strong></>
                )}
                .
                {sistema !== "Americano" && (
                  <div style={{ fontSize: "0.8rem", marginTop: 4, color: "var(--muted)" }}>
                    Comparación: reducir plazo evita {pesos(sim.plazo.ahorro)}; reducir cuota evita {pesos(sim.cuota.ahorro)}.
                  </div>
                )}
              </>
            )}
          </div>
        )}
        <div>
          <span className="field-label">Desde dónde sale la plata</span>
          <div className="pill-row">
            {["Transferencia", "Débito", "Efectivo"].map((m) => (
              <button key={m} type="button" className="pill" aria-pressed={medio === m} onClick={() => setMedio(m)}>
                {m}
              </button>
            ))}
          </div>
        </div>
        <input className="input" placeholder="Nota (opcional)" value={notas} onChange={(e) => setNotas(e.target.value)} />
        {msg.error && <p className="form-error">{msg.error}</p>}
        {msg.ok && <p className="form-ok">{msg.ok}</p>}
        <button
          type="button"
          className="btn-primary"
          disabled={pending || !(montoNum > 0) || montoNum > saldo + 0.005}
          onClick={() => {
            if (!confirm(`¿Registrar el pago anticipado de ${pesos(montoNum)}? Las cuotas pendientes se recalculan.`)) return;
            start(async () => {
              const r = await registrarPagoAnticipado(prestamoId, { fecha: f, monto, modalidad, medioPago: medio, notas });
              if (r.error) setMsg({ error: r.error });
              else {
                setMsg({ ok: `Listo: cuotas recalculadas. Evitás pagar ${pesos(r.ahorro ?? 0)} de intereses. Quedó registrado como egreso en Extraordinarios.` });
                setMonto("");
                setNotas("");
              }
            });
          }}
        >
          {pending ? "Registrando…" : "Registrar pago anticipado"}
        </button>
        <p className="hint" style={{ margin: 0 }}>
          El recálculo usa la TNA y el sistema del préstamo. Si el banco te da un cronograma nuevo, pegalo abajo para que coincida exacto.
        </p>
      </div>
    </details>
  );
}

// ─── Cronograma ─────────────────────────────────────────────

export function Cronograma({ cuotas }: { cuotas: CuotaRow[] }) {
  const [editId, setEditId] = useState<string | null>(null);
  const [verTodas, setVerTodas] = useState(false);
  const [pending, start] = useTransition();
  const primeraPendiente = cuotas.find((q) => !q.pagada)?.id;
  const idx = cuotas.findIndex((q) => q.id === primeraPendiente);
  // Por defecto: las 3 últimas pagadas y las 12 siguientes.
  const visibles = verTodas ? cuotas : cuotas.slice(Math.max(0, (idx < 0 ? cuotas.length : idx) - 3), (idx < 0 ? cuotas.length : idx) + 12);

  if (cuotas.length === 0) return <p className="empty">Sin cuotas. Pegá el cronograma del banco abajo.</p>;

  return (
    <>
      <div className="card table-scroll" style={{ opacity: pending ? 0.6 : 1 }}>
        <table className="tbl">
          <thead>
            <tr>
              <th aria-label="Pagada">✓</th>
              <th>N°</th>
              <th>Vence</th>
              <th className="num">Capital</th>
              <th className="num">Interés</th>
              <th className="num">Otros</th>
              <th className="num">Total</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visibles.map((q) =>
              q.id === editId ? (
                <EditCuota key={q.id} q={q} onDone={() => setEditId(null)} />
              ) : (
                <tr key={q.id} className={`cuota-row${q.pagada ? " pagada" : ""}${q.id === primeraPendiente ? " proxima" : ""}`}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Cuota ${q.numero} pagada`}
                      checked={q.pagada}
                      onChange={(e) => {
                        const pagar = e.target.checked;
                        if (!pagar && !confirm(`¿Desmarcar la cuota ${q.numero}? Se borra el gasto que generó.`)) return;
                        start(async () => {
                          await marcarCuota(q.id, pagar);
                        });
                      }}
                    />
                  </td>
                  <td>{q.numero}</td>
                  <td>{fecha(q.vencimiento)}</td>
                  <td className="num">{fmt(q.capital)}</td>
                  <td className="num">{fmt(q.interes)}</td>
                  <td className="num">{q.otros ? fmt(q.otros) : "—"}</td>
                  <td className="num">
                    <strong>{fmt(q.total)}</strong>
                  </td>
                  <td>
                    <button type="button" className="btn-link" onClick={() => setEditId(q.id)} aria-label={`Editar cuota ${q.numero}`}>
                      ✎
                    </button>
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
      {cuotas.length > visibles.length || verTodas ? (
        <button type="button" className="btn-link" onClick={() => setVerTodas(!verTodas)}>
          {verTodas ? "Ver menos" : `Ver las ${cuotas.length} cuotas`}
        </button>
      ) : null}
      <p className="hint">Al marcar una cuota se registra como gasto en la fecha de vencimiento. Usá ✎ para que coincida con lo que cobra el banco.</p>
    </>
  );
}

function EditCuota({ q, onDone }: { q: CuotaRow; onDone: () => void }) {
  const [v, setV] = useState({
    vencimiento: q.vencimiento,
    capital: String(q.capital).replace(".", ","),
    interes: String(q.interes).replace(".", ","),
    otros: String(q.otros).replace(".", ","),
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <tr className="cuota-row" style={{ background: "var(--accent-soft)" }}>
      <td />
      <td>{q.numero}</td>
      <td>
        <input className="input-sm" type="date" value={v.vencimiento} onChange={set("vencimiento")} style={{ minWidth: 120 }} />
      </td>
      <td>
        <input className="input-sm" inputMode="decimal" value={v.capital} onChange={set("capital")} style={{ minWidth: 80 }} />
      </td>
      <td>
        <input className="input-sm" inputMode="decimal" value={v.interes} onChange={set("interes")} style={{ minWidth: 70 }} />
      </td>
      <td>
        <input className="input-sm" inputMode="decimal" value={v.otros} onChange={set("otros")} style={{ minWidth: 60 }} />
      </td>
      <td colSpan={2}>
        <div className="row" style={{ flexWrap: "nowrap", gap: 4 }}>
          <button
            type="button"
            className="btn-link"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await editarCuota(q.id, v);
                if (r.error) setError(r.error);
                else onDone();
              })
            }
          >
            Guardar
          </button>
          <button type="button" className="btn-link" onClick={onDone}>
            ✕
          </button>
        </div>
        {error && <span className="form-error">{error}</span>}
      </td>
    </tr>
  );
}

// ─── Pegar cronograma ───────────────────────────────────────

export function PegarCronograma({ prestamoId }: { prestamoId: string }) {
  const [texto, setTexto] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  return (
    <details className="card" style={{ margin: "16px 0" }}>
      <summary>📋 Pegar cronograma del banco</summary>
      <div className="card-pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <p className="hint" style={{ margin: 0 }}>
          Copiá las filas desde Excel (o desde el PDF del banco) con las columnas: <strong>N° · Vencimiento · Capital · Interés · Otros</strong>{" "}
          (Otros = IVA, seguros; es opcional). Una cuota por línea. Reemplaza las cuotas no pagadas; las pagadas se respetan.
        </p>
        <textarea
          className="input"
          rows={6}
          style={{ fontFamily: "ui-monospace, monospace", fontSize: "0.8rem" }}
          placeholder={"1\t10/01/2027\t52.300,10\t45.000,00\t9.450,00\n2\t10/02/2027\t53.100,00\t44.200,00\t9.282,00"}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        {msg.error && <p className="form-error">{msg.error}</p>}
        {msg.ok && <p className="form-ok">{msg.ok}</p>}
        <button
          type="button"
          className="btn-secondary"
          disabled={pending || !texto.trim()}
          onClick={() =>
            start(async () => {
              const r = await importarCronograma(prestamoId, texto);
              if (r.error) setMsg({ error: r.error });
              else {
                setMsg({ ok: `Cronograma actualizado: ${r.cantidad} cuotas.` });
                setTexto("");
              }
            })
          }
        >
          {pending ? "Importando…" : "Reemplazar cronograma"}
        </button>
      </div>
    </details>
  );
}

// ─── Datos del préstamo ─────────────────────────────────────

export function DatosPrestamo({
  p,
  pagos,
}: {
  p: { id: string; nombre: string; tna: number; ivaInteres: boolean; notas: string | null };
  pagos: { id: string; label: string }[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <details className="card" style={{ marginBottom: 16 }}>
      <summary>⚙️ Datos del préstamo</summary>
      <form
        className="card-pad"
        style={{ display: "flex", flexDirection: "column", gap: 10 }}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          start(async () => {
            const r = await actualizarDatosPrestamo(p.id, {
              nombre: String(fd.get("nombre") ?? ""),
              tna: String(fd.get("tna") ?? ""),
              ivaInteres: fd.get("ivaInteres") === "on",
              notas: String(fd.get("notas") ?? ""),
            });
            setError(r.error ?? null);
          });
        }}
      >
        <div className="grid-2">
          <label>
            <span className="field-label">Nombre</span>
            <input name="nombre" className="input" defaultValue={p.nombre} />
          </label>
          <label>
            <span className="field-label">TNA (%)</span>
            <input name="tna" className="input" inputMode="decimal" defaultValue={String(+(p.tna * 100).toFixed(2)).replace(".", ",")} />
          </label>
          <label className="span-2 row" style={{ fontSize: "0.86rem" }}>
            <input type="checkbox" name="ivaInteres" defaultChecked={p.ivaInteres} style={{ width: 20, height: 20 }} />
            Suma IVA (21%) sobre el interés (para próximos recálculos)
          </label>
          <label className="span-2">
            <span className="field-label">Notas</span>
            <input name="notas" className="input" defaultValue={p.notas ?? ""} />
          </label>
        </div>
        <p className="hint" style={{ margin: 0 }}>
          Cambiar la TNA no modifica las cuotas actuales: se usa en el próximo pago anticipado. Para corregir cuotas, editalas o pegá el
          cronograma.
        </p>
        {error && <p className="form-error">{error}</p>}
        <button type="submit" className="btn-secondary" disabled={pending}>
          Guardar datos
        </button>
        {pagos.length > 0 && (
          <div>
            <span className="field-label">Borrar un pago anticipado (no deshace el recálculo de cuotas)</span>
            {pagos.map((x) => (
              <div key={x.id} className="row" style={{ justifyContent: "space-between" }}>
                <span style={{ fontSize: "0.86rem" }}>{x.label}</span>
                <button
                  type="button"
                  className="btn-danger-link"
                  onClick={() => {
                    if (confirm("¿Borrar este pago anticipado y su movimiento? El cronograma no vuelve atrás.")) start(() => borrarPagoAnticipado(x.id));
                  }}
                >
                  Borrar
                </button>
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          className="btn-danger-link"
          style={{ alignSelf: "flex-start" }}
          onClick={() => {
            if (!confirm(`¿Borrar el préstamo ${p.nombre} y su cronograma? Los gastos de cuotas ya pagadas quedan en Movimientos.`)) return;
            start(async () => {
              await borrarPrestamo(p.id);
              router.push("/prestamos");
            });
          }}
        >
          Borrar préstamo
        </button>
      </form>
    </details>
  );
}
