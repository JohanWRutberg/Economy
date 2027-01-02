import type { Metadata } from "next";
import { Suspense } from "react";
import { AddItem, CopyMonth, ItemList } from "@/components/budget/items";
import { AddLoan } from "@/components/budget/loan";
import { MissingItems } from "@/components/budget/fill-item";
import { DecadeTable } from "@/components/budget/decade-table";
import { BudgetNote } from "@/components/budget/note";
import { PeriodNav } from "@/components/budget/period-nav";
import { RollAll } from "@/components/budget/roll-forward";
import { SalaryCard } from "@/components/budget/salary-card";
import { TogetherMonth } from "@/components/budget/together";
import { WhoseBudget } from "@/components/budget/whose";
import { WishBar } from "@/components/budget/wish";
import { WishMonth } from "@/components/budget/wish-month";
import { YearChange } from "@/components/budget/year-change";
import { YearTable } from "@/components/budget/year-table";
import { NotShared, PageHeader, Tabs } from "@/components/shell/page";
import { isNet } from "@/lib/raise";
import { type MonthSummary, salaryRows, toRows } from "@/lib/budget";
import { toWishRows } from "@/lib/wish";
import { formatKr } from "@/lib/money";
import { MONTHS, periodFrom, periodHref, shift, today } from "@/lib/period";
import { yearsAhead } from "@/lib/repeat";
import { listMunicipalities, taxYearFor } from "@/lib/tax";
import { getPartners, getRollable, getViewYear, getWishState, getYearPartners } from "@/server/budget";
import { type BudgetView, resolveBudget } from "@/server/friends";
import { requireUser } from "@/server/session";

/** Det årsvyn behöver av varje månad */
const short = ({ month, income, spent, left }: MonthSummary) => ({ month, income, spent, left });

export const metadata: Metadata = { title: "Budget" };

/** Ett år per rad under årets tabell, så att man ser vart det är på väg. */
async function Decade({ view, years, current, wish, extra }: { view: BudgetView; years: number[]; current: number; wish: boolean; extra: Record<string, string | undefined> }) {
  const [all, real] = await Promise.all([Promise.all(years.map((y) => getViewYear(view, y, wish ? "wish" : "real"))), wish ? Promise.all(years.map((y) => getViewYear(view, y))) : undefined]);
  const last = years.at(-1)!;
  const taxYear = taxYearFor(last).year;
  return (
    <section aria-labelledby="tio" className="card mt-5 min-w-0">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div><h2 id="tio" className="text-2xl">Tio år framåt</h2><p className="mt-1 max-w-prose text-muted">En uppskattning utifrån det som är inlagt. Räkningar som slutar tidigare saknas i åren efter. {taxYear < last && `Skatten räknas med ${taxYear} års tabeller.`}</p></div>
        {!view.readOnly && !wish && <RollAll />}
      </div>
      <DecadeTable years={all.map((y) => y.months)} real={real?.map((y) => y.months)} current={current} extra={extra} />
    </section>
  );
}

export default async function BudgetPage({ searchParams }: PageProps<"/budget">) {
  const [me, params] = await Promise.all([requireUser(), searchParams]);
  const view = await resolveBudget(me, params);
  if (!view) return <NotShared />;
  const { readOnly } = view;
  const wish = params.plan === "onskad";
  const plan = wish ? "onskad" : undefined;
  const extra = { ...view.extra, plan };
  const now = today();
  const period = periodFrom(params, now);
  const yearView = params.vy === "ar";
  const vy = yearView ? "ar" : undefined;
  const years = yearsAhead(now.year);
  const [{ months, people }, real, before, state] = await Promise.all([
    getViewYear(view, period.year, wish ? "wish" : "real"),
    wish ? getViewYear(view, period.year, "mirror") : null,
    yearView ? getViewYear(view, period.year - 1, wish ? "wish" : "real") : null,
    // Knapparna finns bara i ens egen budget. En väns ändringar syns i beloppen.
    wish && !readOnly ? getWishState(me.id) : { changed: [], added: [], ends: {}, canUndo: false, canRedo: false },
  ]);
  const m = months[period.month - 1];

  const header = (
    <>
      <WhoseBudget meId={me.id} view={view} base="/budget" period={period} vy={vy} plan={plan} />
      <PageHeader title={yearView ? `Budget ${period.year}` : `${MONTHS[period.month - 1]} ${period.year}`}>
        <div className="flex flex-wrap gap-3">
          <Tabs label="Välj budget" items={[
            { label: "Verklig budget", active: !wish, href: periodHref("/budget", period, { ...view.extra, vy }) },
            { label: "Önskad budget", active: wish, href: periodHref("/budget", period, { ...view.extra, vy, plan: "onskad" }) },
          ]} />
          <Tabs label="Välj vy" items={[
            { label: "Månad", active: !vy, href: periodHref("/budget", period, extra) },
            { label: "År", active: yearView, href: periodHref("/budget", period, { ...extra, vy: "ar" }) },
          ]} />
        </div>
      </PageHeader>
      <div className="mb-5"><PeriodNav base="/budget" period={period} now={now} months={!yearView} years={years} extra={{ ...extra, vy }} /></div>
      {wish && !readOnly && <WishBar state={state} />}
    </>
  );

  if (before) {
    const december = before.months[11];
    const salaries = (y: typeof before) => (wish ? toRows(y.months, "INCOME").filter(isNet) : salaryRows(y.people));
    const mine = !readOnly && !wish;
    const [rollable, partners] = mine ? await Promise.all([getRollable(me.id, years.at(-1)!), getYearPartners(me.id, period.year)]) : [[], []];
    const tools = mine ? { partners, salaries: months.map((x) => x.salaryRow), municipalities: listMunicipalities(period.year).map((x): [string, string] => [x.code, x.name]) } : undefined;
    return (
      <>
        {header}
        <YearChange key={JSON.stringify([period.year, extra])} year={period.year} now={{ months, salaries: salaries({ months, people }) }} before={{ months: before.months, salaries: salaries(before) }} />
        <YearTable tools={tools} year={period.year} now={now} readOnly={readOnly} extra={extra} rollable={rollable} wish={real ? { state, real: real.months.map(short) } : undefined}
          incomes={real ? toWishRows(months, real.months, "INCOME") : [...salaryRows(people), ...toRows(months, "INCOME")]} expenses={real ? toWishRows(months, real.months, "EXPENSE") : toRows(months, "EXPENSE")}
          canCopy={!wish && december.expenses.length + december.incomes.length > 0}
          months={months.map(short)} />
        <Suspense fallback={<p role="status" className="card mt-5 text-muted">Räknar på tio år …</p>}><Decade view={view} years={years} current={period.year} wish={wish} extra={extra} /></Suspense>
      </>
    );
  }

  if (view.kind === "together") return <>{header}<TogetherMonth month={m} people={people.map((p) => ({ id: p.id, who: p.who, month: p.months[period.month - 1] }))} real={real?.months[period.month - 1]} /></>;
  if (real) return <>{header}<WishMonth month={m} real={real.months[period.month - 1]} incomes={toWishRows(months, real.months, "INCOME")} expenses={toWishRows(months, real.months, "EXPENSE")} state={state} readOnly={readOnly} /></>;

  const partners = readOnly ? [] : await getPartners(me.id, period);
  const municipalities = readOnly ? [] : listMunicipalities(period.year).map((x): [string, string] => [x.code, x.name]);
  const lastMonth = MONTHS[shift(period, -1).month - 1].toLowerCase();
  const unpaid = m.spent - m.paid;
  return (
    <>
      {header}
      <BudgetNote month={m} />
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[5fr_7fr]">
        <section aria-labelledby="in" className="card grid gap-6">
          <div className="flex items-baseline justify-between gap-3"><h2 id="in" className="text-2xl">Inkomster</h2><p className="num text-lg font-semibold">{formatKr(m.income)}</p></div>
          <SalaryCard key={`${period.year}-${period.month}`} period={period} salary={m.salary} row={m.salaryRow} raise={m.raise} municipalities={municipalities} readOnly={readOnly} />
          <div>
            <h3 className="mb-1 text-lg">Övriga inkomster</h3>
            {m.incomes.length ? <ItemList items={m.incomes} readOnly={readOnly} /> : <p className="text-muted">{readOnly ? "Inga övriga inkomster." : "Bidrag, extrajobb, någon som swishar sin del. Skriv det du får efter skatt."}</p>}
            {!readOnly && <MissingItems rows={toRows(months, "INCOME")} period={{ year: period.year, month: period.month }} />}
            {!readOnly && <div className="mt-3"><AddItem kind="INCOME" period={period} /></div>}
          </div>
        </section>
        <section aria-labelledby="ut" className="card">
          <div className="flex items-baseline justify-between gap-3"><h2 id="ut" className="text-2xl">Utgifter</h2><p className="num text-lg font-semibold">{formatKr(m.spent)}</p></div>
          {m.expenses.length > 0 && <p className="mt-1 text-muted">{unpaid ? <>Kvar att betala: <span className="num font-semibold text-ink">{formatKr(unpaid)}</span></> : "Allt är betalt den här månaden."}</p>}
          <div className="mt-4">
            {m.expenses.length ? <ItemList items={m.expenses} readOnly={readOnly} partners={partners} /> : <p className="text-muted">{readOnly ? "Inga utgifter den här månaden." : "Lägg till hyra, lån, abonnemang och annat du betalar. Återkommande räkningar behöver du bara skriva in en gång."}</p>}
          </div>
          {!readOnly && <MissingItems rows={toRows(months, "EXPENSE")} period={{ year: period.year, month: period.month }} />}
          {!readOnly && <div className="mt-4 flex flex-wrap gap-2"><AddItem kind="EXPENSE" period={period} partners={partners} /><AddLoan period={period} />{!m.expenses.length && <CopyMonth period={{ year: period.year, month: period.month }} from={lastMonth} />}</div>}
        </section>
      </div>
    </>
  );
}
