"use client";
import { Landmark, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { isInterestOnly, LOAN_KINDS, type LoanKind } from "@/lib/loan";
import { formatKr, formatNumber, formatRate, formatRounded } from "@/lib/money";
import { label, MONTHS, type Period, shift } from "@/lib/period";
import * as s from "@/lib/schemas";
import { changeRate, deleteItem, getLoan, payExtra, saveLoan } from "@/server/budget-actions";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Segmented, SelectField, TextField } from "../ui/form";
import { useAction } from "../use-action";
import { ShareLoan, whole } from "./share";

type Values = { name: string; kind: LoanKind; debt: string; rate: string; fee: string; dueDay: string; mode: "ANNUITY" | "STRAIGHT" | "FIXED" | "REPAY"; months: string; repay: string; payment: string };
const blank: Values = { name: "", kind: "PRIVATE", debt: "", rate: "", fee: "", dueDay: "", mode: "ANNUITY", months: "", repay: "", payment: "" };
const forSchema = (v: Values) => ({ ...v, dueDay: v.dueDay ? Number(v.dueDay) : null });

export function AddLoan({ period }: { period: Period }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="soft" onClick={() => setOpen(true)}><Landmark />Lägg till lån</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Lägg till lån">
        <p className="-mt-2 mb-5 text-muted">Fyll i lånet som det ser ut i {MONTHS[period.month - 1].toLowerCase()}, så räknar vi ut varje månads betalning och lägger den bland dina utgifter tills lånet är klart.</p>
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
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Namn" autoComplete="off" placeholder="Norwegian Bank" value={v.name} onChange={(e) => set({ name: e.target.value })} error={errors.name} />
        <SelectField label="Typ av lån" value={v.kind} onChange={(e) => set({ kind: e.target.value as LoanKind })}>
          {LOAN_KINDS.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
        </SelectField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Kvar att betala" inputMode="decimal" autoComplete="off" placeholder="120 000" value={v.debt} onChange={(e) => set({ debt: e.target.value })} error={errors.debt} hint="Skulden just nu, utan kommande ränta." />
        <TextField label="Nominell årsränta i procent" inputMode="decimal" autoComplete="off" placeholder="5,95" value={v.rate} onChange={(e) => set({ rate: e.target.value })} error={errors.rate} hint="Står som nominell ränta hos banken. Inte den effektiva." />
      </div>
      <SelectField label="Så betalar du" value={v.mode} onChange={(e) => set({ mode: e.target.value as Values["mode"] })}
        hint={v.mode === "ANNUITY" || v.mode === "FIXED" ? "Annuitetslån: samma summa varje månad. Först är mest ränta, mot slutet mest amortering." : "Rak amortering: du amorterar lika mycket varje månad. Räntan sjunker, så summan blir lägre med tiden."}>
        <option value="ANNUITY">Annuitetslån, jag vet hur länge</option>
        <option value="FIXED">Annuitetslån, jag vet månadsbeloppet</option>
        <option value="STRAIGHT">Rak amortering, jag vet hur länge</option>
        <option value="REPAY">Rak amortering, jag vet amorteringen</option>
      </SelectField>
      <div className="grid gap-4 sm:grid-cols-2">
        {v.mode === "FIXED"
          ? <TextField label="Du betalar per månad" inputMode="decimal" autoComplete="off" placeholder="2 500" value={v.payment} onChange={(e) => set({ payment: e.target.value })} error={errors.payment} hint="Hela beloppet på räkningen." />
          : v.mode === "REPAY"
          ? <TextField label="Amortering per månad" inputMode="decimal" autoComplete="off" placeholder="1 500" value={v.repay} onChange={(e) => set({ repay: e.target.value })} error={errors.repay} hint="Utan ränta. Skriv 0 om lånet är amorteringsfritt." />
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
            <dt className="text-muted">Färdigbetalt</dt><dd className="text-right">{isInterestOnly(plan.terms) ? "Amorteras inte" : label(shift(period, plan.months.length - 1)).toLowerCase()}</dd>
            {!isInterestOnly(plan.terms) && <><dt className="text-muted">Ränta totalt</dt><dd className="num text-right">{formatRounded(plan.months.reduce((n, m) => n + m.interest, 0))}</dd></>}
          </dl>
        ) : <p className="text-muted">Fyll i skuld, ränta och {v.mode === "FIXED" ? "belopp" : v.mode === "REPAY" ? "amortering" : "tid"} så ser du betalningen här.</p>}
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Räknar …" : submit}</Button>
    </form>
  );
}

type Loan = Extract<Awaited<ReturnType<typeof getLoan>>, { ok: true }>["data"];

/** Det man ser när man öppnar en av lånets månader, i budgeten eller på lånesidan. */
export function EditLoan({ itemId, onDone }: { itemId: string; onDone: () => void }) {
  const [loan, setLoan] = useState<Loan | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let stale = false;
    getLoan({ id: itemId }).then((r) => { if (stale) return; if (r.ok) setLoan(r.data); else setError(r.error); }, () => { if (!stale) setError("Vi fick ingen kontakt med servern. Försök igen."); });
    return () => { stale = true; };
  }, [itemId]);
  if (error) return <p role="alert" className="text-neg">{error}</p>;
  if (!loan) return <p role="status" className="text-muted">Hämtar lånet …</p>;
  return <LoanMonthForm loan={loan} onDone={onDone} />;
}

const rateText = (rate: number) => String(rate / 100).replace(".", ",");

function LoanMonthForm({ loan, onDone }: { loan: Loan; onDone: () => void }) {
  const { terms, debt, kind, done, changesLater, partners } = loan;
  const item = whole(loan.item);
  const [pending, run] = useAction();
  const [extra, setExtra] = useState(loan.extra > 0 ? formatNumber(loan.extra) : "");
  const [rate, setRate] = useState("");
  const [keep, setKeep] = useState<"PAYMENT" | "END">("PAYMENT");
  const [errors, setErrors] = useState<{ extra?: string; rate?: string }>({});
  const month = MONTHS[item.month - 1].toLowerCase();
  const interest = item.interest ?? 0;
  return (
    <div className="grid gap-6">
      <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 rounded-2xl bg-sunken p-4">
        <dt className="text-muted">Skuld före betalningen i {month}</dt><dd className="num text-right">{formatKr(debt)}</dd>
        <dt className="text-muted">Ränta, {formatRate(terms.rate)}</dt><dd className="num text-right">{formatKr(interest)}</dd>
        {terms.fee > 0 && <><dt className="text-muted">Avgift</dt><dd className="num text-right">{formatKr(terms.fee)}</dd></>}
        <dt className="text-muted">Amortering</dt><dd className="num text-right">{formatKr(item.amount - interest - terms.fee)}</dd>
        <dt className="border-t pt-2 font-semibold">Kvar av lånet efteråt</dt><dd className="num border-t pt-2 text-right text-lg font-semibold">{formatKr(item.balance ?? 0)}</dd>
        <dt className="text-muted">Färdigbetalt</dt><dd className="text-right">{done ? label(done).toLowerCase() : isInterestOnly(terms) ? "Amorteras inte" : "Inget slutdatum"}</dd>
      </dl>
      <form noValidate className="flex flex-wrap items-start gap-3" onSubmit={(e) => {
        e.preventDefault();
        run(() => payExtra({ itemId: item.id, amount: extra.trim() }), { done: "Lånet är omräknat.", onOk: onDone, onError: (r) => setErrors({ extra: r.fields?.amount ?? r.error }) });
      }}>
        <TextField className="min-w-48 flex-1" label={`Betala extra i ${month}`} inputMode="decimal" autoComplete="off" placeholder="5 000" value={extra} onChange={(e) => setExtra(e.target.value)} error={errors.extra} hint={loan.extra > 0 ? "Töm rutan för att ta bort den extra betalningen." : "Läggs på månaden, och lånet blir klart tidigare."} />
        <Button type="submit" variant="soft" disabled={pending} className="mt-[1.7rem]">Räkna om</Button>
      </form>
      <form noValidate className="grid gap-4 border-t pt-5" onSubmit={(e) => {
        e.preventDefault();
        run(() => changeRate({ itemId: item.id, rate, keep }), { done: `Den nya räntan gäller från ${month}.`, onOk: onDone, onError: (r) => setErrors({ rate: r.fields?.rate ?? r.error }) });
      }}>
        {terms.plan === "ANNUITY" && <Segmented legend="När räntan ändras, behåll" value={keep} onChange={setKeep} options={[{ value: "PAYMENT", label: "Månadsbeloppet" }, { value: "END", label: "Slutdatumet" }]} />}
        <div className="flex flex-wrap items-start gap-3">
          <TextField className="min-w-48 flex-1" label={`Ny ränta från ${month}, i procent`} inputMode="decimal" autoComplete="off" placeholder={rateText(terms.rate)} value={rate} onChange={(e) => setRate(e.target.value)} error={errors.rate} hint="Månaderna innan ändras inte." />
          <Button type="submit" variant="soft" disabled={pending} className="mt-[1.7rem]">Ändra räntan</Button>
        </div>
      </form>
      <details className="border-t pt-4">
        <summary className="min-h-8 font-semibold">Ändra alla villkor från {month}</summary>
        <div className="mt-4">
          {changesLater && <p className="mb-4 text-muted">Ändringar av ränta eller villkor som du lagt in efter {month} ersätts av de här.</p>}
          <LoanForm period={item} itemId={item.id} submit={`Spara från ${month}`} onDone={onDone} initial={{
            name: item.name, kind, debt: formatNumber(debt), rate: rateText(terms.rate), fee: terms.fee ? formatNumber(terms.fee) : "", dueDay: item.dueDay ? String(item.dueDay) : "",
            ...(terms.plan === "STRAIGHT" ? { mode: "REPAY", repay: formatNumber(terms.monthly) } : { mode: "FIXED", payment: formatNumber(terms.monthly + terms.fee) }),
          }} />
        </div>
      </details>
      <ShareLoan item={item} partners={partners} onDone={onDone} />
      <div className="border-t pt-4"><Button variant="danger" disabled={pending} onClick={() => run(() => deleteItem({ id: item.id, scope: "forward" }), { done: `${item.name} är borttaget.`, onOk: onDone })}><Trash2 />Ta bort lånet från {month}</Button></div>
    </div>
  );
}
