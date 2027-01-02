"use client";
import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { SeriesRow } from "@/lib/budget";
import { formatRounded } from "@/lib/money";
import { label } from "@/lib/period";
import { deleteSeries, getSeries } from "@/server/budget-actions";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Segmented } from "../ui/form";
import { useAction } from "../use-action";

type Month = Extract<Awaited<ReturnType<typeof getSeries>>, { ok: true }>["data"][number];

/** Frågar innan en hel rad i årsvyn tas bort. */
export function DeleteRow({ row, year, onClose }: { row: SeriesRow | null; year: number; onClose: () => void }) {
  return <Dialog open={row !== null} onClose={onClose} title={`Ta bort ${row?.name ?? ""}?`}>{row && <Confirm row={row} year={year} onDone={onClose} />}</Dialog>;
}

function Confirm({ row, year, onDone }: { row: SeriesRow; year: number; onDone: () => void }) {
  const { seriesId, name, loan } = row;
  const [pending, run] = useAction();
  const [months, setMonths] = useState<Month[] | null>(null);
  const [error, setError] = useState("");
  const [scope, setScope] = useState<"from" | "all">("from");
  useEffect(() => {
    let stale = false;
    getSeries({ seriesId }).then((r) => {
      if (stale) return;
      if (r.ok) setMonths(r.data); else setError(r.error);
    }, () => { if (!stale) setError("Vi fick ingen kontakt med servern. Försök igen."); });
    return () => { stale = true; };
  }, [seriesId]);
  if (error) return <p role="alert" className="text-neg">{error}</p>;
  if (!months) return <p role="status" className="text-muted">Hämtar raden …</p>;

  // Årsvyn visar ett år, men raden kan ha börjat tidigare. Då får man välja om historiken också ska bort.
  const older = months.some((m) => m.year < year);
  const gone = older && scope === "from" ? months.filter((m) => m.year >= year) : months;
  const [first, last] = [gone[0], gone.at(-1)!];
  const paid = gone.filter((m) => m.paid).length;
  const partner = row.cells.find((c) => c?.shared)?.shared?.partner;
  return (
    <div className="grid gap-5">
      {older && <Segmented legend="Vad ska tas bort?" value={scope} onChange={setScope} options={[{ value: "from", label: `Från och med ${year}` }, { value: "all", label: "Alla år" }]} />}
      <div className="rounded-2xl bg-sunken p-4">
        <p className="font-semibold">{gone.length === 1 ? label(first) : `${label(first)} till ${label(last).toLowerCase()}`}</p>
        <p className="mt-1 text-muted">{gone.length === 1 ? "En månad" : `${gone.length} månader`}, {formatRounded(gone.reduce((n, m) => n + m.amount, 0))}{gone.length > 1 && " ihop"}.{paid > 0 && ` ${paid === gone.length ? "Allt" : `${paid} av dem`} är markerat som betalt.`}</p>
      </div>
      {loan && <p>Det är ett lån, så det {gone.length === months.length ? "försvinner också från lånesidan" : `försvinner också från lånesidan från och med ${year}`}.</p>}
      {partner && <p>Raden delas med {partner} och försvinner även där.</p>}
      <p className="text-muted">Det går inte att ångra.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" disabled={pending} onClick={() => run(() => deleteSeries({ seriesId, fromYear: older && scope === "from" ? year : null }), { done: `${name} är borttagen.`, onOk: onDone })}><Trash2 />{pending ? "Tar bort …" : "Ta bort raden"}</Button>
        <Button variant="ghost" onClick={onDone}>Behåll</Button>
      </div>
    </div>
  );
}
