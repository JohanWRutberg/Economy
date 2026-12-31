import "server-only";
import { cache } from "react";
import { mergeYears, summarizeYear } from "@/lib/budget";
import { db } from "@/lib/db";
import type { BudgetView } from "./friends";

export const getYear = cache(async (userId: string, year: number) => {
  const [salaries, items] = await Promise.all([
    db.salary.findMany({ where: { userId, year: { lte: year } }, omit: { id: true, userId: true } }),
    db.budgetItem.findMany({ where: { userId, year }, omit: { userId: true, createdAt: true }, orderBy: { createdAt: "asc" } }),
  ]);
  return summarizeYear(year, salaries, items);
});

/** Årets månader för den som visas, och för var och en när budgetarna är ihopslagna. */
export async function getViewYear(view: BudgetView, year: number) {
  const people = await Promise.all(view.people.map(async (p) => ({ who: p.short, months: await getYear(p.id, year) })));
  return { months: people.length > 1 ? mergeYears(people) : people[0].months, people };
}
