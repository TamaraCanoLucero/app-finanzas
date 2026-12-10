// Presupuesto vs. real. Funciones puras: se usan en el servidor, en el cliente y en los tests.
//
// Reglas:
// - Un presupuesto rige desde `desdeMes` hasta que haya otro más nuevo para la misma categoría.
//   Cambiarlo no reescribe los meses anteriores. monto 0 = sin presupuesto desde ese mes.
// - "Real" = gastos de la categoría en ese mesResumen (con cuotas de tarjeta y de préstamos),
//   SIN los pagos anticipados de préstamos: son una decisión voluntaria, no un desvío.

import { addMeses } from "./meses.ts";

export type PresupuestoDef = { categoria: string; desdeMes: string; monto: number };

/** Monto vigente de una categoría en un mes (0 si no tiene). */
export function vigente(defs: readonly PresupuestoDef[], categoria: string, mes: string): number {
  let mejor: PresupuestoDef | null = null;
  for (const d of defs) {
    if (d.categoria !== categoria || d.desdeMes > mes) continue;
    if (!mejor || d.desdeMes > mejor.desdeMes) mejor = d;
  }
  return mejor?.monto ?? 0;
}

/** Presupuesto de cada categoría para un mes (sólo las que tienen > 0). */
export function presupuestoDelMes(defs: readonly PresupuestoDef[], mes: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const cat of new Set(defs.map((d) => d.categoria))) {
    const v = vigente(defs, cat, mes);
    if (v > 0) out.set(cat, v);
  }
  return out;
}

/** Meses "AAAA-MM" de `desde` a `hasta`, inclusive. */
export function rangoMeses(desde: string, hasta: string): string[] {
  const out: string[] = [];
  for (let m = desde; m <= hasta && out.length < 600; m = addMeses(m, 1)) out.push(m);
  return out;
}

export type Estado = "ok" | "cerca" | "pasado";

/** Verde hasta 85% del presupuesto, ámbar hasta 100%, rojo si se pasó. */
export function estado(real: number, presupuesto: number): Estado {
  if (real > presupuesto + 0.005) return "pasado";
  if (real >= presupuesto * 0.85) return "cerca";
  return "ok";
}

export type FilaPresupuesto = {
  categoria: string;
  presupuesto: number;
  real: number;
  /** real − presupuesto: positivo = te pasaste. */
  desvio: number;
  /** real / presupuesto */
  uso: number;
  estado: Estado;
};

export type Comparacion = {
  filas: FilaPresupuesto[];
  sinPresupuesto: { categoria: string; real: number }[];
  presupuesto: number;
  /** Real de las categorías con presupuesto (lo comparable). */
  real: number;
  desvio: number;
};

/**
 * Compara presupuesto y real de uno o varios meses (se suman).
 * `real(mes)` devuelve el gasto por categoría de ese mes, ya sin pagos anticipados.
 */
export function comparar(
  defs: readonly PresupuestoDef[],
  meses: readonly string[],
  real: (mes: string) => ReadonlyMap<string, number>,
): Comparacion {
  const pres = new Map<string, number>();
  const gast = new Map<string, number>();
  for (const m of meses) {
    for (const [c, v] of presupuestoDelMes(defs, m)) pres.set(c, (pres.get(c) ?? 0) + v);
    for (const [c, v] of real(m)) gast.set(c, (gast.get(c) ?? 0) + v);
  }
  const filas: FilaPresupuesto[] = [...pres.entries()]
    .map(([categoria, presupuesto]) => {
      const r = gast.get(categoria) ?? 0;
      return { categoria, presupuesto, real: r, desvio: r - presupuesto, uso: r / presupuesto, estado: estado(r, presupuesto) };
    })
    .sort((a, b) => b.uso - a.uso || b.presupuesto - a.presupuesto);
  const sinPresupuesto = [...gast.entries()]
    .filter(([c, v]) => !pres.has(c) && Math.abs(v) >= 0.5)
    .map(([categoria, r]) => ({ categoria, real: r }))
    .sort((a, b) => b.real - a.real);
  const presupuesto = filas.reduce((s, f) => s + f.presupuesto, 0);
  const r = filas.reduce((s, f) => s + f.real, 0);
  return { filas, sinPresupuesto, presupuesto, real: r, desvio: r - presupuesto };
}

/**
 * Sugerencia de presupuesto: promedio de los últimos 3 meses con gastos anteriores a `mes`,
 * redondeado a miles. Devuelve 0 si no hay historia.
 */
export function sugerir(gastoPorMes: ReadonlyMap<string, ReadonlyMap<string, number>>, categoria: string, mes: string): number {
  const previos = [...gastoPorMes.keys()].filter((m) => m < mes).sort().slice(-3);
  if (previos.length === 0) return 0;
  const total = previos.reduce((s, m) => s + (gastoPorMes.get(m)?.get(categoria) ?? 0), 0);
  const prom = total / previos.length;
  return prom > 0 ? Math.round(prom / 1000) * 1000 : 0;
}
