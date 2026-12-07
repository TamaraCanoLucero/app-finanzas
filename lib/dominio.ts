// Validación de movimientos. Sin dependencias de servidor: se usa desde los formularios,
// las server actions, el seed y los tests.

import { isFechaIso, isMes, addMeses } from "./meses.ts";
import { calcularMontoArs, parseMonto } from "./numeros.ts";
import { buscarCategoria, CLASES, SIN_CATEGORIZAR, type Clase } from "./categorias.ts";

export { SIN_CATEGORIZAR };

export const TIPOS = ["Fijo", "Variable"] as const;
export const MEDIOS_PAGO = ["Débito", "Crédito", "Transferencia", "Efectivo", "Débito Automático"] as const;
export const MONEDAS = ["ARS", "USD"] as const;
export const SISTEMAS_AMORTIZACION = ["Francés", "Alemán", "Americano", "Otro"] as const;

export type Moneda = (typeof MONEDAS)[number];

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Busca el valor del catálogo ignorando tildes y mayúsculas ("debito automatico" → "Débito Automático"). */
export function matchCatalogo<T extends readonly string[]>(catalogo: T, raw: unknown): T[number] | null {
  const key = sinTildes(String(raw ?? ""));
  if (!key) return null;
  return catalogo.find((c) => sinTildes(c) === key) ?? null;
}

/**
 * Resuelve clase + categoría. Regla de negocio #4: ningún gasto queda sin categoría.
 *  - Si no viene la clase, se deduce de la categoría (así el CSV del Excel, que mezcla todo, se importa bien).
 *  - Gasto con categoría vacía o desconocida → "Sin Categorizar".
 *  - Ingreso sin categoría → "Ingreso Variable".
 *  - Ahorro sin categoría → error (hay que decir dónde se invirtió).
 */
export function resolverCategoria(claseRaw: unknown, categoriaRaw: unknown): { clase: Clase; categoria: string } | { error: string } {
  const cat = buscarCategoria(categoriaRaw);
  const claseIn = matchCatalogo(CLASES, claseRaw);
  const clase: Clase = claseIn ?? cat?.clase ?? "Gasto";
  if (cat && cat.clase === clase) return { clase, categoria: cat.nombre };
  if (clase === "Gasto") return { clase, categoria: SIN_CATEGORIZAR };
  if (clase === "Ingreso") return { clase, categoria: "Ingreso Variable" };
  return { error: "Elegí en qué se invirtió o ahorró" };
}

/** Compatibilidad: categoría de gasto normalizada. */
export function normalizarCategoria(raw: unknown): string {
  const r = resolverCategoria("Gasto", raw);
  return "categoria" in r ? r.categoria : SIN_CATEGORIZAR;
}

export type MovimientoInput = {
  fecha: string;
  mesResumen: string;
  clase?: string | null;
  detalle: string;
  categoria?: string | null;
  tipo?: string | null;
  medioPago: string;
  moneda: string;
  monto: string;
  tipoCambio?: string | null;
  cuotaN?: string | number | null;
  cuotasTotales?: string | number | null;
  fuente?: string | null;
};

export type MovimientoData = {
  fecha: string;
  mesResumen: string;
  clase: Clase;
  detalle: string;
  categoria: string;
  tipo: string;
  medioPago: string;
  moneda: Moneda;
  monto: string;
  tipoCambio: string | null;
  montoArs: string;
  cuotaN: number | null;
  cuotasTotales: number | null;
  fuente: string | null;
};

function entero(v: unknown): number | null | "invalido" {
  if (v == null || String(v).trim() === "") return null;
  const n = Number(String(v).trim());
  return Number.isInteger(n) && n > 0 && n <= 120 ? n : "invalido";
}

export function validarMovimiento(input: MovimientoInput): { data: MovimientoData } | { error: string } {
  const fecha = String(input.fecha ?? "").trim();
  if (!isFechaIso(fecha)) return { error: "Fecha inválida" };
  const mesResumen = String(input.mesResumen ?? "").trim() || fecha.slice(0, 7);
  if (!isMes(mesResumen)) return { error: "Mes de resumen inválido (AAAA-MM)" };
  const detalle = String(input.detalle ?? "").trim().slice(0, 300);
  if (!detalle) return { error: "Falta el detalle" };

  const cc = resolverCategoria(input.clase, input.categoria);
  if ("error" in cc) return cc;

  const tipo = matchCatalogo(TIPOS, input.tipo) ?? buscarCategoria(cc.categoria)?.tipoDefault ?? "Variable";
  const medioPago = matchCatalogo(MEDIOS_PAGO, input.medioPago);
  if (!medioPago) return { error: "Medio de pago inválido" };
  const moneda = matchCatalogo(MONEDAS, String(input.moneda ?? "").toUpperCase());
  if (!moneda) return { error: "Moneda inválida (ARS o USD)" };
  const monto = parseMonto(input.monto);
  if (monto == null) return { error: "Monto inválido" };
  if (Number(monto) === 0) return { error: "El monto no puede ser 0" };

  let tipoCambio: string | null = null;
  if (moneda === "USD") {
    tipoCambio = parseMonto(input.tipoCambio ?? null);
    if (tipoCambio == null || Number(tipoCambio) <= 0) return { error: "En dólares hace falta el tipo de cambio" };
  }

  const cuotaN = entero(input.cuotaN);
  const cuotasTotales = entero(input.cuotasTotales);
  if (cuotaN === "invalido" || cuotasTotales === "invalido") return { error: "Cuotas inválidas" };
  if (cuotaN != null && cuotasTotales != null && cuotaN > cuotasTotales) {
    return { error: "La cuota no puede ser mayor al total de cuotas" };
  }

  return {
    data: {
      fecha,
      mesResumen,
      clase: cc.clase,
      detalle,
      categoria: cc.categoria,
      tipo,
      medioPago,
      moneda,
      monto,
      tipoCambio,
      montoArs: calcularMontoArs(monto, moneda, tipoCambio),
      cuotaN: cuotasTotales && cuotaN == null ? 1 : cuotaN,
      cuotasTotales,
      fuente: String(input.fuente ?? "").trim().slice(0, 200) || null,
    },
  };
}

/**
 * Regla de negocio #1: una compra en cuotas aparece una vez por cuota, cada una con su mesResumen.
 * Desde la cuota `cuotaN` (default 1) hasta `cuotasTotales`, avanzando un mes por cuota.
 * El monto de cada fila es el de UNA cuota.
 */
export function expandirCuotas(data: MovimientoData): MovimientoData[] {
  if (!data.cuotasTotales || data.cuotasTotales < 2) return [data];
  const desde = data.cuotaN ?? 1;
  const filas: MovimientoData[] = [];
  for (let n = desde; n <= data.cuotasTotales; n++) {
    filas.push({ ...data, cuotaN: n, mesResumen: addMeses(data.mesResumen, n - desde) });
  }
  return filas;
}
