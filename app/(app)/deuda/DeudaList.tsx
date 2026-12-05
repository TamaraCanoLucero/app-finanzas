"use client";

import { useState, useTransition } from "react";
import type { DeudaRow } from "@/lib/queries";
import { TIPOS_DEUDA } from "@/lib/dominio";
import { monto, pesos, porcentaje } from "@/lib/format";
import { actualizarDeuda, borrarDeuda, crearDeuda, type DeudaInput } from "./actions";

const str = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));

function Campos({ d }: { d?: DeudaRow }) {
  return (
    <div className="grid-3">
      <label className="span-2">
        <span className="field-label">Acreedor</span>
        <input name="acreedor" className="input" required defaultValue={d?.acreedor} />
      </label>
      <label>
        <span className="field-label">Tipo</span>
        <select name="tipoDeuda" className="select" defaultValue={d?.tipoDeuda ?? "Tarjeta de crédito"}>
          {TIPOS_DEUDA.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="field-label">Saldo ARS</span>
        <input name="saldoArs" className="input" inputMode="decimal" defaultValue={str(d?.saldoArs ?? null)} />
      </label>
      <label>
        <span className="field-label">Saldo USD</span>
        <input name="saldoUsd" className="input" inputMode="decimal" defaultValue={str(d?.saldoUsd ?? null)} />
      </label>
      <label>
        <span className="field-label">TNA (%)</span>
        <input
          name="tna"
          className="input"
          inputMode="decimal"
          placeholder="77"
          defaultValue={d?.tna == null ? "" : String(+(d.tna * 100).toFixed(2)).replace(".", ",")}
        />
      </label>
      <label>
        <span className="field-label">Cuota mínima (ARS)</span>
        <input name="cuotaMinima" className="input" inputMode="decimal" defaultValue={str(d?.cuotaMinima ?? null)} />
      </label>
      <label>
        <span className="field-label">Cuotas restantes</span>
        <input name="cuotasRestantes" className="input" inputMode="numeric" defaultValue={d?.cuotasRestantes ?? ""} />
      </label>
      <label>
        <span className="field-label">Fin estimado</span>
        <input name="fechaFinEstimada" type="date" className="input" defaultValue={d?.fechaFinEstimada ?? ""} />
      </label>
      <label className="span-2">
        <span className="field-label">Notas</span>
        <input name="notas" className="input" defaultValue={d?.notas ?? ""} />
      </label>
    </div>
  );
}

function leer(form: HTMLFormElement): DeudaInput {
  const fd = new FormData(form);
  const g = (k: string) => String(fd.get(k) ?? "");
  return {
    acreedor: g("acreedor"),
    tipoDeuda: g("tipoDeuda"),
    saldoArs: g("saldoArs"),
    saldoUsd: g("saldoUsd"),
    tna: g("tna"),
    cuotaMinima: g("cuotaMinima"),
    cuotasRestantes: g("cuotasRestantes"),
    fechaFinEstimada: g("fechaFinEstimada"),
    notas: g("notas"),
  };
}

function DeudaForm({ d, onDone, submitLabel }: { d?: DeudaRow; onDone: () => void; submitLabel: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="card-pad"
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
      onSubmit={(e) => {
        e.preventDefault();
        const input = leer(e.currentTarget);
        start(async () => {
          const res = d ? await actualizarDeuda(d.id, input) : await crearDeuda(input);
          if (res.error) setError(res.error);
          else onDone();
        });
      }}
    >
      <Campos d={d} />
      {error && <p className="form-error">{error}</p>}
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <button type="button" className="btn-secondary" onClick={onDone}>
          Cancelar
        </button>
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Guardando…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

export function DeudaList({ rows }: { rows: DeudaRow[] }) {
  const [editId, setEditId] = useState<string | null>(null);
  const [nueva, setNueva] = useState(false);
  const [pending, start] = useTransition();

  return (
    <>
      {nueva ? (
        <div className="card" style={{ marginBottom: 16 }}>
          <DeudaForm onDone={() => setNueva(false)} submitLabel="Agregar deuda" />
        </div>
      ) : (
        <button type="button" className="btn-secondary" style={{ marginBottom: 16 }} onClick={() => setNueva(true)}>
          ＋ Agregar deuda
        </button>
      )}

      {rows.length === 0 && <p className="empty">Todavía no cargaste deudas.</p>}

      {rows.map((d) =>
        d.id === editId ? (
          <div key={d.id} className="card" style={{ marginBottom: 10, background: "var(--accent-soft)" }}>
            <DeudaForm d={d} onDone={() => setEditId(null)} submitLabel="Guardar cambios" />
          </div>
        ) : (
          <div key={d.id} className="card card-pad" style={{ marginBottom: 10, opacity: pending ? 0.6 : 1 }}>
            <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
              <div className="row" style={{ flexWrap: "nowrap", minWidth: 0 }}>
                <span className={d.prioridad ? "rank" : "rank none"} title="Prioridad de pago (avalancha)">
                  {d.prioridad ?? "–"}
                </span>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ overflowWrap: "anywhere" }}>{d.acreedor}</strong>
                  <div className="sub" style={{ margin: 0 }}>
                    {d.tipoDeuda}
                  </div>
                </div>
              </div>
              <strong style={{ fontSize: "1.1rem", whiteSpace: "nowrap" }}>TNA {porcentaje(d.tna)}</strong>
            </div>

            <div className="grid-3" style={{ marginTop: 10, fontSize: "0.88rem" }}>
              <Dato label="Saldo ARS" v={d.saldoArs == null ? "—" : pesos(d.saldoArs)} />
              <Dato label="Saldo USD" v={d.saldoUsd == null ? "—" : `US$ ${monto(d.saldoUsd)}`} />
              <Dato label="Cuota mínima" v={d.cuotaMinima == null ? "—" : pesos(d.cuotaMinima)} />
              <Dato label="Cuotas restantes" v={d.cuotasRestantes ?? "—"} />
              <Dato label="Fin estimado" v={d.fechaFinEstimada ? d.fechaFinEstimada.split("-").reverse().join("/") : "—"} />
            </div>
            {d.notas && <p className="sub" style={{ margin: "8px 0 0" }}>{d.notas}</p>}
            {d.tna == null && (
              <p className="alert info" style={{ marginTop: 8 }}>
                Sin TNA cargada: queda fuera del ranking de prioridad.
              </p>
            )}
            {d.alertas.map((a) => (
              <p key={a} className="alert" style={{ marginTop: 8 }}>
                ⚠ {a}
              </p>
            ))}
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn-link" onClick={() => setEditId(d.id)}>
                Editar
              </button>
              <button
                type="button"
                className="btn-danger-link"
                onClick={() => {
                  if (confirm(`¿Borrar la deuda con ${d.acreedor}?`)) start(() => borrarDeuda(d.id));
                }}
              >
                Borrar
              </button>
            </div>
          </div>
        ),
      )}
    </>
  );
}

function Dato({ label, v }: { label: string; v: React.ReactNode }) {
  return (
    <div>
      <span className="field-label" style={{ marginBottom: 0 }}>
        {label}
      </span>
      {v}
    </div>
  );
}
