import "server-only";
import { db } from "@/lib/db";
import { findFood, STORE_IDS, type StoreId } from "@/lib/food";
import { shortNames } from "@/lib/names";
import { isoDate, type Period, shift, today } from "@/lib/period";
import { getYear } from "./budget";
import { getHousehold } from "./friends";

/** Ett pris som inte har bekräftats på så här många dagar visas som gammalt. */
const STALE_DAYS = 30;

export async function getFoodSettings(userId: string) {
  const s = await db.foodSettings.findUnique({ where: { userId } });
  // En butik som har tagits bort ur appen ska inte ligga kvar i valen.
  const stores = STORE_IDS.filter((id) => !s || s.stores.includes(id));
  const favorite: StoreId = stores.find((id) => id === s?.favorite) ?? stores[0] ?? "ICA";
  return { seriesId: s?.seriesId ?? null, favorite, stores: stores.length ? stores : [favorite] };
}
export type FoodSettings = Awaited<ReturnType<typeof getFoodSettings>>;

const firstDay = (p: Period) => new Date(`${isoDate(p, 1)}T00:00:00Z`);

/**
 * Vilken utgift som är någons matbudget. Den kan ligga hos en själv eller hos någon man delar budget med åt båda hållen.
 * Den egna går först när inget är valt.
 */
async function findBudget(userId: string, period: Period, settings: FoodSettings) {
  const household = await getHousehold(userId);
  const names = shortNames(household);
  const expensesOf = async (id: string) => (await getYear(id, period.year, userId))[period.month - 1].expenses;
  const [mine, ...theirs] = await Promise.all([userId, ...household.map((p) => p.id)].map(expensesOf));
  const people = household.map((p, i) => ({ id: p.id, name: names[i], username: p.username }));
  // En utgift som delas med mig finns redan bland mina egna.
  const own = new Set(mine.map((e) => e.seriesId));
  const sources = [{ owner: null, expenses: mine }, ...people.map((owner, i) => ({ owner, expenses: theirs[i].filter((e) => !own.has(e.seriesId)) }))];
  const found = sources.map(({ owner, expenses }) => ({ owner, item: findFood(expenses, settings.seriesId) })).find((x) => x.item);
  return { people, sources, owner: found?.owner ?? null, item: found?.item ?? null };
}

/** Månadens matbudget och köpen som räknas av mot den, från alla i hushållet som använder samma matbudget. */
export async function getFoodMonth(userId: string, period: Period, settings: FoodSettings) {
  const { people, sources, owner, item } = await findBudget(userId, period, settings);
  const same = await Promise.all(people.map(async (p) => item !== null && (await findBudget(p.id, period, await getFoodSettings(p.id))).item?.seriesId === item.seriesId));
  const others = people.filter((_, i) => same[i]);
  const purchases = await db.purchase.findMany({
    where: { userId: { in: [userId, ...others.map((p) => p.id)] }, date: { gte: firstDay(period), lt: firstDay(shift(period, 1)) } },
    orderBy: [{ date: "desc" }, { id: "desc" }],
  });
  return {
    budget: item ? { seriesId: item.seriesId, name: item.name, amount: item.shared?.full ?? item.amount, owner: owner && { name: owner.name, username: owner.username }, others: others.map((p) => p.name) } : null,
    /** Poster som går att välja som matbudget */
    choices: sources.flatMap(({ owner, expenses }) => expenses.filter((e) => !e.loanId).map((e) => ({ seriesId: e.seriesId, name: owner ? `${e.name} (${owner.name})` : e.name }))),
    purchases: purchases.map((p) => ({ id: p.id, store: p.store, amount: p.amount, note: p.note, day: p.date.getUTCDate(), who: others.find((o) => o.id === p.userId)?.name ?? null })),
  };
}
export type FoodMonth = Awaited<ReturnType<typeof getFoodMonth>>;

export async function getShoppingList(userId: string) {
  const [rows, products] = await Promise.all([
    db.listItem.findMany({ where: { userId }, include: { product: { include: { prices: true } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
    db.product.findMany({ where: { userId }, select: { name: true }, orderBy: { name: "asc" } }),
  ]);
  const old = Date.now() - STALE_DAYS * 86_400_000;
  return {
    items: rows.map(({ id, quantity, store, checked, product }) => ({
      id, quantity, store, checked, name: product.name,
      prices: product.prices.map(({ store, price, label, size, unit, member, checkedAt }) => {
        const { day, month, year } = today(checkedAt);
        return { store, price, label, size, unit, member, date: `${day}/${month} ${year}`, stale: checkedAt.getTime() < old };
      }),
    })),
    /** Varor som redan har lagts in någon gång, som förslag */
    known: products.map((p) => p.name),
  };
}
export type ListRow = Awaited<ReturnType<typeof getShoppingList>>["items"][number];
