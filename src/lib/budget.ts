import { EXPENSE_CATEGORIES, INCOME_CATEGORY } from "./categories";
import { type Period, shift, toIndex } from "./period";
import { isNet, netId, type Raise } from "./raise";
import type { Split } from "./split";
import { calculateNet, type NetSalary } from "./tax";

export type Item = {
  id: string;
  kind: "INCOME" | "EXPENSE";
  seriesId: string;
  year: number;
  month: number;
  name: string;
  amount: number;
  category: string;
  dueDay: number | null;
  paid: boolean;
  loanId: string | null;
  interest: number | null;
  balance: number | null;
  /** Bara för nettolönen, månaden då lönen ändras */
  raise?: Raise | null;
  /** Bara för nettolönen: lönen före skatt. Tom när man själv har önskat en nettolön. */
  gross?: number | null;
  /** Vems posten är, när flera budgetar visas ihop */
  who?: string;
  /** Gemensam utgift. Då är amount den egna delen och full hela summan. */
  shared?: { full: number; mine: boolean; partnerId: string; partner: string; split: Split; ownerPercent: number };
};
export type SalaryRow = Period & {
  gross: number;
  municipalityCode: string;
  parish: string | null;
  churchMember: boolean;
  senior: boolean;
  /** Höjning per år i hundradels procent, varje raiseMonth */
  raise: number;
  raiseMonth: number;
};
/** Alla belopp i öre, utom salary som är i hela kronor. */
export type MonthSummary = Period & {
  salary: NetSalary | null;
  salaryRow: SalaryRow | null;
  raise: Raise | null;
  incomes: Item[];
  expenses: Item[];
  /** Bruttolön och skatt */
  gross: number;
  tax: number;
  net: number;
  extra: number;
  income: number;
  spent: number;
  paid: number;
  left: number;
  byCategory: Record<string, number>;
};

const sum = (items: Item[]) => items.reduce((n, i) => n + i.amount, 0);

/** Hur många gånger lönen har höjts från att den började gälla till och med en månad. */
export const raisesUntil = (r: SalaryRow, p: Period) => Math.floor((toIndex(p) - r.raiseMonth + 1) / 12) - Math.floor((toIndex(r) - r.raiseMonth + 1) / 12);

/** Den lön som gäller en viss månad är den senaste som börjat gälla, med höjningarna sedan dess inräknade. */
export function salaryFor(rows: SalaryRow[], p: Period): SalaryRow | null {
  let current: SalaryRow | null = null;
  for (const r of rows) if (toIndex(r) <= toIndex(p) && (!current || toIndex(r) > toIndex(current))) current = r;
  return current && { ...current, gross: Math.round(current.gross * (1 + current.raise / 10_000) ** raisesUntil(current, p)) };
}

export function raiseAt(rows: SalaryRow[], p: Period): Raise | null {
  const now = salaryFor(rows, p), before = salaryFor(rows, shift(p, -1));
  if (!now?.gross || !before?.gross || now.gross === before.gross) return null;
  const planned = toIndex(now) === toIndex(before);
  return { from: before.gross, to: now.gross, planned, rate: planned ? now.raise : Math.round((now.gross / before.gross - 1) * 10_000) };
}

export function summarize(p: Period, salaries: SalaryRow[], items: Item[]): MonthSummary {
  const mine = items.filter((i) => i.year === p.year && i.month === p.month);
  const incomes = mine.filter((i) => i.kind === "INCOME");
  const expenses = mine.filter((i) => i.kind === "EXPENSE");
  const salaryRow = salaryFor(salaries, p);
  const salary = salaryRow && salaryRow.gross > 0 ? calculateNet({ ...salaryRow, year: p.year }) : null;
  const net = (salary?.net ?? 0) * 100;
  const extra = sum(incomes);
  const spent = sum(expenses);
  const byCategory = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.id, 0])) as Record<string, number>;
  for (const e of expenses) byCategory[e.category in byCategory ? e.category : "ovrigt"] += e.amount;
  return {
    ...p, salary, salaryRow, raise: raiseAt(salaries, p), incomes, expenses, gross: (salary?.gross ?? 0) * 100, tax: (salary?.tax ?? 0) * 100, net, extra, spent, byCategory,
    income: net + extra,
    paid: sum(expenses.filter((e) => e.paid)),
    left: net + extra - spent,
  };
}

export function summarizeYear(year: number, salaries: SalaryRow[], items: Item[]): MonthSummary[] {
  return Array.from({ length: 12 }, (_, i) => summarize({ year, month: i + 1 }, salaries, items));
}

const TOTALS = ["gross", "tax", "net", "extra", "income", "spent", "paid", "left"] as const;

/** Lägger ihop flera personers år till ett. Posterna behåller sin ägare i `who`. */
export function mergeYears(people: { who: string; months: MonthSummary[] }[]): MonthSummary[] {
  return people[0].months.map(({ year, month }, i) => {
    const parts = people.map((p) => p.months[i]);
    const owned = (kind: "incomes" | "expenses") => {
      const items = new Map<string, Item>();
      for (const p of people)
        for (const { shared, ...item } of p.months[i][kind]) {
          // En utgift som delas mellan dem finns hos båda, med varsin del. Här blir den en igen.
          const other = shared && items.get(item.id);
          items.set(item.id, other ? { ...other, amount: other.amount + item.amount, who: `${other.who} och ${p.who}` } : { ...item, who: p.who });
        }
      return [...items.values()];
    };
    const totals = Object.fromEntries(TOTALS.map((k) => [k, parts.reduce((n, m) => n + m[k], 0)])) as Record<(typeof TOTALS)[number], number>;
    const byCategory = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.id, parts.reduce((n, m) => n + m.byCategory[c.id], 0)]));
    return { year, month, salary: null, salaryRow: null, raise: null, incomes: owned("incomes"), expenses: owned("expenses"), ...totals, byCategory };
  });
}

export type SeriesRow = { who?: string; seriesId: string; kind: Item["kind"]; name: string; category: string; loan: boolean; /** Går inte att ändra i tabellen: inlagd av någon annan, eller lönen i den verkliga budgeten */ foreign: boolean; cells: (Item | null)[]; total: number; /** Bara i den önskade budgeten: cellerna i den verkliga */ real?: (Item | null)[] };

/** Nettolönen först, sedan efter kategori och namn. */
export function sortRows(rows: SeriesRow[]) {
  const order = (r: SeriesRow) => (isNet(r) ? -2 : EXPENSE_CATEGORIES.findIndex((c) => c.id === r.category));
  return rows.sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name, "sv"));
}

/** En rad per återkommande post, en cell per månad. Som i ett kalkylark. */
export function toRows(months: MonthSummary[], kind: Item["kind"]): SeriesRow[] {
  const rows = new Map<string, SeriesRow>();
  for (const m of months)
    for (const item of kind === "INCOME" ? m.incomes : m.expenses) {
      const row = rows.get(item.seriesId) ?? { who: item.who, seriesId: item.seriesId, kind, name: item.name, category: item.category, loan: Boolean(item.loanId), foreign: item.shared?.mine === false, cells: Array(12).fill(null), total: 0 };
      // Senaste månadens namn och kategori vinner.
      row.name = item.name;
      row.category = item.category;
      row.cells[m.month - 1] = item;
      row.total += item.amount;
      rows.set(item.seriesId, row);
    }
  return sortRows([...rows.values()]);
}

/** Nettolönen som en rad per person. I den önskade budgeten ligger den redan bland posterna. */
export function salaryRows(people: { id: string; who: string; months: MonthSummary[] }[]): SeriesRow[] {
  return people.flatMap(({ id, who, months }) => toRows(months.map((m) => ({
    ...m,
    incomes: m.net > 0 ? [{ id: `${netId(id)}:${toIndex(m)}`, seriesId: netId(id), year: m.year, month: m.month, amount: m.net, gross: m.gross, raise: m.raise, kind: "INCOME" as const, name: "Nettolön", category: INCOME_CATEGORY, dueDay: null, paid: false, loanId: null, interest: null, balance: null, who: people.length > 1 ? who : undefined }] : [],
  })), "INCOME").map((r) => ({ ...r, foreign: true })));
}

/** En persons lön ett år: månadslönen som den är i årets sista månad med lön, och vad hela året ger. Bruttot är null när det inte går att veta, som för en önskad nettolön. */
export function salaryOfYear(row: SeriesRow | undefined) {
  const paid = row?.cells.filter((c) => c !== null) ?? [];
  const last = paid.at(-1);
  if (!last) return null;
  return { net: last.amount, gross: last.gross ?? null, months: paid.length, yearNet: sum(paid), yearGross: paid.every((c) => c.gross) ? paid.reduce((n, c) => n + c.gross!, 0) : null };
}

/** Snittet per månad, räknat på de månader som är ifyllda. Ett halvfärdigt år går annars inte att jämföra med ett helt. */
export function monthlyAverage(months: MonthSummary[]) {
  const filled = months.filter((m) => m.income || m.spent).length;
  const mean = (f: (m: MonthSummary) => number) => (filled ? months.reduce((n, m) => n + f(m), 0) / filled : 0);
  return { filled, income: mean((m) => m.income), spent: mean((m) => m.spent), left: mean((m) => m.left), monthsIn: months.filter((m) => m.income).length, monthsOut: months.filter((m) => m.spent).length };
}
