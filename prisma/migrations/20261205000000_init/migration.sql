-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Movimiento" (
    "id" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "mesResumen" TEXT NOT NULL,
    "detalle" TEXT NOT NULL,
    "categoria" TEXT NOT NULL DEFAULT 'Sin Categorizar',
    "tipo" TEXT NOT NULL,
    "medioPago" TEXT NOT NULL,
    "moneda" TEXT NOT NULL,
    "monto" DECIMAL(18,2) NOT NULL,
    "tipoCambio" DECIMAL(18,4),
    "montoArs" DECIMAL(18,2) NOT NULL,
    "cuotaN" INTEGER,
    "cuotasTotales" INTEGER,
    "fuente" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Movimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deuda" (
    "id" TEXT NOT NULL,
    "acreedor" TEXT NOT NULL,
    "tipoDeuda" TEXT NOT NULL,
    "saldoArs" DECIMAL(18,2),
    "saldoUsd" DECIMAL(18,2),
    "tna" DECIMAL(8,4),
    "cuotaMinima" DECIMAL(18,2),
    "cuotasRestantes" INTEGER,
    "fechaFinEstimada" DATE,
    "notas" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Deuda_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeudaHistorial" (
    "id" TEXT NOT NULL,
    "deudaId" TEXT NOT NULL,
    "mes" TEXT NOT NULL,
    "saldoArs" DECIMAL(18,2),
    "saldoUsd" DECIMAL(18,2),
    "tna" DECIMAL(8,4),

    CONSTRAINT "DeudaHistorial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IngresoMensual" (
    "id" TEXT NOT NULL,
    "mes" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "montoArs" DECIMAL(18,2) NOT NULL,
    "detalle" TEXT,

    CONSTRAINT "IngresoMensual_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Movimiento_mesResumen_idx" ON "Movimiento"("mesResumen");

-- CreateIndex
CREATE INDEX "Movimiento_categoria_idx" ON "Movimiento"("categoria");

-- CreateIndex
CREATE UNIQUE INDEX "DeudaHistorial_deudaId_mes_key" ON "DeudaHistorial"("deudaId", "mes");

-- CreateIndex
CREATE INDEX "IngresoMensual_mes_idx" ON "IngresoMensual"("mes");

-- AddForeignKey
ALTER TABLE "DeudaHistorial" ADD CONSTRAINT "DeudaHistorial_deudaId_fkey" FOREIGN KEY ("deudaId") REFERENCES "Deuda"("id") ON DELETE CASCADE ON UPDATE CASCADE;

