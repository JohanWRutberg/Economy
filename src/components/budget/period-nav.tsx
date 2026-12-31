"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { MAX_YEAR, MIN_YEAR, MONTHS, MONTHS_SHORT, type Period, periodHref } from "@/lib/period";

type Props = {
  base: string;
  period: Period;
  now: Period;
  /** Visar månadsraden */
  months?: boolean;
  /** Följer med i alla länkar, till exempel vems budget som visas */
  extra?: Record<string, string | undefined>;
};

export function PeriodNav({ base, period, now, months = true, extra }: Props) {
  const strip = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>("[aria-current]");
    if (el && strip.current) strip.current.scrollLeft = el.offsetLeft - strip.current.clientWidth / 2 + el.clientWidth / 2;
  }, [period.month, period.year]);
  const step = "grid size-11 place-items-center rounded-full text-muted hover:bg-surface hover:text-ink aria-disabled:pointer-events-none aria-disabled:opacity-40";
  const isNow = period.year === now.year && (!months || period.month === now.month);
  return (
    <nav aria-label="Välj period" className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex items-center">
        <Link className={step} aria-label="Föregående år" aria-disabled={period.year <= MIN_YEAR} href={periodHref(base, { ...period, year: period.year - 1 }, extra)}><ChevronLeft /></Link>
        <span className="num min-w-14 text-center font-display text-xl font-semibold">{period.year}</span>
        <Link className={step} aria-label="Nästa år" aria-disabled={period.year >= MAX_YEAR} href={periodHref(base, { ...period, year: period.year + 1 }, extra)}><ChevronRight /></Link>
      </div>
      {months && (
        <ul ref={strip} className="relative order-last flex w-full gap-1 overflow-x-auto rounded-full border bg-surface p-1 [scrollbar-width:none] lg:order-none lg:w-auto lg:flex-1">
          {MONTHS_SHORT.map((m, i) => {
            const active = period.month === i + 1;
            const current = now.year === period.year && now.month === i + 1;
            return (
              <li key={m} className="flex-1">
                <Link href={periodHref(base, { year: period.year, month: i + 1 }, extra)} aria-label={`${MONTHS[i]} ${period.year}`} aria-current={active ? "date" : undefined}
                  className={cn("relative grid min-h-10 min-w-12 place-items-center rounded-full px-2 text-sm font-semibold transition-colors", active ? "bg-brand text-on-brand" : "text-muted hover:bg-sunken hover:text-ink")}>
                  {m}
                  {current && <span className={cn("absolute bottom-1 size-1 rounded-full", active ? "bg-on-brand" : "bg-accent")} />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {!isNow && <Link href={periodHref(base, months ? now : { year: now.year }, extra)} className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-brand underline underline-offset-4">{months ? "Till den här månaden" : "Till i år"}</Link>}
    </nav>
  );
}
