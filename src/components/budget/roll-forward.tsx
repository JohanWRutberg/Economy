"use client";
import { ChevronsRight } from "lucide-react";
import { useEffect, useState } from "react";
import { formatKr } from "@/lib/money";
import { label } from "@/lib/period";
import type { Repeat } from "@/lib/repeat";
import { getRepeatable, rollForward } from "@/server/budget-actions";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { useAction } from "../use-action";

type Series = Extract<Awaited<ReturnType<typeof getRepeatable>>, { ok: true }>["data"];

/** Lägger ut räkningar och inkomster som redan finns tio år framåt. */
export function RollForward({ until }: { until: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="soft" onClick={() => setOpen(true)}><ChevronsRight />Rulla på räkningar till {until}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Rulla på till december ${until}`}><RollForm until={until} onDone={() => setOpen(false)} /></Dialog>
    </>
  );
}

function RollForm({ until, onDone }: { until: number; onDone: () => void }) {
  const [pending, run] = useAction();
  const [series, setSeries] = useState<Series | null>(null);
  const [error, setError] = useState("");
  const [chosen, setChosen] = useState<Record<string, Repeat | "">>({});
  useEffect(() => {
    let stale = false;
    getRepeatable().then((r) => {
      if (stale) return;
      if (!r.ok) return setError(r.error);
      setSeries(r.data);
      setChosen(Object.fromEntries(r.data.map((s) => [s.seriesId, s.repeat ?? ""])));
    }, () => { if (!stale) setError("Vi fick ingen kontakt med servern. Försök igen."); });
    return () => { stale = true; };
  }, []);
  if (error) return <p role="alert" className="text-neg">{error}</p>;
  if (!series) return <p role="status" className="text-muted">Hämtar räkningarna …</p>;
  if (!series.length) return <p className="text-muted">Alla räkningar är redan inlagda till december {until}. Lånen läggs ut av sig själva.</p>;
  const picked = series.flatMap((s) => (chosen[s.seriesId] ? [{ seriesId: s.seriesId, repeat: chosen[s.seriesId] }] : []));
  return (
    <form className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      run(() => rollForward({ series: picked }), { done: `Räkningarna är inlagda till december ${until}.`, onOk: onDone });
    }}>
      <p className="-mt-2 text-muted">Det som redan är ifyllt ändras inte. Ändrar du ett belopp senare väljer du ”och framåt”, så följer resten av åren med. Lånen läggs ut av sig själva.</p>
      <ul className="divide-y">
        {series.map((s) => (
          <li key={s.seriesId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-44"><p className="truncate font-medium">{s.name}</p><p className="text-sm text-muted"><span className="num">{formatKr(s.amount)}</span>, inlagd till {label(s.last).toLowerCase()}</p></div>
            <select aria-label={`Upprepa ${s.name}`} className="input w-auto" value={chosen[s.seriesId]} onChange={(e) => setChosen((c) => ({ ...c, [s.seriesId]: e.target.value as Repeat | "" }))}>
              <option value="MONTH">Varje månad</option>
              <option value="YEAR">{s.count > 1 ? "Samma månader varje år" : "En gång om året"}</option>
              <option value="">Rulla inte på</option>
            </select>
          </li>
        ))}
      </ul>
      <Button type="submit" disabled={pending || !picked.length}>{pending ? "Rullar på …" : `Rulla på ${picked.length} av ${series.length}`}</Button>
    </form>
  );
}
