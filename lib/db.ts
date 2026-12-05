import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  // En local, `prisma dev` (PGlite) se cae con varias conexiones simultáneas: una sola alcanza.
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    ...(process.env.NODE_ENV === "production" ? {} : { max: 1 }),
  });
  return new PrismaClient({ adapter });
}

// En dev, el hot reload re-evalúa este módulo: reusamos el cliente para no abrir conexiones de más.
export const db = globalForPrisma.prisma ?? createClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

/** Decimal de Prisma (o null) → number para mostrar/graficar. Las cuentas exactas se hacen en SQL o con lib/numeros. */
export function num(v: { toString(): string } | null | undefined): number {
  return v == null ? 0 : Number(v.toString());
}
export function numOrNull(v: { toString(): string } | null | undefined): number | null {
  return v == null ? null : Number(v.toString());
}
