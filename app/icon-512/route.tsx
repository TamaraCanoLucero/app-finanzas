import { ImageResponse } from "next/og";
import { BrandIcon } from "@/components/BrandIcon";

// PNG 512×512 para Android (Chrome pide un ícono PNG grande para ofrecer "Instalar app").
export function GET() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex" }}>
        <BrandIcon size={512} rounded={false} />
      </div>
    ),
    { width: 512, height: 512 },
  );
}
