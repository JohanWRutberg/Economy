import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { debtNow, isInterestOnly, type LoanKind, loanForm, payoff, planMonths, termsFor } from "@/lib/loan";
import { today, toIndex } from "@/lib/period";
import { getYear } from "./budget";
import { getHousehold, resolveOwner } from "./friends";
import type { CurrentUser } from "./session";

/**
 * Lån som ägaren delar med någon annan än den som tittar. Skulden och hela betalningen får inte visas då:
 * jämförda med ägarens del går det att räkna ut den andras andel, och vid delning efter inkomst även dennes inkomst.
 */
export const hiddenLoans = cache(async (ownerId: string, viewerId: string) => {
  if (ownerId === viewerId) return new Set<string>();
  const others = (await getHousehold(ownerId)).map((p) => p.id).filter((id) => id !== viewerId);
  const items = await db.budgetItem.findMany({ where: { userId: ownerId, loanId: { not: null }, sharedWithId: { in: others } }, distinct: ["loanId"], select: { loanId: true } });
  return new Set(items.map((i) => i.loanId!));
});

/** Lånen som har betalningar under året, med skuld vid årets slut och slutdatum. */
export async function getLoans(userId: string, year: number, viewerId: string) {
  const [hidden, items, last] = await Promise.all([
    hiddenLoans(userId, viewerId),
    db.budgetItem.findMany({ where: { userId, year, loanId: { not: null } }, orderBy: { month: "asc" }, select: { loanId: true, name: true, interest: true, balance: true, loan: { select: { kind: true } } } }),
    db.budgetItem.findMany({ where: { userId, loanId: { not: null }, balance: 0 }, select: { loanId: true, year: true, month: true } }),
  ]);
  const loans = new Map<string, { id: string; kind: LoanKind; name: string; interest: number; debt: number; done: { year: number; month: number } | null }>();
  for (const i of items) {
    const id = i.loanId!;
    if (hidden.has(id)) continue;
    const loan = loans.get(id) ?? { id, kind: i.loan!.kind, name: i.name, interest: 0, debt: 0, done: last.find((l) => l.loanId === id) ?? null };
    loans.set(id, { ...loan, name: i.name, interest: loan.interest + (i.interest ?? 0), debt: i.balance ?? 0 });
  }
  return [...loans.values()].sort((a, b) => b.debt - a.debt);
}

const storedMonth = { id: true, loanId: true, name: true, year: true, month: true, amount: true, interest: true, balance: true, extra: true, paid: true } as const;
type StoredRow = { interest: number | null; balance: number | null };
const inOrder = [{ year: "asc" }, { month: "asc" }] as const;
const filled = <T extends StoredRow>(rows: T[]) => rows.map((r) => ({ ...r, interest: r.interest ?? 0, balance: r.balance ?? 0 }));

/** Ett låns alla månader, från den första till den sista betalningen. */
export async function getPlan(loanId: string) {
  const loan = await db.loan.findUniqueOrThrow({ where: { id: loanId }, include: { changes: true, items: { select: storedMonth, orderBy: [...inOrder] } } });
  return planMonths(filled(loan.items), loan);
}

/**
 * En persons pågående lån med alla månader. Av lånen i hiddenLoans visas bara slutdatum och ägarens del
 * av betalningen. Samma regel som i getYear: hela summan är bara för de två det gäller.
 */
export const getLoanPlans = cache(async (ownerId: string, viewerId: string) => {
  const now = today();
  const [loans, hidden, year] = await Promise.all([
    db.loan.findMany({
      where: { userId: ownerId, items: { some: { OR: [{ year: { gt: now.year } }, { year: now.year, month: { gte: now.month } }] } } },
      include: { changes: true, items: { select: storedMonth, orderBy: [...inOrder] } },
    }),
    hiddenLoans(ownerId, viewerId),
    getYear(ownerId, now.year, viewerId),
  ]);
  return loans.map((loan) => {
    const months = planMonths(filled(loan.items), loan);
    const ahead = loan.items.filter((i) => toIndex(i) >= toIndex(now));
    const limited = hidden.has(loan.id);
    const thisMonth = year[now.month - 1].expenses.find((e) => e.loanId === loan.id);
    const next = months.find((m) => toIndex(m) >= toIndex(now))!;
    return {
      id: loan.id, kind: loan.kind, form: loanForm(termsFor(loan, next)), name: ahead[0].name, ownerId, limited,
      rate: next.rate!, debt: limited ? 0 : debtNow(months, now), next: { year: next.year, month: next.month },
      payment: limited ? thisMonth?.amount ?? 0 : next.amount,
      /** Delningen den här månaden, sedd av den som äger lånet */
      shared: thisMonth?.shared ? { partner: thisMonth.shared.partner, part: thisMonth.amount } : null,
      done: payoff(months),
      endless: isInterestOnly(termsFor(loan, ahead.at(-1)!)),
      months: limited ? [] : months,
    };
  }).sort((a, b) => b.debt - a.debt);
});
export type LoanOverview = Awaited<ReturnType<typeof getLoanPlans>>[number];

/** Ett enskilt lån, om den som tittar får se det. */
export async function findLoan(me: CurrentUser, id: string) {
  const loan = await db.loan.findUnique({ where: { id }, select: { user: { select: { username: true } } } });
  const access = loan && (await resolveOwner(me, loan.user.username, "loans"));
  if (!access) return null;
  const found = (await getLoanPlans(access.owner.id, me.id)).find((l) => l.id === id);
  return found && !found.limited ? { loan: found, ...access } : null;
}
