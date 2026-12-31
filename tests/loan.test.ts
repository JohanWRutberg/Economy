import { describe, expect, it } from "vitest";
import { monthlyFor, schedule } from "@/lib/loan";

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
