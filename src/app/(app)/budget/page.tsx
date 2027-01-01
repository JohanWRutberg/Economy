import type { Metadata } from "next";
import { Suspense } from "react";
import { AddItem, CopyMonth, ItemList } from "@/components/budget/items";
import { AddLoan } from "@/components/budget/loan";
import { DecadeTable } from "@/components/budget/decade-table";
import { BudgetNote } from "@/components/budget/note";
import { PeriodNav } from "@/components/budget/period-nav";
import { RollAll } from "@/components/budget/roll-forward";
import { SalaryCard } from "@/components/budget/salary-card";
import { TogetherMonth } from "@/components/budget/together";
import { WhoseBudget } from "@/components/budget/whose";
import { YearTable } from "@/components/budget/year-table";
import { NotShared, PageHeader, Tabs } from "@/components/shell/page";
import { toRows } from "@/lib/budget";
import { formatKr } from "@/lib/money";
import { MONTHS, periodFrom, periodHref, shift, today } from "@/lib/period";
import { yearsAhead } from "@/lib/repeat";
import { listMunicipalities, taxYearFor } from "@/lib/tax";
import { getPartners, getRollable, getViewYear } from "@/server/budget";
import { type BudgetView, resolveBudget } from "@/server/friends";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Budget" };

/** Ett år per rad under årets tabell, så att man ser vart det är på väg. */
async function Decade({ view, years, current }: { view: BudgetView; years: number[]; current: number }) {
  const all = await Promise.all(years.map((y) => getViewYear(view, y)));
  const last = years.at(-1)!;
  const taxYear = taxYearFor(last).year;
  return (
    <section aria-labelledby="tio" className="card mt-5 min-w-0">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div><h2 id="tio" className="text-2xl">Tio år framåt</h2><p className="mt-1 max-w-prose text-muted">En uppskattning utifrån det som är inlagt. Räkningar som slutar tidigare saknas i åren efter. {taxYear < last && `Skatten räknas med ${taxYear} års tabeller.`}</p></div>
        {!view.readOnly && <RollAll />}
      </div>
      <DecadeTable years={all.map((y) => y.months)} current={current} extra={view.extra} />
    </section>
  );
}

export default async function BudgetPage({ searchParams }: PageProps<"/budget">) {
  const [me, params] = await Promise.all([requireUser(), searchParams]);
  const view = await resolveBudget(me, params);
  if (!view) return <NotShared />;
  const { readOnly, extra } = view;
  const now = today();
  const period = periodFrom(params, now);
  const yearView = params.vy === "ar";
  const vy = yearView ? "ar" : undefined;
  const years = yearsAhead(now.year);
  const { months, people } = await getViewYear(view, period.year);
  const m = months[period.month - 1];

  const header = (
    <>
      <WhoseBudget meId={me.id} view={view} base="/budget" period={period} vy={vy} />
      <PageHeader title={yearView ? `Budget ${period.year}` : `${MONTHS[period.month - 1]} ${period.year}`}>
        <Tabs label="Välj vy" items={[
          { label: "Månad", active: !vy, href: periodHref("/budget", period, extra) },
          { label: "År", active: yearView, href: periodHref("/budget", period, { ...extra, vy: "ar" }) },
        ]} />
      </PageHeader>
      <div className="mb-5"><PeriodNav base="/budget" period={period} now={now} months={!yearView} years={years} extra={{ ...extra, vy }} /></div>
    </>
  );

  if (yearView) {
    const previous = months.some((x) => x.expenses.length) ? null : (await getViewYear(view, period.year - 1)).months[11];
    const rollable = readOnly ? [] : await getRollable(me.id, years.at(-1)!);
    return (
      <>
        {header}
        <YearTable year={period.year} now={now} readOnly={readOnly} extra={extra} rollable={rollable} incomes={toRows(months, "INCOME")} expenses={toRows(months, "EXPENSE")}
          canCopy={Boolean(previous && previous.expenses.length + previous.incomes.length)}
          months={months.map(({ month, net, income, spent, left }) => ({ month, net, income, spent, left }))} />
        <Suspense fallback={<p role="status" className="card mt-5 text-muted">Räknar på tio år …</p>}><Decade view={view} years={years} current={period.year} /></Suspense>
      </>
    );
  }

  if (view.kind === "together") return <>{header}<TogetherMonth month={m} people={people.map((p) => ({ id: p.id, who: p.who, month: p.months[period.month - 1] }))} /></>;

  const partners = readOnly ? [] : await getPartners(me.id, period);
  const municipalities = readOnly ? [] : listMunicipalities(period.year).map((x): [string, string] => [x.code, x.name]);
  const before = MONTHS[shift(period, -1).month - 1].toLowerCase();
  const unpaid = m.spent - m.paid;
  return (
    <>
      {header}
      <BudgetNote month={m} />
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[5fr_7fr]">
        <section aria-labelledby="in" className="card grid gap-6">
          <div className="flex items-baseline justify-between gap-3"><h2 id="in" className="text-2xl">Inkomster</h2><p className="num text-lg font-semibold">{formatKr(m.income)}</p></div>
          <SalaryCard key={`${period.year}-${period.month}`} period={period} salary={m.salary} row={m.salaryRow} municipalities={municipalities} readOnly={readOnly} />
          <div>
            <h3 className="mb-1 text-lg">Övriga inkomster</h3>
            {m.incomes.length ? <ItemList items={m.incomes} readOnly={readOnly} /> : <p className="text-muted">{readOnly ? "Inga övriga inkomster." : "Bidrag, extrajobb, någon som swishar sin del. Skriv det du får efter skatt."}</p>}
            {!readOnly && <div className="mt-3"><AddItem kind="INCOME" period={period} /></div>}
          </div>
        </section>
        <section aria-labelledby="ut" className="card">
          <div className="flex items-baseline justify-between gap-3"><h2 id="ut" className="text-2xl">Utgifter</h2><p className="num text-lg font-semibold">{formatKr(m.spent)}</p></div>
          {m.expenses.length > 0 && <p className="mt-1 text-muted">{unpaid ? <>Kvar att betala: <span className="num font-semibold text-ink">{formatKr(unpaid)}</span></> : "Allt är betalt den här månaden."}</p>}
          <div className="mt-4">
            {m.expenses.length ? <ItemList items={m.expenses} readOnly={readOnly} partners={partners} /> : <p className="text-muted">{readOnly ? "Inga utgifter den här månaden." : "Lägg till hyra, lån, abonnemang och annat du betalar. Återkommande räkningar behöver du bara skriva in en gång."}</p>}
          </div>
          {!readOnly && <div className="mt-4 flex flex-wrap gap-2"><AddItem kind="EXPENSE" period={period} partners={partners} /><AddLoan period={period} />{!m.expenses.length && <CopyMonth period={{ year: period.year, month: period.month }} from={before} />}</div>}
        </section>
      </div>
    </>
  );
}
