import { describe, expect, it } from "vitest";
import { sortItems } from "../src/lib/sort";

const item = (name: string, amount: number, dueDay: number | null) => ({ name, amount, dueDay });
const items = [item("Öppen förskola", 100, null), item("el", 900, 28), item("Hyra", 8000, 28), item("Åkeri", 900, 1), item("Bil", 50, 12)];
const names = (sort: Parameters<typeof sortItems>[1]) => sortItems(items, sort).map((i) => i.name);

describe("sortItems", () => {
  it("följer svenska alfabetet och bryr sig inte om stor bokstav", () => expect(names("name")).toEqual(["Bil", "el", "Hyra", "Åkeri", "Öppen förskola"]));
  it("tar datum i ordning, med dem utan dag sist", () => expect(names("day")).toEqual(["Åkeri", "Bil", "el", "Hyra", "Öppen förskola"]));
  it("tar högst belopp först", () => expect(names("amount")).toEqual(["Hyra", "el", "Åkeri", "Öppen förskola", "Bil"]));
  it("ändrar inte listan den får", () => { sortItems(items, "name"); expect(items[0].name).toBe("Öppen förskola"); });
});
