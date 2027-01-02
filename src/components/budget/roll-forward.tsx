"use client";
import { ChevronsRight } from "lucide-react";
import { useEffect, useState } from "react";
import { formatRounded } from "@/lib/money";
import { label, today } from "@/lib/period";
import { type Repeat, yearsAhead } from "@/lib/repeat";
import { getRepeatable, rollForward } from "@/server/budget-actions";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { SelectField } from "../ui/form";
import { useAction } from "../use-action";

type Series = Extract<Awaited<ReturnType<typeof getRepeatable>>, { ok: true }>["data"];

/** Rullar på flera räkningar och inkomster på en gång. */
export function RollAll() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="soft" onClick={() => setOpen(true)}><ChevronsRight />Rulla på flera räkningar</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Rulla på räkningar"><RollForm seriesId={null} onDone={() => setOpen(false)} /></Dialog>
    </>
  );
}

/** Rutan bakom pilen på en rad i årsvyn. */
export function RollOne({ row, onClose }: { row: { seriesId: string; name: string } | null; onClose: () => void }) {
  return <Dialog open={row !== null} onClose={onClose} title={`Rulla på ${row?.name ?? ""}`}>{row && <RollForm seriesId={row.seriesId} onDone={onClose} />}</Dialog>;
}

/** seriesId null = allt som fortfarande pågår och slutar inom tio år. */
export function RollForm({ seriesId, onDone }: { seriesId: string | null; onDone: () => void }) {
  const [pending, run] = useAction();
  const [series, setSeries] = useState<Series | null>(null);
  const [error, setError] = useState("");
  const [chosen, setChosen] = useState<Record<string, Repeat | "">>({});
  const years = yearsAhead(today().year);
  const [until, setUntil] = useState(years.at(-1)!);
  useEffect(() => {
    let stale = false;
    getRepeatable({ seriesId }).then((r) => {
      if (stale) return;
      if (!r.ok) return setError(r.error);
      setSeries(r.data);
      setChosen(Object.fromEntries(r.data.map((s) => [s.seriesId, s.repeat ?? (seriesId ? "MONTH" : "")])));
    }, () => { if (!stale) setError("Vi fick ingen kontakt med servern. Försök igen."); });
    return () => { stale = true; };
  }, [seriesId]);
  if (error) return <p role="alert" className="text-neg">{error}</p>;
  if (!series) return <p role="status" className="text-muted">{seriesId ? "Hämtar räkningen …" : "Hämtar räkningarna …"}</p>;
  if (!series.length) return <p className="text-muted">{seriesId ? "Räkningen är" : "Alla räkningar är"} redan inlagd{seriesId ? "" : "a"} till december {years.at(-1)}.{!seriesId && " Lånen läggs ut av sig själva."}</p>;
  const picked = series.flatMap((s) => (chosen[s.seriesId] ? [{ seriesId: s.seriesId, repeat: chosen[s.seriesId] }] : []));
  const choose = (id: string, v: string) => setChosen((c) => ({ ...c, [id]: v as Repeat | "" }));
  const yearly = (count: number) => <option value="YEAR">{count > 1 ? "Samma månader varje år" : "En gång om året"}</option>;
  const one = seriesId ? series[0] : null;
  return (
    <form className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      run(() => rollForward({ series: picked, untilYear: until }), { done: `${one ? `${one.name} är inlagd` : "Räkningarna är inlagda"} till december ${until}.`, onOk: onDone });
    }}>
      <p className="-mt-2 text-muted">{one && <><span className="num">{formatRounded(one.amount)}</span>, inlagd till {label(one.last).toLowerCase()}. </>}Det som redan är ifyllt ändras inte, och du kan ändra beloppet från vilken månad som helst efteråt.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {one && <SelectField label="Hur ofta" value={chosen[one.seriesId]} onChange={(e) => choose(one.seriesId, e.target.value)}><option value="MONTH">Varje månad</option>{yearly(one.count)}</SelectField>}
        <SelectField label="Till och med" value={until} onChange={(e) => setUntil(Number(e.target.value))}>{years.map((y) => <option key={y} value={y}>December {y}</option>)}</SelectField>
      </div>
      {!one && (
        <ul className="divide-y border-t">
          {series.map((s) => (
            <li key={s.seriesId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-44"><p className="truncate font-medium">{s.name}</p><p className="text-sm text-muted"><span className="num">{formatRounded(s.amount)}</span>, inlagd till {label(s.last).toLowerCase()}</p></div>
              <select aria-label={`Upprepa ${s.name}`} className="input w-auto" value={chosen[s.seriesId]} onChange={(e) => choose(s.seriesId, e.target.value)}>
                <option value="MONTH">Varje månad</option>
                {yearly(s.count)}
                <option value="">Rulla inte på</option>
              </select>
            </li>
          ))}
        </ul>
      )}
      <Button type="submit" disabled={pending || !picked.length}>{pending ? "Rullar på …" : one ? `Rulla på till ${until}` : `Rulla på ${picked.length} av ${series.length}`}</Button>
    </form>
  );
}
