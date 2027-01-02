import { daysIn, type Period, toIndex } from "./period";
import { formatKr } from "./money";

/** Butikerna som går att jämföra. En ny kedja behöver bara en rad här. */
export const STORES = [
  { id: "ICA", name: "ICA" },
  { id: "WILLYS", name: "Willys" },
  { id: "COOP", name: "Coop" },
  { id: "LIDL", name: "Lidl" },
] as const;
export type StoreId = (typeof STORES)[number]["id"];
export const STORE_IDS = STORES.map((s) => s.id) as [StoreId, ...StoreId[]];
/** För köp på andra ställen, till exempel torget eller en kiosk. */
export const OTHER_STORE = "ANNAN";
export const storeName = (id: string) => STORES.find((s) => s.id === id)?.name ?? "Annan butik";

const FOOD = /(^|[^\p{L}])(mat(konton?|budget|pengar|inköp|varor|kostnad(er)?|handling|kassa)?|livsmedel)($|[^\p{L}])/iu;
/** Budgetposten som är maten: den man har valt, annars den som heter något med mat. */
export function findFood<T extends { seriesId: string; name: string; loanId: string | null }>(expenses: T[], chosen: string | null | undefined): T | null {
  return expenses.find((e) => (chosen ? e.seriesId === chosen : !e.loanId && FOOD.test(e.name))) ?? null;
}

/** Hur matbudgeten ligger till. perDay är bara ifyllt när det finns både pengar och dagar kvar. */
export function foodStatus(budget: number, bought: number, period: Period, now: Period & { day: number }) {
  const ahead = toIndex(period) - toIndex(now);
  const days = daysIn(period);
  const daysLeft = ahead < 0 ? 0 : ahead > 0 ? days : days - now.day + 1;
  const left = budget - bought;
  return {
    left, daysLeft,
    perDay: left > 0 && daysLeft > 0 ? left / daysLeft : null,
    used: budget > 0 ? Math.round((bought / budget) * 100) : 0,
    elapsed: ahead < 0 ? 100 : ahead > 0 ? 0 : Math.round((now.day / days) * 100),
  };
}

export type Unit = "G" | "ML" | "ST";
export type Size = { size: number; unit: Unit };
const UNITS: Record<string, [Unit, number]> = { g: ["G", 1], hg: ["G", 100], kg: ["G", 1000], ml: ["ML", 1], cl: ["ML", 10], dl: ["ML", 100], l: ["ML", 1000], liter: ["ML", 1000], st: ["ST", 1] };
/** "1,5 kg" → 1500 gram. null om texten inte är en storlek. */
export function parseSize(text: string): Size | null {
  const m = text.trim().toLowerCase().match(/^(\d+(?:[.,]\d+)?)\s*([a-z]+)$/);
  const unit = m && Object.hasOwn(UNITS, m[2]) ? UNITS[m[2]] : null;
  if (!m || !unit) return null;
  const size = Math.round(Number(m[1].replace(",", ".")) * unit[1]);
  return size > 0 && size <= 100_000 ? { size, unit: unit[0] } : null;
}
const number = (n: number) => n.toLocaleString("sv-SE", { maximumFractionDigits: 3 });
export function formatSize({ size, unit }: Size) {
  if (unit === "ST") return `${number(size)} st`;
  const big = size >= 1000;
  return `${number(big ? size / 1000 : size)} ${unit === "G" ? (big ? "kg" : "g") : big ? "l" : "ml"}`;
}

export type Price = { store: string; price: number; label: string | null; size: number | null; unit: Unit | null; member: boolean };
const PER: Record<Unit, { name: string; amount: number }> = { G: { name: "kg", amount: 1000 }, ML: { name: "liter", amount: 1000 }, ST: { name: "st", amount: 1 } };
/** Jämförpriset i öre per kilo, liter eller styck. */
export const unitPrice = (p: Price) => (p.size && p.unit ? { value: Math.round((p.price / p.size) * PER[p.unit].amount), per: PER[p.unit].name } : null);

export type Offer = Price & { diff: number | null; per: string | null };
/**
 * Jämför priset i den valda butiken med de andra, billigast först.
 * Lika stora förpackningar jämförs rakt av, olika stora per kilo, liter eller styck. Går det inte att jämföra är diff null.
 */
export function compare(current: Price | undefined, others: Price[]): Offer[] {
  return others.map((o): Offer => {
    if (!current) return { ...o, diff: null, per: null };
    if (o.size === current.size && o.unit === current.unit) return { ...o, diff: o.price - current.price, per: null };
    const a = unitPrice(current), b = unitPrice(o);
    return a && b && a.per === b.per ? { ...o, diff: b.value - a.value, per: a.per } : { ...o, diff: null, per: null };
  }).sort((a, b) => (a.diff ?? Infinity) - (b.diff ?? Infinity) || a.price - b.price);
}
export function offerText({ diff, per }: Offer) {
  if (diff === null) return null;
  const unit = per ? ` per ${per}` : "";
  return diff === 0 ? `samma pris${unit}` : `${formatKr(Math.abs(diff))} ${diff < 0 ? "billigare" : "dyrare"}${unit}`;
}

type Row = { quantity: number; store: string; prices: Price[] };
/** Vad raderna kostar. Utan store räknas varje vara i sin egen butik. missing är antalet som saknar pris. */
export function totalFor(rows: Row[], store?: string) {
  let total = 0, missing = 0;
  for (const r of rows) {
    const price = r.prices.find((p) => p.store === (store ?? r.store));
    if (price) total += price.price * r.quantity; else missing++;
  }
  return { total, missing };
}
/** Samma varor i varje butik, så att summorna går att jämföra. Varor som saknar pris i någon av butikerna räknas inte. */
export function sameBasket(rows: Row[], stores: string[]) {
  const priced = (r: Row, store: string) => r.prices.some((p) => p.store === store);
  const used = stores.filter((s) => rows.some((r) => priced(r, s)));
  const common = rows.filter((r) => used.every((s) => priced(r, s)));
  return { count: common.length, stores: used.map((store) => ({ store, total: totalFor(common, store).total })).sort((a, b) => a.total - b.total) };
}
export const missingText = (n: number) => `${n} ${n === 1 ? "vara" : "varor"} saknar pris`;
