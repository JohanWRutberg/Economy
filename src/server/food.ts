import "server-only";
import { db } from "@/lib/db";
import { findFood, STORE_IDS, type StoreId } from "@/lib/food";
import { isoDate, type Period, shift, today } from "@/lib/period";
import { getYear } from "./budget";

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

/** Månadens matbudget och köpen som räknas av mot den. Är posten gemensam räknas hela summan och bådas köp. */
export async function getFoodMonth(userId: string, period: Period, settings: FoodSettings) {
  const expensesOf = async (id: string) => (await getYear(id, period.year, userId))[period.month - 1].expenses;
  const expenses = await expensesOf(userId);
  const item = findFood(expenses, settings.seriesId);
  const shared = item?.shared;
  // Partnerns köp hör bara hit om partnern har samma post som sin matbudget.
  const partner = shared && findFood(await expensesOf(shared.partnerId), (await getFoodSettings(shared.partnerId)).seriesId)?.seriesId === item.seriesId ? shared : null;
  const purchases = await db.purchase.findMany({
    where: { userId: { in: [userId, ...(partner ? [partner.partnerId] : [])] }, date: { gte: firstDay(period), lt: firstDay(shift(period, 1)) } },
    orderBy: [{ date: "desc" }, { id: "desc" }],
  });
  return {
    budget: item ? { seriesId: item.seriesId, name: item.name, amount: shared?.full ?? item.amount, partner: partner?.partner ?? null } : null,
    /** Poster som går att välja som matbudget */
    choices: expenses.filter((e) => !e.loanId).map((e) => ({ seriesId: e.seriesId, name: e.name })),
    purchases: purchases.map((p) => ({ id: p.id, store: p.store, amount: p.amount, note: p.note, day: p.date.getUTCDate(), who: p.userId === userId ? null : partner!.partner })),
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
