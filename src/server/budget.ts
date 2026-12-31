import "server-only";
import { cache } from "react";
import { summarizeYear } from "@/lib/budget";
import { db } from "@/lib/db";

export const getYear = cache(async (userId: string, year: number) => {
  const [salaries, items] = await Promise.all([
    db.salary.findMany({ where: { userId, year: { lte: year } }, omit: { id: true, userId: true } }),
    db.budgetItem.findMany({ where: { userId, year }, omit: { userId: true, createdAt: true }, orderBy: { createdAt: "asc" } }),
  ]);
  return summarizeYear(year, salaries, items);
});
