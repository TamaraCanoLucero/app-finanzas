"use client";

import { useState, useTransition } from "react";
import { importarMovimientos, type ImportResult } from "./actions";

const COLUMNAS = "fecha;mesResumen;clase;detalle;categoria;tipo;medioPago;moneda;monto;tipoCambio;cuotaN;cuotasTotales;fuente";

export function Importar() {
  const [texto, setTexto] = useState("");
  const [res, setRes] = useState<ImportResult | null>(null);
  const [pending, start] = useTransition();

  return (
    <details className="card" style={{ marginBottom: 16 }}>
      <summary>⬆ Importar movimientos (CSV)</summary>
      <div className="card-pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <p className="hint" style={{ margin: 0 }}>
          Elegí un archivo .csv o pegá el contenido. Columnas: <code style={{ wordBreak: "break-all" }}>{COLUMNAS}</code>.
          Si una fila tiene error no se importa nada. Lo que ya está cargado igual no se duplica.
        </p>
        <input
          type="file"
          accept=".csv,text/csv,text/plain"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) setTexto(await f.text());
            setRes(null);
          }}
        />
        <textarea className="input" rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={COLUMNAS} />
        {res?.errores && (
          <div className="form-error">
            {res.errores.map((e) => (
              <div key={e}>{e}</div>
            ))}
          </div>
        )}
        {res?.importados != null && (
          <p className="form-ok" style={{ margin: 0 }}>
            Importados: {res.importados}.{res.repetidos ? ` Ya estaban cargados (no se duplicaron): ${res.repetidos}.` : ""}
          </p>
        )}
        <button
          type="button"
          className="btn-primary"
          disabled={pending || !texto.trim()}
          onClick={() =>
            start(async () => {
              const r = await importarMovimientos(texto);
              setRes(r);
              if (!r.errores) setTexto("");
            })
          }
        >
          {pending ? "Importando…" : "Importar"}
        </button>
      </div>
    </details>
  );
}
