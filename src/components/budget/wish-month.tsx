import type { MonthSummary, SeriesRow } from "@/lib/budget";
import { formatKr, formatRounded, formatWhole } from "@/lib/money";
import type { WishState } from "@/server/budget";
import { AddItem } from "./items";
import { BudgetNote } from "./note";
import { WishList } from "./wish";

/** "+1 528 kr", "−300 kr" eller "ingen skillnad" */
export const difference = (ore: number) => (formatWhole(ore) === "0" ? "ingen skillnad" : `${ore > 0 ? "+" : ""}${formatRounded(ore)}`);

/** Månadens sedel med den verkliga budgeten bredvid. */
export function WishNote({ month, real }: { month: MonthSummary; real: MonthSummary }) {
  return <BudgetNote month={month}><p className="text-note-muted">Verklig budget: <span className="num font-semibold text-note-ink">{formatRounded(real.left)}</span>. Mot den: <span className="num font-semibold text-note-ink">{difference(month.left - real.left)}</span></p></BudgetNote>;
}

type Props = { month: MonthSummary; real: MonthSummary; incomes: SeriesRow[]; expenses: SeriesRow[]; state: WishState; readOnly: boolean };

export function WishMonth({ month: m, real, incomes, expenses, state, readOnly }: Props) {
  const period = { year: m.year, month: m.month };
  const part = (id: string, title: string, sum: number, was: number, rows: SeriesRow[], kind: "INCOME" | "EXPENSE", empty: string) => (
    <section aria-labelledby={id} className="card min-w-0">
      <div className="flex items-baseline justify-between gap-3"><h2 id={id} className="text-2xl">{title}</h2><p className="num text-lg font-semibold">{formatKr(sum)}</p></div>
      {sum !== was && <p className="mt-1 text-muted">Verklig budget: <span className="num font-semibold text-ink">{formatKr(was)}</span></p>}
      <div className="mt-4">{rows.some((r) => r.cells[m.month - 1] || r.real?.[m.month - 1]) ? <WishList rows={rows} period={period} state={state} readOnly={readOnly} /> : <p className="text-muted">{empty}</p>}</div>
      {!readOnly && <div className="mt-4"><AddItem kind={kind} period={period} wish /></div>}
    </section>
  );
  return (
    <>
      <WishNote month={m} real={real} />
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[5fr_7fr]">
        {part("in", "Inkomster", m.income, real.income, incomes, "INCOME", "Inga inkomster den här månaden.")}
        {part("ut", "Utgifter", m.spent, real.spent, expenses, "EXPENSE", "Inga utgifter den här månaden.")}
      </div>
    </>
  );
}
