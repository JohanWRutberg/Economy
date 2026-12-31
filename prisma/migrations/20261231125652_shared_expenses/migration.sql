-- CreateEnum
CREATE TYPE "Split" AS ENUM ('EQUAL', 'INCOME', 'CUSTOM');

-- AlterTable
ALTER TABLE "BudgetItem" ADD COLUMN     "ownerPercent" INTEGER NOT NULL DEFAULT 50,
ADD COLUMN     "sharedWithId" TEXT,
ADD COLUMN     "split" "Split" NOT NULL DEFAULT 'EQUAL';

-- CreateIndex
CREATE INDEX "BudgetItem_sharedWithId_year_idx" ON "BudgetItem"("sharedWithId", "year");

-- AddForeignKey
ALTER TABLE "BudgetItem" ADD CONSTRAINT "BudgetItem_sharedWithId_fkey" FOREIGN KEY ("sharedWithId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
