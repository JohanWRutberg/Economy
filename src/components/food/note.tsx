import Link from "next/link";
import { cn } from "@/lib/cn";
import { type foodStatus, missingText } from "@/lib/food";
import { formatRounded } from "@/lib/money";
import { MONTHS, type Period, periodHref } from "@/lib/period";
import { buttonClass } from "../ui/button";
import { Guilloche } from "../ui/guilloche";

type Props = {
  period: Period;
  budget: { name: string; amount: number; owner: { name: string; username: string } | null; /** Andra som använder samma matbudget */ others: string[] };
  bought: number;
  status: ReturnType<typeof foodStatus>;
  /** Vad inköpslistan kostar, bara i den aktuella månaden */
  list: { total: number; missing: number } | null;
};

/** Hur mycket som är kvar att handla mat för, och om det håller månaden ut. */
export function FoodNote({ period, budget, bought, status: s, list }: Props) {
  const name = MONTHS[period.month - 1].toLowerCase();
  const over = s.left < 0;
  const running = s.daysLeft > 0 && s.elapsed > 0;
  const after = list ? s.left - list.total : 0;
  return (
    <section aria-label={`Matbudget i ${name}`} className="on-note relative overflow-hidden rounded-[1.75rem] bg-note p-6 text-note-ink sm:p-8">
      <Guilloche className="absolute -top-40 -right-40 w-96 opacity-30 sm:-top-56 sm:-right-32 sm:w-[34rem]" />
      <div className="relative grid gap-8 lg:grid-cols-[auto_1fr] lg:items-end lg:gap-14">
        <div>
          <h2 className="font-sans text-base font-medium tracking-normal text-note-muted">{over ? `Över matbudgeten i ${name}` : `Kvar att handla mat för i ${name}`}</h2>
          <p className={cn("num mt-1 font-display text-5xl leading-none font-semibold tracking-tight sm:text-7xl", over && "text-note-warm")}>{formatRounded(Math.abs(s.left))}</p>
          <p className="mt-3 text-note-muted">
            {s.perDay !== null ? <>Det räcker till <span className="num font-semibold text-note-ink">{formatRounded(s.perDay)}</span> om dagen {running ? <>i {s.daysLeft} {s.daysLeft === 1 ? "dag" : "dagar"} till</> : "hela månaden"}.</>
              : over ? `${budget.others.length ? "Ni" : "Du"} har handlat för mer än det som var planerat.` : s.left === 0 ? "Hela matbudgeten är använd." : "Så mycket blev över."}
          </p>
          {running && <a href="#nytt-kop" className={buttonClass("note", "mt-5 lg:hidden")}>Lägg in ett köp</a>}
        </div>
        <div className="min-w-0">
          <dl className="mb-3 flex flex-wrap justify-between gap-x-6 gap-y-1">
            <div className="flex items-baseline gap-2"><dt className="text-note-muted">Handlat</dt><dd className="num text-lg font-semibold">{formatRounded(bought)}</dd></div>
            <div className="flex items-baseline gap-2"><dt className="text-note-muted">Budget</dt><dd className="num text-lg font-semibold">{formatRounded(budget.amount)}</dd></div>
          </dl>
          <div className="relative" aria-hidden>
            <div className="h-9 overflow-hidden rounded-lg bg-black/20"><div className={cn("h-full", over ? "bg-note-warm" : "bg-note-line")} style={{ width: `${Math.min(100, s.used)}%` }} /></div>
            {running && <span className="absolute -inset-y-1 w-0.5 bg-note-ink" style={{ left: `${Math.min(99.5, s.elapsed)}%` }} />}
          </div>
          <p className="mt-3 text-sm text-note-muted">{s.used} % av budgeten är använd{running && <>, och {s.elapsed} % av månaden har gått (strecket)</>}.</p>
          {list && <p className="mt-2 text-note-muted">Inköpslistan kostar omkring <span className="num font-semibold text-note-ink">{formatRounded(list.total)}</span>{list.missing > 0 && ` (${missingText(list.missing)})`}. {after < 0 ? <>Det är <span className="num font-semibold text-note-warm">{formatRounded(-after)}</span> mer än du har kvar.</> : <>Sedan är <span className="num font-semibold text-note-ink">{formatRounded(after)}</span> kvar.</>}</p>}
          <p className="mt-2 text-sm text-note-muted">
            Budgeten är posten <Link href={periodHref("/budget", period, { van: budget.owner?.username })} className="font-semibold text-note-ink underline underline-offset-4">{budget.name}</Link> {budget.owner ? `hos ${budget.owner.name}` : "i din budget"}.
            {budget.others.length > 0 && ` Köpen från dig och ${budget.others.join(" och ")} räknas av.`}
          </p>
        </div>
      </div>
    </section>
  );
}
