"use client";

import { useActionState } from "react";
import { crearMovimiento, type MovFormState } from "./actions";
import { MovimientoFields } from "./MovimientoFields";

export function NuevoMovimiento({ hoy, ultimoTc }: { hoy: string; ultimoTc: number | null }) {
  const [state, action, pending] = useActionState<MovFormState, FormData>(crearMovimiento, {});
  // Después de guardar, el formulario se vacía (nueva key) y queda abierto para cargar otro.
  const formKey = state.ok ?? 0;

  return (
    <details className="card" style={{ marginBottom: 16 }}>
      <summary>＋ Nuevo gasto</summary>
      <form action={action} key={formKey} className="card-pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <MovimientoFields d={{ fecha: hoy }} nuevo ultimoTc={ultimoTc} />
        {state.error && <p className="form-error">{state.error}</p>}
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Guardando…" : "Guardar"}
        </button>
      </form>
      {state.ok && !state.error && (
        <p className="form-ok" style={{ padding: "0 14px 12px" }}>
          {state.creados && state.creados > 1 ? `Guardado: ${state.creados} cuotas.` : "Guardado."}
        </p>
      )}
    </details>
  );
}
