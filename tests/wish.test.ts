import { describe, expect, it } from "vitest";
import { type LoanHistory, schedule } from "@/lib/loan";
import { formatWhole } from "@/lib/money";
import { fromIndex, shift, stepYear, toIndex } from "@/lib/period";
import { activeChanges, addedMonths, endOf, type WishChange, type WishRow, wishRows } from "@/lib/wish";

const at = (month: number, year = 2027) => ({ seriesId: "s", year, month });
const row = (i: number, o: Partial<WishRow> = {}): WishRow => ({ ...fromIndex(i), id: String(i), seriesId: "s", amount: 1000, paid: false, loanId: null, interest: null, balance: null, extra: 0, ...o });
const jan = toIndex({ year: 2027, month: 1 });
const year = Array.from({ length: 12 }, (_, i) => row(jan + i));
const set = (month: number, amount: number | null, forward = false): WishChange => ({ ...at(month), type: "set", amount, forward });
const end = (month: number): WishChange => ({ ...at(month), type: "end" });
/** Årets belopp, "-" där posten saknas */
const amounts = (rows: WishRow[], y = 2027) => Array.from({ length: 12 }, (_, i) => rows.find((r) => r.year === y && r.month === i + 1)?.amount ?? "-").join(" ");

describe("önskad budget", () => {
  it("är den verkliga tills något ändras", () => {
    expect(wishRows(year, [])).toEqual(year);
  });

  it("minns alla celler när slutet flyttas fram och tillbaka", () => {
    const list = [set(8, 1500), end(7)];
    expect(amounts(wishRows(year, list))).toBe("1000 1000 1000 1000 1000 1000 - - - - - -");
    expect(amounts(wishRows(year, [...list, end(10)]))).toBe("1000 1000 1000 1000 1000 1000 1000 1500 1000 - - -");
    expect(amounts(wishRows(year, [...list, end(10), end(3)]))).toBe("1000 1000 - - - - - - - - - -");
    expect(amounts(wishRows(year, [...list, { type: "keep", seriesId: "s" }]))).toBe("1000 1000 1000 1000 1000 1000 1000 1500 1000 1000 1000 1000");
    expect(endOf([...list, end(10)])).toEqual({ year: 2027, month: 10 });
    expect(endOf([...list, { type: "keep", seriesId: "s" }])).toBeNull();
  });

  it("låter det senaste gälla, och en månad kan gå tillbaka till den verkliga", () => {
    const list = [set(5, null), set(3, 2000, true), end(9), set(11, 700)];
    expect(amounts(wishRows(year, list))).toBe("1000 1000 2000 2000 - 2000 2000 2000 - - 700 -");
    expect(amounts(wishRows(year, [...list, { ...at(4), type: "resetMonth" }, { ...at(5), type: "resetMonth" }]))).toBe("1000 1000 2000 1000 1000 2000 2000 2000 - - 700 -");
  });

  it("ändrar en årsräkning framåt utan att göra den månadsvis, men kan förlänga en som tagit slut", () => {
    const yearly = [row(jan + 2), row(jan + 14)];
    expect(wishRows(yearly, [set(1, 1200, true)]).map((r) => [toIndex(r) - jan, r.amount])).toEqual([[2, 1200], [14, 1200]]);
    const short = year.slice(0, 3);
    const longer = wishRows(short, [{ ...at(4), type: "set", amount: 900, forward: true, fillTo: 2028 }, { ...at(3, 2028), type: "end" }]);
    expect(amounts(longer)).toBe("1000 1000 1000 900 900 900 900 900 900 900 900 900");
    expect(amounts(longer, 2028)).toBe("900 900 - - - - - - - - - -");
  });

  it("glömmer allt före en återställning, men inte det som görs efter", () => {
    const reset: WishChange = { type: "reset", seriesId: "s" };
    expect(activeChanges([set(1, 5), reset]).size).toBe(0);
    expect(activeChanges([set(1, 5), reset, set(2, 6)]).get("s")).toEqual([set(2, 6)]);
    expect(activeChanges([set(1, 5), { ...end(1), seriesId: "b" }, reset]).has("b")).toBe(true);
    expect(activeChanges([set(1, 5), { type: "reset", seriesId: null }]).size).toBe(0);
  });

  it("lägger ut en post som bara finns här", () => {
    const add = { ...at(11), type: "add" as const, kind: "EXPENSE" as const, name: "Tesla", category: "transport", dueDay: null, amount: 5000, repeat: "MONTH" as const, untilYear: 2028 };
    expect(addedMonths(add)).toHaveLength(14);
    expect(addedMonths({ ...add, repeat: "ONCE" })).toHaveLength(1);
  });
});

describe("lön i önskad budget", () => {
  const raise = { rate: 200, from: 1, to: 2, planned: true };
  const jul = jan + 6;
  const pay = year.map((r) => ({ ...r, amount: toIndex(r) < jul ? 3_000_000 : 3_060_000, raise: toIndex(r) === jul ? raise : null }));
  const grow = (from: number, to: number) => (from < jul && to >= jul ? 1.02 : 1);
  const wish = (...list: WishChange[]) => wishRows(pay, list, null, grow);

  it("fortsätter höjas efter ett önskat belopp", () => {
    const rows = wish(set(3, 4_000_000, true));
    expect(rows.map((r) => r.amount / 100)).toEqual([30_000, 30_000, 40_000, 40_000, 40_000, 40_000, 40_800, 40_800, 40_800, 40_800, 40_800, 40_800]);
    expect(rows.filter((r) => r.raise).map((r) => r.month)).toEqual([7]);
  });

  it("höjer inte det man själv har skrivit i höjningsmånaden", () => {
    expect(wish(set(7, 4_000_000, true)).slice(5, 8).map((r) => [r.amount, Boolean(r.raise)])).toEqual([[3_000_000, false], [4_000_000, false], [4_000_000, false]]);
    expect(wish(set(8, 4_000_000)).filter((r) => r.raise).map((r) => r.month)).toEqual([7]);
    expect(wish(set(7, 4_000_000), { ...at(7), type: "resetMonth" })).toEqual(pay);
  });
});

describe("lån i önskad budget", () => {
  const terms = { plan: "ANNUITY" as const, rate: 600, fee: 0, monthly: 100_000 };
  const loan: LoanHistory = { ...terms, changes: [] };
  const plan = schedule(1_000_000, terms)!;
  const rows = plan.map((m, i) => row(jan + i, { ...m, loanId: "l" }));

  it("försvinner från en månad och kommer tillbaka exakt", () => {
    expect(wishRows(rows, [end(5)], loan)).toEqual(rows.slice(0, 4));
    expect(wishRows(rows, [end(5), { type: "keep", seriesId: "s" }], loan)).toEqual(rows);
  });

  it("räknas om precis som i den verkliga budgeten när man betalar mer", () => {
    const expected = schedule(1_000_000, terms, (i) => (i === 2 ? 300_000 : 0))!;
    const wish = wishRows(rows, [set(3, 400_000)], loan);
    expect(wish.map((r) => [r.amount, r.interest, r.balance])).toEqual(expected.map((m) => [m.amount, m.interest, m.balance]));
    expect(wish.length).toBeLessThan(rows.length);
    expect(wish.slice(0, 2)).toEqual(rows.slice(0, 2));
  });

  it("betalas klart tidigare med ett högre belopp framåt, och senare om en månad hoppas över", () => {
    const more = wishRows(rows, [set(2, 250_000, true)], loan);
    expect(more.at(-1)!.balance).toBe(0);
    expect(more.length).toBe(5);
    const skipped = wishRows(rows, [set(2, null)], loan);
    expect(skipped.some((r) => toIndex(r) === jan + 1)).toBe(false);
    expect(toIndex(skipped.at(-1)!)).toBeGreaterThan(toIndex(rows.at(-1)!));
  });

  it("fortsätter inte förbi månaden då det verkliga lånet togs bort, och tål belopp som aldrig räcker", () => {
    expect(wishRows(rows.slice(0, 4), [set(2, 50_000)], loan)).toHaveLength(4);
    expect(wishRows(rows, [set(2, 100, true)], loan).at(-1)).toMatchObject({ year: 2045, month: 12 });
  });

  it("låter månaderna innan utgiften blev ett lån vara vanliga", () => {
    const mixed = [row(jan - 2), row(jan - 1), ...rows];
    const wish = wishRows(mixed, [{ ...at(12, 2026), type: "set", amount: 5, forward: false }], loan);
    expect(wish[1].amount).toBe(5);
    expect(wish.slice(2)).toEqual(rows);
  });
});

it("visar hela kronor, avrundat åt närmaste håll", () => {
  expect([119_371, 119_450, -30, 0].map(formatWhole).map((t) => t.replace(/\s/g, " "))).toEqual(["1 194", "1 195", "0", "0"]);
});

it("pilarna går en månad över nyår och annars ett år", () => {
  const p = (y: number, month: number) => ({ year: y, month });
  expect(stepYear(p(2027, 1), -1)).toEqual(p(2026, 12));
  expect(stepYear(p(2027, 12), 1)).toEqual(p(2028, 1));
  expect(stepYear(p(2027, 1), 1)).toEqual(p(2028, 1));
  expect(stepYear(p(2027, 6), -1)).toEqual(shift(p(2027, 6), -12));
});
