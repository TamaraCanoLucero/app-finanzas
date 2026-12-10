// Formato de montos para mostrar (es-AR: 1.234.567,89).

const ars0 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const ars2 = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** $ 1.234.567 (sin decimales: para totales y gráficos). */
export function pesos(n: number): string {
  return `$ ${ars0.format(Math.round(n) || 0)}`; // `|| 0` evita "$ -0"
}

/** 1.234,56 (con decimales: para el detalle de un movimiento). */
export function monto(n: number): string {
  return ars2.format(n);
}

/** $ 1,2 M / $ 850 k — para ejes de gráficos. */
export function pesosCorto(n: number): string {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `${(n / 1_000_000).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M`;
  if (a >= 1_000) return `${Math.round(n / 1_000)} k`;
  return String(Math.round(n));
}

/** 0.77 → "77%" */
export function porcentaje(frac: number | null): string {
  return frac == null ? "—" : `${(frac * 100).toLocaleString("es-AR", { maximumFractionDigits: 2 })}%`;
}

/** "77", "77%", "0,77" → 0.77 (si el número es > 1 se interpreta como porcentaje). */
export function parseTna(raw: string): number | null | "invalido" {
  const s = raw.trim().replace("%", "").replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n > 1000) return "invalido";
  return n > 1 ? n / 100 : n;
}

export function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

/** 14 → "1 año y 2 meses" */
export function duracion(meses: number | null): string {
  if (meses == null) return "nunca";
  if (meses === 0) return "ya está";
  const a = Math.floor(meses / 12);
  const m = meses % 12;
  if (a === 0) return plural(m, "mes", "meses");
  if (m === 0) return plural(a, "año", "años");
  return `${plural(a, "año", "años")} y ${plural(m, "mes", "meses")}`;
}
