-- CreateEnum
CREATE TYPE "LoanKind" AS ENUM ('MORTGAGE', 'CAR', 'PRIVATE', 'STUDENT', 'CREDIT_CARD', 'INSTALLMENT', 'OTHER');

-- AlterTable
ALTER TABLE "BudgetItem" ADD COLUMN     "extra" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Loan" ADD COLUMN     "kind" "LoanKind" NOT NULL DEFAULT 'OTHER';

-- CreateTable
CREATE TABLE "LoanChange" (
    "loanId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "plan" "LoanPlan" NOT NULL,
    "rate" INTEGER NOT NULL,
    "fee" INTEGER NOT NULL,
    "monthly" INTEGER NOT NULL,

    CONSTRAINT "LoanChange_pkey" PRIMARY KEY ("loanId","year","month")
);

-- AddForeignKey
ALTER TABLE "LoanChange" ADD CONSTRAINT "LoanChange_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Extra betalningar som redan är inlagda sparas i den nya kolumnen, så att de ligger kvar när lånet räknas om.
-- Gäller bara månader som är uträknade med lånets nuvarande ränta. Den sista betalningen är alltid lägre och räknas inte.
UPDATE "BudgetItem" b
SET "extra" = b."amount" - p."planned"
FROM (
  SELECT i."id", CASE WHEN l."plan" = 'STRAIGHT' THEN l."monthly" + i."interest" + l."fee" ELSE l."monthly" + l."fee" END AS "planned"
  FROM "BudgetItem" i
  JOIN "Loan" l ON l."id" = i."loanId"
  WHERE i."balance" > 0
    AND i."interest" = ROUND((i."balance"::numeric + i."amount" - i."interest" - l."fee") * l."rate" / 120000)
) p
WHERE p."id" = b."id" AND b."amount" <> p."planned";
