export const SORTS = [
  { id: "day", label: "Datum" },
  { id: "name", label: "Namn, A–Ö" },
  { id: "amount", label: "Belopp, högst först" },
] as const;
export type Sort = (typeof SORTS)[number]["id"];
export const isSort = (v: unknown): v is Sort => SORTS.some((s) => s.id === v);

type Sortable = { name: string; amount: number; dueDay: number | null };
const byName = (a: Sortable, b: Sortable) => a.name.localeCompare(b.name, "sv", { numeric: true });
const byDay = (a: Sortable, b: Sortable) => (a.dueDay ?? 99) - (b.dueDay ?? 99);

/** Lika poster hamnar i bokstavsordning. Utan dag hamnar sist. */
export function sortItems<T extends Sortable>(items: T[], sort: Sort): T[] {
  const first = { day: byDay, name: byName, amount: (a: Sortable, b: Sortable) => b.amount - a.amount }[sort];
  return [...items].sort((a, b) => first(a, b) || byName(a, b) || byDay(a, b));
}
