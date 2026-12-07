// Cronogramas de préstamos y recálculo por pago anticipado. Lógica pura (sin base de datos).
// Todo se calcula en centavos enteros para que capital pagado + saldo = monto original exacto.
// Interés mensual = saldo × TNA / 12 (convención de los bancos argentinos).

export type Sistema = "Francés" | "Alemán" | "Americano" | "Otro";

export type CuotaCalc = {
  numero: number;
  vencimiento: string; // AAAA-MM-DD
  capital: number; // en pesos, 2 decimales
  interes: number;
  otros: number;
  total: number;
};

export const IVA_INTERES = 0.21;

const c = (pesos: number) => Math.round(pesos * 100); // → centavos
const p = (centavos: number) => centavos / 100; // → pesos

/** Suma `k` meses a una fecha AAAA-MM-DD; si el día no existe (31 de febrero) usa el último del mes. */
export function sumarMesesFecha(iso: string, k: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const total = y * 12 + (m - 1) + k;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const ultimo = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(d, ultimo)).padStart(2, "0")}`;
}

/** Cuota fija del sistema francés (en centavos, sin IVA). */
export function cuotaFrancesa(capitalCent: number, tna: number, n: number): number {
  const r = tna / 12;
  if (n <= 0) return 0;
  if (r === 0) return Math.round(capitalCent / n);
  return Math.round((capitalCent * r) / (1 - Math.pow(1 + r, -n)));
}

export type ParamsCronograma = {
  monto: number;
  tna: number;
  sistema: Sistema;
  plazo: number;
  primerVencimiento: string;
  ivaInteres?: boolean;
  primerNumero?: number;
  /** Fechas a usar en lugar de mes a mes (para recálculos que conservan los vencimientos). */
  vencimientos?: string[];
};

export function generarCronograma(params: ParamsCronograma): CuotaCalc[] {
  const { tna, sistema, plazo, primerVencimiento, ivaInteres = false, primerNumero = 1 } = params;
  const r = tna / 12;
  let saldo = c(params.monto);
  if (plazo <= 0 || saldo <= 0) return [];
  const fija = cuotaFrancesa(saldo, tna, plazo);
  const amortAleman = Math.round(saldo / plazo);
  const cuotas: CuotaCalc[] = [];

  for (let k = 0; k < plazo; k++) {
    const ultima = k === plazo - 1;
    const interes = Math.round(saldo * r);
    let capital: number;
    if (ultima) capital = saldo;
    else if (sistema === "Alemán") capital = Math.min(amortAleman, saldo);
    else if (sistema === "Americano") capital = 0;
    else capital = Math.min(Math.max(fija - interes, 0), saldo); // Francés / Otro
    saldo -= capital;
    const otros = ivaInteres ? Math.round(interes * IVA_INTERES) : 0;
    cuotas.push({
      numero: primerNumero + k,
      vencimiento: params.vencimientos?.[k] ?? sumarMesesFecha(primerVencimiento, k),
      capital: p(capital),
      interes: p(interes),
      otros: p(otros),
      total: p(capital + interes + otros),
    });
  }
  return cuotas;
}

export type ResultadoPrepago = {
  nuevas: CuotaCalc[];
  saldoDespues: number;
  costoAntes: number; // interés + otros de las cuotas pendientes, antes
  costoDespues: number;
  ahorro: number;
  cuotasMenos: number;
  cuotaAntes: number | null; // total de la próxima cuota, antes
  cuotaDespues: number | null;
};

const costo = (cs: CuotaCalc[]) => p(cs.reduce((s, x) => s + c(x.interes) + c(x.otros), 0));

/**
 * Recalcula las cuotas pendientes después de adelantar `monto` de capital.
 *  - "Reducir cuota": mismo plazo, cuotas más bajas.
 *  - "Reducir plazo": misma cuota (aprox.), menos cuotas. Es lo que más interés ahorra.
 * El sistema "Americano" no tiene plazo que reducir: siempre reduce la cuota (el interés).
 */
export function recalcularPorPrepago(args: {
  pendientes: CuotaCalc[];
  monto: number;
  tna: number;
  sistema: Sistema;
  modalidad: "Reducir plazo" | "Reducir cuota";
  ivaInteres?: boolean;
}): ResultadoPrepago {
  const pendientes = [...args.pendientes].sort((a, b) => a.numero - b.numero);
  const saldoAntes = pendientes.reduce((s, x) => s + c(x.capital), 0);
  const saldo = saldoAntes - c(Math.max(0, args.monto));
  const costoAntes = costo(pendientes);
  const cuotaAntes = pendientes[0]?.total ?? null;

  if (pendientes.length === 0 || saldo <= 0) {
    return { nuevas: [], saldoDespues: 0, costoAntes, costoDespues: 0, ahorro: costoAntes, cuotasMenos: pendientes.length, cuotaAntes, cuotaDespues: null };
  }

  const m = pendientes.length;
  const r = args.tna / 12;
  let n = m;
  if (args.modalidad === "Reducir plazo" && args.sistema !== "Americano") {
    if (args.sistema === "Alemán") {
      const amort = c(pendientes[0].capital) || Math.round(saldoAntes / m);
      n = Math.ceil(saldo / amort);
    } else {
      // Mantener la cuota (capital + interés) de la próxima cuota y ver cuántas hacen falta.
      const cuota = c(pendientes[0].capital) + c(pendientes[0].interes);
      if (r === 0) n = Math.ceil(saldo / cuota);
      else {
        const x = 1 - (saldo * r) / cuota;
        n = x <= 0 ? m : Math.ceil(-Math.log(x) / Math.log(1 + r) - 1e-9);
      }
    }
    n = Math.min(Math.max(n, 1), m);
  }

  const nuevas = generarCronograma({
    monto: p(saldo),
    tna: args.tna,
    sistema: args.sistema,
    plazo: n,
    primerVencimiento: pendientes[0].vencimiento,
    vencimientos: pendientes.slice(0, n).map((x) => x.vencimiento),
    ivaInteres: args.ivaInteres,
    primerNumero: pendientes[0].numero,
  });
  const costoDespues = costo(nuevas);
  return {
    nuevas,
    saldoDespues: p(saldo),
    costoAntes,
    costoDespues,
    ahorro: p(c(costoAntes) - c(costoDespues)),
    cuotasMenos: m - n,
    cuotaAntes,
    cuotaDespues: nuevas[0]?.total ?? null,
  };
}

/**
 * Interpreta un cronograma pegado desde Excel o desde el PDF del banco.
 * Una cuota por línea, columnas separadas por tab, ";" o "|":
 *   número · vencimiento · capital · interés · [otros]
 * Si sólo hay 3 columnas (número · vencimiento · total) se toma todo como capital: sirve para llevar
 * la cuenta de pagos, pero sin separar intereses.
 */
export function parsearCronograma(
  texto: string,
  parseNum: (s: string) => string | null,
  parseFecha: (s: string) => string | null,
): { cuotas: CuotaCalc[] } | { error: string } {
  const cuotas: CuotaCalc[] = [];
  const lineas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const [i, linea] of lineas.entries()) {
    const cols = linea.split(/\t|;|\|/).map((x) => x.trim());
    const numero = Number(cols[0]);
    if (!Number.isInteger(numero) || numero <= 0) {
      if (i === 0) continue; // encabezado
      return { error: `Línea ${i + 1}: el número de cuota no es válido` };
    }
    const venc = parseFecha(cols[1] ?? "");
    if (!venc) return { error: `Línea ${i + 1}: fecha de vencimiento inválida` };
    const nums = cols.slice(2).map((x) => (x ? parseNum(x) : "0"));
    if (nums.length === 0 || nums.some((x) => x == null)) return { error: `Línea ${i + 1}: hay un importe inválido` };
    const [a, b, d] = nums.map((x) => Number(x));
    const capital = nums.length === 1 ? a : a;
    const interes = nums.length >= 2 ? b : 0;
    const otros = nums.length >= 3 ? d : 0;
    cuotas.push({ numero, vencimiento: venc, capital, interes, otros, total: p(c(capital) + c(interes) + c(otros)) });
  }
  if (cuotas.length === 0) return { error: "No encontré cuotas en el texto pegado" };
  const nums = new Set(cuotas.map((x) => x.numero));
  if (nums.size !== cuotas.length) return { error: "Hay números de cuota repetidos" };
  return { cuotas: cuotas.sort((a, b) => a.numero - b.numero) };
}
