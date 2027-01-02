"use client";
import { Plus } from "lucide-react";
import { useState } from "react";
import type { SeriesRow } from "@/lib/budget";
import { formatNumber } from "@/lib/money";
import { monthSpans, MONTHS, type Period } from "@/lib/period";
import { guessRepeat, yearsAhead } from "@/lib/repeat";
import { fillItem } from "@/server/budget-actions";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Segmented, SelectField, TextField } from "../ui/form";
import { useAction } from "../use-action";

const spans = (row: SeriesRow) => monthSpans(row.cells.flatMap((c) => c?.month ?? []));

/** Lägger in en rad en månad där den saknas. Månader som redan är ifyllda ändras inte. */
export function FillForm({ row, period, onDone }: { row: SeriesRow; period: Period; onDone: () => void }) {
  const filled = row.cells.filter((c) => c !== null);
  const near = filled.findLast((c) => c.month < period.month) ?? filled[0];
  const [pending, run] = useAction();
  const [amount, setAmount] = useState(near ? formatNumber(near.shared?.full ?? near.amount) : "");
  const [scope, setScope] = useState<"one" | "forward">(guessRepeat(filled) === "MONTH" ? "forward" : "one");
  const years = yearsAhead(period.year);
  const [until, setUntil] = useState(years.at(-1)!);
  const [error, setError] = useState<string>();
  const month = MONTHS[period.month - 1];
  return (
    <form noValidate className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      run(() => fillItem({ seriesId: row.seriesId, year: period.year, month: period.month, amount, untilYear: scope === "forward" ? until : null }), { done: `${row.name} är inlagd ${scope === "forward" ? "från" : "i"} ${month.toLowerCase()}.`, onOk: onDone, onError: (r) => setError(r.fields?.amount ?? r.error) });
    }}>
      <p className="text-muted">{row.name} finns inte i {month.toLowerCase()} {period.year}, bara i {spans(row)}.</p>
      <TextField label="Belopp" inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} error={error} hint={near?.shared ? "Hela summan, innan ni delar den." : undefined} />
      <Segmented legend="Lägg in" value={scope} onChange={setScope} options={[{ value: "one", label: `Bara ${month.toLowerCase()}` }, { value: "forward", label: `${month} och framåt` }]} />
      {scope === "forward" && <SelectField label="Till och med" value={until} onChange={(e) => setUntil(Number(e.target.value))} hint="Månader som redan har ett belopp ändras inte.">{years.map((y) => <option key={y} value={y}>December {y}</option>)}</SelectField>}
      <Button type="submit" disabled={pending}>{pending ? "Lägger in …" : "Lägg in"}</Button>
    </form>
  );
}

/** Rader som finns i årsvyn men saknar belopp den här månaden. Utan dem ser det ut som att de är borta. */
export function MissingItems({ rows, period }: { rows: SeriesRow[]; period: Period }) {
  const [target, setTarget] = useState<SeriesRow | null>(null);
  const missing = rows.filter((r) => !r.cells[period.month - 1] && !r.loan && !r.foreign);
  const title = `Inte i ${MONTHS[period.month - 1].toLowerCase()}`;
  return (
    <>
      {missing.length > 0 && (
        <details open={missing.length <= 3} className="mt-4 border-t pt-3">
          <summary className="min-h-8 font-semibold text-muted">{title} ({missing.length})</summary>
          <ul aria-label={title} className="divide-y">
            {missing.map((r) => (
              <li key={r.seriesId} className="flex min-h-14 items-center gap-3 py-2">
                <span className="min-w-0 flex-1"><span className="block truncate font-medium text-muted">{r.name}</span><span className="block text-sm text-muted">Ligger i {spans(r)}</span></span>
                <Button variant="soft" className="min-h-10 px-4" aria-label={`Lägg in ${r.name}`} onClick={() => setTarget(r)}><Plus />Lägg in</Button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <Dialog open={target !== null} onClose={() => setTarget(null)} title={`Lägg in ${target?.name ?? ""}`}>{target && <FillForm row={target} period={period} onDone={() => setTarget(null)} />}</Dialog>
    </>
  );
}
