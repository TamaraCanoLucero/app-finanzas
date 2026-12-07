"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SISTEMAS_AMORTIZACION } from "@/lib/dominio";
import { crearPrestamo } from "./actions";

const AYUDA_SISTEMA: Record<string, string> = {
  Francés: "Cuota fija. Al principio pagás más interés y menos capital. Es el de la mayoría de los préstamos personales (BNA incluido).",
  Alemán: "Capital fijo por cuota: la cuota empieza alta y va bajando.",
  Americano: "Pagás sólo interés todos los meses y el capital entero al final.",
  Otro: "Se genera como francés y después lo ajustás cuota por cuota o pegás el cronograma del banco.",
};

export function NuevoPrestamo({ hoy }: { hoy: string }) {
  const [abierto, setAbierto] = useState(false);
  const [sistema, setSistema] = useState("Francés");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  if (!abierto) {
    return (
      <button type="button" className="btn-secondary" style={{ marginBottom: 16 }} onClick={() => setAbierto(true)}>
        ＋ Agregar préstamo
      </button>
    );
  }

  return (
    <form
      className="card card-pad"
      style={{ marginBottom: 16, display: "flex", flexDirection: "column", gap: 12 }}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const g = (k: string) => String(fd.get(k) ?? "");
        start(async () => {
          const r = await crearPrestamo({
            nombre: g("nombre"),
            montoOriginal: g("montoOriginal"),
            tna: g("tna"),
            sistema,
            plazoCuotas: g("plazoCuotas"),
            fechaPrimeraCuota: g("fechaPrimeraCuota"),
            ivaInteres: fd.get("ivaInteres") === "on",
            cuotasPagadas: g("cuotasPagadas"),
            notas: g("notas"),
          });
          if (r.error) setError(r.error);
          else router.push(`/prestamos/${r.id}`);
        });
      }}
    >
      <strong>Nuevo préstamo</strong>
      <div className="grid-2">
        <label className="span-2">
          <span className="field-label">Nombre</span>
          <input name="nombre" className="input" required placeholder="BNA" />
        </label>
        <label>
          <span className="field-label">Monto original</span>
          <input name="montoOriginal" className="input" inputMode="decimal" required />
        </label>
        <label>
          <span className="field-label">TNA (%)</span>
          <input name="tna" className="input" inputMode="decimal" required placeholder="45" />
        </label>
        <label>
          <span className="field-label">Plazo (cuotas)</span>
          <input name="plazoCuotas" className="input" inputMode="numeric" required placeholder="60" />
        </label>
        <label>
          <span className="field-label">1ª cuota vence</span>
          <input name="fechaPrimeraCuota" type="date" className="input" required defaultValue={hoy} />
        </label>
        <div className="span-2">
          <span className="field-label">Sistema de amortización</span>
          <div className="pill-row">
            {SISTEMAS_AMORTIZACION.map((s) => (
              <button key={s} type="button" className="pill" aria-pressed={sistema === s} onClick={() => setSistema(s)}>
                {s}
              </button>
            ))}
          </div>
          <p className="hint">{AYUDA_SISTEMA[sistema]}</p>
        </div>
        <label>
          <span className="field-label">Cuotas ya pagadas</span>
          <input name="cuotasPagadas" className="input" inputMode="numeric" placeholder="0" />
        </label>
        <label className="row" style={{ fontSize: "0.86rem", marginTop: 16 }}>
          <input type="checkbox" name="ivaInteres" style={{ width: 20, height: 20 }} />
          Suma IVA (21%) sobre el interés
        </label>
        <label className="span-2">
          <span className="field-label">Notas</span>
          <input name="notas" className="input" />
        </label>
      </div>
      <p className="hint" style={{ marginTop: 0 }}>
        Las cuotas ya pagadas se marcan sin crear gastos (ya figuran en tu histórico). El cronograma se calcula solo; después lo podés
        ajustar cuota por cuota o pegar el del banco.
      </p>
      {error && <p className="form-error">{error}</p>}
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <button type="button" className="btn-secondary" onClick={() => setAbierto(false)}>
          Cancelar
        </button>
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Creando…" : "Crear y ver cronograma"}
        </button>
      </div>
    </form>
  );
}
