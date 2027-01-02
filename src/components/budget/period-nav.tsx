"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { label, MAX_YEAR, MIN_YEAR, MONTHS, MONTHS_SHORT, type Period, periodHref, stepYear } from "@/lib/period";

type Props = {
  base: string;
  period: Period;
  now: Period;
  /** Visar månadsraden */
  months?: boolean;
  /** Visar en rad med år i stället */
  years?: number[];
  /** Följer med i alla länkar, till exempel vems budget som visas */
  extra?: Record<string, string | undefined>;
};

export function PeriodNav({ base, period, now, months = true, years = [], extra }: Props) {
  const strip = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>("[aria-current]");
    if (el && strip.current) strip.current.scrollLeft = el.offsetLeft - strip.current.clientWidth / 2 + el.clientWidth / 2;
  }, [period.month, period.year]);
  const step = "grid size-11 place-items-center rounded-full text-muted hover:bg-surface hover:text-ink aria-disabled:pointer-events-none aria-disabled:opacity-40";
  const steps = months
    ? MONTHS_SHORT.map((text, i) => ({ text, label: `${MONTHS[i]} ${period.year}`, to: { year: period.year, month: i + 1 }, active: period.month === i + 1, current: now.year === period.year && now.month === i + 1 }))
    : years.map((year) => ({ text: String(year), label: `Visa ${year}`, to: { ...period, year }, active: period.year === year, current: now.year === year }));
  const isNow = period.year === now.year && (!months || period.month === now.month);
  const arrow = (by: 1 | -1) => {
    const to = months ? stepYear(period, by) : { ...period, year: period.year + by };
    const text = months ? `Gå till ${label(to).toLowerCase()}` : by === 1 ? "Nästa år" : "Föregående år";
    return <Link className={step} aria-label={text} title={text} aria-disabled={to.year < MIN_YEAR || to.year > MAX_YEAR} href={periodHref(base, to, extra)}>{by === 1 ? <ChevronRight /> : <ChevronLeft />}</Link>;
  };
  return (
    <nav aria-label="Välj period" className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex items-center">
        {arrow(-1)}
        <span className="num min-w-14 text-center font-display text-xl font-semibold">{period.year}</span>
        {arrow(1)}
      </div>
      {steps.length > 0 && (
        <ul ref={strip} className="relative order-last flex w-full gap-1 overflow-x-auto rounded-full border bg-surface p-1 [scrollbar-width:none] lg:order-none lg:w-auto lg:flex-1">
          {steps.map((s) => (
            <li key={s.text} className="flex-1">
              <Link href={periodHref(base, s.to, extra)} aria-label={s.label} aria-current={s.active ? "date" : undefined}
                className={cn("relative grid min-h-10 min-w-12 place-items-center rounded-full px-2 text-sm font-semibold transition-colors", s.active ? "bg-brand text-on-brand" : "text-muted hover:bg-sunken hover:text-ink")}>
                {s.text}
                {s.current && <span className={cn("absolute bottom-1 size-1 rounded-full", s.active ? "bg-on-brand" : "bg-accent")} />}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!isNow && <Link href={periodHref(base, months ? now : { year: now.year }, extra)} className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-brand underline underline-offset-4">{months ? "Till den här månaden" : "Till i år"}</Link>}
    </nav>
  );
}
