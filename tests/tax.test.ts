import { describe, expect, it } from "vitest";
import { TAX_YEARS } from "@/data/tax";
import { calculateNet, tableFor, taxFromTable, taxYearFor } from "@/lib/tax";

const input = { year: 2027, gross: 40_000, municipalityCode: "0180", parish: "Farsta församling", churchMember: false, senior: false };

describe("skattetabell", () => {
  it("avrundar till och med ,50 nedåt", () => {
    expect(tableFor(32.5)).toBe(32);
    expect(tableFor(32.51)).toBe(33);
    expect(tableFor(28.93)).toBe(29);
    expect(tableFor(45)).toBe(42);
  });

  it("ger samma avdrag som Skatteverkets tabell 33 för 2027", () => {
    const y = taxYearFor(2027);
    expect(taxFromTable(y, 33, 24_100, false)).toBe(4414);
    expect(taxFromTable(y, 33, 24_100, true)).toBe(1944);
    expect(taxFromTable(y, 33, 24_201, false)).toBe(4464);
    expect(taxFromTable(y, 33, 100_000, false)).toBe(37_000);
    expect(taxFromTable(y, 33, 0, false)).toBe(0);
  });

  it("täcker alla löner i alla tabeller utan luckor", () => {
    for (const y of TAX_YEARS)
      for (const [table, t] of Object.entries(y.tables)) {
        const rows = [...t.amounts, ...t.percents];
        expect(rows[0][0]).toBe(1);
        rows.slice(1).forEach((r, i) => expect(r[0], `${y.year} tabell ${table}`).toBe(rows[i][1] + 1));
        expect(rows.at(-1)![1]).toBe(0);
      }
  });
});

describe("nettolön", () => {
  it("räknar brutto minus skatt", () => {
    const r = calculateNet(input)!;
    expect(r.rate).toBeCloseTo(18.22 + 12.28 + 0.08);
    expect(r.table).toBe(31);
    expect(r.net).toBe(40_000 - r.tax);
  });

  it("byter tabell för medlem i Svenska kyrkan när summan passerar gränsen", () => {
    const outside = calculateNet({ ...input, municipalityCode: "0114", parish: "Eds församling" })!;
    const member = calculateNet({ ...input, municipalityCode: "0114", parish: "Eds församling", churchMember: true })!;
    expect(outside.table).toBe(32);
    expect(member.table).toBe(33);
    expect(member.net).toBeLessThan(outside.net);
    expect(outside.tableIfToggled).toBe(33);
  });

  it("använder närmaste publicerade år och säger det", () => {
    expect(calculateNet({ ...input, year: 2031 })!.taxYear).toBe(Math.max(...TAX_YEARS.map((y) => y.year)));
  });

  it("returnerar null för okänd kommun", () => {
    expect(calculateNet({ ...input, municipalityCode: "9999" })).toBeNull();
  });
});
