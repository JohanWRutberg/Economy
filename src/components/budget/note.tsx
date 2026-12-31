import { EXPENSE_CATEGORIES } from "@/lib/categories";
import type { MonthSummary } from "@/lib/budget";
import { cn } from "@/lib/cn";
import { formatRounded } from "@/lib/money";
import { daysIn, MONTHS } from "@/lib/period";
import { Guilloche } from "../ui/guilloche";

/** Månadens sedel: vad som är kvar när allt är betalt, och vägen dit. */
export function BudgetNote({ month: m, children }: { month: MonthSummary; children?: React.ReactNode }) {
  const name = MONTHS[m.month - 1].toLowerCase();
  const short = m.left < 0;
  const whole = Math.max(m.income, m.spent, 1);
  const parts = EXPENSE_CATEGORIES.map((c) => ({ id: c.id, name: c.name, value: m.byCategory[c.id] })).filter((p) => p.value > 0);
  return (
    <section aria-label={`Kvar i ${name}`} className="on-note relative overflow-hidden rounded-[1.75rem] bg-note p-6 text-note-ink sm:p-8">
      <Guilloche className="absolute -top-40 -right-40 w-96 opacity-30 sm:-top-56 sm:-right-32 sm:w-[34rem]" />
      <div className="relative grid gap-8 lg:grid-cols-[auto_1fr] lg:items-end lg:gap-14">
        <div>
          <h2 className="font-sans text-base font-medium tracking-normal text-note-muted">{short ? `Saknas i ${name}` : `Kvar att leva på i ${name}`}</h2>
          <p className={cn("num mt-1 font-display text-5xl leading-none font-semibold tracking-tight sm:text-7xl", short && "text-note-warm")}>{formatRounded(m.left)}</p>
          <p className="mt-3 text-note-muted">
            {m.income === 0 && m.spent === 0 ? "Inget är ifyllt än." : short ? "Utgifterna är större än inkomsterna den här månaden." : <>Det blir ungefär <span className="num text-note-ink">{formatRounded(m.left / daysIn(m))}</span> om dagen.</>}
          </p>
          {children && <div className="mt-5 flex flex-wrap gap-2">{children}</div>}
        </div>
        {m.income + m.spent > 0 && (
          <div className="min-w-0">
            <dl className="mb-3 flex flex-wrap justify-between gap-x-6 gap-y-1">
              <div className="flex items-baseline gap-2"><dt className="text-note-muted">In</dt><dd className="num text-lg font-semibold">{formatRounded(m.income)}</dd></div>
              <div className="flex items-baseline gap-2"><dt className="text-note-muted">Ut</dt><dd className="num text-lg font-semibold">{formatRounded(m.spent)}</dd></div>
            </dl>
            <div className="flex h-9 gap-0.5 overflow-hidden rounded-lg bg-black/20" aria-hidden>
              {parts.map((p) => <span key={p.id} title={`${p.name}: ${formatRounded(p.value)}`} style={{ width: `${(p.value / whole) * 100}%`, background: `var(--cat-${p.id})` }} />)}
              {m.left > 0 && <span title={`Kvar: ${formatRounded(m.left)}`} style={{ width: `${(m.left / whole) * 100}%`, background: "var(--note-ink)" }} />}
            </div>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {parts.map((p) => <li key={p.id} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full ring-1 ring-white/40" style={{ background: `var(--cat-${p.id})` }} />{p.name} <span className="num text-note-muted">{formatRounded(p.value)}</span></li>)}
              {m.left > 0 && <li className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-note-ink" />Kvar <span className="num text-note-muted">{formatRounded(m.left)}</span></li>}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
