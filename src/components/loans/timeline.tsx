import Link from "next/link";
import { label, MAX_YEAR, type Period, toIndex } from "@/lib/period";

type Bar = { id: string; name: string; who?: string; start: Period; done: Period | null; end: string; href?: string };
/** Längre än så gör att de korta lånen inte syns. */
const MAX_YEARS = 30;

/** Ett streck per lån, från nu tills det är betalt. Det som blir klart först ligger överst i sin grupp. */
export function LoanTimeline({ groups, now }: { groups: { name?: string; loans: Bar[] }[]; now: Period }) {
  const loans = groups.flatMap((g) => g.loans);
  const from = toIndex(now);
  const endOf = (l: Bar) => (l.done ? toIndex(l.done) + 1 : toIndex({ year: MAX_YEAR, month: 12 }) + 1);
  const to = Math.min(from + MAX_YEARS * 12, Math.max(from + 12, ...loans.map(endOf)));
  const at = (i: number) => `${((Math.min(i, to) - from) / (to - from)) * 100}%`;
  const step = [1, 2, 5, 10].find((n) => (to - from) / 12 / n <= 6)!;
  const years = Array.from({ length: MAX_YEARS + 1 }, (_, i) => now.year + 1 + i).filter((y) => y % step === 0 && y * 12 <= to - (to - from) * 0.04);
  return (
    <div className="relative pb-7">
      <div aria-hidden className="absolute inset-0">
        {years.map((y) => <span key={y} className="absolute inset-y-0 flex items-end border-l text-xs text-muted" style={{ left: at(y * 12) }}><span className="num -translate-x-1/2 translate-y-0 bg-surface px-1">{y}</span></span>)}
      </div>
      <div className="relative grid gap-6">
        {groups.map((g) => (
          <div key={g.name ?? "alla"}>
            {g.name && <h3 className="mb-3 font-sans text-base font-semibold tracking-normal"><span className="bg-surface pr-2">{g.name}</span></h3>}
            <ol className="grid gap-4">
              {[...g.loans].sort((a, b) => endOf(a) - endOf(b)).map((l) => {
                const beyond = endOf(l) > to || !l.done;
                return (
                  <li key={l.id}>
                    <div className="flex flex-wrap justify-between gap-x-4">
                      <span className="bg-surface pr-2 font-medium">{l.href ? <Link href={l.href} className="underline-offset-4 hover:underline">{l.name}</Link> : l.name}{l.who && <span className="font-normal text-muted"> · {l.who}</span>}</span>
                      <span className="bg-surface pl-2 text-muted">{l.done ? <>Klart <span className="font-semibold text-ink">{label(l.done).toLowerCase()}</span></> : l.end}</span>
                    </div>
                    <div aria-hidden className="mt-1 h-2.5 rounded-full bg-sunken">
                      <div className="h-full min-w-1.5 rounded-full" style={{ marginLeft: at(Math.max(from, toIndex(l.start))), width: `calc(${at(endOf(l))} - ${at(Math.max(from, toIndex(l.start)))})`, background: beyond ? "linear-gradient(to right, var(--cat-lan) 75%, transparent)" : "var(--cat-lan)" }} />
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}
