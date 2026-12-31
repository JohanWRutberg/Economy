-- CreateEnum
CREATE TYPE "LoanPlan" AS ENUM ('ANNUITY', 'STRAIGHT');

-- AlterTable
ALTER TABLE "BudgetItem" ADD COLUMN     "balance" INTEGER,
ADD COLUMN     "interest" INTEGER,
ADD COLUMN     "loanId" TEXT;

-- CreateTable
CREATE TABLE "Loan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "plan" "LoanPlan" NOT NULL,
    "rate" INTEGER NOT NULL,
    "fee" INTEGER NOT NULL DEFAULT 0,
    "monthly" INTEGER NOT NULL,

    CONSTRAINT "Loan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Loan_userId_idx" ON "Loan"("userId");

-- CreateIndex
CREATE INDEX "BudgetItem_loanId_idx" ON "BudgetItem"("loanId");

-- AddForeignKey
ALTER TABLE "BudgetItem" ADD CONSTRAINT "BudgetItem_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
