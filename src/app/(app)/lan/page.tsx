import { ArrowRight, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { AddLoan } from "@/components/budget/loan";
import { WhoseBudget } from "@/components/budget/whose";
import { PlanViews } from "@/components/loans/plan-views";
import { LoanTimeline } from "@/components/loans/timeline";
import { NotShared, PageHeader } from "@/components/shell/page";
import { DebtChart } from "@/components/stats/charts";
import { buttonClass } from "@/components/ui/button";
import { Guilloche } from "@/components/ui/guilloche";
import { cn } from "@/lib/cn";
import { combinePlans, groupLoans, loanKindName, type PlanMonth } from "@/lib/loan";
import { formatKr, formatRate, formatRounded } from "@/lib/money";
import { isSame, label, MAX_YEAR, MONTHS, type Period, periodHref, toIndex, today } from "@/lib/period";
import { getYear } from "@/server/budget";
import { resolveBudget } from "@/server/friends";
import { getLoanPlans, type LoanOverview } from "@/server/loans";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Lån" };

const endText = (l: LoanOverview) => (l.done ? `Färdigbetalt ${label(l.done).toLowerCase()}` : l.endless ? "Amorteras inte" : "Avslutas med skuld kvar");

const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((n, x) => n + f(x), 0);
/** Amortering och ränta var för sig */
const parts = (list: PlanMonth[]) => ({ repaid: sum(list, (m) => m.repaid), interest: sum(list, (m) => m.interest), fee: sum(list, (m) => m.amount - m.interest - m.repaid), amount: sum(list, (m) => m.amount) });
/** Månaden då det sista av lånen är betalt, om alla har ett slut. */
const lastPayment = (loans: LoanOverview[]) => (loans.length && loans.every((l) => l.done) ? loans.map((l) => l.done!).reduce((a: Period, b) => (toIndex(b) > toIndex(a) ? b : a)) : null);

function PartsTable({ loans, now, title }: { loans: LoanOverview[]; now: Period; title?: string }) {
  // Det som redan är betalt den här månaden räknas inte som kvar.
  const left = loans.map((l) => l.months.filter((m) => toIndex(m) > toIndex(now) || (isSame(m, now) && !m.paid)));
  const nextYear = parts(left.flatMap((list, i) => list.filter((m) => toIndex(m) < toIndex(now) + (loans[i].months.some((x) => isSame(x, now) && x.paid) ? 13 : 12))));
  const whole = loans.some((l) => l.endless) ? null : parts(left.flat());
  const rows = [["repaid", "Amortering"], ["interest", "Ränta"], ...(nextYear.fee || whole?.fee ? [["fee", "Avgifter"] as const] : [])] as [keyof typeof nextYear, string][];
  const cell = cn("num pl-3 text-right font-semibold", !title && "sm:text-lg");
  return (
    <table className="w-full text-left">
      {title && <caption className="text-left text-lg font-semibold">{title}</caption>}
      <thead className="text-sm text-muted"><tr className="align-bottom"><th className="py-2 font-medium"><span className="sr-only">Del</span></th><th scope="col" className="py-2 pl-3 text-right font-medium">Kommande 12 månader</th>{whole && <th scope="col" className="py-2 pl-3 text-right font-medium">Tills allt är betalt</th>}</tr></thead>
      <tbody className="divide-y border-t">{rows.map(([key, name]) => <tr key={key}><th scope="row" className="py-3 font-medium">{name}</th><td className={cell}>{formatRounded(nextYear[key])}</td>{whole && <td className={cell}>{formatRounded(whole[key])}</td>}</tr>)}</tbody>
      <tfoot className="border-t-2 text-muted"><tr><th scope="row" className="py-3 font-medium">Totalt</th><td className="num pl-3 text-right">{formatRounded(nextYear.amount)}</td>{whole && <td className="num pl-3 text-right">{formatRounded(whole.amount)}</td>}</tr></tfoot>
    </table>
  );
}

export default async function LoansPage({ searchParams }: PageProps<"/lan">) {
  const [me, params] = await Promise.all([requireUser(), searchParams]);
  const view = await resolveBudget(me, params, "loans");
  if (!view) return <NotShared />;
  const now = today();
  const month = MONTHS[now.month - 1].toLowerCase();
  const together = view.kind === "together";
  const loans = (await Promise.all(view.people.map(async (p) => (await getLoanPlans(p.id, me.id)).map((l) => ({ ...l, who: together ? p.short : undefined }))))).flat().sort((a, b) => b.debt - a.debt);
  // Lån som någon annan har lagt in och delar med mig. De räknas hos den som äger dem.
  const received = view.kind === "mine" ? (await getYear(me.id, now.year, me.id))[now.month - 1].expenses.filter((e) => e.loanId && e.shared && !e.shared.mine) : [];

  const full = loans.filter((l) => !l.limited);
  const debt = sum(full, (l) => l.debt);
  const due = full.filter((l) => isSame(l.next, now));
  const limited = loans.filter((l) => l.limited);
  const months = combinePlans(full.map((l) => l.months));
  const ahead = months.filter((m) => toIndex(m) >= toIndex(now));
  const endless = full.find((l) => l.endless);
  const groups = groupLoans(loans);
  // Summorna per grupp. Har man bara en sorts lån räcker totalen.
  const sums = groupLoans(full).map((g) => ({ ...g, debt: sum(g.loans, (l) => l.debt), last: lastPayment(g.loans), months: combinePlans(g.loans.map((l) => l.months)) }));
  const split = sums.length > 1;
  const last = lastPayment(full);
  const thisMonth = parts(ahead.filter((m) => isSame(m, now)));
  const facts = [
    { label: `Att betala i ${month}`, value: formatRounded(sum(due, (l) => l.payment)) },
    { label: `Amortering i ${month}`, value: formatRounded(thisMonth.repaid) },
    { label: `Ränta i ${month}`, value: formatRounded(thisMonth.interest) },
    ...(thisMonth.fee ? [{ label: `Avgifter i ${month}`, value: formatRounded(thisMonth.fee) }] : []),
    { label: full.length > 1 ? "Alla lån är betalda" : "Lånet är betalt", value: last ? label(last).toLowerCase() : "Inget slutdatum" },
  ];

  return (
    <>
      <WhoseBudget meId={me.id} view={view} base="/lan" period={{}} what="loans" />
      <PageHeader title="Lån">{!view.readOnly && loans.length > 0 && <AddLoan period={now} />}</PageHeader>
      {!loans.length ? (
        <div className="card max-w-xl">
          <h2 className="text-xl">Inga lån</h2>
          <p className="mt-2 mb-5 text-muted">{view.readOnly ? "Det finns inga pågående lån här." : "Lägg in bolån, billån, kreditkort och avbetalningar. Du ser vad som är kvar att betala varje månad, och betalningarna läggs in bland dina utgifter i budgeten."}</p>
          {!view.readOnly && <AddLoan period={now} />}
        </div>
      ) : (
        <>
          {full.length > 0 && <section aria-label="Kvar att betala" className="on-note relative overflow-hidden rounded-[1.75rem] bg-note p-6 text-note-ink sm:p-8">
            <Guilloche className="absolute -top-40 -right-40 w-96 opacity-30 sm:-top-56 sm:-right-32 sm:w-[34rem]" />
            <div className="relative">
              <h2 className="font-sans text-base font-medium tracking-normal text-note-muted">Kvar att betala på {full.length === 1 ? "lånet" : `${full.length} lån`}</h2>
              <p className="num mt-1 font-display text-5xl leading-none font-semibold tracking-tight sm:text-7xl">{formatRounded(debt)}</p>
              {split && <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3">{sums.map((g) => <div key={g.id}><dt className="font-semibold">{g.name}</dt><dd className="num font-display text-2xl font-semibold tracking-tight sm:text-3xl">{formatRounded(g.debt)}</dd><dd className="text-note-muted">{g.last ? `Klart ${label(g.last).toLowerCase()}` : "Inget slutdatum"}</dd></div>)}</dl>}
              <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-3">{facts.map((f) => <div key={f.label}><dt className="text-note-muted">{f.label}</dt><dd className="num text-lg font-semibold">{f.value}</dd></div>)}</dl>
              {!view.readOnly && <p className="mt-5 text-note-muted">Betalningarna ligger bland dina utgifter i budgeten, varje månad. <Link href={periodHref("/budget", now)} className="inline-flex items-center gap-1 font-semibold text-note-ink underline underline-offset-4">Öppna {month}<ArrowRight className="size-4" /></Link></p>}
            </div>
          </section>}

          {full.length > 0 && <section aria-labelledby="delar" className="card mt-5">
            <h2 id="delar" className="text-2xl">Amortering och ränta</h2>
            <p className="mt-1 text-muted">{together ? "Det ni har" : view.readOnly ? "Det som är" : "Det du har"} kvar att betala{full.length > 1 && !split ? " på alla lån ihop" : ""}.</p>
            {split ? (
              <div className="mt-5 grid gap-x-10 gap-y-8 lg:grid-cols-3">
                {sums.map((g) => <PartsTable key={g.id} title={g.name} loans={g.loans} now={now} />)}
                <PartsTable title="Alla lån" loans={full} now={now} />
              </div>
            ) : <div className="mt-3"><PartsTable loans={full} now={now} /></div>}
            {endless && <p className="mt-2 text-sm text-muted">{endless.name} har inget slutdatum, så räntan går inte att räkna ihop ända till slutet.</p>}
          </section>}

          <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
            <section aria-labelledby="lanen" className="card min-w-0">
              <h2 id="lanen" className="text-2xl">{loans.length === 1 ? "Lånet" : "Lånen"}</h2>
              {groups.map((g) => (
                <Fragment key={g.id}>
                  {groups.length > 1 && <h3 className="mt-5 flex justify-between gap-3 border-b pb-2 font-sans text-base font-semibold tracking-normal"><span>{g.name}</span>{split && <span className="num pr-8">{formatRounded(sums.find((s) => s.id === g.id)!.debt)}</span>}</h3>}
                  <ul className="mt-2 divide-y">
                    {g.loans.map((l) => {
                      const body = (
                        <>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{l.name}{l.who && <span className="font-normal text-muted"> · {l.who}</span>}</span>
                            <span className="block text-sm text-muted">{loanKindName(l.kind)}, {l.form} · <span className="num">{formatRate(l.rate)}</span></span>
                            <span className="block text-sm text-muted">{endText(l)}</span>
                            {l.shared && <span className="block text-sm text-muted">Delas med {l.shared.partner}{view.kind === "mine" && <>, din del är <span className="num">{formatKr(l.shared.part)}</span></>}</span>}
                          </span>
                          {l.limited ? <span className="max-w-40 text-right"><span className="num block font-semibold">{formatRounded(l.payment)}</span><span className="block text-sm text-muted">är den egna delen i {month}. Lånet delas, så skulden visas inte.</span></span> : <span className="text-right"><span className="num block font-semibold">{formatRounded(l.debt)}</span>{isSame(l.next, now) ? <span className="block text-sm text-muted"><span className="num">{formatRounded(l.payment)}</span> i {month}</span> : <span className="block text-sm text-muted">börjar {label(l.next).toLowerCase()}</span>}</span>}
                        </>
                      );
                      return <li key={l.id}>{l.limited ? <div className="flex items-center gap-3 py-3 pr-8">{body}</div> : <Link href={`/lan/${l.id}`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-sunken">{body}<ChevronRight className="size-5 shrink-0 text-muted" aria-hidden /></Link>}</li>;
                    })}
                  </ul>
                </Fragment>
              ))}
            </section>
            <section aria-labelledby="tidslinje" className="card min-w-0">
              <h2 id="tidslinje" className="mb-4 text-2xl">Tidslinje</h2>
              <LoanTimeline now={now} groups={groups.map((g) => ({ name: groups.length > 1 ? g.name : undefined, loans: g.loans.map((l) => ({ id: l.id, name: l.name, who: l.who, start: l.next, done: l.done, end: endText(l), href: l.limited ? undefined : `/lan/${l.id}` })) }))} />
            </section>
          </div>

          {ahead.length > 1 && (
            <section aria-labelledby="skulden" className="card mt-5 min-w-0">
              <h2 id="skulden" className="mb-4 text-2xl">Så minskar skulden</h2>
              <div className={cn("grid gap-6", split && "lg:grid-cols-2")}>
                {sums.map((g) => <div key={g.id} className="min-w-0">{split && <h3 className="mb-3 font-sans text-base font-semibold tracking-normal">{g.name}</h3>}<DebtChart data={g.months.filter((m) => toIndex(m) >= toIndex(now))} /></div>)}
              </div>
            </section>
          )}
          {ahead.length > 0 && (
            <section aria-labelledby="manader" className="card mt-5 min-w-0">
              <h2 id="manader" className="text-2xl">Månad för månad</h2>
              <p className="mt-1 mb-3 text-muted">{full.length > 1 ? `${split ? "Alla lån ihopräknade, eller en sort i taget" : "Alla lån ihopräknade"}. Öppna ett lån för att se det för sig` : "Öppna lånet"}{view.readOnly ? "." : full.length > 1 ? " och ändra ränta eller betala extra." : " för att ändra ränta eller betala extra."}{endless && ` Visas till och med ${MAX_YEAR}, eftersom ${endless.name} inte har något slutdatum.`}{limited.length > 0 && ` ${limited.map((l) => l.name).join(", ")} räknas inte med här.`}</p>
              <PlanViews now={now} views={[{ id: "all", name: "Alla lån", months }, ...(split ? sums : []).map(({ id, name, months }) => ({ id, name, months }))]} />
            </section>
          )}
        </>
      )}
      {received.length > 0 && (
        <section aria-labelledby="delade" className="card mt-5">
          <h2 id="delade" className="text-xl">Delas med dig</h2>
          <ul className="mt-2 divide-y">{received.map((e) => <li key={e.id} className="flex flex-wrap items-center gap-3 py-3"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{e.name}</span><span className="text-sm text-muted">{e.shared!.partner} äger lånet. Din del i {month} är <span className="num">{formatKr(e.amount)}</span></span></span><Link href={`/lan/${e.loanId}`} className={buttonClass("soft", "min-h-10 px-4")}>Visa</Link></li>)}</ul>
        </section>
      )}
    </>
  );
}
