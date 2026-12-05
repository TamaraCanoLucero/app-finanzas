import { Suspense } from "react";
import type { Metadata } from "next";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";
import { BrandIcon } from "@/components/BrandIcon";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="login-wrap">
      <BrandIcon size={64} />
      <h1 className="brand-name">{APP_NAME}</h1>
      <p className="brand-tagline">{APP_TAGLINE}</p>
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
