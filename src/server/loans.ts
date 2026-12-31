import "server-only";
import { db } from "@/lib/db";

/** Lånen som har betalningar under året, med skuld vid årets slut och slutdatum. */
export async function getLoans(userId: string, year: number) {
  const [items, last] = await Promise.all([
    db.budgetItem.findMany({ where: { userId, year, loanId: { not: null } }, orderBy: { month: "asc" }, select: { loanId: true, name: true, interest: true, balance: true } }),
    db.budgetItem.findMany({ where: { userId, loanId: { not: null }, balance: 0 }, select: { loanId: true, year: true, month: true } }),
  ]);
  const loans = new Map<string, { id: string; name: string; interest: number; debt: number; done: { year: number; month: number } | null }>();
  for (const i of items) {
    const id = i.loanId!;
    const loan = loans.get(id) ?? { id, name: i.name, interest: 0, debt: 0, done: last.find((l) => l.loanId === id) ?? null };
    loans.set(id, { ...loan, name: i.name, interest: loan.interest + (i.interest ?? 0), debt: i.balance ?? 0 });
  }
  return [...loans.values()].sort((a, b) => b.debt - a.debt);
}
