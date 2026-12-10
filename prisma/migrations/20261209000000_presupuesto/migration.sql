-- CreateTable
CREATE TABLE "Presupuesto" (
    "id" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "desdeMes" TEXT NOT NULL,
    "monto" DECIMAL(18,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Presupuesto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Presupuesto_categoria_desdeMes_key" ON "Presupuesto"("categoria", "desdeMes");
