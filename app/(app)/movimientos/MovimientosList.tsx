"use client";

import { useState, useTransition } from "react";
import type { MovimientoRow } from "@/lib/queries";
import { monto as fmtMonto, pesos } from "@/lib/format";
import { mesCorto } from "@/lib/meses";
import { actualizarMovimiento, borrarMovimiento } from "./actions";
import { MovimientoFields } from "./MovimientoFields";

export function MovimientosList({ rows, ultimoTc }: { rows: MovimientoRow[]; ultimoTc: number | null }) {
  const [editId, setEditId] = useState<string | null>(null);
  if (rows.length === 0) return <p className="empty">No hay movimientos con estos filtros.</p>;
  return (
    <div className="card">
      {rows.map((r) =>
        r.id === editId ? (
          <EditRow key={r.id} r={r} ultimoTc={ultimoTc} onDone={() => setEditId(null)} />
        ) : (
          <Row key={r.id} r={r} onEdit={() => setEditId(r.id)} />
        ),
      )}
    </div>
  );
}

function Row({ r, onEdit }: { r: MovimientoRow; onEdit: () => void }) {
  const [pending, start] = useTransition();
  const [y, m, d] = r.fecha.split("-");
  return (
    <div className="mov" style={pending ? { opacity: 0.5 } : undefined}>
      <span className="det">{r.detalle}</span>
      <span className={r.montoArs < 0 ? "amt neg" : "amt"}>{pesos(r.montoArs)}</span>
      <span className="meta">
        <span className={r.categoria === "Sin Categorizar" ? "tag warn" : "tag"}>{r.categoria}</span>
        {r.medioPago} · {d}/{m}/{y.slice(2)} → resumen {mesCorto(r.mesResumen)}
        {r.cuotasTotales ? ` · cuota ${r.cuotaN ?? "?"}/${r.cuotasTotales}` : ""}
        {r.tipo === "Fijo" ? " · fijo" : ""}
      </span>
      <span className="meta" style={{ textAlign: "right" }}>
        {r.moneda === "USD" && `US$ ${fmtMonto(Number(r.monto))} × ${fmtMonto(Number(r.tipoCambio))}`}
      </span>
      <span className="acts">
        <button type="button" className="btn-link" onClick={onEdit}>
          Editar
        </button>
        <button
          type="button"
          className="btn-danger-link"
          disabled={pending}
          onClick={() => {
            if (confirm(`¿Borrar "${r.detalle}"?`)) start(() => borrarMovimiento(r.id));
          }}
        >
          Borrar
        </button>
      </span>
    </div>
  );
}

function EditRow({ r, ultimoTc, onDone }: { r: MovimientoRow; ultimoTc: number | null; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="mov-edit"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const g = (k: string) => (fd.get(k) == null ? null : String(fd.get(k)));
        start(async () => {
          const res = await actualizarMovimiento(r.id, {
            fecha: g("fecha") ?? "",
            mesResumen: g("mesResumen") ?? "",
            detalle: g("detalle") ?? "",
            categoria: g("categoria"),
            tipo: g("tipo") ?? "",
            medioPago: g("medioPago") ?? "",
            moneda: g("moneda") ?? "",
            monto: g("monto") ?? "",
            tipoCambio: g("tipoCambio"),
            cuotaN: g("cuotaN"),
            cuotasTotales: g("cuotasTotales"),
            fuente: g("fuente"),
          });
          if (res.error) setError(res.error);
          else onDone();
        });
      }}
    >
      <MovimientoFields
        d={{ ...r, monto: r.monto.replace(".", ","), tipoCambio: r.tipoCambio?.replace(".", ",") ?? null }}
        ultimoTc={ultimoTc}
      />
      {error && <p className="form-error">{error}</p>}
      <div className="row" style={{ marginTop: 10, justifyContent: "flex-end" }}>
        <button type="button" className="btn-secondary" onClick={onDone}>
          Cancelar
        </button>
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Guardando…" : "Guardar cambios"}
        </button>
      </div>
    </form>
  );
}
