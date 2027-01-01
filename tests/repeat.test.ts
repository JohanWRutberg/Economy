import { describe, expect, it } from "vitest";
import { shift } from "@/lib/period";
import { guessRepeat, rollOut } from "@/lib/repeat";

const jan = { year: 2027, month: 1 };
const rows = (amounts: (number | null)[]) => amounts.flatMap((amount, i) => (amount === null ? [] : [{ ...shift(jan, i), amount }]));
const until = { year: 2036, month: 12 };
const months = (list: { year: number; month: number }[], year: number) => list.filter((r) => r.year === year).map((r) => r.month);

describe("rulla på räkningar", () => {
  it("hyran: varje månad med det senaste beloppet, ända till 2036", () => {
    const hyra = rows([8000, 8000, 8000, 8300, 8300, 8300, 8300, 8300, 8300, 8300, 8300, 8300]);
    expect(guessRepeat(hyra)).toBe("MONTH");
    const added = rollOut(hyra, "MONTH", until);
    expect(added).toHaveLength(108);
    expect(added.every((r) => r.amount === 8300)).toBe(true);
    expect(added.at(-1)).toMatchObject(until);
  });

  it("kvartalsräkning: samma månader varje år", () => {
    const kvartal = rows([null, null, 900, null, null, 900, null, null, 900, null, null, 900]);
    expect(guessRepeat(kvartal)).toBe("YEAR");
    const added = rollOut(kvartal, "YEAR", until);
    expect(months(added, 2028)).toEqual([3, 6, 9, 12]);
    expect(months(added, 2036)).toEqual([3, 6, 9, 12]);
  });

  it("elräkning som går upp och ner: årets belopp upprepas", () => {
    const el = rows([1200, 1100, 900, 600, 400, 300, 300, 350, 500, 700, 900, 1150]);
    expect(guessRepeat(el)).toBe("YEAR");
    expect(rollOut(el, "YEAR", until).filter((r) => r.year === 2033).map((r) => r.amount)).toEqual(el.map((r) => r.amount));
  });

  it("en enda rad går inte att gissa, men kan rullas på en gång om året", () => {
    const skatt = rows([null, null, null, null, 1800]);
    expect(guessRepeat(skatt)).toBeNull();
    const added = rollOut(skatt, "YEAR", until);
    expect(added).toHaveLength(9);
    expect(added.every((r) => r.month === 5)).toBe(true);
  });
});
