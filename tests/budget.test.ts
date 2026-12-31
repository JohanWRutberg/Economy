import { describe, expect, it } from "vitest";
import { type Item, type SalaryRow, salaryFor, summarize, summarizeYear, toRows } from "@/lib/budget";
import { formatKr, parseKr } from "@/lib/money";
import { daysIn, payDate, periodFrom, shift, today, weekNumber } from "@/lib/period";

const item = (o: Partial<Item>): Item => ({ id: "x", kind: "EXPENSE", seriesId: "s", year: 2027, month: 1, name: "Hyra", amount: 861_400, category: "boende", dueDay: null, paid: false, loanId: null, interest: null, balance: null, ...o });
const salary = (o: Partial<SalaryRow>): SalaryRow => ({ year: 2027, month: 1, gross: 40_000, municipalityCode: "0180", parish: null, churchMember: false, senior: false, ...o });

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

  it("samlar en serie på en rad i årsvyn", () => {
    const months = summarizeYear(2027, [], [item({}), item({ month: 2, amount: 857_800 })]);
    const [row] = toRows(months, "EXPENSE");
    expect(row.total).toBe(1_719_200);
    expect(row.cells.filter(Boolean)).toHaveLength(2);
  });
});

describe("belopp och datum", () => {
  it("tolkar svenska belopp", () => {
    expect(parseKr("1 235,50 kr")).toBe(123_550);
    expect(parseKr("8 614")).toBe(861_400);
    expect(parseKr("-5")).toBeNull();
    expect(parseKr("abc")).toBeNull();
    expect(formatKr(123_550).replace(/\s/g, " ")).toBe("1 235,50 kr");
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
