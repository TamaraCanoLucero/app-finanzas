// Simulador de cancelación de deuda. Aritmética simple de interés compuesto mensual:
// cada mes la deuda crece saldo × TNA/12 y después se paga.
//
//  - "minimos": cada deuda paga sólo su cuota mínima.
//  - "avalancha": presupuesto mensual fijo = suma de mínimos + extra. Se pagan los
//    mínimos y todo lo que sobra va a la deuda de mayor TNA. Cuando una deuda se
//    cancela, su mínimo queda liberado y se suma al ataque de la siguiente.

export type DeudaSim = {
  id: string;
  nombre: string;
  saldo: number; // ARS
  tna: number; // fracción (0.77 = 77%)
  minimo: number; // ARS por mes
  minimoEstimado?: boolean;
};

export type ResultadoSim = {
  meses: number | null; // null = no se cancela en el horizonte (el mínimo no cubre el interés)
  interesTotal: number;
  pagadoTotal: number;
  saldoPorMes: number[]; // saldo total al final de cada mes (índice 0 = hoy)
  cancelacion: Record<string, number | null>; // mes (1-based) en que se cancela cada deuda
};

export const HORIZONTE_MESES = 600; // 50 años

const EPS = 0.005; // medio centavo

/** Ranking avalancha: mayor TNA primero; empate → menor saldo primero. */
export function ordenAvalancha<T extends { tna: number | null; saldo?: number }>(deudas: T[]): T[] {
  return [...deudas].sort((a, b) => (b.tna ?? -1) - (a.tna ?? -1) || (a.saldo ?? 0) - (b.saldo ?? 0));
}

/** Mínimo de respaldo cuando la deuda no tiene cuotaMinima cargada: interés del mes + 3% del saldo. */
export function minimoEstimado(saldo: number, tna: number): number {
  return Math.ceil(saldo * (tna / 12) + saldo * 0.03);
}

export function simular(deudasIn: DeudaSim[], estrategia: "minimos" | "avalancha", extraMensual = 0): ResultadoSim {
  const deudas = ordenAvalancha(deudasIn.filter((d) => d.saldo > EPS)).map((d) => ({ ...d }));
  const presupuesto = deudas.reduce((s, d) => s + d.minimo, 0) + (estrategia === "avalancha" ? Math.max(0, extraMensual) : 0);
  const cancelacion: Record<string, number | null> = Object.fromEntries(deudasIn.map((d) => [d.id, d.saldo > EPS ? null : 0]));
  const saldoPorMes = [deudas.reduce((s, d) => s + d.saldo, 0)];
  let interesTotal = 0;
  let pagadoTotal = 0;

  for (let mes = 1; mes <= HORIZONTE_MESES; mes++) {
    const activas = deudas.filter((d) => d.saldo > EPS);
    if (activas.length === 0) break;

    for (const d of activas) {
      const interes = d.saldo * (d.tna / 12);
      d.saldo += interes;
      interesTotal += interes;
    }

    let disponible = presupuesto;
    for (const d of activas) {
      const pago = Math.min(d.minimo, d.saldo);
      d.saldo -= pago;
      pagadoTotal += pago;
      disponible -= pago;
    }

    if (estrategia === "avalancha") {
      // `deudas` ya está ordenada por TNA desc.
      for (const d of deudas) {
        if (disponible <= EPS) break;
        if (d.saldo <= EPS) continue;
        const pago = Math.min(disponible, d.saldo);
        d.saldo -= pago;
        pagadoTotal += pago;
        disponible -= pago;
      }
    }

    for (const d of activas) {
      if (d.saldo <= EPS) {
        d.saldo = 0;
        cancelacion[d.id] = mes;
      }
    }
    saldoPorMes.push(deudas.reduce((s, d) => s + d.saldo, 0));
  }

  const terminado = deudas.every((d) => d.saldo <= EPS);
  return {
    meses: terminado ? saldoPorMes.length - 1 : null,
    interesTotal,
    pagadoTotal,
    saldoPorMes,
    cancelacion,
  };
}
