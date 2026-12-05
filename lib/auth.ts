// Gate de acceso por passcode único (env APP_PASSCODE), igual que en app-entrenamiento.
// La cookie guarda un hash del passcode, nunca el passcode en sí.
// Cambiar APP_PASSCODE invalida todas las sesiones abiertas.
// Usa Web Crypto para funcionar tanto en el proxy como en el servidor.

export const SESSION_COOKIE = "fz_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 400; // ~13 meses (máximo que aceptan los navegadores)

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function expectedSessionToken(): Promise<string | null> {
  const passcode = process.env.APP_PASSCODE;
  if (!passcode) return null;
  return tokenForPasscode(passcode);
}

export async function tokenForPasscode(passcode: string): Promise<string> {
  return sha256Hex(`app-finanzas:v1:${passcode}`);
}

// Comparación en tiempo constante (ambos son hex de igual largo).
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function isValidSession(token: string | undefined): Promise<boolean> {
  const expected = await expectedSessionToken();
  if (!expected || !token) return false;
  return safeEqual(token, expected);
}
