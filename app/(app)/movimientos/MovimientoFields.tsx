"use client";

import { useState } from "react";
import { CATEGORIAS, MEDIOS_PAGO, MONEDAS, SIN_CATEGORIZAR, TIPOS } from "@/lib/dominio";
import { addMeses } from "@/lib/meses";

export type MovDefaults = {
  fecha: string;
  mesResumen?: string;
  detalle?: string;
  categoria?: string;
  tipo?: string;
  medioPago?: string;
  moneda?: string;
  monto?: string;
  tipoCambio?: string | null;
  cuotaN?: number | null;
  cuotasTotales?: number | null;
  fuente?: string | null;
};

/** Con tarjeta de crédito, una compra se cobra en el resumen del mes siguiente. */
function mesSugerido(fecha: string, medio: string): string {
  const mes = fecha.slice(0, 7);
  return medio === "Crédito" ? addMeses(mes, 1) : mes;
}

/**
 * Campos de un movimiento (inputs no controlados con `name`), compartidos por el alta y la edición.
 * El mes de resumen se sugiere solo a partir de la fecha y el medio de pago hasta que se lo toca a mano.
 */
export function MovimientoFields({ d, nuevo, ultimoTc }: { d: MovDefaults; nuevo?: boolean; ultimoTc?: number | null }) {
  const [moneda, setMoneda] = useState(d.moneda ?? "ARS");
  const [fecha, setFecha] = useState(d.fecha);
  const [medio, setMedio] = useState(d.medioPago ?? "Crédito");
  const [mesManual, setMesManual] = useState<string | null>(nuevo ? null : (d.mesResumen ?? null));
  const [cuotas, setCuotas] = useState(d.cuotasTotales ? String(d.cuotasTotales) : "");
  const mes = mesManual ?? (fecha ? mesSugerido(fecha, medio) : "");

  return (
    <div className="grid-3">
      <label className="span-2">
        <span className="field-label">Detalle</span>
        <input name="detalle" className="input" required defaultValue={d.detalle} autoComplete="off" />
      </label>
      <label>
        <span className="field-label">Monto (negativo = devolución)</span>
        <input name="monto" className="input" required inputMode="decimal" defaultValue={d.monto} placeholder="12.500,50" />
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
        <select name="categoria" className="select" defaultValue={d.categoria ?? SIN_CATEGORIZAR}>
          {CATEGORIAS.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="field-label">Medio de pago</span>
        <select name="medioPago" className="select" value={medio} onChange={(e) => setMedio(e.target.value)}>
          {MEDIOS_PAGO.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="field-label">Tipo</span>
        <select name="tipo" className="select" defaultValue={d.tipo ?? "Variable"}>
          {TIPOS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="field-label">Fecha de compra</span>
        <input name="fecha" type="date" className="input" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </label>
      <label>
        <span className="field-label">Mes del resumen (cuándo se paga)</span>
        <input name="mesResumen" type="month" className="input" required value={mes} onChange={(e) => setMesManual(e.target.value)} />
      </label>
      <label>
        <span className="field-label">Cuota N°</span>
        <input name="cuotaN" className="input" inputMode="numeric" defaultValue={d.cuotaN ?? ""} placeholder={cuotas ? "1" : ""} />
      </label>
      <label>
        <span className="field-label">De (total cuotas)</span>
        <input name="cuotasTotales" className="input" inputMode="numeric" value={cuotas} onChange={(e) => setCuotas(e.target.value)} />
      </label>
      {nuevo && Number(cuotas) > 1 && (
        <label className="span-2 row" style={{ fontSize: "0.88rem" }}>
          <input type="checkbox" name="generarCuotas" defaultChecked style={{ width: 20, height: 20 }} />
          Crear también las cuotas siguientes (una por mes, con el monto de una cuota)
        </label>
      )}
      <label className="span-2">
        <span className="field-label">Fuente (opcional)</span>
        <input name="fuente" className="input" defaultValue={d.fuente ?? ""} placeholder="Resumen Visa nov" />
      </label>
    </div>
  );
}
