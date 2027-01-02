import type { MonthSummary } from "@/lib/budget";
import { cn } from "@/lib/cn";
import { formatKr, formatNumber, formatRounded } from "@/lib/money";
import { raiseText } from "@/lib/raise";
import { owedTo } from "@/lib/split";
import { ItemList } from "./items";
import { BudgetNote } from "./note";
import { WishNote } from "./wish-month";

type Person = { id: string; who: string; month: MonthSummary };

/** Det som kommer in, med bruttolönen i smått under. */
const Income = ({ month: m }: { month: MonthSummary }) => <>{formatRounded(m.income)}{m.gross > 0 && <span className="block text-sm font-normal text-muted">{formatNumber(m.gross)} brutto</span>}</>;

/** En månad för två: helheten först, sedan vem som står för vad. */
export function TogetherMonth({ month: m, people, real }: { month: MonthSummary; people: Person[]; /** Den verkliga månaden, när det är den önskade budgeten som visas */ real?: MonthSummary }) {
  const salaries = people.filter((p) => p.month.net > 0);
  const unpaid = m.spent - m.paid;
  const [a, b] = people;
  const shared = a.month.expenses.some((e) => e.shared?.partnerId === b.id);
  // Den som lagt in en räkning betalar den. Resten jämnas ut med en enda överföring.
  const net = owedTo(a.month.expenses, b.id) - owedTo(b.month.expenses, a.id);
  const [payer, receiver] = net > 0 ? [a, b] : [b, a];
  const num = "num py-3 pl-3 text-right whitespace-nowrap sm:pl-6";
  return (
    <>
      {real ? <WishNote month={m} real={real} /> : <BudgetNote month={m} />}
      <section aria-labelledby="vem" className="card mt-5">
        <h2 id="vem" className="text-2xl">Vem står för vad</h2>
        <table className="mt-2 w-full text-left">
          <thead className="text-sm text-muted"><tr><th className="py-2 font-medium"><span className="sr-only">Person</span></th><th className="pl-3 text-right font-medium sm:pl-6">In</th><th className="pl-3 text-right font-medium sm:pl-6">Ut</th><th className="pl-3 text-right font-medium sm:pl-6">Kvar</th></tr></thead>
          <tbody className="divide-y">
            {people.map((p) => <tr key={p.who} className="align-baseline"><th scope="row" className="max-w-24 truncate py-3 font-medium sm:max-w-none">{p.who}</th><td className={num}><Income month={p.month} /></td><td className={num}>{formatRounded(p.month.spent)}</td><td className={cn(num, "font-semibold", p.month.left < 0 && "text-neg")}>{formatRounded(p.month.left)}</td></tr>)}
          </tbody>
          <tfoot className="border-t-2 font-semibold"><tr className="align-baseline"><th scope="row" className="py-3">Ihop</th><td className={num}><Income month={m} /></td><td className={num}>{formatRounded(m.spent)}</td><td className={cn(num, m.left < 0 ? "text-neg" : "text-pos")}>{formatRounded(m.left)}</td></tr></tfoot>
        </table>
        {shared ? (
          <div className="mt-3 rounded-2xl bg-sunken p-4">
            <p className="font-semibold">{net ? <>{payer.who} för över <span className="num">{formatKr(Math.abs(net))}</span> till {receiver.who}</> : "De gemensamma utgifterna är redan jämnt fördelade"}</p>
            <p className="mt-1 text-sm text-muted">Då är de gemensamma utgifterna utjämnade, om den som lagt in en räkning också betalar den. Skriv inte in överföringen i budgeten, den är redan inräknad.</p>
          </div>
        ) : <p className="mt-2 text-sm text-muted">Har ni en gemensam räkning? Lägg in den hos en av er och välj ”Dela med”, så räknas den bara en gång.</p>}
      </section>
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[5fr_7fr]">
        <section aria-labelledby="in" className="card min-w-0">
          <div className="flex items-baseline justify-between gap-3"><h2 id="in" className="text-2xl">Inkomster</h2><p className="num text-lg font-semibold">{formatKr(m.income)}</p></div>
          {salaries.length > 1 && <p className="mt-1 text-muted">Bruttolön ihop: <span className="num font-semibold text-ink">{formatKr(m.gross)}</span></p>}
          {salaries.length > 0 && <ul className="mt-4 divide-y">{salaries.map((p) => <li key={p.who} className="flex min-h-14 items-center gap-3 py-2"><span className="min-w-0 flex-1"><span className="block font-medium">Nettolön</span><span className="text-sm text-muted">{p.who} · <span className="num">{formatKr(p.month.gross)} brutto</span></span>{p.month.raise && <span className="block text-sm text-muted">{raiseText(p.month.raise)}</span>}</span><span className="num font-semibold">{formatKr(p.month.net)}</span></li>)}</ul>}
          {m.incomes.length > 0 && <div className={salaries.length ? "border-t" : "mt-4"}><ItemList items={m.incomes} readOnly /></div>}
          {!m.income && <p className="mt-4 text-muted">Inga inkomster den här månaden.</p>}
        </section>
        <section aria-labelledby="ut" className="card min-w-0">
          <div className="flex items-baseline justify-between gap-3"><h2 id="ut" className="text-2xl">Utgifter</h2><p className="num text-lg font-semibold">{formatKr(m.spent)}</p></div>
          {!real && m.expenses.length > 0 && <p className="mt-1 text-muted">{unpaid ? <>Kvar att betala: <span className="num font-semibold text-ink">{formatKr(unpaid)}</span></> : "Allt är betalt den här månaden."}</p>}
          <div className="mt-4">{m.expenses.length ? <ItemList items={m.expenses} readOnly showPaid={!real} /> : <p className="text-muted">Inga utgifter den här månaden.</p>}</div>
        </section>
      </div>
    </>
  );
}
