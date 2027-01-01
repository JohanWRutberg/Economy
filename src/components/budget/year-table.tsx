"use client";
import { ChevronsRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { MonthSummary, SeriesRow } from "@/lib/budget";
import { categoryColor } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { formatNumber, parseKr } from "@/lib/money";
import { MONTHS, MONTHS_SHORT, type Period, periodHref } from "@/lib/period";
import { copyDecember, setCell } from "@/server/budget-actions";
import { Button } from "../ui/button";
import { useAction } from "../use-action";
import { RollOne } from "./roll-forward";

type YearMonth = Pick<MonthSummary, "month" | "net" | "income" | "spent" | "left">;
type Props = { year: number; now: Period; months: YearMonth[]; incomes: SeriesRow[]; expenses: SeriesRow[]; readOnly: boolean; canCopy: boolean; /** Serierna som går att rulla vidare */ rollable: string[]; extra?: Record<string, string | undefined> };

const first = "sticky left-0 z-10 min-w-40 max-w-46 bg-surface pr-2 pl-4 text-left font-medium";
const cell = "num h-10 min-w-[4.6rem] px-2 text-right";

const move = (from: HTMLElement, row: number, col: number) => from.closest("table")?.querySelector<HTMLInputElement>(`[data-cell="${row}-${col}"]`)?.focus();

export function YearTable({ year, now, months, incomes, expenses, readOnly, canCopy, rollable, extra }: Props) {
  const [pending, run] = useAction();
  const [rolling, setRolling] = useState<SeriesRow | null>(null);
  const total = (k: keyof Omit<YearMonth, "month">) => months.reduce((n, m) => n + m[k], 0);
  const isNow = (m: number) => year === now.year && m === now.month;

  const totals = (label: string, k: keyof Omit<YearMonth, "month">, strong = false) => (
    <tr className={cn(strong ? "font-semibold" : "text-muted")}>
      <th scope="row" className={cn(first, strong && "font-semibold")}>{label}</th>
      {months.map((m) => <td key={m.month} className={cn(cell, isNow(m.month) && "bg-brand/8", k === "left" && (m.left < 0 ? "text-neg" : "text-pos"))}>{formatNumber(m[k])}</td>)}
      <td className={cn(cell, "pr-4 font-semibold text-ink", k === "left" && (total(k) < 0 ? "text-neg" : "text-pos"))}>{formatNumber(total(k))}</td>
    </tr>
  );
  const heading = (text: string) => <tr><th scope="colgroup" colSpan={14} className="h-12 px-4 pt-3 text-left font-display text-lg"><span className="sticky left-4">{text}</span></th></tr>;

  const rows = (list: SeriesRow[], offset: number) => list.map((r, ri) => (
    <tr key={r.seriesId} className="group hover:bg-sunken">
      <th scope="row" className={cn(first, "group-hover:bg-sunken")}>
        <span className="flex items-center gap-2">
          {r.kind === "EXPENSE" && <span className="size-2 shrink-0 rounded-full" style={{ background: categoryColor(r.category) }} />}
          <span className="min-w-0" title={r.who ? `${r.name}, ${r.who}` : r.name}><span className="block truncate">{r.name}</span>{r.who && <span className="block truncate text-xs text-muted">{r.who}</span>}</span>
          {!readOnly && !r.loan && !r.foreign && rollable.includes(r.seriesId) && <button type="button" onClick={() => setRolling(r)} aria-label={`Rulla på ${r.name}`} title="Rulla på i upp till tio år" className="ml-auto grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-line hover:text-ink"><ChevronsRight className="size-4" /></button>}
        </span>
      </th>
      {r.cells.map((c, i) => (
        <td key={i} className={cn("h-10 min-w-[4.6rem] p-0", isNow(i + 1) && "bg-brand/8")}>
          {readOnly || r.foreign || c?.shared || (r.loan && !c) ? <span className="num block px-2 text-right" title={c?.shared && `Din del av ${formatNumber(c.shared.full)}. Ändra i månadsvyn.`}>{c ? formatNumber(c.amount) : ""}</span> : (
            <input key={c?.amount ?? "tom"} defaultValue={c ? formatNumber(c.amount) : ""} data-cell={`${offset + ri}-${i}`} inputMode="decimal" autoComplete="off" aria-label={`${r.name}, ${MONTHS[i]}`}
              className={cn("num h-10 w-full rounded-md border-0 bg-transparent px-2 text-right hover:bg-line/60 focus:bg-surface focus:outline-2 focus:-outline-offset-2 focus:outline-brand", c?.paid && "text-muted")}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); e.currentTarget.blur(); move(e.currentTarget, offset + ri + 1, i); }
                if (e.key === "ArrowUp") { e.preventDefault(); e.currentTarget.blur(); move(e.currentTarget, offset + ri - 1, i); }
                if (e.key === "Escape") { e.currentTarget.value = c ? formatNumber(c.amount) : ""; e.currentTarget.blur(); }
              }}
              onBlur={(e) => {
                const input = e.currentTarget;
                const text = input.value.trim();
                if ((text === "" ? null : parseKr(text)) === (c?.amount ?? null) && (text === "" || parseKr(text) !== null)) return;
                const reset = () => { input.value = c ? formatNumber(c.amount) : ""; };
                run(() => setCell({ seriesId: r.seriesId, year, month: i + 1, amount: text }), { onError: reset });
              }} />
          )}
        </td>
      ))}
      <td className={cn(cell, "pr-4 font-semibold")}>{formatNumber(r.total)}</td>
    </tr>
  ));

  return (
    <div className="grid gap-4">
      {canCopy && !readOnly && !expenses.length && (
        <div className="card flex flex-wrap items-center justify-between gap-4">
          <p>{year} är tomt. Vill du börja med samma poster som i december {year - 1}?</p>
          <Button disabled={pending} onClick={() => run(() => copyDecember({ year }), { done: `${year} är ifyllt.` })}>Fyll året från december</Button>
        </div>
      )}
      <div role="region" aria-label={`Budget ${year}`} tabIndex={0} className="overflow-x-auto rounded-3xl bg-surface pb-3">
        <table className="w-full border-separate border-spacing-0 text-[0.925rem]">
          <thead>
            <tr>
              <th scope="col" className={cn(first, "h-14 text-muted")}>Kronor</th>
              {MONTHS_SHORT.map((m, i) => (
                <th key={m} scope="col" className={cn("px-1 text-right", isNow(i + 1) && "bg-brand/8")}>
                  <Link href={periodHref("/budget", { year, month: i + 1 }, extra)} aria-label={`Öppna ${MONTHS[i]} ${year}`} className="inline-flex min-h-10 items-center rounded-lg px-2 font-semibold underline-offset-4 hover:underline">{m}</Link>
                </th>
              ))}
              <th scope="col" className="pr-4 text-right font-semibold">Hela året</th>
            </tr>
          </thead>
          <tbody>
            {totals("Kvar att leva på", "left", true)}
            {heading("Inkomster")}
            {totals("Nettolön", "net")}
            {rows(incomes, 0)}
            {totals("Summa inkomster", "income", true)}
            {heading("Utgifter")}
            {expenses.length ? rows(expenses, incomes.length) : <tr><td colSpan={14} className="px-4 py-3 text-muted">Inga utgifter i år. Öppna en månad för att lägga till den första.</td></tr>}
            {totals("Summa utgifter", "spent", true)}
          </tbody>
        </table>
      </div>
      <RollOne row={rolling} onClose={() => setRolling(null)} />
      {!readOnly && <p className="text-sm text-muted">Pilarna bredvid namnet rullar räkningen vidare, i upp till tio år. Klicka på ett belopp för att ändra det. Töm rutan för att ta bort posten den månaden. Ändrar du ett lån räknas månaderna efter om. Delade utgifter visar din del och ändras i månadsvyn. Piltangenterna flyttar upp och ner.</p>}
    </div>
  );
}
