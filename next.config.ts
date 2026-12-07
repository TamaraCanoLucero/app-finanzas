import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Rutas de la v1 (la PWA instalada o un marcador pueden seguir apuntando ahí).
  async redirects() {
    return [
      { source: "/inicio", destination: "/cargar", permanent: false },
      { source: "/ingresos", destination: "/cargar", permanent: false },
      { source: "/deuda", destination: "/prestamos", permanent: false },
      { source: "/plan", destination: "/prestamos", permanent: false },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
