import { ImageResponse } from "next/og";
import { BrandIcon } from "@/components/BrandIcon";

// Ícono para "Agregar a pantalla de inicio" en iPhone (necesita PNG; iOS redondea solo).
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex" }}>
        <BrandIcon size={180} rounded={false} />
      </div>
    ),
    size,
  );
}
