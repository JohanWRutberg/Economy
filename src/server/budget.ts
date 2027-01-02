import "server-only";
import { cache } from "react";
import type { BudgetItem } from "@/generated/prisma/client";
import { mergeYears, summarizeYear } from "@/lib/budget";
import { INCOME_CATEGORY } from "@/lib/categories";
import { db } from "@/lib/db";
import { shortNames } from "@/lib/names";
import { type Period, toIndex } from "@/lib/period";
import { netId, type Raise } from "@/lib/raise";
import { ownerPart } from "@/lib/split";
import { activeChanges, addedMonths, endOf, type Grow, type WishChange, wishRows } from "@/lib/wish";
import { type BudgetView, getHousehold } from "./friends";

const salariesUntil = (userId: string, year: number) => db.salary.findMany({ where: { userId, year: { lte: year } }, omit: { id: true, userId: true } });
const itemsWhere = { omit: { createdAt: true }, orderBy: { createdAt: "asc" } } as const;
type Row = Omit<BudgetItem, "createdAt"> & { raise?: Raise | null; gross?: number | null };

/** Ändringarna i någons önskade budget, per post. */
export const loadWish = async (userId: string) =>
  activeChanges((await db.wishChange.findMany({ where: { userId, undone: false }, orderBy: { id: "asc" } })).map((r) => r.change as WishChange));

const blank = (userId: string, seriesId: string) => ({ userId, seriesId, paid: false, loanId: null, interest: null, balance: null, extra: 0, sharedWithId: null, split: "EQUAL" as const, ownerPercent: 50 });

/** De verkliga raderna bakom poster i den önskade budgeten, alla år. En post som bara finns där får sina egna. */
export async function loadSeries(userId: string, wish: Map<string, WishChange[]>) {
  const rows: Row[] = await db.budgetItem.findMany({ where: { userId, seriesId: { in: [...wish.keys()] } }, omit: { createdAt: true }, orderBy: [{ year: "asc" }, { month: "asc" }] });
  const loans = await db.loan.findMany({ where: { id: { in: [...new Set(rows.flatMap((r) => r.loanId ?? []))] } }, include: { changes: true } });
  const real = Map.groupBy(rows, (r) => r.seriesId);
  return new Map([...wish].map(([seriesId, list]) => {
    const [added] = list;
    const own: Row[] = added?.type === "add"
      ? addedMonths(added).map((m) => ({ ...blank(userId, seriesId), ...m, id: `${seriesId}:${toIndex(m)}`, kind: added.kind, name: added.name, category: added.category, dueDay: added.dueDay }))
      : real.get(seriesId) ?? [];
    return [seriesId, { rows: own, loan: loans.find((l) => l.id === own.at(-1)?.loanId) ?? null, list }] as const;
  }));
}

/** Alla månader för de poster som är ändrade i någons önskade budget. */
const wished = cache(async (userId: string) => {
  const wish = await loadWish(userId);
  return { wish, rows: new Map([...await loadSeries(userId, wish)].map(([id, s]) => [id, wishRows(s.rows, s.list, s.loan)])) };
});

/**
 * Vilken budget som räknas. undefined = den verkliga. Annars id:n, med komma emellan, på dem vars önskade ändringar
 * räknas in. Tom text är den verkliga budgeten uppställd som den önskade, med nettolönen som en rad, så att de går att jämföra.
 */
type Wished = string | undefined;
const applies = (ids: Wished, userId: string) => Boolean(ids?.split(",").includes(userId));

/** Byter ut ändrade poster mot sina önskade månader. */
async function withWishes(rows: Row[], owners: string[], ids: Wished, keep: (r: Row) => boolean) {
  let result = rows;
  for (const owner of owners.filter((o) => applies(ids, o))) {
    const changed = (await wished(owner)).rows;
    result = [...result.filter((r) => r.userId !== owner || !changed.has(r.seriesId)), ...[...changed.values()].flat().filter(keep)];
  }
  return result;
}

/** Lön och egna poster ett år. I den önskade budgeten är nettolönen en av posterna. */
async function ownYear(userId: string, year: number, ids: Wished, kind?: "INCOME") {
  const [salaries, real] = await Promise.all([salariesUntil(userId, year), db.budgetItem.findMany({ where: { userId, year, kind }, ...itemsWhere })]);
  if (ids === undefined) return { salaries, rows: real as Row[] };
  const rows = await withWishes(real, [userId], ids, (r) => r.year === year && (!kind || r.kind === kind));
  const seriesId = netId(userId);
  const list = applies(ids, userId) ? (await wished(userId)).wish.get(seriesId) ?? [] : [];
  // En önskad lön höjs varje år precis som den verkliga, så höjningarna räknas från året då den börjar gälla.
  const first = Math.min(year, ...list.flatMap((c) => (c.type === "set" ? c.year : [])));
  const months = Array.from({ length: year - first + 1 }, (_, i) => summarizeYear(first + i, salaries, [])).flat();
  const grow: Grow = (from, to) => months.reduce((k, m, i) => (toIndex(m) > from && toIndex(m) <= to && m.raise?.planned && months[i - 1]?.net ? (k * m.net) / months[i - 1].net : k), 1);
  const net: Row[] = months.filter((m) => m.net > 0).map((m) => ({ ...blank(userId, seriesId), id: `${seriesId}:${toIndex(m)}`, raise: m.raise, gross: m.gross, year: m.year, month: m.month, amount: m.net, kind: "INCOME", name: "Nettolön", category: INCOME_CATEGORY, dueDay: null }));
  return { salaries: [], rows: [...wishRows(net, list, null, grow).filter((r) => r.year === year), ...rows] };
}

/** Inkomsterna månad för månad. Inkomster delas aldrig, så de går att räkna ut var för sig. */
const incomes = cache(async (userId: string, year: number, ids?: string) => {
  const { salaries, rows } = await ownYear(userId, year, ids, "INCOME");
  return summarizeYear(year, salaries, rows).map((m) => m.income);
});

/**
 * Ett år för en person, där gemensamma utgifter är uppdelade. De delas bara så länge båda delar budget med varandra.
 * Hela summan och vem den delas med visas bara för de två det gäller, aldrig för en tredje person.
 */
export const getYear = cache(async (userId: string, year: number, viewerId: string, ids?: string) => {
  const [{ salaries, rows: own }, received, household] = await Promise.all([
    ownYear(userId, year, ids),
    db.budgetItem.findMany({ where: { sharedWithId: userId, year }, ...itemsWhere })
      .then((rows) => withWishes(rows, (ids ?? "").split(",").filter((id) => id !== userId), ids, (r) => r.year === year && r.sharedWithId === userId)),
    getHousehold(userId),
  ]);
  const short = shortNames(household);
  const partnerOf = (r: Row) => household.findIndex((p) => p.id === (r.userId === userId ? r.sharedWithId : r.userId));
  const rows = [...own, ...received.filter((r) => partnerOf(r) >= 0)];
  const byIncome = [...new Set(rows.filter((r) => r.split === "INCOME" && partnerOf(r) >= 0).map((r) => household[partnerOf(r)].id))];
  const income = new Map(await Promise.all((byIncome.length ? [userId, ...byIncome] : []).map(async (id) => [id, await incomes(id, year, ids)] as const)));

  const items = rows.map(({ userId: ownerId, sharedWithId, split, ownerPercent, ...row }, i) => {
    // Extra betalningar hör till hela lånet och ska inte följa med ut, se nedan.
    const item = { ...row, extra: undefined };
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

/**
 * Årets månader för den som visas, och för var och en när budgetarna är ihopslagna.
 * plan: "wish" är den önskade budgeten och "mirror" den verkliga i samma uppställning.
 */
export async function getViewYear(view: BudgetView, year: number, plan: "real" | "mirror" | "wish" = "real") {
  const ids = plan === "real" ? undefined : plan === "mirror" ? "" : view.people.map((p) => p.id).join(",");
  const people = await Promise.all(view.people.map(async (p) => ({ id: p.id, who: p.short, months: await getYear(p.id, year, view.viewerId, ids) })));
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

/** Detsamma för årets alla månader. */
export const getYearPartners = (userId: string, year: number) => Promise.all(Array.from({ length: 12 }, (_, i) => getPartners(userId, { year, month: i + 1 })));

/** Mina räkningar och inkomster som inte når fram till det givna året. Lån är redan utlagda till sista betalningen. */
export async function getRollable(userId: string, untilYear: number) {
  const last = await db.budgetItem.findMany({ where: { userId, loanId: null }, distinct: ["seriesId"], orderBy: [{ year: "desc" }, { month: "desc" }], select: { seriesId: true, year: true } });
  return last.filter((r) => r.year < untilYear).map((r) => r.seriesId);
}

/** Det som styr knapparna i den önskade budgeten: vad som är ändrat, när poster försvinner och om det går att ångra. */
export async function getWishState(userId: string) {
  const [wish, redo, undo] = await Promise.all([loadWish(userId), db.wishChange.count({ where: { userId, undone: true } }), db.wishChange.count({ where: { userId, undone: false } })]);
  return {
    changed: [...wish.keys()],
    added: [...wish].filter(([, [first]]) => first.type === "add").map(([id]) => id),
    ends: Object.fromEntries([...wish].flatMap(([id, list]) => { const end = endOf(list); return end ? [[id, end]] : []; })) as Record<string, Period>,
    canUndo: undo > 0, canRedo: redo > 0,
  };
}
export type WishState = Awaited<ReturnType<typeof getWishState>>;
