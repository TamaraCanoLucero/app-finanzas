-- Rediseño: movimientos con clase (Gasto/Ingreso/Ahorro) y préstamos con cronograma.
-- Los ingresos que hubiera en IngresoMensual se pasan a Movimiento antes de borrar la tabla.
-- La tabla Deuda (modelo avalancha) se elimina: los préstamos se cargan de nuevo con su cronograma.

-- AlterTable
ALTER TABLE "Movimiento" ADD COLUMN     "clase" TEXT NOT NULL DEFAULT 'Gasto',
ADD COLUMN     "cuotaPrestamoId" TEXT,
ADD COLUMN     "pagoAnticipadoId" TEXT;

-- Migrar ingresos
INSERT INTO "Movimiento" ("id", "fecha", "mesResumen", "clase", "detalle", "categoria", "tipo", "medioPago", "moneda", "monto", "montoArs", "fuente")
SELECT 'ing_' || "id", ("mes" || '-01')::date, "mes", 'Ingreso', COALESCE("detalle", 'Ingreso'),
       CASE WHEN "tipo" = 'Fijo' THEN 'Ingreso Fijo' ELSE 'Ingreso Variable' END,
       "tipo", 'Transferencia', 'ARS', "montoArs", "montoArs", 'Migrado de Ingresos'
FROM "IngresoMensual";

-- DropForeignKey
ALTER TABLE "DeudaHistorial" DROP CONSTRAINT "DeudaHistorial_deudaId_fkey";

-- DropIndex
DROP INDEX "Movimiento_categoria_idx";

-- DropTable
DROP TABLE "Deuda";

-- DropTable
DROP TABLE "DeudaHistorial";

-- DropTable
DROP TABLE "IngresoMensual";

-- CreateTable
CREATE TABLE "Prestamo" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "montoOriginal" DECIMAL(18,2) NOT NULL,
    "tna" DECIMAL(8,4) NOT NULL,
    "sistema" TEXT NOT NULL,
    "plazoCuotas" INTEGER NOT NULL,
    "fechaPrimeraCuota" DATE NOT NULL,
    "ivaInteres" BOOLEAN NOT NULL DEFAULT false,
    "notas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Prestamo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CuotaPrestamo" (
    "id" TEXT NOT NULL,
    "prestamoId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "vencimiento" DATE NOT NULL,
    "capital" DECIMAL(18,2) NOT NULL,
    "interes" DECIMAL(18,2) NOT NULL,
    "otros" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(18,2) NOT NULL,
    "pagada" BOOLEAN NOT NULL DEFAULT false,
    "fechaPago" DATE,

    CONSTRAINT "CuotaPrestamo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PagoAnticipado" (
    "id" TEXT NOT NULL,
    "prestamoId" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "monto" DECIMAL(18,2) NOT NULL,
    "modalidad" TEXT NOT NULL,
    "interesAhorrado" DECIMAL(18,2),
    "cuotasMenos" INTEGER,
    "notas" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PagoAnticipado_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CuotaPrestamo_prestamoId_numero_key" ON "CuotaPrestamo"("prestamoId", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "Movimiento_cuotaPrestamoId_key" ON "Movimiento"("cuotaPrestamoId");

-- CreateIndex
CREATE UNIQUE INDEX "Movimiento_pagoAnticipadoId_key" ON "Movimiento"("pagoAnticipadoId");

-- CreateIndex
CREATE INDEX "Movimiento_clase_categoria_idx" ON "Movimiento"("clase", "categoria");

-- AddForeignKey
ALTER TABLE "Movimiento" ADD CONSTRAINT "Movimiento_cuotaPrestamoId_fkey" FOREIGN KEY ("cuotaPrestamoId") REFERENCES "CuotaPrestamo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Movimiento" ADD CONSTRAINT "Movimiento_pagoAnticipadoId_fkey" FOREIGN KEY ("pagoAnticipadoId") REFERENCES "PagoAnticipado"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CuotaPrestamo" ADD CONSTRAINT "CuotaPrestamo_prestamoId_fkey" FOREIGN KEY ("prestamoId") REFERENCES "Prestamo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PagoAnticipado" ADD CONSTRAINT "PagoAnticipado_prestamoId_fkey" FOREIGN KEY ("prestamoId") REFERENCES "Prestamo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

