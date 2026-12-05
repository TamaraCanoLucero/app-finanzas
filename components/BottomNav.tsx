"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/inicio", label: "Inicio", icon: "📊" },
  { href: "/movimientos", label: "Gastos", icon: "🧾" },
  { href: "/deuda", label: "Deuda", icon: "💳" },
  { href: "/plan", label: "Plan", icon: "🎯" },
  { href: "/ingresos", label: "Ingresos", icon: "💰" },
] as const;

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav className="bottom-nav" aria-label="Secciones">
      {TABS.map((tab) => {
        const active = pathname.startsWith(tab.href);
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
