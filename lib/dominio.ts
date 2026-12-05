// Catálogos y validación de movimientos. Sin dependencias de servidor: se usa
// desde los formularios, las server actions, el seed y los tests.

import { isFechaIso, isMes, addMeses } from "./meses.ts";
import { calcularMontoArs, parseMonto } from "./numeros.ts";

export const CATEGORIAS = [
  "Servicios e Impuestos",
  "Vivienda",
  "Transporte",
  "Salud",
  "Limpieza",
  "Alimentación",
  "Indumentaria",
  "Cuidado Personal",
  "Entretenimiento y salidas",
  "Extras",
  "Miscelaneo",
  "Extraordinarios",
  "Gastos Financieros",
  "Uma",
  "Sin Categorizar",
] as const;
export const SIN_CATEGORIZAR = "Sin Categorizar";

export const TIPOS = ["Fijo", "Variable"] as const;
export const MEDIOS_PAGO = ["Crédito", "Débito", "Transferencia", "Efectivo", "Débito Automático"] as const;
export const MONEDAS = ["ARS", "USD"] as const;
export const TIPOS_DEUDA = ["Tarjeta de crédito", "Préstamo personal", "Informal", "A confirmar"] as const;

export type Moneda = (typeof MONEDAS)[number];

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Busca el valor del catálogo ignorando tildes y mayúsculas ("debito automatico" → "Débito Automático"). */
export function matchCatalogo<T extends readonly string[]>(catalogo: T, raw: unknown): T[number] | null {
  const key = sinTildes(String(raw ?? ""));
  if (!key) return null;
  return catalogo.find((c) => sinTildes(c) === key) ?? null;
}

/**
 * Regla de negocio #4: ninguna categoría queda vacía. Vacía o desconocida → "Sin Categorizar".
 * (En el Excel, las vacías hacían desaparecer gastos de los totales.)
 */
export function normalizarCategoria(raw: unknown): string {
  return matchCatalogo(CATEGORIAS, raw) ?? SIN_CATEGORIZAR;
}

export type MovimientoInput = {
  fecha: string;
  mesResumen: string;
  detalle: string;
  categoria?: string | null;
  tipo: string;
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
  const mesResumen = String(input.mesResumen ?? "").trim();
  if (!isMes(mesResumen)) return { error: "Mes de resumen inválido (AAAA-MM)" };
  const detalle = String(input.detalle ?? "").trim().slice(0, 300);
  if (!detalle) return { error: "Falta el detalle" };
  const tipo = matchCatalogo(TIPOS, input.tipo);
  if (!tipo) return { error: "Tipo inválido (Fijo o Variable)" };
  const medioPago = matchCatalogo(MEDIOS_PAGO, input.medioPago);
  if (!medioPago) return { error: "Medio de pago inválido" };
  const moneda = matchCatalogo(MONEDAS, String(input.moneda ?? "").toUpperCase());
  if (!moneda) return { error: "Moneda inválida (ARS o USD)" };
  const monto = parseMonto(input.monto);
  if (monto == null) return { error: "Monto inválido" };

  let tipoCambio: string | null = null;
  if (moneda === "USD") {
    tipoCambio = parseMonto(input.tipoCambio ?? null);
    if (tipoCambio == null || Number(tipoCambio) <= 0) return { error: "Un gasto en USD necesita tipo de cambio" };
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
      detalle,
      categoria: normalizarCategoria(input.categoria),
      tipo,
      medioPago,
      moneda,
      monto,
      tipoCambio,
      montoArs: calcularMontoArs(monto, moneda, tipoCambio),
      cuotaN,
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
