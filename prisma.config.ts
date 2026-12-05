import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Neon en Vercel expone una URL con pooler (DATABASE_URL) y una directa
    // (DATABASE_URL_UNPOOLED). Las migraciones necesitan la directa.
    url: process.env["DATABASE_URL_UNPOOLED"] ?? process.env["DATABASE_URL"],
    // Solo en local (prisma dev); en producción no se usa.
    shadowDatabaseUrl: process.env["SHADOW_DATABASE_URL"],
  },
});
