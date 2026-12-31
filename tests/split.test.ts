import { describe, expect, it } from "vitest";
import { type Item, mergeYears, summarizeYear, toRows } from "@/lib/budget";
import { ownerPart, owedTo, type Split } from "@/lib/split";

const terms = (split: Split, ownerPercent = 50) => ({ split, ownerPercent });

describe("gemensamma utgifter", () => {
  it("delar lika, efter inkomst och med egen andel", () => {
    expect(ownerPart(861_400, terms("EQUAL"), 1, 99)).toBe(430_700);
    expect(ownerPart(900_000, terms("INCOME"), 3_000_000, 1_500_000)).toBe(600_000);
    expect(ownerPart(900_000, terms("CUSTOM", 70), 0, 0)).toBe(630_000);
  });

  it("delar lika när ingen har inkomst, och lägger allt på den enda som har", () => {
    expect(ownerPart(1_000, terms("INCOME"), 0, 0)).toBe(500);
    expect(ownerPart(1_000, terms("INCOME"), 0, 5_000)).toBe(0);
  });

  it("tappar aldrig ett öre", () => {
    for (const amount of [1, 3, 99, 12_345, 1_000_000_000])
      for (const split of ["EQUAL", "INCOME", "CUSTOM"] as const) {
        const part = ownerPart(amount, terms(split, 33), 2_345_678, 1_234_567);
        expect(Number.isInteger(part)).toBe(true);
        expect(part).toBeGreaterThanOrEqual(0);
        expect(part).toBeLessThanOrEqual(amount);
      }
  });

  const item = (o: Partial<Item>): Item => ({ id: "hyra", kind: "EXPENSE", seriesId: "hyra", year: 2027, month: 1, name: "Hyra", amount: 0, category: "boende", dueDay: null, paid: false, loanId: null, interest: null, balance: null, ...o });
  const shared = (mine: boolean, partnerId: string) => ({ full: 1_001, mine, partnerId, partner: partnerId, split: "EQUAL" as const, ownerPercent: 50 });
  const anna = summarizeYear(2027, [], [item({ amount: 501, shared: shared(true, "bo") }), item({ id: "gym", seriesId: "gym", name: "Gym", amount: 300 })]);
  const bo = summarizeYear(2027, [], [item({ amount: 500, shared: shared(false, "anna") }), item({ id: "el", seriesId: "el", name: "El", amount: 200, shared: { ...shared(true, "cia"), full: 400 } })]);

  it("räknas en gång när budgetarna slås ihop", () => {
    const [jan] = mergeYears([{ who: "Anna", months: anna }, { who: "Bo", months: bo }]);
    expect(jan.expenses.map((e) => [e.name, e.amount, e.who])).toEqual([["Hyra", 1_001, "Anna och Bo"], ["Gym", 300, "Anna"], ["El", 200, "Bo"]]);
    expect(jan.expenses.reduce((n, e) => n + e.amount, 0)).toBe(jan.spent);
  });

  it("vet vem som är skyldig vem, och räknar inte in utgifter med andra", () => {
    expect(owedTo(bo[0].expenses, "anna")).toBe(500);
    expect(owedTo(anna[0].expenses, "bo")).toBe(0);
    expect(toRows(bo, "EXPENSE").map((r) => [r.name, r.foreign])).toEqual([["Hyra", true], ["El", false]].sort());
  });
});
