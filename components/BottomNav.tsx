"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/cargar", label: "Cargar", icon: "➕" },
  { href: "/movimientos", label: "Movimientos", icon: "🧾" },
  { href: "/resumen", label: "Resumen", icon: "📊" },
  { href: "/prestamos", label: "Préstamos", icon: "🏦" },
  { href: "/mas", label: "Más", icon: "☰" },
] as const;

function Nav({ pathname }: { pathname: string | null }) {
  return (
    <nav className="bottom-nav" aria-label="Secciones">
      {TABS.map((tab) => {
        const active = pathname?.startsWith(tab.href) ?? false;
        return (
          <Link key={tab.href} href={tab.href} className={active ? "active" : undefined} aria-current={active ? "page" : undefined}>
            <span aria-hidden="true">{tab.icon}</span>
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav() {
  return <Nav pathname={usePathname()} />;
}

/** Mientras se resuelve la ruta (rutas dinámicas), la barra se muestra sin pestaña activa. */
export function BottomNavFallback() {
  return <Nav pathname={null} />;
}
