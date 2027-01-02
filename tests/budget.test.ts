import { describe, expect, it } from "vitest";
import { type Item, mergeYears, monthlyAverage, raiseAt, salaryOfYear, salaryRows, type SalaryRow, salaryFor, summarize, summarizeYear, toRows } from "@/lib/budget";
import { formatKr, parseKr, percentChange, signedWhole } from "@/lib/money";
import { shortNames } from "@/lib/names";
import { raiseText } from "@/lib/raise";
import { daysIn, monthSpans, payDate, periodFrom, shift, today, weekNumber } from "@/lib/period";

const item = (o: Partial<Item>): Item => ({ id: "x", kind: "EXPENSE", seriesId: "s", year: 2027, month: 1, name: "Hyra", amount: 861_400, category: "boende", dueDay: null, paid: false, loanId: null, interest: null, balance: null, ...o });
const salary = (o: Partial<SalaryRow>): SalaryRow => ({ year: 2027, month: 1, gross: 40_000, municipalityCode: "0180", parish: null, churchMember: false, senior: false, raise: 0, raiseMonth: 1, ...o });

describe("månad", () => {
  it("räknar ut vad som är kvar", () => {
    const m = summarize({ year: 2027, month: 1 }, [], [item({ kind: "INCOME", seriesId: "a", amount: 4_150_000, category: "inkomst" }), item({ amount: 3_423_200, paid: true }), item({ month: 2 })]);
    expect(m.left).toBe(726_800);
    expect(m.paid).toBe(3_423_200);
    expect(m.byCategory.boende).toBe(3_423_200);
  });

  it("låter lönen gälla tills en ny tar över", () => {
    const rows = [salary({}), salary({ month: 4, gross: 42_000 })];
    expect(salaryFor(rows, { year: 2026, month: 12 })).toBeNull();
    expect(salaryFor(rows, { year: 2027, month: 3 })!.gross).toBe(40_000);
    expect(salaryFor(rows, { year: 2028, month: 1 })!.gross).toBe(42_000);
  });

  it("höjer lönen varje år, räknat från att den började gälla", () => {
    const at = (rows: SalaryRow[], year: number, month: number) => salaryFor(rows, { year, month })!.gross;
    const rows = [salary({ raise: 200 })];
    expect([at(rows, 2027, 1), at(rows, 2027, 12), at(rows, 2028, 1), at(rows, 2036, 12)]).toEqual([40_000, 40_000, 40_800, Math.round(40_000 * 1.02 ** 9)]);
    // Aprilhöjning: samma år om lönen började gälla före april, annars nästa.
    expect([at([salary({ raise: 250, raiseMonth: 4 })], 2027, 3), at([salary({ raise: 250, raiseMonth: 4 })], 2027, 4)]).toEqual([40_000, 41_000]);
    expect([at([salary({ month: 4, raise: 250, raiseMonth: 4 })], 2027, 4), at([salary({ month: 4, raise: 250, raiseMonth: 4 })], 2028, 4)]).toEqual([40_000, 41_000]);
    // En ny lön tar över, och höjningen räknas från den.
    const changed = [...rows, salary({ year: 2029, month: 6, gross: 50_000, raise: 100 })];
    expect([at(changed, 2029, 5), at(changed, 2029, 6), at(changed, 2030, 1)]).toEqual([41_616, 50_000, 50_500]);
  });

  it("säger till den månad lönen ändras, med skillnad på årlig höjning och ny lön", () => {
    const rows = [salary({ raise: 200, raiseMonth: 7 }), salary({ year: 2028, month: 3, gross: 42_840, raise: 200, raiseMonth: 7 })];
    const at = (year: number, month: number) => raiseAt(rows, { year, month });
    expect(at(2027, 7)).toEqual({ rate: 200, from: 40_000, to: 40_800, planned: true });
    expect(at(2028, 3)).toEqual({ rate: 500, from: 40_800, to: 42_840, planned: false });
    expect(at(2028, 7)).toMatchObject({ from: 42_840, planned: true });
    // Den första lönen är ingen höjning, och inte månaderna emellan.
    expect([at(2027, 1), at(2027, 6), at(2027, 8), at(2028, 1)]).toEqual([null, null, null, null]);
    expect([raiseText(at(2027, 7)!, "i juli"), raiseText(at(2028, 3)!, "i mars")].map((t) => t.replace(/\s/g, " "))).toEqual(["Höjs med 2 % i juli", "Ändrad lön i mars, +5 %"]);
  });

  it("visar lönen per person, med var sin höjningsmånad", () => {
    const people = [{ id: "a", who: "Anna", months: summarizeYear(2027, [salary({ raise: 200, raiseMonth: 7 })], []) }, { id: "b", who: "Bo", months: summarizeYear(2027, [salary({ raise: 300, raiseMonth: 4 })], []) }];
    const rows = salaryRows(people);
    expect(rows.map((r) => [r.who, r.cells.findIndex((c) => c?.raise) + 1])).toEqual([["Anna", 7], ["Bo", 4]]);
    expect(rows[0].total + rows[1].total).toBe(mergeYears(people).reduce((n, m) => n + m.net, 0));
    expect(salaryRows(people.slice(0, 1))[0].who).toBeUndefined();
    expect(salaryRows([{ ...people[0], months: summarizeYear(2026, [salary({})], []) }])).toEqual([]);
  });

  it("jämför månadslön med månadslön, även när året innan bara har en månad", () => {
    const salaries = [salary({ year: 2026, month: 12 }), salary({ raise: 200, raiseMonth: 7 })];
    const row = (year: number) => salaryRows([{ id: "a", who: "A", months: summarizeYear(year, salaries, []) }])[0];
    const was = salaryOfYear(row(2026))!, now = salaryOfYear(row(2027))!;
    expect(was).toMatchObject({ gross: 4_000_000, months: 1, yearGross: 4_000_000 });
    expect(now).toMatchObject({ gross: 4_080_000, months: 12, yearGross: 6 * 4_000_000 + 6 * 4_080_000 });
    expect(now.net / was.net).toBeCloseTo(1.02, 1);
    expect(now.yearNet).toBe(row(2027).total);
    expect(salaryOfYear(undefined)).toBeNull();
    // En önskad nettolön har inget känt brutto.
    expect(salaryOfYear({ ...row(2027), cells: row(2027).cells.map((c) => c && { ...c, gross: null }) })).toMatchObject({ gross: null, yearGross: null });
  });

  it("räknar snittet på de månader som är ifyllda", () => {
    const one = monthlyAverage(summarizeYear(2027, [], [item({}), item({ kind: "INCOME", seriesId: "b", category: "inkomst", amount: 1_000_000 })]));
    expect(one).toEqual({ filled: 1, income: 1_000_000, spent: 861_400, left: 138_600, monthsIn: 1, monthsOut: 1 });
    expect(monthlyAverage(summarizeYear(2027, [], [item({}), item({ month: 2, amount: 138_600 })])).spent).toBe(500_000);
    expect(monthlyAverage(summarizeYear(2027, [], []))).toMatchObject({ filled: 0, spent: 0 });
  });

  it("samlar en serie på en rad i årsvyn", () => {
    const months = summarizeYear(2027, [], [item({}), item({ month: 2, amount: 857_800 })]);
    const [row] = toRows(months, "EXPENSE");
    expect(row.total).toBe(1_719_200);
    expect(row.cells.filter(Boolean)).toHaveLength(2);
  });
});

describe("två budgetar ihop", () => {
  const anna = summarizeYear(2027, [salary({})], [item({ id: "a1", seriesId: "a", amount: 800_000, paid: true })]);
  const bo = summarizeYear(2027, [salary({ gross: 30_000 })], [item({ id: "b1", seriesId: "b", amount: 200_000 }), item({ id: "c2", seriesId: "c", month: 2, category: "lan", amount: 50_000 })]);
  const both = mergeYears([{ who: "Anna", months: anna }, { who: "Bo", months: bo }]);

  it("summerar varje månad och kategori", () => {
    expect(both).toHaveLength(12);
    both.forEach((m, i) => {
      expect(m.left).toBe(anna[i].left + bo[i].left);
      expect(m.income - m.spent).toBe(m.left);
      expect(Object.values(m.byCategory).reduce((a, b) => a + b)).toBe(m.spent);
      expect(m.gross - m.tax).toBe(m.net);
    });
    expect(both[0].spent).toBe(1_000_000);
    expect(both[0].paid).toBe(800_000);
    expect(both[1].byCategory.lan).toBe(50_000);
  });

  it("håller isär vems posten är, även med samma namn", () => {
    expect(toRows(both, "EXPENSE").filter((r) => r.name === "Hyra").map((r) => r.who).sort()).toEqual(["Anna", "Bo", "Bo"]);
    expect(anna[0].expenses[0].who).toBeUndefined();
  });

  it("använder användarnamn när förnamnen är lika", () => {
    expect(shortNames([{ name: "Anna Ek", username: "anna" }, { name: "Bo Ek", username: "bo" }])).toEqual(["Anna", "Bo"]);
    expect(shortNames([{ name: "Anna Ek", username: "anna" }, { name: "anna Alm", username: "aalm" }])).toEqual(["@anna", "@aalm"]);
  });
});

describe("belopp och datum", () => {
  it("skriver ändringar med tecken", () => {
    const clean = (t: string) => t.replace(/\s/g, " ");
    expect([signedWhole(120_000), signedWhole(-120_000), signedWhole(30), signedWhole(-30)].map(clean)).toEqual(["+1 200", "−1 200", "0", "0"]);
    expect([percentChange(1020, 1000), percentChange(900, 1000), percentChange(1000, 1000), percentChange(5, 0)].map(clean)).toEqual(["+2 %", "−10 %", "0 %", ""]);
  });

  it("tolkar svenska belopp", () => {
    expect(parseKr("1 235,50 kr")).toBe(123_550);
    expect(parseKr("8 614")).toBe(861_400);
    expect(parseKr("-5")).toBeNull();
    expect(parseKr("abc")).toBeNull();
    expect(formatKr(123_550).replace(/\s/g, " ")).toBe("1 235,50 kr");
  });

  it("skriver ut vilka månader en rad ligger i", () => {
    expect([[1, 2, 3], [4], [1, 2, 6, 11, 12], []].map(monthSpans)).toEqual(["januari–mars", "april", "januari–februari, juni och november–december", ""]);
  });

  it("hanterar årsskiften, skottår och helger", () => {
    expect(shift({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
    expect(daysIn({ year: 2028, month: 2 })).toBe(29);
    expect(payDate({ year: 2027, month: 4 }, 25)).toBe(23); // söndag → fredag
    expect(weekNumber({ year: 2027, month: 1 }, 1)).toBe(53);
    expect(today(new Date("2026-12-31T23:30:00Z"))).toEqual({ year: 2027, month: 1, day: 1 });
  });

  it("faller tillbaka på aktuell månad vid ogiltig adress", () => {
    const now = { year: 2027, month: 3 };
    expect(periodFrom({ ar: "abc", manad: "13" }, now)).toEqual(now);
    expect(periodFrom({ ar: "2026", manad: "12" }, now)).toEqual({ year: 2026, month: 12 });
  });
});
