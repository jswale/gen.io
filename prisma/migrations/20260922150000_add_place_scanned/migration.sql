-- AlterTable
ALTER TABLE "Place" ADD COLUMN "scanned" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Place_scanned_idx" ON "Place"("scanned");
