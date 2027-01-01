-- AlterTable
ALTER TABLE "Salary" ADD COLUMN     "raise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "raiseMonth" INTEGER NOT NULL DEFAULT 1;

-- Alla som redan har en lön får 2 procents höjning varje januari, första gången 2028. Årets lön ska inte ändras.
-- Började lönen gälla före 2027 läggs samma lön in från januari 2027, så att höjningen räknas därifrån.
INSERT INTO "Salary" ("id", "userId", "year", "month", "gross", "municipalityCode", "parish", "churchMember", "senior")
SELECT gen_random_uuid()::text, s."userId", 2027, 1, s."gross", s."municipalityCode", s."parish", s."churchMember", s."senior"
FROM (SELECT DISTINCT ON ("userId") * FROM "Salary" ORDER BY "userId", "year" DESC, "month" DESC) s
WHERE s."year" < 2027 AND s."gross" > 0;

UPDATE "Salary" s SET "raise" = 200
FROM (SELECT DISTINCT ON ("userId") "id" FROM "Salary" ORDER BY "userId", "year" DESC, "month" DESC) latest
WHERE latest."id" = s."id" AND s."gross" > 0;
