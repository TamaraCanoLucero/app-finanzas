"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { CATEGORIAS_POR_CLASE, CLASE_LABEL, CLASES, SIN_CATEGORIZAR, infoCategoria, type Clase } from "@/lib/categorias";
import { MEDIOS_PAGO } from "@/lib/dominio";
import { addMeses, mesLargo } from "@/lib/meses";
import { parseMonto } from "@/lib/numeros";
import { pesos } from "@/lib/format";
import type { Sugerencia } from "@/lib/queries";
import { vigente, type PresupuestoDef } from "@/lib/presupuesto";
import { deshacerRegistro, registrarMovimiento } from "../movimientos/actions";

type Props = {
  hoy: string;
  ayer: string;
  ultimoTc: number | null;
  ultimoMedio: string;
  sugerencias: Sugerencia[];
  usoCategorias: Record<string, number>;
  presupuestos: PresupuestoDef[];
  /** Gasto ya cargado por mes y categoría (sin pagos anticipados), para el aviso de presupuesto. */
  gastado: Record<string, Record<string, number>>;
};

/** Con tarjeta de crédito, lo que se compra este mes se paga en el resumen del mes siguiente. */
function mesSugerido(fecha: string, medio: string): string {
  const mes = fecha.slice(0, 7);
  return medio === "Crédito" ? addMeses(mes, 1) : mes;
}

const MEDIO_DEFAULT: Record<Clase, string> = { Gasto: "Débito", Ingreso: "Transferencia", Ahorro: "Transferencia" };

export function CargaRapida({ hoy, ayer, ultimoTc, ultimoMedio, sugerencias, usoCategorias, presupuestos, gastado }: Props) {
  const [clase, setClase] = useState<Clase>("Gasto");
  const [monto, setMonto] = useState("");
  const [moneda, setMoneda] = useState<"ARS" | "USD">("ARS");
  const [tc, setTc] = useState(ultimoTc ? String(ultimoTc).replace(".", ",") : "");
  const [detalle, setDetalle] = useState("");
  const [categoria, setCategoria] = useState<string | null>(null);
  const [catTocada, setCatTocada] = useState(false);
  const [medio, setMedio] = useState(ultimoMedio || "Débito");
  const [fecha, setFecha] = useState(hoy);
  const [mesManual, setMesManual] = useState<string | null>(null);
  const [tipo, setTipo] = useState<"Fijo" | "Variable" | null>(null);
  const [cuotas, setCuotas] = useState("");
  const [fuente, setFuente] = useState("");
  const [masOpciones, setMasOpciones] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ texto: string; ids: string[] } | null>(null);
  const [pending, start] = useTransition();
  const [hover, setHover] = useState<{ nombre: string; top: number } | null>(null);
  const montoRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cats = useMemo(
    () =>
      CATEGORIAS_POR_CLASE[clase]
        .filter((c) => !c.automatica && c.nombre !== SIN_CATEGORIZAR)
        .map((c, i) => ({ c, i }))
        // Las que más usás primero; a igual uso, el orden del Excel.
        .sort((a, b) => (usoCategorias[b.c.nombre] ?? 0) - (usoCategorias[a.c.nombre] ?? 0) || a.i - b.i)
        .map(({ c }) => c),
    [clase, usoCategorias],
  );
  const info = categoria ? infoCategoria(categoria) : null;
  const tipoEfectivo = tipo ?? info?.tipoDefault ?? "Variable";
  const mesResumen = mesManual ?? mesSugerido(fecha, medio);
  const montoNum = Number(parseMonto(monto) ?? NaN);
  const tcNum = Number(parseMonto(tc) ?? NaN);
  const equivalente = moneda === "USD" && montoNum && tcNum ? montoNum * tcNum : null;
  const nCuotas = Number(cuotas) || 0;
  const tope = clase === "Gasto" && categoria ? vigente(presupuestos, categoria, mesResumen) : 0;
  const llevas = categoria ? (gastado[mesResumen]?.[categoria] ?? 0) : 0;
  const detallesLista = useMemo(() => sugerencias.filter((s) => s.clase === clase).map((s) => s.detalle), [sugerencias, clase]);

  function cambiarClase(c: Clase) {
    setClase(c);
    setCategoria(null);
    setCatTocada(false);
    setMedio(c === "Gasto" ? ultimoMedio || MEDIO_DEFAULT.Gasto : MEDIO_DEFAULT[c]);
    setCuotas("");
    setError(null);
  }

  function cambiarDetalle(v: string) {
    setDetalle(v);
    // Si ya cargaste algo con este mismo detalle, propone su clasificación (mientras no hayas elegido otra).
    const s = sugerencias.find((x) => x.clase === clase && x.detalle.trim().toLowerCase() === v.trim().toLowerCase());
    if (s && !catTocada) {
      setCategoria(s.categoria);
      setMedio(s.medioPago);
      setTipo(null);
    }
  }

  function limpiar() {
    setMonto("");
    setDetalle("");
    setCategoria(null);
    setCatTocada(false);
    setTipo(null);
    setCuotas("");
    setFuente("");
    setMesManual(null);
    setMasOpciones(false);
  }

  function mostrarToast(texto: string, ids: string[]) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ texto, ids });
    toastTimer.current = setTimeout(() => setToast(null), 6000);
  }

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!monto.trim()) {
      setError("Falta el monto");
      montoRef.current?.focus();
      return;
    }
    start(async () => {
      const res = await registrarMovimiento({
        clase,
        fecha,
        mesResumen,
        detalle: detalle.trim() || categoria || CLASE_LABEL[clase],
        categoria,
        tipo: tipoEfectivo,
        medioPago: medio,
        moneda,
        monto,
        tipoCambio: moneda === "USD" ? tc : null,
        cuotaN: nCuotas > 1 ? 1 : null,
        cuotasTotales: nCuotas > 1 ? nCuotas : null,
        generarCuotas: nCuotas > 1,
        fuente,
      });
      if (res.error) {
        setError(res.error);
        return;
      }
      const cat = categoria ?? (clase === "Gasto" ? SIN_CATEGORIZAR : "");
      mostrarToast(
        `${nCuotas > 1 ? `${nCuotas} cuotas guardadas` : "Guardado"}${cat ? ` en ${cat}` : ""}`,
        res.ids ?? [],
      );
      limpiar();
      montoRef.current?.focus();
    });
  }

  return (
    <form onSubmit={guardar}>
      <div className="seg" role="group" aria-label="Qué querés registrar">
        {CLASES.map((c) => (
          <button key={c} type="button" aria-pressed={clase === c} onClick={() => cambiarClase(c)}>
            {CLASE_LABEL[c]}
          </button>
        ))}
      </div>

      <div className="amount-row">
        <input
          ref={montoRef}
          className="amount-input"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          aria-label="Monto"
          value={monto}
          onChange={(e) => setMonto(e.target.value)}
          autoFocus
        />
        <button type="button" className="cur-btn" aria-label="Cambiar moneda" onClick={() => setMoneda(moneda === "ARS" ? "USD" : "ARS")}>
          {moneda === "ARS" ? "$" : "US$"}
        </button>
      </div>
      {moneda === "USD" && (
        <div className="field row" style={{ flexWrap: "nowrap" }}>
          <label style={{ flex: 1 }}>
            <span className="field-label">Tipo de cambio</span>
            <input className="input" inputMode="decimal" value={tc} onChange={(e) => setTc(e.target.value)} />
          </label>
          <span className="hint" style={{ flex: 1, marginTop: 18 }}>{equivalente ? `= ${pesos(equivalente)}` : ""}</span>
        </div>
      )}

      <div className="field">
        <input
          className="input"
          placeholder={clase === "Gasto" ? "¿En qué? (ej.: Coto, Uber, Netflix)" : clase === "Ingreso" ? "¿De qué? (ej.: sueldo, reintegro)" : "Detalle (opcional)"}
          aria-label="Detalle"
          list="detalles-previos"
          autoComplete="off"
          value={detalle}
          onChange={(e) => cambiarDetalle(e.target.value)}
        />
        <datalist id="detalles-previos">
          {detallesLista.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>
      </div>

      <div className="field" style={{ position: "relative" }} onMouseLeave={() => setHover(null)}>
        <div className="chip-grid" role="group" aria-label="Categoría">
          {cats.map((c) => (
            <button
              key={c.nombre}
              type="button"
              className="cat-chip"
              aria-pressed={categoria === c.nombre}
              aria-describedby={hover?.nombre === c.nombre ? "cat-tip" : undefined}
              // Con mouse (o teclado), el detalle de la categoría aparece al posarse, sin clic.
              onPointerEnter={(e) => {
                if (e.pointerType !== "mouse") return;
                const b = e.currentTarget;
                setHover({ nombre: c.nombre, top: b.offsetTop + b.offsetHeight + 4 });
              }}
              onFocus={(e) => {
                const b = e.currentTarget;
                if (b.matches(":focus-visible")) setHover({ nombre: c.nombre, top: b.offsetTop + b.offsetHeight + 4 });
              }}
              onBlur={() => setHover(null)}
              onClick={() => {
                setCategoria(categoria === c.nombre ? null : c.nombre);
                setCatTocada(true);
                setTipo(null);
              }}
            >
              <span className="em" aria-hidden="true">{c.emoji}</span>
              {c.nombre}
            </button>
          ))}
        </div>
        {hover && (
          <div id="cat-tip" role="tooltip" className="cat-tip" style={{ top: hover.top }}>
            <strong>
              {infoCategoria(hover.nombre)?.emoji} {hover.nombre}
            </strong>
            {infoCategoria(hover.nombre)?.descripcion}
          </div>
        )}
        <p className="hint">
          {info
            ? info.descripcion
            : clase === "Gasto"
              ? "Si no elegís categoría queda en “Sin Categorizar” y la podés asignar después."
              : clase === "Ingreso"
                ? "Si no elegís, queda como Ingreso Variable."
                : "Elegí dónde pusiste la plata. Los pagos anticipados de préstamos se cargan en Préstamos."}
        </p>
        {tope > 0 && (
          <p className={`hint pres-hint ${llevas > tope ? "est-pasado" : llevas >= tope * 0.85 ? "est-cerca" : "est-ok"}`}>
            Presupuesto de {mesLargo(mesResumen)}: llevás <strong>{pesos(llevas)}</strong> de {pesos(tope)} ·{" "}
            {llevas > tope ? `te pasaste ${pesos(llevas - tope)}` : `te quedan ${pesos(tope - llevas)}`}
          </p>
        )}
      </div>

      <div className="field">
        <span className="field-label">{clase === "Ingreso" ? "Cómo lo recibiste" : "Cómo pagaste"}</span>
        <div className="pill-row" role="group" aria-label="Medio de pago">
          {MEDIOS_PAGO.map((m) => (
            <button key={m} type="button" className="pill" aria-pressed={medio === m} onClick={() => setMedio(m)}>
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="field-label">Cuándo</span>
        <div className="pill-row" role="group" aria-label="Fecha">
          <button type="button" className="pill" aria-pressed={fecha === hoy} onClick={() => setFecha(hoy)}>
            Hoy
          </button>
          <button type="button" className="pill" aria-pressed={fecha === ayer} onClick={() => setFecha(ayer)}>
            Ayer
          </button>
          <label
            className="pill"
            style={{ display: "inline-flex", alignItems: "center", ...(fecha !== hoy && fecha !== ayer ? { background: "var(--accent)", borderColor: "var(--accent)", color: "#fff" } : {}) }}
          >
            <input type="date" aria-label="Otra fecha" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
          </label>
        </div>
        {mesResumen !== fecha.slice(0, 7) && (
          <p className="hint">
            Cuenta en el resumen de <strong>{mesLargo(mesResumen)}</strong>
            {medio === "Crédito" && !mesManual ? " (tarjeta: se paga el mes siguiente)" : ""}.{" "}
            <button type="button" className="btn-link" style={{ padding: 0, fontSize: "0.8rem" }} onClick={() => setMasOpciones(true)}>
              Cambiar
            </button>
          </p>
        )}
      </div>

      {clase === "Gasto" && medio === "Crédito" && (
        <div className="field row" style={{ flexWrap: "nowrap" }}>
          <label style={{ width: 110 }}>
            <span className="field-label">Cuotas</span>
            <input className="input" inputMode="numeric" placeholder="1" value={cuotas} onChange={(e) => setCuotas(e.target.value.replace(/\D/g, ""))} />
          </label>
          <span className="hint" style={{ marginTop: 18 }}>
            {nCuotas > 1
              ? `Se crean ${nCuotas} cuotas de ${monto || "…"}, una por mes desde ${mesLargo(mesResumen)}. El monto es el de UNA cuota.`
              : "Si es en cuotas, poné cuántas: se cargan todas de una vez."}
          </span>
        </div>
      )}

      <details className="card" open={masOpciones} onToggle={(e) => setMasOpciones((e.target as HTMLDetailsElement).open)} style={{ marginBottom: 12 }}>
        <summary style={{ fontSize: "0.88rem", padding: "10px 14px" }}>Más opciones</summary>
        <div className="card-pad grid-2">
          <div className="span-2">
            <span className="field-label">Tipo de gasto</span>
            <div className="seg sm" style={{ gridTemplateColumns: "1fr 1fr", marginBottom: 0 }}>
              {(["Fijo", "Variable"] as const).map((t) => (
                <button key={t} type="button" aria-pressed={tipoEfectivo === t} onClick={() => setTipo(t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <label>
            <span className="field-label">Mes del resumen</span>
            <input type="month" className="input" value={mesResumen} onChange={(e) => setMesManual(e.target.value || null)} />
          </label>
          <label>
            <span className="field-label">Fuente / nota</span>
            <input className="input" value={fuente} onChange={(e) => setFuente(e.target.value)} placeholder="Resumen Visa" />
          </label>
        </div>
      </details>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="save-bar">
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? "Guardando…" : `Guardar ${clase === "Ahorro" ? "ahorro" : clase.toLowerCase()}`}
        </button>
      </div>

      {toast && (
        <div className="toast" role="status">
          <span>✓ {toast.texto}</span>
          <button
            type="button"
            onClick={() => {
              const ids = toast.ids;
              setToast(null);
              start(() => deshacerRegistro(ids));
            }}
          >
            Deshacer
          </button>
        </div>
      )}
    </form>
  );
}
