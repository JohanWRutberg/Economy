import "server-only";
import { cache } from "react";
import { mergeYears, summarizeYear } from "@/lib/budget";
import { db } from "@/lib/db";
import { shortNames } from "@/lib/names";
import type { Period } from "@/lib/period";
import { ownerPart } from "@/lib/split";
import { type BudgetView, getHousehold } from "./friends";

const salariesUntil = (userId: string, year: number) => db.salary.findMany({ where: { userId, year: { lte: year } }, omit: { id: true, userId: true } });
const itemsWhere = { omit: { createdAt: true, extra: true }, orderBy: { createdAt: "asc" } } as const;

/** Inkomsterna månad för månad. Inkomster delas aldrig, så de går att räkna ut var för sig. */
const incomes = cache(async (userId: string, year: number) => {
  const [salaries, items] = await Promise.all([salariesUntil(userId, year), db.budgetItem.findMany({ where: { userId, year, kind: "INCOME" }, ...itemsWhere })]);
  return summarizeYear(year, salaries, items).map((m) => m.income);
});

/**
 * Ett år för en person, där gemensamma utgifter är uppdelade. De delas bara så länge båda delar budget med varandra.
 * Hela summan och vem den delas med visas bara för de två det gäller, aldrig för en tredje person.
 */
export const getYear = cache(async (userId: string, year: number, viewerId: string) => {
  const [salaries, own, received, household] = await Promise.all([
    salariesUntil(userId, year),
    db.budgetItem.findMany({ where: { userId, year }, ...itemsWhere }),
    db.budgetItem.findMany({ where: { sharedWithId: userId, year }, ...itemsWhere }),
    getHousehold(userId),
  ]);
  const short = shortNames(household);
  const partnerOf = (r: (typeof own)[number]) => household.findIndex((p) => p.id === (r.userId === userId ? r.sharedWithId : r.userId));
  const rows = [...own, ...received.filter((r) => partnerOf(r) >= 0)];
  const byIncome = [...new Set(rows.filter((r) => r.split === "INCOME" && partnerOf(r) >= 0).map((r) => household[partnerOf(r)].id))];
  const income = new Map(await Promise.all((byIncome.length ? [userId, ...byIncome] : []).map(async (id) => [id, await incomes(id, year)] as const)));

  const items = rows.map(({ userId: ownerId, sharedWithId, split, ownerPercent, ...item }, i) => {
    const at = partnerOf(rows[i]);
    if (at < 0 || !sharedWithId) return item;
    const mine = ownerId === userId;
    const partner = household[at];
    const part = ownerPart(item.amount, { split, ownerPercent }, income.get(ownerId)?.[item.month - 1] ?? 0, income.get(sharedWithId)?.[item.month - 1] ?? 0);
    const amount = mine ? part : item.amount - part;
    // Ränta och skuld hör till hela lånet, så de skulle avslöja summan.
    if (viewerId !== userId && viewerId !== partner.id) return { ...item, amount, interest: null, balance: null };
    return { ...item, amount, shared: { full: item.amount, mine, partnerId: partner.id, partner: short[at], split, ownerPercent } };
  });
  return summarizeYear(year, salaries, items);
});

/** Årets månader för den som visas, och för var och en när budgetarna är ihopslagna. */
export async function getViewYear(view: BudgetView, year: number) {
  const people = await Promise.all(view.people.map(async (p) => ({ id: p.id, who: p.short, months: await getYear(p.id, year, view.viewerId) })));
  return { months: people.length > 1 ? mergeYears(people) : people[0].months, people };
}

/** De jag kan dela utgifter med, och bådas inkomster den månaden. */
export async function getPartners(userId: string, { year, month }: Period) {
  const household = await getHousehold(userId);
  if (!household.length) return [];
  const short = shortNames(household);
  const mine = (await incomes(userId, year))[month - 1];
  return Promise.all(household.map(async (p, i) => ({ id: p.id, short: short[i], myIncome: mine, theirIncome: (await incomes(p.id, year))[month - 1] })));
}

/** Mina räkningar och inkomster som inte når fram till det givna året. Lån är redan utlagda till sista betalningen. */
export async function getRollable(userId: string, untilYear: number) {
  const last = await db.budgetItem.findMany({ where: { userId, loanId: null }, distinct: ["seriesId"], orderBy: [{ year: "desc" }, { month: "desc" }], select: { seriesId: true, year: true } });
  return last.filter((r) => r.year < untilYear).map((r) => r.seriesId);
}
