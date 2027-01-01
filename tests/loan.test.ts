import { describe, expect, it } from "vitest";
import { combinePlans, debtNow, groupLoans, type LoanHistory, monthlyFor, nextMonth, payoff, planMonths, schedule, termsFor } from "@/lib/loan";
import { shift } from "@/lib/period";

const debt = 10_000_000; // 100 000 kr

describe("lån", () => {
  it("annuitet: 100 000 kr till 6 % på 60 månader är 1 933,29 kr i månaden", () => {
    const monthly = monthlyFor("ANNUITY", debt, 600, 60);
    expect(monthly).toBe(193_329);
    const s = schedule(debt, { plan: "ANNUITY", rate: 600, fee: 0, monthly })!;
    expect(s).toHaveLength(60);
    expect(s[0].interest).toBe(50_000);
    expect(s.at(-1)!.balance).toBe(0);
    expect(s.at(-1)!.amount).toBeLessThanOrEqual(monthly);
  });

  it("rak amortering: räntan och summan sjunker varje månad", () => {
    const monthly = monthlyFor("STRAIGHT", debt, 600, 50);
    const s = schedule(debt, { plan: "STRAIGHT", rate: 600, fee: 2_900, monthly })!;
    expect(s).toHaveLength(50);
    expect(s[0].amount).toBe(200_000 + 50_000 + 2_900);
    s.slice(1).forEach((m, i) => expect(m.amount).toBeLessThan(s[i].amount));
  });

  it("varje krona går ihop: amorteringarna blir exakt skulden", () => {
    const t = { plan: "ANNUITY" as const, rate: 1_295, fee: 4_500, monthly: 541_000 };
    const s = schedule(24_318_755, t)!;
    expect(s.reduce((n, m) => n + m.amount - m.interest - t.fee, 0)).toBe(24_318_755);
  });

  it("räntefritt lån och betalning som inte täcker räntan", () => {
    expect(schedule(100_000, { plan: "ANNUITY", rate: 0, fee: 0, monthly: 30_000 })!.map((m) => m.amount)).toEqual([30_000, 30_000, 30_000, 10_000]);
    expect(schedule(debt, { plan: "ANNUITY", rate: 600, fee: 0, monthly: 50_000 })).toBeNull();
  });
});

describe("ändringar på ett lån", () => {
  const jan = { year: 2027, month: 1 };
  // 120 000 kr, 1 000 kr i månaden. Räntan går från 6 till 12 procent i mars.
  const loan: LoanHistory = { plan: "STRAIGHT", rate: 600, fee: 0, monthly: 100_000, changes: [{ year: 2027, month: 3, plan: "STRAIGHT", rate: 1_200, fee: 0, monthly: 100_000 }] };
  const at = (i: number) => termsFor(loan, shift(jan, i));
  const stored = (s: NonNullable<ReturnType<typeof schedule>>, start = jan) => s.map((m, i) => ({ ...m, ...shift(start, i), id: String(i), paid: i === 0 }));

  it("den nya räntan gäller från sin månad, och bara framåt", () => {
    const s = schedule(12_000_000, at)!;
    expect(s.slice(0, 3).map((m) => m.interest)).toEqual([60_000, 59_500, 118_000]);
    expect(s).toHaveLength(120);
  });

  it("en extra betalning sänker skulden och kortar lånet, och går aldrig över det som är kvar", () => {
    const s = schedule(12_000_000, at, (i) => (i === 1 ? 2_000_000 : 0))!;
    expect(s[1].amount).toBe(2_000_000 + 100_000 + 59_500);
    expect(s).toHaveLength(100);
    const last = nextMonth(50_000, { plan: "STRAIGHT", rate: 0, fee: 0, monthly: 10_000 }, 900_000);
    expect(last).toEqual({ amount: 50_000, interest: 0, balance: 0, extra: 40_000 });
  });

  it("amorteringsfritt: bara ränta och inget slutdatum", () => {
    const s = schedule(12_000_000, { plan: "STRAIGHT", rate: 600, fee: 0, monthly: 0 })!;
    expect(s[0]).toEqual({ amount: 60_000, interest: 60_000, balance: 12_000_000, extra: 0 });
    expect(payoff(stored(s))).toBeNull();
  });

  it("ett bolån med en procents amortering räknas klart efter budgetens sista år", () => {
    const long = { plan: "STRAIGHT" as const, rate: 300, fee: 0, monthly: 166_700, changes: [] };
    const s = schedule(200_000_000, long)!;
    expect(s).toHaveLength(1_200);
    const plan = planMonths(stored(s).filter((m) => m.year <= 2045), long);
    expect(plan.map((m) => m.amount)).toEqual(s.map((m) => m.amount));
    expect(plan[227].itemId).toBe("227");
    expect(plan[228].itemId).toBeNull();
    expect(payoff(plan)).toEqual({ year: 2126, month: 12 });
  });

  it("skulden nu räknar av månaden först när den är betald", () => {
    const plan = planMonths(stored(schedule(12_000_000, at)!), loan);
    expect(debtNow(plan, jan)).toBe(11_900_000);
    expect(debtNow(plan, { year: 2027, month: 2 })).toBe(11_900_000);
    expect(debtNow(plan, { year: 2040, month: 1 })).toBe(0);
  });

  it("bolån visas för sig och övriga lån för sig, och en tom grupp är inte med", () => {
    const names = (kinds: Parameters<typeof groupLoans>[0]) => groupLoans(kinds).map((g) => [g.name, g.loans.map((l) => l.kind)]);
    expect(names([{ kind: "CAR" }, { kind: "MORTGAGE" }, { kind: "CREDIT_CARD" }])).toEqual([["Bolån", ["MORTGAGE"]], ["Övriga lån", ["CAR", "CREDIT_CARD"]]]);
    expect(names([{ kind: "OTHER" }])).toEqual([["Övriga lån", ["OTHER"]]]);
    expect(names([])).toEqual([]);
  });

  it("flera lån ihop: summor per månad, också när de är olika långa", () => {
    const terms = { plan: "STRAIGHT" as const, rate: 0, fee: 0, monthly: 100_000, changes: [] };
    const a = planMonths(stored(schedule(300_000, terms)!), terms);
    const b = planMonths(stored(schedule(200_000, terms)!, { year: 2027, month: 2 }), terms);
    expect(combinePlans([a, b]).map((m) => [m.month, m.amount, m.balance])).toEqual([[1, 100_000, 200_000], [2, 200_000, 200_000], [3, 200_000, 0]]);
  });
});
