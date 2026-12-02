-- Botões de plano configuráveis (label, preço, cor) por especialista.
CREATE TABLE "PlanButton" (
  "id" TEXT NOT NULL,
  "specialistKey" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "price" DOUBLE PRECISION NOT NULL,
  "color" TEXT NOT NULL DEFAULT 'green',
  "position" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PlanButton_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PlanButton_specialistKey_position_idx" ON "PlanButton"("specialistKey", "position");
