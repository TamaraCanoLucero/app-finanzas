import type { Metadata } from "next";
import Link from "next/link";
import { CATEGORIAS_POR_CLASE, CLASE_LABEL, CLASES } from "@/lib/categorias";
import { cerrarSesion } from "./actions";
import { Importar } from "./Importar";

export const metadata: Metadata = { title: "Más" };

const INTRO: Record<string, string> = {
  Gasto: "Lo que consumís. Es lo que vas a analizar para recortar.",
  Ingreso: "Lo que entra. Se usa para calcular cuánto podés ahorrar.",
  Ahorro: "Plata que apartás para invertir. No cuenta como gasto. (Los adelantos de préstamos sí son egreso: van a Extraordinarios.)",
};

export default function MasPage() {
  return (
    <>
      <h1 className="page-title">Más</h1>

      <section className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: "1rem", margin: "0 0 4px" }}>Descargar en Excel</h2>
        <p className="sub" style={{ marginBottom: 10 }}>
          Todo en un .xlsx: movimientos, resumen mensual, gastos por categoría y mes, presupuesto vs. real, préstamos con su cronograma y pagos anticipados.
        </p>
        <a href="/api/export" className="btn-primary" download>
          ⬇ Descargar Excel
        </a>
      </section>

      <section className="card card-pad" style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: "1rem", margin: "0 0 4px" }}>Presupuesto mensual</h2>
        <p className="sub" style={{ marginBottom: 10 }}>
          Cuánto pensás gastar por mes en cada categoría. Los desvíos se ven en Resumen y al cargar un gasto.
        </p>
        <Link href="/resumen/presupuesto" className="btn-secondary">
          Editar presupuesto
        </Link>
      </section>

      <Importar />

      <h2 className="section" id="categorias">
        Qué va en cada categoría
      </h2>
      {CLASES.map((cl) => (
        <section key={cl} className="card" style={{ marginBottom: 12 }}>
          <div className="card-pad" style={{ paddingBottom: 4 }}>
            <strong>{CLASE_LABEL[cl]}</strong>
            <p className="sub" style={{ margin: "2px 0 0" }}>
              {INTRO[cl]}
            </p>
          </div>
          {CATEGORIAS_POR_CLASE[cl].map((c) => (
            <div key={c.nombre} className="mov" style={{ gridTemplateColumns: "1fr" }}>
              <span className="det">
                {c.emoji} {c.nombre}
                {c.tipoDefault === "Fijo" && <span className="tag" style={{ marginLeft: 6 }}>fijo</span>}
              </span>
              <span className="meta" style={{ fontSize: "0.84rem" }}>
                {c.descripcion}
                {c.automatica ? ` ${c.automatica}` : ""}
              </span>
            </div>
          ))}
        </section>
      ))}

      <form action={cerrarSesion} style={{ marginTop: 20 }}>
        <button type="submit" className="btn-secondary">
          Cerrar sesión
        </button>
      </form>
    </>
  );
}
