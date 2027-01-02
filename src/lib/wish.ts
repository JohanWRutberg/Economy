import { type Item, type MonthSummary, type SeriesRow, sortRows, toRows } from "./budget";
import { type LoanHistory, nextMonth, termsFor } from "./loan";
import { fromIndex, MAX_YEAR, type Period, toIndex } from "./period";
import type { Raise } from "./raise";
import { type Repeat, rollOut } from "./repeat";

type At = Period & { seriesId: string };
/**
 * Önskad budget är den verkliga plus en lista med ändringar, i den ordning de gjordes. Inget räknas ut i förväg,
 * så den verkliga budgeten lyser igenom överallt där inget är ändrat, och det går alltid att backa. Belopp i öre.
 */
export type WishChange =
  /** Nytt belopp en månad, eller från och med den. null = tom ruta. fillTo: lägg in varje månad till och med det året även där posten saknas. */
  | (At & { type: "set"; amount: number | null; forward: boolean; fillTo?: number })
  /** Posten försvinner från och med månaden. Ett senare slut ersätter ett tidigare. */
  | (At & { type: "end" })
  /** Ta bort slutet */
  | { type: "keep"; seriesId: string }
  /** En månad ska vara som i den verkliga budgeten igen */
  | (At & { type: "resetMonth" })
  /** En hel post, eller allt när seriesId är null */
  | { type: "reset"; seriesId: string | null }
  | (At & { type: "add"; kind: Item["kind"]; name: string; category: string; dueDay: number | null; amount: number; repeat: Repeat | "ONCE"; untilYear: number });

/** Ändringarna som fortfarande gäller, per post. Allt före en återställning är borta. */
export function activeChanges(changes: WishChange[]): Map<string, WishChange[]> {
  const active = new Map<string, WishChange[]>();
  for (const c of changes) {
    if (c.type !== "reset") active.set(c.seriesId, [...(active.get(c.seriesId) ?? []), c]);
    else if (c.seriesId === null) active.clear();
    else active.delete(c.seriesId);
  }
  return active;
}

/** Månaden då en post försvinner, om den gör det. */
export function endOf(list: WishChange[]): Period | null {
  const last = list.findLast((c) => c.type === "end" || c.type === "keep");
  return last?.type === "end" ? { year: last.year, month: last.month } : null;
}

/** Månaderna för en post som bara finns i den önskade budgeten. */
export function addedMonths(c: Extract<WishChange, { type: "add" }>) {
  const first = { year: c.year, month: c.month, amount: c.amount };
  return [first, ...(c.repeat === "ONCE" ? [] : rollOut([first], c.repeat, { year: c.untilYear, month: 12 }))];
}

/** Hur mycket ett belopp har vuxit mellan två månader, 1 = inte alls. Så följer årets löneökning med även när man önskar en annan lön. */
export type Grow = (from: number, to: number) => number;

/** Beloppet en månad efter alla ändringar. undefined = inget belopp. hidden = bortom slutet, men beloppet under finns kvar. set = månaden då ändringen som gäller gjordes. */
function look(list: WishChange[], i: number, real: number | undefined, { loan = false, grow }: { loan?: boolean; grow?: Grow } = {}) {
  let amount: number | null | undefined = real;
  let hidden = false;
  let set: number | undefined;
  for (const c of list) {
    if (c.type === "keep") hidden = false;
    if (c.type === "keep" || c.type === "add" || c.type === "reset") continue;
    const from = toIndex(c);
    if (c.type === "end") hidden = i >= from;
    else if (c.type === "resetMonth") { if (i === from) { amount = real; hidden = false; set = undefined; } }
    else if (c.forward ? i >= from : i === from) {
      hidden = false;
      // Framåt ändras bara månaderna där posten finns. En försäkring som betalas en gång om året ska inte bli månadsvis.
      if (!c.forward || loan || (amount !== null && amount !== undefined) || (c.fillTo && i <= toIndex({ year: c.fillTo, month: 12 }))) {
        const k = c.amount && grow ? grow(from, i) : 1;
        amount = k === 1 ? c.amount : Math.round((c.amount! * k) / 100) * 100;
        set = from;
      }
    }
  }
  return { amount, hidden, set };
}

export type WishRow = Period & { id: string; seriesId: string; amount: number; paid: boolean; loanId: string | null; interest: number | null; balance: number | null; extra: number; raise?: Raise | null; gross?: number | null };

/**
 * En posts alla månader med ändringarna inräknade. `rows` är de verkliga, i datumordning.
 * Ändras betalningen på ett lån räknas månaderna efter om, precis som i den verkliga budgeten.
 */
export function wishRows<T extends WishRow>(rows: T[], list: WishChange[], loan: LoanHistory | null = null, grow?: Grow): T[] {
  if (!rows.length) return [];
  const at = new Map(rows.map((r) => [toIndex(r), r]));
  const near = (i: number): T => at.get(i) ?? { ...(rows.findLast((r) => toIndex(r) < i) ?? rows[0]), ...fromIndex(i), id: `${rows[0].seriesId}:${i}`, paid: false, raise: null, gross: null };
  const loanRows = loan ? rows.filter((r) => r.loanId && r.loanId === rows.at(-1)!.loanId) : [];
  const loanStart = loanRows.length ? toIndex(loanRows[0]) : Infinity;

  const months = new Set(at.keys());
  for (const c of list) {
    if (c.type !== "set") continue;
    months.add(toIndex(c));
    if (c.fillTo) for (let i = toIndex(c); i <= toIndex({ year: c.fillTo, month: 12 }); i++) months.add(i);
  }
  const result: T[] = [];
  for (const i of [...months].filter((x) => x < loanStart).sort((a, b) => a - b)) {
    const { amount, hidden, set } = look(list, i, at.get(i)?.amount, { grow });
    if (hidden || amount === null || amount === undefined) continue;
    const row = near(i);
    // Det man själv har skrivit är ingen höjning, men den årliga höjningen fortsätter efteråt.
    result.push({ ...row, amount, ...(set !== undefined && { gross: null, raise: set < i && row.raise?.planned ? row.raise : null }) });
  }
  if (!loan || !loanRows.length) return result;

  const last = loanRows.at(-1)!;
  // Ett lån som tagits bort från en månad har skuld kvar i sista raden. Det ska inte fortsätta här.
  const end = last.balance === 0 ? toIndex({ year: MAX_YEAR, month: 12 }) : toIndex(last);
  let debt: number | null = null;
  for (let i = loanStart; i <= end && debt !== 0; i++) {
    const real = at.get(i);
    const { amount, hidden } = look(list, i, undefined, { loan: true });
    if (debt === null) {
      if (!real) break;
      if (amount === undefined) { if (!hidden) result.push(real); continue; }
      debt = (real.balance ?? 0) + real.amount - (real.interest ?? 0) - termsFor(loan, real).fee;
    }
    const terms = termsFor(loan, fromIndex(i));
    const m = nextMonth(debt, terms, amount === undefined ? real?.extra ?? 0 : (amount ?? 0) - nextMonth(debt, terms).amount);
    debt = m.balance;
    if (!hidden && amount !== null) result.push({ ...near(i), ...m });
  }
  return result;
}

const none: null[] = Array(12).fill(null);
/** Årets rader i den önskade budgeten med de verkliga cellerna bredvid. Det som tagits bort är kvar som tomma rader, så att det går att ta tillbaka. */
export function toWishRows(wish: MonthSummary[], real: MonthSummary[], kind: Item["kind"]): SeriesRow[] {
  const before = new Map(toRows(real, kind).map((r) => [r.seriesId, r]));
  const rows = toRows(wish, kind).map((r) => ({ ...r, real: before.get(r.seriesId)?.cells ?? none }));
  const here = new Set(rows.map((r) => r.seriesId));
  return sortRows([...rows, ...[...before.values()].filter((r) => !here.has(r.seriesId)).map((r) => ({ ...r, cells: none, total: 0, real: r.cells }))]);
}
