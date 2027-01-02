import { describe, expect, it } from "vitest";
import { compare, findFood, foodStatus, formatSize, offerText, parseSize, type Price, sameBasket, totalFor } from "@/lib/food";

const price = (store: string, kr: number, size?: string, more: Partial<Price> = {}): Price => ({ store, price: kr * 100, label: null, size: null, unit: null, member: false, ...(size ? parseSize(size) : {}), ...more });

describe("matbudgeten", () => {
  const jan = { year: 2027, month: 1 };
  it("hittar posten på namnet, men den man har valt går först", () => {
    const items = [{ seriesId: "a", name: "Automat", loanId: null }, { seriesId: "b", name: "Mat och hushåll", loanId: null }, { seriesId: "c", name: "Nöje", loanId: null }];
    expect(findFood(items, null)?.seriesId).toBe("b");
    expect(findFood(items, "c")?.seriesId).toBe("c");
    expect(findFood(items, "borttagen")).toBeNull();
    const hit = (name: string) => findFood([{ seriesId: "x", name, loanId: null }], null) !== null;
    for (const name of ["Mat", "Mat/hushåll", "Handla mat", "Matkostnader", "Matkonto"]) expect(hit(name), name).toBe(true);
    for (const name of ["Mattor", "Automat", "Matematikbok", "Klimat"]) expect(hit(name), name).toBe(false);
  });
  it("delar det som är kvar på dagarna som är kvar, med i dag inräknad", () => {
    expect(foodStatus(620_00, 310_00, jan, { ...jan, day: 22 })).toEqual({ left: 310_00, daysLeft: 10, perDay: 31_00, used: 50, elapsed: 71 });
  });
  it("har ingen dagssumma när pengarna är slut eller månaden har gått", () => {
    expect(foodStatus(100_00, 150_00, jan, { ...jan, day: 2 })).toMatchObject({ left: -50_00, perDay: null, used: 150 });
    expect(foodStatus(100_00, 0, jan, { year: 2027, month: 2, day: 1 })).toMatchObject({ daysLeft: 0, perDay: null, elapsed: 100 });
    expect(foodStatus(0, 0, jan, { ...jan, day: 1 }).used).toBe(0);
  });
});

describe("storlekar", () => {
  it("läser vanliga sätt att skriva", () => {
    expect(parseSize("1,5 kg")).toEqual({ size: 1500, unit: "G" });
    expect(parseSize("33cl")).toEqual({ size: 330, unit: "ML" });
    expect(parseSize("6 ST")).toEqual({ size: 6, unit: "ST" });
    for (const bad of ["", "stor", "0 g", "5", "2 constructor"]) expect(parseSize(bad)).toBeNull();
  });
  it("skrivs ut så att den går att läsa in igen", () => {
    for (const text of ["1,5 kg", "500 g", "1 l", "330 ml", "6 st"]) expect(formatSize(parseSize(text)!)).toBe(text);
  });
});

describe("jämförelsen", () => {
  it("jämför lika stora förpackningar rakt av, billigast först", () => {
    const list = compare(price("ICA", 60, "500 g"), [price("COOP", 65, "500 g"), price("WILLYS", 50, "500 g")]);
    expect(list.map((o) => [o.store, offerText(o)?.replace(/\s/g, " ")])).toEqual([["WILLYS", "10 kr billigare"], ["COOP", "5 kr dyrare"]]);
  });
  it("jämför olika stora förpackningar per kilo", () => {
    // 45 kr för 300 g ser billigare ut men kostar 150 kr per kilo mot 120.
    const [o] = compare(price("ICA", 60, "500 g"), [price("WILLYS", 45, "300 g")]);
    expect(offerText(o)?.replace(/\s/g, " ")).toBe("30 kr dyrare per kg");
  });
  it("säger inget när det inte går att jämföra", () => {
    expect(offerText(compare(price("ICA", 60, "500 g"), [price("LIDL", 10)])[0])).toBeNull();
    expect(offerText(compare(price("ICA", 60, "500 g"), [price("LIDL", 10, "2 st")])[0])).toBeNull();
    expect(offerText(compare(undefined, [price("LIDL", 10)])[0])).toBeNull();
  });
  it("räknar listan med antal, och säger hur många som saknar pris", () => {
    const rows = [{ quantity: 2, store: "ICA", prices: [price("ICA", 10), price("LIDL", 8)] }, { quantity: 1, store: "LIDL", prices: [price("LIDL", 5)] }];
    expect(totalFor(rows)).toEqual({ total: 25_00, missing: 0 });
    expect(totalFor(rows, "ICA")).toEqual({ total: 20_00, missing: 1 });
  });
  it("jämför bara varor som har pris i alla butiker, så att en butik med få priser inte ser billigast ut", () => {
    const rows = [
      { quantity: 2, store: "ICA", prices: [price("ICA", 10), price("LIDL", 12)] },
      { quantity: 1, store: "ICA", prices: [price("ICA", 50)] },
    ];
    expect(sameBasket(rows, ["LIDL", "ICA", "COOP"])).toEqual({ count: 1, stores: [{ store: "ICA", total: 20_00 }, { store: "LIDL", total: 24_00 }] });
  });
});
