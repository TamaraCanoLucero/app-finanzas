// Meses como strings "AAAA-MM" (el agrupamiento es SIEMPRE por mesResumen).

const MES_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function isMes(v: unknown): v is string {
  return typeof v === "string" && MES_RE.test(v);
}

export function addMeses(mes: string, n: number): string {
  const [y, m] = mes.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, "0")}`;
}

export function appTimeZone(): string {
  return process.env.APP_TZ || "America/Argentina/Buenos_Aires";
}

/** "AAAA-MM-DD" de hoy en la zona horaria de la app. */
export function hoyIso(tz = appTimeZone()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function mesActual(tz = appTimeZone()): string {
  return hoyIso(tz).slice(0, 7);
}

const NOMBRES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const NOMBRES_LARGOS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** "2026-03" → "mar 26" */
export function mesCorto(mes: string): string {
  const [y, m] = mes.split("-");
  return `${NOMBRES[Number(m) - 1]} ${y.slice(2)}`;
}

/** "2026-03" → "marzo 2026" */
export function mesLargo(mes: string): string {
  const [y, m] = mes.split("-");
  return `${NOMBRES_LARGOS[Number(m) - 1]} ${y}`;
}

export function isFechaIso(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Fecha "AAAA-MM-DD" → Date para columnas @db.Date (medianoche UTC). */
export function toDbDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

export function fromDbDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
