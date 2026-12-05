import "server-only";
import { cookies } from "next/headers";
import { SESSION_COOKIE, isValidSession } from "@/lib/auth";

// Las Server Actions son endpoints públicos: el proxy ya filtra, pero
// cada acción vuelve a verificar la sesión por las dudas.
export async function requireAuth(): Promise<void> {
  const store = await cookies();
  if (!(await isValidSession(store.get(SESSION_COOKIE)?.value))) {
    throw new Error("No autorizado");
  }
}
