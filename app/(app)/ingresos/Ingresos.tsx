"use client";

import { useActionState, useTransition } from "react";
import type { IngresoRow } from "@/lib/queries";
import { mesLargo } from "@/lib/meses";
import { pesos } from "@/lib/format";
import { borrarIngreso, crearIngreso, type IngresoState } from "./actions";

export function NuevoIngreso({ mes }: { mes: string }) {
  const [state, action, pending] = useActionState<IngresoState, FormData>(crearIngreso, {});
  const key = state.ok ?? 0; // nueva key → formulario vacío después de guardar
  return (
    <form action={action} key={key} className="card card-pad" style={{ marginBottom: 16, display: "flex", flexDirection: "column", gap: 10 }}>
      <div className="grid-3">
        <label>
          <span className="field-label">Mes</span>
          <input name="mes" type="month" className="input" required defaultValue={mes} />
        </label>
        <label>
          <span className="field-label">Tipo</span>
          <select name="tipo" className="select" defaultValue="Fijo">
            <option>Fijo</option>
            <option>Variable</option>
          </select>
        </label>
        <label>
          <span className="field-label">Monto (ARS)</span>
          <input name="montoArs" className="input" required inputMode="decimal" />
        </label>
        <label className="span-2">
          <span className="field-label">Detalle (opcional)</span>
          <input name="detalle" className="input" placeholder="Sueldo, freelance…" />
        </label>
      </div>
      {state.error && <p className="form-error">{state.error}</p>}
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? "Guardando…" : "Agregar ingreso"}
      </button>
    </form>
  );
}

export function IngresosList({ rows }: { rows: IngresoRow[] }) {
  const [pending, start] = useTransition();
  if (rows.length === 0) return <p className="empty">Todavía no hay ingresos cargados.</p>;
  const porMes = new Map<string, IngresoRow[]>();
  for (const r of rows) porMes.set(r.mes, [...(porMes.get(r.mes) ?? []), r]);
  return (
    <div style={{ opacity: pending ? 0.6 : 1 }}>
      {[...porMes.entries()].map(([mes, items]) => (
        <section key={mes} className="card" style={{ marginBottom: 12 }}>
          <div className="row card-pad" style={{ justifyContent: "space-between", paddingBottom: 4 }}>
            <strong style={{ textTransform: "capitalize" }}>{mesLargo(mes)}</strong>
            <strong>{pesos(items.reduce((s, i) => s + i.montoArs, 0))}</strong>
          </div>
          {items.map((i) => (
            <div key={i.id} className="mov">
              <span className="det">
                <span className="tag">{i.tipo}</span>
                {i.detalle ?? ""}
              </span>
              <span className="amt">{pesos(i.montoArs)}</span>
              <span className="acts">
                <button
                  type="button"
                  className="btn-danger-link"
                  onClick={() => {
                    if (confirm("¿Borrar este ingreso?")) start(() => borrarIngreso(i.id));
                  }}
                >
                  Borrar
                </button>
              </span>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
