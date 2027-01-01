import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChangeLoan, PlanTable } from "@/components/loans/plan-table";
import { PageHeader } from "@/components/shell/page";
import { DebtChart } from "@/components/stats/charts";
import { loanKindName } from "@/lib/loan";
import { formatKr, formatRate, formatRounded } from "@/lib/money";
import { label, MAX_YEAR, MONTHS, periodHref, toIndex, today } from "@/lib/period";
import { findLoan } from "@/server/loans";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Lån" };

export default async function LoanPage({ params }: PageProps<"/lan/[id]">) {
  const [me, { id }] = await Promise.all([requireUser(), params]);
  const found = await findLoan(me, id);
  // Även när lånet just togs bort.
  if (!found) redirect("/lan");
  const { loan, owner, readOnly } = found;
  const now = today();
  const ahead = loan.months.filter((m) => toIndex(m) >= toIndex(now));
  const next = ahead[0];
  const fee = next.amount - next.interest - next.repaid;
  const nextName = MONTHS[next.month - 1].toLowerCase();
  // Det som är inlagt på lånet framöver: nya räntor och betalningar som avviker från planen.
  const events = ahead.flatMap((m) => {
    const before = loan.months[loan.months.indexOf(m) - 1];
    const text = [
      before && before.rate !== m.rate && `Räntan ändras från ${formatRate(before.rate!)} till ${formatRate(m.rate!)}`,
      m.extra > 0 && `${formatKr(m.extra)} betalas extra`,
      m.extra < 0 && `${formatKr(-m.extra)} mindre än planerat betalas`,
    ].filter(Boolean).join(". ");
    return text ? [{ year: m.year, month: m.month, text }] : [];
  });
  const end = loan.done ? { ...loan.done, text: "Lånet är färdigbetalt" } : null;
  const tiles = [
    { label: "Kvar att betala", value: formatRounded(loan.debt), note: `${formatRate(loan.rate)} ränta` },
    { label: `Betalas i ${nextName}`, value: formatRounded(next.amount), note: `${formatRounded(next.interest)} ränta och ${formatRounded(next.repaid)} amortering${fee > 0 ? `, ${formatRounded(fee)} avgift` : ""}` },
    { label: "Ränta kvar att betala", value: loan.done ? formatRounded(ahead.reduce((n, m) => n + m.interest, 0)) : "–", note: loan.done ? `Till och med ${label(loan.done).toLowerCase()}` : "Lånet har inget slutdatum" },
    { label: "Färdigbetalt", value: loan.done ? label(loan.done) : "Inget slut", note: loan.done ? `${ahead.length} ${ahead.length === 1 ? "månad" : "månader"} kvar` : loan.endless ? "Lånet amorteras inte" : "Avslutas med skuld kvar" },
  ];
  return (
    <>
      <Link href={readOnly ? periodHref("/lan", {}, { van: owner.username }) : "/lan"} className="inline-flex min-h-11 items-center gap-2 font-semibold text-muted hover:text-ink"><ArrowLeft className="size-4" />Alla lån</Link>
      <PageHeader title={loan.name}>{!readOnly && next.itemId && <ChangeLoan itemId={next.itemId} title={`${loan.name}, ${label(next).toLowerCase()}`} />}</PageHeader>
      <p className="-mt-3 mb-5 text-muted">{loanKindName(loan.kind)}, {loan.form}{loan.shared && ` · delas ${owner.id === me.id ? `med ${loan.shared.partner}` : "med dig"}`}{readOnly && `. Det här delar ${owner.name} med dig, så du kan inte ändra något.`}</p>
      <dl className="card grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => <div key={t.label}><dt className="text-muted">{t.label}</dt><dd className="num mt-1 font-display text-2xl font-semibold tracking-tight">{t.value}</dd><dd className="mt-1 text-sm text-muted">{t.note}</dd></div>)}
      </dl>
      <section aria-labelledby="tidslinje" className="card mt-5 min-w-0">
        <h2 id="tidslinje" className="mb-4 text-2xl">Tidslinje</h2>
        {ahead.length > 1 && <DebtChart data={ahead} events={events} />}
        {(events.length > 0 || end) && <ol className="mt-4 grid gap-2 border-t pt-4">{[...events, ...(end ? [end] : [])].map((e, i) => <li key={i} className="flex flex-wrap gap-x-4"><span className="min-w-36 font-semibold">{label(e)}</span><span className="text-muted">{e.text}</span></li>)}</ol>}
      </section>
      <section aria-labelledby="manader" className="card mt-5 min-w-0">
        <h2 id="manader" className="text-2xl">Månad för månad</h2>
        <p className="mt-1 mb-3 text-muted">{readOnly ? "Varje betalning, och vad som är kvar av lånet efter den." : "Välj en månad för att betala extra eller ändra räntan från den. Resten av lånet räknas om, och budgeten följer med."}{toIndex(loan.months.at(-1)!) > MAX_YEAR * 12 + 11 && !readOnly && ` Åren efter ${MAX_YEAR} går inte att ändra än.`}</p>
        <PlanTable months={loan.months} now={now} editName={readOnly ? undefined : loan.name} />
      </section>
    </>
  );
}
