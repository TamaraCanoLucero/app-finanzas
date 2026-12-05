"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export type Filtro = { name: string; label: string; options: { value: string; label: string }[]; value: string };

/** Selects que escriben en la URL (?mes=…&categoria=…), así los filtros sobreviven a recargar y compartir. */
export function Filtros({ filtros }: { filtros: Filtro[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <div className="filters">
      {filtros.map((f) => (
        <select
          key={f.name}
          aria-label={f.label}
          className="select"
          value={f.value}
          onChange={(e) => {
            const next = new URLSearchParams(params.toString());
            if (e.target.value) next.set(f.name, e.target.value);
            else next.delete(f.name);
            router.replace(`${pathname}?${next.toString()}`, { scroll: false });
          }}
        >
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ))}
    </div>
  );
}
