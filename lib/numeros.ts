// Aritmética de plata sin floats: los montos viajan como strings decimales ("1234.56")
// y las cuentas se hacen con BigInt escalado. Así montoArs = monto × tipoCambio es exacto.

/**
 * Interpreta un monto escrito a mano. Acepta formato argentino y anglosajón:
 * "1.234,56" · "1234,56" · "1,234.56" · "1234.56" · "-500" · "$ 12.000".
 * Sólo puntos: "12.000" y "1.234.567" son miles; "12.5" / "12.50" es decimal.
 * Devuelve el número normalizado ("1234.56") o null si no es un número.
 */
export function parseMonto(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  let s = String(raw).trim().replace(/[\s$]/g, "").replace(/^ARS|^USD|^U\$S/i, "");
  if (!s) return null;
  let neg = false;
  if (s.startsWith("(") && s.endsWith(")")) {
    neg = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith("-")) {
    neg = !neg;
    s = s.slice(1);
  } else if (s.startsWith("+")) s = s.slice(1);

  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let intPart: string;
  let decPart = "";
  if (lastDot >= 0 && lastComma >= 0) {
    const decSep = lastDot > lastComma ? "." : ",";
    const thouSep = decSep === "." ? "," : ".";
    const [i, d = ""] = s.split(decSep);
    if (s.split(decSep).length > 2) return null;
    intPart = i.split(thouSep).join("");
    decPart = d;
  } else if (lastComma >= 0) {
    const parts = s.split(",");
    if (parts.length > 2) {
      // "1,234,567" → miles
      intPart = parts.join("");
    } else {
      intPart = parts[0];
      decPart = parts[1];
    }
  } else if (lastDot >= 0) {
    const parts = s.split(".");
    if (parts.length > 2 || (parts[1].length === 3 && parts[0].length > 0)) {
      intPart = parts.join(""); // miles
    } else {
      intPart = parts[0];
      decPart = parts[1];
    }
  } else {
    intPart = s;
  }
  if (!/^\d*$/.test(intPart) || !/^\d*$/.test(decPart) || (intPart === "" && decPart === "")) return null;
  intPart = intPart.replace(/^0+(?=\d)/, "") || "0";
  decPart = decPart.replace(/0+$/, "");
  const out = decPart ? `${intPart}.${decPart}` : intPart;
  return neg && out !== "0" ? `-${out}` : out;
}

/** Decimal string → BigInt escalado a `scale` decimales (redondeo half-up si sobran). */
export function toScaled(value: string, scale: number): bigint {
  let s = value.trim();
  const neg = s.startsWith("-");
  if (neg || s.startsWith("+")) s = s.slice(1);
  const [i, d = ""] = s.split(".");
  let digits = BigInt((i || "0") + d.padEnd(scale, "0").slice(0, scale));
  if (d.length > scale && Number(d[scale]) >= 5) digits += BigInt(1);
  return neg ? -digits : digits;
}

/** BigInt escalado → decimal string con exactamente `scale` decimales. */
export function fromScaled(value: bigint, scale: number): string {
  const neg = value < BigInt(0);
  const abs = (neg ? -value : value).toString().padStart(scale + 1, "0");
  const int = abs.slice(0, abs.length - scale);
  const dec = abs.slice(abs.length - scale);
  return `${neg ? "-" : ""}${int}${scale ? "." + dec : ""}`;
}

/** Multiplica dos decimales y redondea (half-up, alejándose de cero) a 2 decimales. */
export function multiplicar(a: string, b: string): string {
  const sa = decimales(a);
  const sb = decimales(b);
  const prod = toScaled(a, sa) * toScaled(b, sb);
  const scale = sa + sb;
  if (scale <= 2) return fromScaled(prod * BigInt(10) ** BigInt(2 - scale), 2);
  const div = BigInt(10) ** BigInt(scale - 2);
  const neg = prod < BigInt(0);
  const abs = neg ? -prod : prod;
  let q = abs / div;
  if ((abs % div) * BigInt(2) >= div) q += BigInt(1);
  return fromScaled(neg ? -q : q, 2);
}

function decimales(v: string): number {
  const i = v.indexOf(".");
  return i < 0 ? 0 : v.length - i - 1;
}

/**
 * Regla de negocio #2: montoArs se calcula acá, nunca se carga a mano.
 * ARS → el mismo monto. USD → monto × tipoCambio (tipoCambio obligatorio y > 0).
 */
export function calcularMontoArs(monto: string, moneda: "ARS" | "USD", tipoCambio: string | null): string {
  if (moneda === "ARS") return multiplicar(monto, "1");
  if (tipoCambio == null || toScaled(tipoCambio, 4) <= BigInt(0)) {
    throw new Error("Un movimiento en USD necesita un tipo de cambio mayor a 0");
  }
  return multiplicar(monto, tipoCambio);
}

/** Suma de decimales con 2 decimales exactos. */
export function sumar(valores: string[]): string {
  return fromScaled(valores.reduce((acc, v) => acc + toScaled(v, 2), BigInt(0)), 2);
}
