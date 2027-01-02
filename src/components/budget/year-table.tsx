"use client";
import { ChevronsRight, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { MonthSummary, SeriesRow } from "@/lib/budget";
import { categoryColor } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { formatWhole, parseKr, signedRate, signedWhole } from "@/lib/money";
import { MONTHS, MONTHS_SHORT, type Period, periodHref } from "@/lib/period";
import { isNet, raiseText } from "@/lib/raise";
import type { WishState } from "@/server/budget";
import { copyDecember, setCell } from "@/server/budget-actions";
import { changeWish } from "@/server/wish-actions";
import { Button } from "../ui/button";
import { useAction } from "../use-action";
import { DeleteRow } from "./delete-row";
import { EditRow, SalaryDialog, YearActions, type YearTools } from "./edit-row";
import { RollOne } from "./roll-forward";
import { WishDialog, type WishTarget } from "./wish";

type YearMonth = Pick<MonthSummary, "month" | "income" | "spent" | "left">;
type Props = { year: number; now: Period; months: YearMonth[]; incomes: SeriesRow[]; expenses: SeriesRow[]; readOnly: boolean; canCopy: boolean; /** Serierna som går att rulla vidare */ rollable: string[]; /** När det är den önskade budgeten som visas: dess ändringar, och de verkliga månaderna */ wish?: { state: WishState; real: YearMonth[] }; /** Bara i ens egen verkliga budget */ tools?: YearTools; extra?: Record<string, string | undefined> };

const first = "sticky left-0 z-10 min-w-40 max-w-46 bg-surface lg:max-w-56 lg:min-w-56 pr-2 pl-4 text-left font-medium";
const cell = "num h-10 min-w-[4.6rem] px-2 text-right";

const move = (from: HTMLElement, row: number, col: number) => from.closest("table")?.querySelector<HTMLInputElement>(`[data-cell="${row}-${col}"]`)?.focus();

export function YearTable({ year, now, months, incomes, expenses, readOnly, canCopy, rollable, wish, tools, extra }: Props) {
  const [pending, run] = useAction();
  const [rolling, setRolling] = useState<SeriesRow | null>(null);
  const [deleting, setDeleting] = useState<SeriesRow | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [salary, setSalary] = useState(false);
  const start = year === now.year ? now.month : 1;
  const [target, setTarget] = useState<WishTarget | null>(null);
  const total = (k: keyof Omit<YearMonth, "month">) => months.reduce((n, m) => n + m[k], 0);
  const isNow = (m: number) => year === now.year && m === now.month;

  const totals = (label: string, k: keyof Omit<YearMonth, "month">, strong = false) => (
    <tr className={cn(strong ? "font-semibold" : "text-muted")}>
      <th scope="row" className={cn(first, strong && "font-semibold")}>{label}</th>
      {months.map((m) => <td key={m.month} className={cn(cell, isNow(m.month) && "bg-brand/8", k === "left" && (m.left < 0 ? "text-neg" : "text-pos"))}>{formatWhole(m[k])}</td>)}
      <td className={cn(cell, "pr-4 font-semibold text-ink", k === "left" && (total(k) < 0 ? "text-neg" : "text-pos"))}>{formatWhole(total(k))}</td>
    </tr>
  );
  const compared = wish && months.map((m, i) => m.left - wish.real[i].left);
  const against = (label: string, values: number[], text: (ore: number) => string, color: (ore: number) => string) => {
    const all = values.reduce((n, v) => n + v, 0);
    return (
      <tr className="text-muted">
        <th scope="row" className={first}>{label}</th>
        {values.map((v, i) => <td key={i} className={cn(cell, isNow(i + 1) && "bg-brand/8", color(v))}>{text(v)}</td>)}
        <td className={cn(cell, "pr-4 font-semibold", color(all))}>{text(all)}</td>
      </tr>
    );
  };
  const heading = (text: string) => <tr><th scope="colgroup" colSpan={14} className="h-12 px-4 pt-3 text-left font-display text-lg"><span className="sticky left-4">{text}</span></th></tr>;

  const rows = (list: SeriesRow[], offset: number) => list.map((r, ri) => (
    <tr key={r.seriesId} className="group hover:bg-sunken">
      <th scope="row" className={cn(first, "group-hover:bg-sunken")}>
        <span className="flex items-center gap-2">
          {r.kind === "EXPENSE" && <span className="size-2 shrink-0 rounded-full" style={{ background: categoryColor(r.category) }} />}
          {/* På mobilen ligger knapparna under namnet, annars får det inte plats. */}
          <span className={cn("min-w-0 flex-1", wish ? "flex items-center gap-2" : "lg:flex lg:items-center lg:gap-2")}>
          <span className="block min-w-0 flex-1" title={r.who ? `${r.name}, ${r.who}` : r.name}>{tools ? <button type="button" title="Klicka för att ändra" onClick={() => (isNet(r) ? setSalary(true) : setEditing(r.seriesId))} className="line-clamp-2 min-h-8 text-left break-words underline decoration-muted/50 decoration-dotted underline-offset-4 hover:decoration-solid">{r.name}<span className="sr-only"> (ändra)</span></button> : <span className="line-clamp-2 break-words">{r.name}</span>}{r.who && <span className="block truncate text-xs text-muted">{r.who}</span>}{r.cells.flatMap((c, i) => (c?.raise ? [<span key={i} className="block text-xs font-normal text-muted">{raiseText(c.raise, `i ${MONTHS[i].toLowerCase()}`)}</span>] : []))}</span>
          <span className={cn("flex shrink-0", !wish && "-ml-2 lg:ml-0")}>
          {wish && !readOnly && !r.foreign && <button type="button" onClick={() => setTarget({ row: r, period: { year, month: isNow(now.month) ? now.month : 1 }, scope: "forward" })} aria-label={`Ändra ${r.name} framåt`} title="Ändra eller ta bort från en viss månad" className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-line hover:text-ink"><Pencil className="size-4" /></button>}
          {!wish && !readOnly && !r.loan && !r.foreign && rollable.includes(r.seriesId) && <button type="button" onClick={() => setRolling(r)} aria-label={`Rulla på ${r.name}`} title="Rulla på i upp till tio år" className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-line hover:text-ink"><ChevronsRight className="size-4" /></button>}
          {!wish && !readOnly && !r.foreign && <button type="button" onClick={() => setDeleting(r)} aria-label={`Ta bort ${r.name}`} title="Ta bort hela raden" className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-neg/10 hover:text-neg"><Trash2 className="size-4" /></button>}
          </span>
          </span>
        </span>
      </th>
      {r.cells.map((c, i) => {
        const was = r.real?.[i] ?? null;
        const changed = r.real !== undefined && (c?.amount ?? null) !== (was?.amount ?? null);
        const shown = c ? formatWhole(c.amount) : "";
        const hint = changed ? (was ? `Verklig budget: ${formatWhole(was.amount)}` : "Finns inte i den verkliga budgeten") : undefined;
        return (
        <td key={i} className={cn("relative h-10 min-w-[4.6rem] p-0", r.cells.some((x) => x?.raise) && "h-15", isNow(i + 1) && "bg-brand/8")}>
          {readOnly || r.foreign || c?.shared || was?.shared || (r.loan && !c && !was) ? <span className={cn("num block px-2 text-right", changed && "font-semibold text-accent")} title={hint ?? (c?.shared && `Din del av ${formatWhole(c.shared.full)}. ${wish ? "Ändra med pennan" : "Klicka på namnet för att ändra"}.`)}>{c ? shown : changed && was ? <s className="font-normal text-muted">{formatWhole(was.amount)}</s> : ""}</span> : (
            <input key={c?.amount ?? "tom"} defaultValue={shown} title={hint} placeholder={changed && was ? formatWhole(was.amount) : undefined} data-cell={`${offset + ri}-${i}`} inputMode="decimal" autoComplete="off" aria-label={`${r.name}, ${MONTHS[i]}`}
              className={cn("num h-10 w-full rounded-md border-0 bg-transparent px-2 text-right hover:bg-line/60 focus:bg-surface focus:outline-2 focus:-outline-offset-2 focus:outline-brand", !wish && c?.paid && "text-muted", changed && "font-semibold text-accent placeholder:font-normal placeholder:text-muted placeholder:line-through")}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); e.currentTarget.blur(); move(e.currentTarget, offset + ri + 1, i); }
                if (e.key === "ArrowUp") { e.preventDefault(); e.currentTarget.blur(); move(e.currentTarget, offset + ri - 1, i); }
                if (e.key === "Escape") { e.currentTarget.value = shown; e.currentTarget.blur(); }
              }}
              onBlur={(e) => {
                const input = e.currentTarget;
                const text = input.value.trim();
                const reset = () => { input.value = shown; };
                // Rutan visar hela kronor men beloppet kan ha ören, så en orörd ruta får aldrig sparas.
                if (text === shown || (text !== "" && parseKr(text) === c?.amount)) return reset();
                const at = { seriesId: r.seriesId, year, month: i + 1 };
                if (!wish) return run(() => setCell({ ...at, amount: text }), { onError: reset });
                // Skriver man tillbaka det verkliga beloppet följer rutan den verkliga budgeten igen, med ören och allt.
                const back = was && parseKr(text) !== null && formatWhole(parseKr(text)!) === formatWhole(was.amount);
                run(() => changeWish(back ? { ...at, type: "resetMonth" } : { ...at, type: "set", forward: false, amount: text }), { onError: reset });
              }} />
          )}
          {c?.raise && <span title={changed ? undefined : `Lönen före skatt: från ${formatWhole(c.raise.from * 100)} till ${formatWhole(c.raise.to * 100)} kr`} className={cn("num absolute right-2 bottom-1 text-[0.7rem] leading-none font-semibold", c.raise.rate < 0 ? "text-neg" : "text-pos")}>{signedRate(c.raise.rate)}</span>}
        </td>
        );
      })}
      <td className={cn(cell, "pr-4 font-semibold")}>{formatWhole(r.total)}</td>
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
              <th scope="col" className="pr-4 text-right font-semibold whitespace-nowrap">Hela året</th>
            </tr>
          </thead>
          <tbody>
            {heading("Inkomster")}
            {rows(incomes, 0)}
            {totals("Summa inkomster", "income", true)}
            {totals("Kvar att leva på", "left", true)}
            {wish && against("Verklig budget", wish.real.map((m) => m.left), formatWhole, () => "")}
            {compared && against("Skillnad", compared, signedWhole, (v) => (formatWhole(v) === "0" ? "" : v < 0 ? "text-neg" : "text-pos"))}
            {heading("Utgifter")}
            {expenses.length ? rows(expenses, incomes.length) : <tr><td colSpan={14} className="px-4 py-3 text-muted">Inga utgifter i år. Öppna en månad för att lägga till den första.</td></tr>}
            {totals("Summa utgifter", "spent", true)}
          </tbody>
        </table>
      </div>
      {!readOnly && <YearActions key={`${year}-${Boolean(tools)}`} year={year} start={start} tools={tools} onSalary={() => setSalary(true)} />}
      {tools && <SalaryDialog open={salary} onClose={() => setSalary(false)} year={year} start={start} tools={tools} />}
      {tools && <EditRow row={[...incomes, ...expenses].find((r) => r.seriesId === editing)} year={year} start={start} partners={tools.partners} onClose={() => setEditing(null)} />}
      <DeleteRow row={deleting} year={year} onClose={() => setDeleting(null)} />
      <RollOne row={rolling} onClose={() => setRolling(null)} />
      {wish && <WishDialog target={target} state={wish.state} onClose={() => setTarget(null)} />}
      {wish && !readOnly && <p className="text-sm text-muted">Klicka på ett belopp för att ändra det, eller töm rutan för att ta bort posten den månaden. Pennan bredvid namnet ändrar eller tar bort posten från en viss månad och framåt. Det du har ändrat är markerat, och håller du pekaren över ser du det verkliga beloppet. Skriv tillbaka det så följer rutan den verkliga budgeten igen.</p>}
      {!wish && !readOnly && <p className="text-sm text-muted">Klicka på ett namn för att ändra allt som går att ändra i månadsvyn, från den månad du väljer. Klicka på ett belopp för att ändra bara den månaden, eller töm rutan för att ta bort det. Pilarna rullar räkningen vidare i upp till tio år och papperskorgen tar bort hela raden. Ändrar du ett lån räknas månaderna efter om. Delade utgifter visar din del. Piltangenterna flyttar upp och ner.</p>}
    </div>
  );
}
