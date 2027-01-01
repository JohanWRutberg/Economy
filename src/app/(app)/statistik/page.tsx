import type { Metadata } from "next";
import Link from "next/link";
import { PeriodNav } from "@/components/budget/period-nav";
import { WhoseBudget } from "@/components/budget/whose";
import { NotShared, PageHeader } from "@/components/shell/page";
import { CategoryChart, InOutChart, SavingsChart, type StatMonth } from "@/components/stats/charts";
import { buttonClass } from "@/components/ui/button";
import { toRows } from "@/lib/budget";
import { categoryName, EXPENSE_CATEGORIES } from "@/lib/categories";
import { groupLoans } from "@/lib/loan";
import { formatRounded } from "@/lib/money";
import { label, MONTHS, periodFrom, periodHref, today } from "@/lib/period";
import { getViewYear } from "@/server/budget";
import { getLoans, hiddenLoans } from "@/server/loans";
import { resolveBudget } from "@/server/friends";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Statistik" };

export default async function StatsPage({ searchParams }: PageProps<"/statistik">) {
  const [me, params] = await Promise.all([requireUser(), searchParams]);
  const view = await resolveBudget(me, params);
  if (!view) return <NotShared />;
  const { readOnly, extra } = view;
  const together = view.kind === "together";
  const now = today();
  const { year } = periodFrom(params, now);
  const [{ months }, { months: before }, loans, hidden] = await Promise.all([
    getViewYear(view, year),
    getViewYear(view, year - 1),
    Promise.all(view.people.map(async (p) => (await getLoans(p.id, year, me.id)).map((l) => ({ ...l, who: p.short })))).then((l) => l.flat().sort((a, b) => b.debt - a.debt)),
    Promise.all(view.people.map((p) => hiddenLoans(p.id, me.id))).then((sets) => sets.some((h) => h.size > 0)),
  ]);

  const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((n, m) => n + f(m), 0);
  const groups = groupLoans(loans);
  const income = sum(months, (m) => m.income);
  const spent = sum(months, (m) => m.spent);
  const tax = sum(months, (m) => m.tax);
  const gross = sum(months, (m) => m.gross);
  const left = income - spent;
  const spentBefore = sum(before, (m) => m.spent);
  const filled = months.filter((m) => m.income || m.spent);
  const data: StatMonth[] = months.map((m, i) => ({ month: m.month, income: m.income, spent: m.spent, left: m.left, byCategory: m.byCategory, total: sum(months.slice(0, i + 1), (x) => x.left) }));
  const categories = EXPENSE_CATEGORIES.map((c) => ({ ...c, value: sum(months, (m) => m.byCategory[c.id]) })).filter((c) => c.value).sort((a, b) => b.value - a.value);
  const biggest = toRows(months, "EXPENSE").sort((a, b) => b.total - a.total).slice(0, 5);
  const tightest = filled.length ? filled.reduce((a, b) => (b.left < a.left ? b : a)) : null;
  const percent = (part: number, whole: number) => `${Math.round((part / whole) * 100)} %`;

  const tiles = [
    { label: "Kvar över året", value: formatRounded(left), note: income > 0 ? `${percent(left, income)} av inkomsterna` : "" },
    { label: "Kvar i snitt per månad", value: formatRounded(filled.length ? left / filled.length : 0), note: tightest ? `Minst i ${MONTHS[tightest.month - 1].toLowerCase()}: ${formatRounded(tightest.left)}` : "" },
    { label: "Utgifter", value: formatRounded(spent), note: !spentBefore ? "" : spent === spentBefore ? `Lika mycket som ${year - 1}` : `${formatRounded(Math.abs(spent - spentBefore))} ${spent >= spentBefore ? "mer" : "mindre"} än ${year - 1}` },
    { label: "Skatt på lönen", value: formatRounded(tax), note: gross ? `${percent(tax, gross)} av bruttolönen` : "" },
  ];

  return (
    <>
      <WhoseBudget meId={me.id} view={view} base="/statistik" period={{ year }} />
      <PageHeader title={`Statistik ${year}`}><PeriodNav base="/statistik" period={{ year, month: now.month }} now={now} months={false} extra={extra} /></PageHeader>
      {!filled.length ? (
        <div className="card max-w-xl"><h2 className="text-xl">Inget att visa för {year}</h2><p className="mt-2 mb-5 text-muted">Diagrammen fylls i när det finns inkomster eller utgifter i budgeten.</p>{!readOnly && <Link href={periodHref("/budget", { year, month: now.month })} className={buttonClass()}>Öppna budgeten</Link>}</div>
      ) : (
        <div className="grid gap-5">
          <dl className="card grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
            {tiles.map((t) => <div key={t.label}><dt className="text-muted">{t.label}</dt><dd className="num mt-1 font-display text-3xl font-semibold tracking-tight">{t.value}</dd><dd className="mt-1 text-sm text-muted">{t.note}</dd></div>)}
          </dl>
          <div className="grid gap-5 lg:grid-cols-2">
            <section aria-labelledby="s1" className="card min-w-0"><h2 id="s1" className="mb-4 text-xl">In och ut varje månad</h2><InOutChart data={data} /></section>
            <section aria-labelledby="s2" className="card min-w-0"><h2 id="s2" className="mb-4 text-xl">Vart pengarna går</h2><CategoryChart data={data} /></section>
          </div>
          <div className="grid items-start gap-5 lg:grid-cols-[7fr_5fr]">
            <section aria-labelledby="s3" className="card min-w-0"><h2 id="s3" className="text-xl">Så växer det som blir över</h2><p className="mb-4 text-muted">Om {together ? "ni" : "du"} sparar allt som är kvar varje månad.</p><SavingsChart data={data} /></section>
            <section aria-labelledby="s4" className="card">
              <h2 id="s4" className="mb-3 text-xl">Största utgifterna</h2>
              <ol className="grid gap-3">
                {biggest.map((b) => (
                  <li key={b.seriesId}>
                    <div className="flex justify-between gap-3"><span className="truncate font-medium">{b.name}{b.who && <span className="font-normal text-muted"> · {b.who}</span>}</span><span className="num font-semibold">{formatRounded(b.total)}</span></div>
                    <div className="mt-1 h-2 rounded-full bg-sunken"><div className="h-full rounded-full" title={categoryName(b.category)} style={{ width: `${(b.total / biggest[0].total) * 100}%`, background: `var(--cat-${b.category})` }} /></div>
                  </li>
                ))}
              </ol>
            </section>
          </div>
          {loans.length > 0 && (
            <section aria-labelledby="s5" className="card min-w-0">
              <h2 id="s5" className="mb-2 text-xl">{readOnly ? "Lån" : "Dina lån"}</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="text-sm text-muted"><tr><th className="py-2 pr-4 font-medium">Långivare</th><th className="px-4 text-right font-medium">Skuld efter {year}</th><th className="px-4 text-right font-medium">Ränta {year}</th><th className="pl-4 text-right font-medium">Färdigbetalt</th></tr></thead>
                  {groups.map((g) => (
                    <tbody key={g.id} className="divide-y border-t">
                      {groups.length > 1 && <tr className="bg-sunken"><th scope="rowgroup" className="py-2 pr-4 pl-2 font-semibold">{g.name}</th><td className="num px-4 text-right font-semibold">{formatRounded(sum(g.loans, (l) => l.debt))}</td><td className="num px-4 text-right font-semibold">{formatRounded(sum(g.loans, (l) => l.interest))}</td><td /></tr>}
                      {g.loans.map((l) => <tr key={l.id}><th scope="row" className="py-3 pr-4 font-medium">{l.name}{together && <span className="font-normal text-muted"> · {l.who}</span>}</th><td className="num px-4 text-right font-semibold">{formatRounded(l.debt)}</td><td className="num px-4 text-right">{formatRounded(l.interest)}</td><td className="pl-4 text-right whitespace-nowrap">{l.done ? label(l.done).toLowerCase() : "Efter 2045"}</td></tr>)}
                    </tbody>
                  ))}
                  {loans.length > 1 && <tfoot className="border-t font-semibold"><tr><th scope="row" className="py-3 pr-4">Totalt</th><td className="num px-4 text-right">{formatRounded(loans.reduce((n, l) => n + l.debt, 0))}</td><td className="num px-4 text-right">{formatRounded(loans.reduce((n, l) => n + l.interest, 0))}</td><td /></tr></tfoot>}
                </table>
              </div>
              {hidden && <p className="mt-3 text-sm text-muted">Lån som delas med någon annan räknas inte med här.</p>}
            </section>
          )}
          <details className="card min-w-0">
            <summary className="font-semibold">Visa siffrorna som tabell</summary>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left">
                <thead className="text-sm text-muted"><tr><th className="py-2 pr-4 font-medium">Månad</th><th className="px-4 text-right font-medium">Inkomster</th>{categories.map((c) => <th key={c.id} className="px-4 text-right font-medium">{c.name}</th>)}<th className="px-4 text-right font-medium">Utgifter</th><th className="pl-4 text-right font-medium">Kvar</th></tr></thead>
                <tbody className="divide-y">{months.map((m) => <tr key={m.month}><th scope="row" className="py-2 pr-4 font-medium">{MONTHS[m.month - 1]}</th><td className="num px-4 text-right">{formatRounded(m.income)}</td>{categories.map((c) => <td key={c.id} className="num px-4 text-right">{formatRounded(m.byCategory[c.id])}</td>)}<td className="num px-4 text-right">{formatRounded(m.spent)}</td><td className="num pl-4 text-right font-semibold">{formatRounded(m.left)}</td></tr>)}</tbody>
              </table>
            </div>
          </details>
        </div>
      )}
    </>
  );
}
