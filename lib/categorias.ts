// Catálogo de categorías, portado de la hoja "Total Categoría" del Excel.
// Para agregar o renombrar una categoría alcanza con tocar esta lista.

export const CLASES = ["Gasto", "Ingreso", "Ahorro"] as const;
export type Clase = (typeof CLASES)[number];

export const CLASE_LABEL: Record<Clase, string> = {
  Gasto: "Gasto",
  Ingreso: "Ingreso",
  Ahorro: "Ahorro e inversión",
};

export type Categoria = {
  nombre: string;
  clase: Clase;
  emoji: string;
  descripcion: string;
  tipoDefault: "Fijo" | "Variable";
  /** Se registra sola desde otra pantalla: no se ofrece en la carga rápida. */
  automatica?: string;
};

export const SIN_CATEGORIZAR = "Sin Categorizar";

export const CATEGORIAS: readonly Categoria[] = [
  // ── Gastos ─────────────────────────────────────────────
  { clase: "Gasto", nombre: "Alimentación", emoji: "🛒", tipoDefault: "Variable",
    descripcion: "Supermercado, almacén, despensas, supermercados chinos, verdulerías, carnicería, etc." },
  { clase: "Gasto", nombre: "Servicios e Impuestos", emoji: "💡", tipoDefault: "Fijo",
    descripcion: "Luz, gas, agua, internet, celular, ABL, ATM, monotributo, contador e impuestos." },
  { clase: "Gasto", nombre: "Suscripciones", emoji: "📺", tipoDefault: "Fijo",
    descripcion: "Suscripciones digitales: Netflix, Spotify, iCloud, Disney+, YouTube Premium, apps. Lo más fácil de recortar." },
  { clase: "Gasto", nombre: "Vivienda", emoji: "🏠", tipoDefault: "Fijo",
    descripcion: "Alquiler, seguro de hogar, muebles, electrodomésticos." },
  { clase: "Gasto", nombre: "Transporte", emoji: "🚗", tipoDefault: "Variable",
    descripcion: "Nafta, SUBE, Uber, transporte, estacionamiento, seguro de auto." },
  { clase: "Gasto", nombre: "Salud", emoji: "🩺", tipoDefault: "Variable",
    descripcion: "Prepaga u obra social, medicamentos, psicóloga, nutricionista, gimnasio." },
  { clase: "Gasto", nombre: "Limpieza", emoji: "🧽", tipoDefault: "Variable",
    descripcion: "Limpieza del hogar, lavandería, productos de limpieza, etc." },
  { clase: "Gasto", nombre: "Indumentaria", emoji: "👕", tipoDefault: "Variable",
    descripcion: "Ropa, calzado, accesorios, modista." },
  { clase: "Gasto", nombre: "Cuidado Personal", emoji: "💄", tipoDefault: "Variable",
    descripcion: "Cremas, maquillaje, belleza, tratamientos, peluquería, etc." },
  { clase: "Gasto", nombre: "Entretenimiento y salidas", emoji: "🎬", tipoDefault: "Variable",
    descripcion: "Cine, teatro, salidas con amigos, salidas a comer afuera, delivery, etc." },
  { clase: "Gasto", nombre: "Extras", emoji: "☕", tipoDefault: "Variable",
    descripcion: "Café, kiosco, golosinas." },
  { clase: "Gasto", nombre: "Educación", emoji: "📚", tipoDefault: "Variable",
    descripcion: "Cursos, carreras, libros, idiomas, materiales de estudio." },
  { clase: "Gasto", nombre: "Viajes", emoji: "✈️", tipoDefault: "Variable",
    descripcion: "Viajes de placer: pasajes, alojamiento, excursiones y gastos durante el viaje." },
  { clase: "Gasto", nombre: "Regalos y donaciones", emoji: "🎁", tipoDefault: "Variable",
    descripcion: "Regalos de cumpleaños, aniversarios, casamientos, nacimientos, Día de la Madre/Padre, Navidad. Donaciones a ONGs, colectas y aportes solidarios." },
  { clase: "Gasto", nombre: "Uma", emoji: "🐶", tipoDefault: "Variable",
    descripcion: "Veterinario, vacunas, comida, peluquería, paseos, extras." },
  { clase: "Gasto", nombre: "Gastos Financieros", emoji: "🏦", tipoDefault: "Fijo",
    descripcion:
      "Cuotas de préstamos, comisiones de inversión, intereses y gastos de tarjeta. Las cuotas de préstamos se registran solas al marcarlas pagadas en Préstamos: no las cargues a mano." },
  { clase: "Gasto", nombre: "Extraordinarios", emoji: "🧰", tipoDefault: "Variable",
    descripcion: "Gastos grandes que no se repiten: reparaciones, mudanza, trámites, multas, arreglos del auto. Incluye los pagos anticipados de préstamos (se registran solos desde Préstamos)." },
  { clase: "Gasto", nombre: SIN_CATEGORIZAR, emoji: "❓", tipoDefault: "Variable",
    descripcion: "Lo que todavía no clasificaste. Revisalo en Movimientos y asignale una categoría." },

  // ── Ingresos ───────────────────────────────────────────
  { clase: "Ingreso", nombre: "Ingreso Fijo", emoji: "💼", tipoDefault: "Fijo",
    descripcion: "Sueldo y otros ingresos que se repiten todos los meses." },
  { clase: "Ingreso", nombre: "Ingreso Variable", emoji: "↩️", tipoDefault: "Variable",
    descripcion: "Reintegros de obra social, reintegros por promociones, transferencias de amigos por compras divididas." },

  // ── Ahorro e inversión ─────────────────────────────────
  { clase: "Ahorro", nombre: "USD", emoji: "💵", tipoDefault: "Variable",
    descripcion: "Compra de dólares para ahorro. Si vendés dólares, cargalo en negativo." },
  { clase: "Ahorro", nombre: "S&P500", emoji: "📈", tipoDefault: "Variable",
    descripcion: "Aportes a inversiones que siguen al S&P 500 (fondos, ETF). Rescates en negativo." },
  { clase: "Ahorro", nombre: "FIMA", emoji: "🏛️", tipoDefault: "Variable",
    descripcion: "Suscripciones a fondos comunes FIMA. Rescates en negativo." },
  { clase: "Ahorro", nombre: "Bonos & CEDEARS", emoji: "📄", tipoDefault: "Variable",
    descripcion: "Compra de bonos y CEDEARs. Ventas en negativo." },
];

export const CATEGORIAS_POR_CLASE: Record<Clase, readonly Categoria[]> = {
  Gasto: CATEGORIAS.filter((c) => c.clase === "Gasto"),
  Ingreso: CATEGORIAS.filter((c) => c.clase === "Ingreso"),
  Ahorro: CATEGORIAS.filter((c) => c.clase === "Ahorro"),
};

export const NOMBRES_CATEGORIAS = CATEGORIAS.map((c) => c.nombre);

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function buscarCategoria(raw: unknown): Categoria | null {
  const key = sinTildes(String(raw ?? ""));
  if (!key) return null;
  return CATEGORIAS.find((c) => sinTildes(c.nombre) === key) ?? null;
}

export function infoCategoria(nombre: string): Categoria | undefined {
  return CATEGORIAS.find((c) => c.nombre === nombre);
}
