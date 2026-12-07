"use client";

import { useState } from "react";
import { MEDIOS_PAGO, MONEDAS, TIPOS } from "@/lib/dominio";
import { CATEGORIAS_POR_CLASE, CLASE_LABEL, CLASES, type Clase } from "@/lib/categorias";

export type MovDefaults = {
  fecha: string;
  mesResumen: string;
  clase: string;
  detalle: string;
  categoria: string;
  tipo: string;
  medioPago: string;
  moneda: string;
  monto: string;
  tipoCambio: string | null;
  cuotaN: number | null;
  cuotasTotales: number | null;
  fuente: string | null;
};

/** Campos para editar un movimiento existente (la carga nueva es la pantalla Cargar). */
export function MovimientoFields({ d, ultimoTc }: { d: MovDefaults; ultimoTc?: number | null }) {
  const [clase, setClase] = useState<Clase>((CLASES as readonly string[]).includes(d.clase) ? (d.clase as Clase) : "Gasto");
  const [moneda, setMoneda] = useState(d.moneda);
  const cats = CATEGORIAS_POR_CLASE[clase].filter((c) => !c.automatica);

  return (
    <div className="grid-3">
      <label>
        <span className="field-label">Clase</span>
        <select name="clase" className="select" value={clase} onChange={(e) => setClase(e.target.value as Clase)}>
          {CLASES.map((c) => (
            <option key={c} value={c}>
              {CLASE_LABEL[c]}
            </option>
          ))}
        </select>
      </label>
      <label className="span-2">
        <span className="field-label">Detalle</span>
        <input name="detalle" className="input" required defaultValue={d.detalle} autoComplete="off" />
      </label>
      <label>
        <span className="field-label">Monto</span>
        <input name="monto" className="input" required inputMode="decimal" defaultValue={d.monto} />
      </label>
      <label>
        <span className="field-label">Moneda</span>
        <select name="moneda" className="select" value={moneda} onChange={(e) => setMoneda(e.target.value)}>
          {MONEDAS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      {moneda === "USD" && (
        <label>
          <span className="field-label">Tipo de cambio</span>
          <input
            name="tipoCambio"
            className="input"
            required
            inputMode="decimal"
            defaultValue={d.tipoCambio ?? (ultimoTc ? String(ultimoTc).replace(".", ",") : "")}
          />
        </label>
      )}
      <label>
        <span className="field-label">Categoría</span>
        <select name="categoria" className="select" key={clase} defaultValue={cats.some((c) => c.nombre === d.categoria) ? d.categoria : cats[0]?.nombre}>
          {cats.map((c) => (
            <option key={c.nombre} value={c.nombre}>
              {c.emoji} {c.nombre}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="field-label">Medio de pago</span>
        <select name="medioPago" className="select" defaultValue={d.medioPago}>
          {MEDIOS_PAGO.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="field-label">Tipo</span>
        <select name="tipo" className="select" defaultValue={d.tipo}>
          {TIPOS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="field-label">Fecha</span>
        <input name="fecha" type="date" className="input" required defaultValue={d.fecha} />
      </label>
      <label>
        <span className="field-label">Mes del resumen</span>
        <input name="mesResumen" type="month" className="input" required defaultValue={d.mesResumen} />
      </label>
      <label>
        <span className="field-label">Cuota N°</span>
        <input name="cuotaN" className="input" inputMode="numeric" defaultValue={d.cuotaN ?? ""} />
      </label>
      <label>
        <span className="field-label">De (total)</span>
        <input name="cuotasTotales" className="input" inputMode="numeric" defaultValue={d.cuotasTotales ?? ""} />
      </label>
      <label className="span-2">
        <span className="field-label">Fuente / nota</span>
        <input name="fuente" className="input" defaultValue={d.fuente ?? ""} />
      </label>
    </div>
  );
}
