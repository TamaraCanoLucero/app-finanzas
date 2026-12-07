"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_MAX_AGE, expectedSessionToken, safeEqual, tokenForPasscode } from "@/lib/auth";

export type LoginState = { error?: string };

function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : "";
  // Solo rutas internas: evita redirecciones abiertas ("//otro-sitio.com").
  return next.startsWith("/") && !next.startsWith("//") ? next : "/cargar";
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const expected = await expectedSessionToken();
  if (!expected) return { error: "Falta configurar APP_PASSCODE en el servidor." };

  const token = await tokenForPasscode(String(formData.get("passcode") ?? ""));
  if (!safeEqual(token, expected)) {
    await new Promise((r) => setTimeout(r, 1000)); // frena intentos en serie
    return { error: "Passcode incorrecto" };
  }

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });

  redirect(safeNext(formData.get("next")));
}
