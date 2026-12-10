"use client";

import { useMemo, useState, useTransition } from "react";
import { CATEGORIAS_POR_CLASE, SIN_CATEGORIZAR } from "@/lib/categorias";
import { mesLargo } from "@/lib/meses";
import { parseMonto } from "@/lib/numeros";
import { pesos } from "@/lib/format";
import { sugerir, vigente, type PresupuestoDef } from "@/lib/presupuesto";
import type { CatMes } from "@/lib/queries";
import { guardarPresupuesto } from "./actions";

const CATS = CATEGORIAS_POR_CLASE.Gasto.filter((c) => c.nombre !== SIN_CATEGORIZAR);
const fmt = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

function valoresIniciales(defs: readonly PresupuestoDef[], mes: string): Record<string, string> {
  return Object.fromEntries(
    CATS.map((c) => {
      const v = vigente(defs, c.nombre, mes);
      return [c.nombre, v > 0 ? fmt.format(v) : ""];
    }),
  );
}

export function Editor({ defs, real, mesInicial }: { defs: PresupuestoDef[]; real: CatMes[]; mesInicial: string }) {
  const [mes, setMes] = useState(mesInicial);
  const [valores, setValores] = useState(() => valoresIniciales(defs, mesInicial));
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pending, start] = useTransition();

  const gastoPorMes = useMemo(() => {
    const m = new Map<string, Map<string, number>>();
    for (const r of real) {
      const fila = m.get(r.mes) ?? new Map<string, number>();
      fila.set(r.categoria, (fila.get(r.categoria) ?? 0) + r.total);
      m.set(r.mes, fila);
    }
    return m;
  }, [real]);
  const sugeridos = useMemo(() => Object.fromEntries(CATS.map((c) => [c.nombre, sugerir(gastoPorMes, c.nombre, mes)])), [gastoPorMes, mes]);
  const total = CATS.reduce((s, c) => s + (Number(parseMonto(valores[c.nombre]) ?? 0) || 0), 0);
  const hayPosteriores = defs.some((d) => d.desdeMes > mes);

  function cambiarMes(m: string) {
    if (!m) return;
    setMes(m);
    setValores(valoresIniciales(defs, m));
    setMsg(null);
  }

  function completarSugeridos() {
    setValores((v) => {
      const n = { ...v };
      for (const c of CATS) if (!n[c.nombre]?.trim() && sugeridos[c.nombre] > 0) n[c.nombre] = fmt.format(sugeridos[c.nombre]);
      return n;
    });
  }

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    start(async () => {
      const r = await guardarPresupuesto(mes, valores);
      if (r.error) setMsg({ ok: false, texto: r.error });
      else setMsg({ ok: true, texto: r.cambios ? `Guardado: rige desde ${mesLargo(mes)}.` : "No había cambios." });
    });
  }

  return (
    <form onSubmit={guardar}>
      <div className="card card-pad" style={{ marginBottom: 12 }}>
        <label>
          <span className="field-label">Rige desde</span>
          <input type="month" className="input" value={mes} onChange={(e) => cambiarMes(e.target.value)} />
        </label>
        {hayPosteriores && (
          <p className="hint">Ya hay presupuestos cargados para meses posteriores: desde esos meses siguen mandando los que cargaste ahí.</p>
        )}
      </div>

      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
        <span className="field-label" style={{ margin: 0 }}>
          Monto por mes
        </span>
        <button type="button" className="btn-link" onClick={completarSugeridos}>
          Completar vacíos con el promedio de 3 meses
        </button>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        {CATS.map((c) => (
          <div key={c.nombre} className="pres-edit">
            <label htmlFor={`p-${c.nombre}`}>
              <span>
                {c.emoji} {c.nombre}
              </span>
              {sugeridos[c.nombre] > 0 && <small>Promedio 3 meses: {pesos(sugeridos[c.nombre])}</small>}
              {c.nombre === "Extraordinarios" && <small>Los pagos anticipados de préstamos no cuentan acá.</small>}
            </label>
            <input
              id={`p-${c.nombre}`}
              className="input"
              inputMode="decimal"
              autoComplete="off"
              placeholder="—"
              value={valores[c.nombre] ?? ""}
              onChange={(e) => setValores({ ...valores, [c.nombre]: e.target.value })}
            />
          </div>
        ))}
        <div className="pres-edit" style={{ fontWeight: 700 }}>
          <span>Total presupuestado</span>
          <span style={{ textAlign: "right", paddingRight: 10 }}>{pesos(total)}</span>
        </div>
      </div>

      {msg && (
        <p className={msg.ok ? "form-ok" : "form-error"} role={msg.ok ? "status" : "alert"}>
          {msg.texto}
        </p>
      )}
      <div className="save-bar">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Guardando…" : `Guardar desde ${mesLargo(mes)}`}
        </button>
      </div>
    </form>
  );
}
