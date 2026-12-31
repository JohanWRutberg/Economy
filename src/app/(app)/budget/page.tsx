import type { Metadata } from "next";
import { AddItem, CopyMonth, ItemList } from "@/components/budget/items";
import { AddLoan } from "@/components/budget/loan";
import { BudgetNote } from "@/components/budget/note";
import { PeriodNav } from "@/components/budget/period-nav";
import { SalaryCard } from "@/components/budget/salary-card";
import { YearTable } from "@/components/budget/year-table";
import { FriendBanner, NotShared, PageHeader, Tabs } from "@/components/shell/page";
import { toRows } from "@/lib/budget";
import { formatKr } from "@/lib/money";
import { MONTHS, periodFrom, periodHref, shift, today } from "@/lib/period";
import { listMunicipalities } from "@/lib/tax";
import { getYear } from "@/server/budget";
import { resolveOwner } from "@/server/friends";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Budget" };

export default async function BudgetPage({ searchParams }: PageProps<"/budget">) {
  const [me, params] = await Promise.all([requireUser(), searchParams]);
  const access = await resolveOwner(me, params.van, "budget");
  if (!access) return <NotShared />;
  const { owner, readOnly } = access;
  const now = today();
  const period = periodFrom(params, now);
  const van = readOnly ? owner.username : undefined;
  const yearView = params.vy === "ar";
  const months = await getYear(owner.id, period.year);
  const m = months[period.month - 1];

  const header = (
    <>
      {readOnly && <FriendBanner owner={owner} back={periodHref("/budget", period)} />}
      <PageHeader title={yearView ? `Budget ${period.year}` : `${MONTHS[period.month - 1]} ${period.year}`}>
        <Tabs label="Välj vy" items={[
          { label: "Månad", active: !yearView, href: periodHref("/budget", period, { van }) },
          { label: "År", active: yearView, href: periodHref("/budget", period, { van, vy: "ar" }) },
        ]} />
      </PageHeader>
      <div className="mb-5"><PeriodNav base="/budget" period={period} now={now} months={!yearView} extra={{ van, vy: yearView ? "ar" : undefined }} /></div>
    </>
  );

  if (yearView) {
    const previous = months.some((x) => x.expenses.length) ? null : (await getYear(owner.id, period.year - 1))[11];
    return (
      <>
        {header}
        <YearTable year={period.year} now={now} readOnly={readOnly} van={van} incomes={toRows(months, "INCOME")} expenses={toRows(months, "EXPENSE")}
          canCopy={Boolean(previous && previous.expenses.length + previous.incomes.length)}
          months={months.map(({ month, net, income, spent, left }) => ({ month, net, income, spent, left }))} />
      </>
    );
  }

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
            {m.expenses.length ? <ItemList items={m.expenses} readOnly={readOnly} /> : <p className="text-muted">{readOnly ? "Inga utgifter den här månaden." : "Lägg till hyra, lån, abonnemang och annat du betalar. Återkommande räkningar behöver du bara skriva in en gång."}</p>}
          </div>
          {!readOnly && <div className="mt-4 flex flex-wrap gap-2"><AddItem kind="EXPENSE" period={period} /><AddLoan period={period} />{!m.expenses.length && <CopyMonth period={{ year: period.year, month: period.month }} from={before} />}</div>}
        </section>
      </div>
    </>
  );
}
