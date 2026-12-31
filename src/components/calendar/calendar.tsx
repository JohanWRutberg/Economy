"use client";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { categoryColor } from "@/lib/categories";
import { formatKr } from "@/lib/money";
import { daysIn, isoDate, MONTHS, type Period, weekday, weekNumber } from "@/lib/period";
import { deleteEvent, saveEvent } from "@/server/social-actions";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field, TextField } from "../ui/form";
import { useAction } from "../use-action";

export type CalendarEvent = { id: string; day: number; title: string; time: string | null; note: string | null };
export type CalendarBill = { id: string; day: number; name: string; amount: number; category: string; paid: boolean; income: boolean };
type Props = { period: Period; today: number | null; payday: number | null; events: CalendarEvent[]; bills: CalendarBill[]; readOnly: boolean };
type Draft = { id: string | null; date: string; title: string; time: string; note: string };

const DAYS = ["Måndag", "Tisdag", "Onsdag", "Torsdag", "Fredag", "Lördag", "Söndag"];

export function Calendar({ period, today, payday, events, bills, readOnly }: Props) {
  const [selected, setSelected] = useState(today ?? 1);
  const [draft, setDraft] = useState<Draft | null>(null);
  const count = daysIn(period);
  const lead = weekday(period, 1);
  const days = Array.from({ length: count }, (_, i) => i + 1);
  const on = (d: number) => ({ events: events.filter((e) => e.day === d), bills: bills.filter((b) => b.day === d), pay: payday === d });
  const picked = on(selected);
  const create = (day: number) => setDraft({ id: null, date: isoDate(period, day), title: "", time: "", note: "" });
  const dayName = `${DAYS[weekday(period, selected)]} ${selected} ${MONTHS[period.month - 1].toLowerCase()}`;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_21rem]">
      <div className="card p-2 sm:p-4">
        <div className="grid grid-cols-7 pb-2 text-center text-sm font-medium text-muted">{DAYS.map((d) => <span key={d}><span className="sm:hidden">{d[0]}</span><span className="hidden sm:inline">{d.slice(0, 3)}</span></span>)}</div>
        <ul className="grid grid-cols-7 gap-1">
          {days.map((d) => {
            const x = on(d);
            const items = x.events.length + x.bills.length + (x.pay ? 1 : 0);
            const active = d === selected;
            return (
              <li key={d} style={d === 1 ? { gridColumnStart: lead + 1 } : undefined}>
                <button type="button" aria-pressed={active} aria-label={`${d} ${MONTHS[period.month - 1].toLowerCase()}${x.pay ? ", lönedag" : ""}${items ? `, ${items} ${items === 1 ? "sak" : "saker"}` : ""}`} onClick={() => setSelected(d)} onDoubleClick={() => !readOnly && create(d)}
                  className={cn("flex min-h-14 w-full flex-col gap-1 rounded-xl p-1 text-left align-top transition sm:min-h-26 sm:p-1.5", active ? "bg-sunken outline-2 -outline-offset-2 outline-brand" : "hover:bg-sunken", x.pay && !active && "bg-pos/10")}>
                  <span className="flex w-full items-center justify-between">
                    <span className={cn("num grid size-7 place-items-center rounded-full text-sm font-semibold", d === today && "bg-brand text-on-brand", d !== today && weekday(period, d) > 4 && "text-muted")}>{d}</span>
                    {(weekday(period, d) === 0 || d === 1) && <span className="hidden text-xs text-muted sm:inline">v. {weekNumber(period, d)}</span>}
                  </span>
                  <span className="flex flex-wrap gap-1 px-1 sm:hidden">
                    {x.pay && <span className="size-2 rounded-full bg-pos" />}
                    {x.events.slice(0, 2).map((e) => <span key={e.id} className="size-2 rounded-full bg-brand" />)}
                    {x.bills.slice(0, 3).map((b) => <span key={b.id} className="size-2 rounded-full" style={{ background: b.income ? "var(--pos)" : categoryColor(b.category) }} />)}
                  </span>
                  <span className="hidden w-full gap-0.5 text-xs sm:grid">
                    {x.pay && <span className="truncate font-semibold text-pos">Lönedag</span>}
                    {x.events.slice(0, 2).map((e) => <span key={e.id} className="truncate rounded-md bg-brand px-1.5 py-0.5 font-medium text-on-brand">{e.time && `${e.time} `}{e.title}</span>)}
                    {x.bills.slice(0, 2).map((b) => <span key={b.id} className={cn("flex items-center gap-1 truncate px-0.5", b.paid && "text-muted line-through")}><span className="size-1.5 shrink-0 rounded-full" style={{ background: b.income ? "var(--pos)" : categoryColor(b.category) }} /><span className="truncate">{b.name}</span></span>)}
                    {x.events.length + x.bills.length > Math.min(2, x.events.length) + Math.min(2, x.bills.length) && <span className="px-0.5 text-muted">+{x.events.length + x.bills.length - Math.min(2, x.events.length) - Math.min(2, x.bills.length)} till</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <section aria-label={dayName} className="card lg:sticky lg:top-22">
        <h2 className="text-xl">{dayName}</h2>
        {picked.pay && <p className="mt-3 rounded-xl bg-pos/12 px-3 py-2 font-semibold text-pos">Lönedag</p>}
        <ul className="mt-3 grid gap-1">
          {picked.events.map((e) => {
            const body = <><span className="flex justify-between gap-3 font-medium"><span>{e.title}</span><span className="whitespace-nowrap text-muted">{e.time ?? "Heldag"}</span></span>{e.note && <span className="mt-0.5 block text-sm whitespace-pre-line text-muted">{e.note}</span>}</>;
            return <li key={e.id}>{readOnly ? <div className="rounded-xl bg-sunken p-3">{body}</div> : <button type="button" aria-label={`Ändra ${e.title}`} onClick={() => setDraft({ id: e.id, date: isoDate(period, e.day), title: e.title, time: e.time ?? "", note: e.note ?? "" })} className="block w-full rounded-xl bg-sunken p-3 text-left hover:bg-line/60">{body}</button>}</li>;
          })}
          {picked.bills.map((b) => <li key={b.id} className="flex min-h-11 items-center gap-2.5 px-1"><span className="size-2.5 rounded-full" style={{ background: b.income ? "var(--pos)" : categoryColor(b.category) }} /><span className="min-w-0 flex-1 truncate">{b.name}{b.paid && <span className="text-muted"> (betald)</span>}</span><span className="num font-semibold">{b.income ? "+" : ""}{formatKr(b.amount)}</span></li>)}
        </ul>
        {!picked.events.length && !picked.bills.length && !picked.pay && <p className="text-muted">Inget den här dagen.</p>}
        {!readOnly && <Button className="mt-4" onClick={() => create(selected)}><Plus />Ny händelse</Button>}
      </section>

      <Dialog open={draft !== null} onClose={() => setDraft(null)} title={draft?.id ? "Ändra händelse" : "Ny händelse"}>{draft && <EventForm draft={draft} onDone={() => setDraft(null)} />}</Dialog>
    </div>
  );
}

function EventForm({ draft, onDone }: { draft: Draft; onDone: () => void }) {
  const [pending, run] = useAction();
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form noValidate className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.currentTarget));
      run(() => saveEvent({ ...f, id: draft.id }), { done: "Händelsen är sparad.", onOk: onDone, onError: (r) => setErrors(r.fields ?? {}) });
    }}>
      <TextField label="Vad händer?" name="title" autoFocus autoComplete="off" defaultValue={draft.title} error={errors.title} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Datum" name="date" type="date" defaultValue={draft.date} error={errors.date} />
        <TextField label="Tid" name="time" type="time" defaultValue={draft.time} error={errors.time} hint="Lämna tomt för heldag." />
      </div>
      <Field label="Anteckning" error={errors.note}>{(p) => <textarea className="input" rows={3} name="note" defaultValue={draft.note} {...p} />}</Field>
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="submit" disabled={pending}>Spara</Button>
        {draft.id && <Button variant="danger" disabled={pending} onClick={() => run(() => deleteEvent({ id: draft.id }), { done: "Händelsen är borttagen.", onOk: onDone })}><Trash2 />Ta bort</Button>}
      </div>
    </form>
  );
}
