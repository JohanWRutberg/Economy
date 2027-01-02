"use client";
import { Redo2, RotateCcw, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import type { Item, SeriesRow } from "@/lib/budget";
import { categoryColor, categoryName } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { formatKr, formatNumber } from "@/lib/money";
import { clampDay, label, MONTHS, type Period } from "@/lib/period";
import { isNet, raiseText } from "@/lib/raise";
import { yearsAhead } from "@/lib/repeat";
import { type Sort, sortItems } from "@/lib/sort";
import type { WishState } from "@/server/budget";
import { changeWish, stepWish } from "@/server/wish-actions";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Segmented, SelectField, TextField } from "../ui/form";
import { useAction } from "../use-action";
import { SortSelect } from "./items";
import { useSort } from "./use-sort";

/** Förklarar sandlådan och låter en gå fram och tillbaka mellan ändringarna. */
export function WishBar({ state }: { state: WishState }) {
  const [pending, run] = useAction();
  const n = state.changed.length;
  return (
    <section aria-label="Önskad budget" className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl border border-accent/40 bg-surface px-4 py-3">
      <p className="max-w-prose flex-1 basis-72 text-sm"><strong>Testa fritt här.</strong> <span className="text-muted">Den verkliga budgeten ändras aldrig. Det du inte har ändrat följer med den. {n ? `${n} ${n === 1 ? "post är ändrad" : "poster är ändrade"}.` : "Inget är ändrat än."}</span></p>
      <div className="flex flex-wrap gap-2">
        <Button variant="soft" className="min-h-10 px-4" disabled={pending || !state.canUndo} onClick={() => run(() => stepWish({ redo: false }))}><Undo2 />Ångra</Button>
        <Button variant="soft" className="min-h-10 px-4" disabled={pending || !state.canRedo} onClick={() => run(() => stepWish({ redo: true }))}><Redo2 />Gör om</Button>
        <Button variant="soft" className="min-h-10 px-4" disabled={pending || !n} onClick={() => run(() => changeWish({ type: "reset", seriesId: null }), { done: "Allt är som i den verkliga budgeten. Tryck på Ångra om du vill ha tillbaka ändringarna." })}><RotateCcw />Återställ allt</Button>
      </div>
    </section>
  );
}

export type WishTarget = { row: SeriesRow; period: Period; scope: "one" | "forward" };
const full = (item: Item | null | undefined) => item && (item.shared?.full ?? item.amount);

export function WishDialog({ target, state, onClose }: { target: WishTarget | null; state: WishState; onClose: () => void }) {
  return <Dialog open={target !== null} onClose={onClose} title={`Ändra ${target?.row.name ?? ""}`}>{target && <WishForm {...target} state={state} onDone={onClose} />}</Dialog>;
}

function WishForm({ row, period, scope: initial, state, onDone }: WishTarget & { state: WishState; onDone: () => void }) {
  const { seriesId, name, loan } = row;
  const [pending, run] = useAction();
  const end = state.ends[seriesId] as Period | undefined;
  const now = full(row.cells[period.month - 1]) ?? full(row.real?.[period.month - 1]) ?? full(row.cells.find(Boolean)) ?? full(row.real?.find(Boolean));
  const [what, setWhat] = useState<"amount" | "gone">(end ? "gone" : "amount");
  const [scope, setScope] = useState(initial);
  const [at, setAt] = useState<Period>(end ?? { year: period.year, month: period.month });
  const [amount, setAmount] = useState(now ? formatNumber(now) : "");
  const [error, setError] = useState<string>();
  const when = label(at).toLowerCase();
  const added = state.added.includes(seriesId);
  const years = [...new Set([...yearsAhead(period.year), at.year, ...(end ? [end.year] : [])])].sort();
  return (
    <div className="grid gap-5">
      {end && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sunken p-4">
          <p>Försvinner från och med <strong>{label(end).toLowerCase()}</strong>.</p>
          <Button variant="soft" className="min-h-10 px-4" disabled={pending} onClick={() => run(() => changeWish({ type: "keep", seriesId }), { done: `${name} är kvar.`, onOk: onDone })}>Låt den vara kvar</Button>
        </div>
      )}
      <form noValidate className="grid gap-5" onSubmit={(e) => {
        e.preventDefault();
        if (what === "amount" && !amount.trim()) return setError("Skriv ett belopp, till exempel 1 235 eller 99,50.");
        const gone = scope === "one" ? `${name} är borttagen i ${when}.` : `${name} försvinner från och med ${when}.`;
        run(() => changeWish(what === "gone" && scope === "forward" ? { type: "end", seriesId, ...at } : { type: "set", seriesId, ...at, forward: scope === "forward", amount: what === "gone" ? "" : amount }),
          { done: what === "gone" ? gone : "Ändringen är sparad i din önskade budget.", onOk: onDone, onError: (r) => setError(r.fields?.amount ?? r.error) });
      }}>
        <Segmented legend="Vad ska hända?" value={what} onChange={setWhat} options={[{ value: "amount", label: "Nytt belopp" }, { value: "gone", label: "Försvinner" }]} />
        {what === "amount" && <TextField label="Belopp" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} error={error} hint={loan ? "Lånet räknas om efter det du betalar." : row.cells.some((c) => c?.shared) ? "Hela summan, innan ni delar den." : isNet(row) && scope === "forward" ? "Löneökningen varje år räknas på det här beloppet." : undefined} />}
        <Segmented legend="Gäller" value={scope} onChange={setScope} options={[{ value: "forward", label: "Från och med" }, { value: "one", label: "Bara i" }]} />
        <div className="grid grid-cols-2 gap-4">
          <SelectField label="Månad" value={at.month} onChange={(e) => setAt({ ...at, month: Number(e.target.value) })}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</SelectField>
          <SelectField label="År" value={at.year} onChange={(e) => setAt({ ...at, year: Number(e.target.value) })}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</SelectField>
        </div>
        {loan && what === "gone" && scope === "forward" && <p className="text-sm text-muted">Betalningarna försvinner från och med månaden. Det som kostar att lösa lånet räknas inte med.</p>}
        {loan && what === "gone" && scope === "one" && <p className="text-sm text-muted">Ingen betalning den månaden. Räntan läggs på skulden, så lånet blir klart senare.</p>}
        <Button type="submit" disabled={pending}>{pending ? "Sparar …" : "Spara i önskad budget"}</Button>
      </form>
      {state.changed.includes(seriesId) && (
        <div className="border-t pt-4">
          <Button variant={added ? "danger" : "soft"} disabled={pending} onClick={() => run(() => changeWish({ type: "reset", seriesId }), { done: added ? `${name} är borttagen.` : `${name} är som i den verkliga budgeten.`, onOk: onDone })}>{added ? <><Trash2 />Ta bort posten</> : <><RotateCcw />Återställ hela posten</>}</Button>
        </div>
      )}
    </div>
  );
}

/** Månadens poster i den önskade budgeten. Det som är borttaget visas överstruket, så att det går att ta tillbaka. */
export function WishList({ rows, period, state, readOnly }: { rows: SeriesRow[]; period: Period; state: WishState; readOnly: boolean }) {
  const [target, setTarget] = useState<WishTarget | null>(null);
  const [sort, setSort] = useSort();
  const items = rows.flatMap((row) => {
    const now = row.cells[period.month - 1], was = row.real?.[period.month - 1] ?? null, item = now ?? was;
    return item ? [{ ...item, row, now, was }] : [];
  });
  const sortable = items.length > 1 && items[0].kind === "EXPENSE";
  return (
    <>
      {sortable && <SortSelect value={sort} onChange={(v: Sort) => setSort(v)} />}
      <ul className="divide-y">
        {(sortable ? sortItems(items, sort) : items).map((x) => {
          const { row, now, was } = x;
          const changed = now?.amount !== was?.amount;
          const body = (
            <>
              <span className="min-w-0 flex-1 text-left">
                <span className={cn("block truncate font-medium", !now && "text-muted line-through")}>{x.name}</span>
                <span className="flex items-center gap-1.5 text-sm text-muted">
                  {x.kind === "EXPENSE" && <><span className="size-2 shrink-0 rounded-full" style={{ background: categoryColor(x.category) }} /><span className="truncate">{categoryName(x.category)}</span></>}
                  {x.dueDay && <span className="shrink-0">{x.kind === "EXPENSE" && "· "}{clampDay(x, x.dueDay)}/{x.month}</span>}
                </span>
                {now?.raise && <span className="block text-sm text-muted">{raiseText(now.raise)}</span>}
                {x.shared && <span className="block text-sm text-muted">{x.shared.mine ? `Delas med ${x.shared.partner}` : `Delas av ${x.shared.partner}, som är den som kan ändra`}</span>}
              </span>
              <span className="text-right">
                <span className={cn("num block font-semibold", changed && "text-accent")}>{now ? formatKr(now.amount) : "Borttagen"}</span>
                {changed && <span className="num block text-sm text-muted">{was ? `Verklig: ${formatKr(was.amount)}` : "Finns bara här"}</span>}
              </span>
            </>
          );
          return (
            <li key={row.seriesId}>
              {readOnly || row.foreign ? <div className="flex min-h-14 items-center gap-3 py-2">{body}</div> : (
                <button type="button" aria-label={`Ändra ${x.name}, ${now ? formatKr(now.amount) : "borttagen"}`} onClick={() => setTarget({ row, period, scope: "one" })} className="-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-2 hover:bg-sunken">{body}</button>
              )}
            </li>
          );
        })}
      </ul>
      <WishDialog target={target} state={state} onClose={() => setTarget(null)} />
    </>
  );
}
