import type { MetadataRoute } from "next";
import { APP_NAME, APP_TAGLINE, THEME_COLOR } from "@/lib/brand";

// Permite "Agregar a pantalla de inicio" y abrirla a pantalla completa, como una app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: APP_TAGLINE,
    start_url: "/inicio",
    display: "standalone",
    background_color: "#f6f5f0",
    theme_color: THEME_COLOR,
    lang: "es",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
