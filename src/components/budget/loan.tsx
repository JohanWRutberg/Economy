"use client";
import { Landmark, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { Item } from "@/lib/budget";
import { type LoanTerms, schedule } from "@/lib/loan";
import { formatKr, formatNumber, formatRounded } from "@/lib/money";
import { label, MONTHS, type Period, shift } from "@/lib/period";
import * as s from "@/lib/schemas";
import { deleteItem, getLoan, payExtra, saveLoan } from "@/server/budget-actions";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { SelectField, TextField } from "../ui/form";
import { useAction } from "../use-action";
import { type Partner, ShareLoan } from "./share";

type Values = { name: string; debt: string; rate: string; fee: string; dueDay: string; mode: "ANNUITY" | "STRAIGHT" | "FIXED"; months: string; payment: string };
const blank: Values = { name: "", debt: "", rate: "", fee: "", dueDay: "", mode: "ANNUITY", months: "", payment: "" };
const forSchema = (v: Values) => ({ ...v, dueDay: v.dueDay ? Number(v.dueDay) : null });

export function AddLoan({ period }: { period: Period }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="soft" onClick={() => setOpen(true)}><Landmark />Lägg till lån</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Lägg till lån">
        <p className="-mt-2 mb-5 text-muted">Fyll i lånet som det ser ut i {MONTHS[period.month - 1].toLowerCase()}, så räknar vi ut varje månads betalning tills det är klart.</p>
        <LoanForm period={period} itemId={null} initial={blank} submit="Lägg till lånet" onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

export function LoanForm({ period, itemId, initial, submit, onDone }: { period: Period; itemId: string | null; initial: Partial<Values>; submit: string; onDone: () => void }) {
  const [pending, run] = useAction();
  const [v, setV] = useState<Values>({ ...blank, ...initial });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (patch: Partial<Values>) => setV((x) => ({ ...x, ...patch }));
  const parsed = s.loan.safeParse(forSchema({ ...v, name: v.name || "Lån" }));
  const plan = parsed.success ? parsed.data : null;
  const fee = plan?.terms.fee ?? 0;
  return (
    <form noValidate className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      run(() => saveLoan({ itemId, year: period.year, month: period.month, values: forSchema(v) }), { done: `${v.name.trim()} är uträknat till sista betalningen.`, onOk: onDone, onError: (r) => setErrors(r.fields ?? {}) });
    }}>
      <TextField label="Långivare" autoComplete="off" placeholder="Norwegian Bank" value={v.name} onChange={(e) => set({ name: e.target.value })} error={errors.name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Kvar att betala" inputMode="decimal" autoComplete="off" placeholder="120 000" value={v.debt} onChange={(e) => set({ debt: e.target.value })} error={errors.debt} hint="Skulden just nu, utan kommande ränta." />
        <TextField label="Årsränta i procent" inputMode="decimal" autoComplete="off" placeholder="5,95" value={v.rate} onChange={(e) => set({ rate: e.target.value })} error={errors.rate} hint="Räntan, inte den effektiva räntan." />
      </div>
      <SelectField label="Så betalar du" value={v.mode} onChange={(e) => set({ mode: e.target.value as Values["mode"] })}>
        <option value="ANNUITY">Samma summa varje månad, jag vet hur länge</option>
        <option value="FIXED">Samma summa varje månad, jag vet beloppet</option>
        <option value="STRAIGHT">Rak amortering, summan sjunker</option>
      </SelectField>
      <div className="grid gap-4 sm:grid-cols-2">
        {v.mode === "FIXED"
          ? <TextField label="Du betalar per månad" inputMode="decimal" autoComplete="off" placeholder="2 500" value={v.payment} onChange={(e) => set({ payment: e.target.value })} error={errors.payment} hint="Hela beloppet på räkningen." />
          : <TextField label="Månader kvar" inputMode="numeric" autoComplete="off" placeholder="60" value={v.months} onChange={(e) => set({ months: e.target.value })} error={errors.months} hint="Fem år är 60 månader." />}
        <TextField label="Avgift per månad" inputMode="decimal" autoComplete="off" placeholder="0" value={v.fee} onChange={(e) => set({ fee: e.target.value })} error={errors.fee} hint="Aviavgift, om du har en." />
      </div>
      <SelectField label="Förfaller" value={v.dueDay} onChange={(e) => set({ dueDay: e.target.value })}>
        <option value="">Ingen dag</option>
        {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>Den {i + 1}:e</option>)}
      </SelectField>
      <div aria-live="polite" className="rounded-2xl bg-sunken p-4">
        {plan ? (
          <dl className="grid grid-cols-[1fr_auto] gap-y-1.5">
            <dt className="text-muted">Ränta i {MONTHS[period.month - 1].toLowerCase()}</dt><dd className="num text-right">{formatKr(plan.months[0].interest)}</dd>
            <dt className="text-muted">Amortering</dt><dd className="num text-right">{formatKr(plan.months[0].amount - plan.months[0].interest - fee)}</dd>
            <dt className="border-t pt-2 font-semibold">Första betalningen</dt><dd className="num border-t pt-2 text-right text-lg font-semibold">{formatKr(plan.months[0].amount)}</dd>
            <dt className="text-muted">Färdigbetalt</dt><dd className="text-right">{label(shift(period, plan.months.length - 1)).toLowerCase()}</dd>
            <dt className="text-muted">Ränta totalt</dt><dd className="num text-right">{formatRounded(plan.months.reduce((n, m) => n + m.interest, 0))}</dd>
          </dl>
        ) : <p className="text-muted">Fyll i skuld, ränta och {v.mode === "FIXED" ? "belopp" : "tid"} så ser du betalningen här.</p>}
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Räknar …" : submit}</Button>
    </form>
  );
}

/** Det man ser när man öppnar ett lån i listan. */
export function EditLoan({ item, partners, onDone }: { item: Item; partners: Partner[]; onDone: () => void }) {
  const [pending, run] = useAction();
  const [terms, setTerms] = useState<LoanTerms | null>(null);
  const [extra, setExtra] = useState("");
  const [error, setError] = useState("");
  const loanId = item.loanId!;
  useEffect(() => {
    let stale = false;
    getLoan({ id: loanId }).then((r) => { if (!stale && r.ok) setTerms(r.data); }, () => {});
    return () => { stale = true; };
  }, [loanId]);
  const month = MONTHS[item.month - 1].toLowerCase();
  if (!terms) return <p role="status" className="text-muted">Hämtar lånet …</p>;

  const interest = item.interest ?? 0;
  const debt = (item.balance ?? 0) + item.amount - interest - terms.fee;
  const left = schedule(item.balance ?? 0, terms)?.length ?? 0;
  return (
    <div className="grid gap-6">
      <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 rounded-2xl bg-sunken p-4">
        <dt className="text-muted">Skuld före betalningen i {month}</dt><dd className="num text-right">{formatKr(debt)}</dd>
        <dt className="text-muted">Ränta</dt><dd className="num text-right">{formatKr(interest)}</dd>
        {terms.fee > 0 && <><dt className="text-muted">Avgift</dt><dd className="num text-right">{formatKr(terms.fee)}</dd></>}
        <dt className="text-muted">Amortering</dt><dd className="num text-right">{formatKr(item.amount - interest - terms.fee)}</dd>
        <dt className="border-t pt-2 font-semibold">Kvar av lånet efteråt</dt><dd className="num border-t pt-2 text-right text-lg font-semibold">{formatKr(item.balance ?? 0)}</dd>
        <dt className="text-muted">Färdigbetalt</dt><dd className="text-right">{label(shift(item, left)).toLowerCase()}</dd>
      </dl>
      <form noValidate className="flex flex-wrap items-start gap-3" onSubmit={(e) => {
        e.preventDefault();
        run(() => payExtra({ itemId: item.id, amount: extra }), { done: "Lånet är omräknat.", onOk: onDone, onError: (r) => setError(r.fields?.amount ?? r.error) });
      }}>
        <TextField className="min-w-48 flex-1" label={`Betala extra i ${month}`} inputMode="decimal" autoComplete="off" placeholder="5 000" value={extra} onChange={(e) => setExtra(e.target.value)} error={error} hint="Läggs på månaden, och lånet blir klart tidigare." />
        <Button type="submit" variant="soft" disabled={pending} className="mt-[1.7rem]">Räkna om</Button>
      </form>
      <details className="border-t pt-4">
        <summary className="min-h-8 font-semibold">Ändra ränta eller villkor från {month}</summary>
        <div className="mt-4">
          <LoanForm period={item} itemId={item.id} submit={`Spara från ${month}`} onDone={onDone} initial={{
            name: item.name, debt: formatNumber(debt), rate: String(terms.rate / 100).replace(".", ","), fee: terms.fee ? formatNumber(terms.fee) : "", dueDay: item.dueDay ? String(item.dueDay) : "",
            ...(terms.plan === "STRAIGHT" ? { mode: "STRAIGHT", months: String(Math.ceil(debt / terms.monthly)) } : { mode: "FIXED", payment: formatNumber(terms.monthly + terms.fee) }),
          }} />
        </div>
      </details>
      <ShareLoan item={item} partners={partners} onDone={onDone} />
      <div className="border-t pt-4"><Button variant="danger" disabled={pending} onClick={() => run(() => deleteItem({ id: item.id, scope: "forward" }), { done: `${item.name} är borttaget.`, onOk: onDone })}><Trash2 />Ta bort lånet från {month}</Button></div>
    </div>
  );
}
