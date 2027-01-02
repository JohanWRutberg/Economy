import Link from "next/link";
import type { MonthSummary } from "@/lib/budget";
import { isNet } from "@/lib/raise";
import { cn } from "@/lib/cn";
import { formatWhole as kr, percentChange } from "@/lib/money";
import { periodHref } from "@/lib/period";

/** Månadslönen efter skatt i årets sista månad med lön */
const monthly = (months: MonthSummary[]) => months.map((m) => m.net + m.incomes.filter(isNet).reduce((n, i) => n + i.amount, 0)).findLast((n) => n > 0) ?? 0;

/** Ett år per rad, så att man ser vart ekonomin är på väg. real: den verkliga budgeten att jämföra en önskad med. */
export function DecadeTable({ years, real, current, extra }: { years: MonthSummary[][]; real?: MonthSummary[][]; current: number; extra?: Record<string, string | undefined> }) {
  const num = "num py-3 pl-2 text-right sm:pl-6";
  const head = "py-2 pl-2 text-right font-medium sm:pl-6";
  return (
    <div role="region" aria-label="Tio år framåt" tabIndex={0} className="overflow-x-auto">
      <table className="w-full text-left text-[0.8rem] sm:text-base">
        <thead className="text-muted sm:text-sm"><tr className="align-bottom"><th scope="col" className="py-2 font-medium">Kronor</th><th scope="col" className={head}>Månadslön netto</th><th scope="col" className={head}>In per år</th><th scope="col" className={head}>Ut per år</th><th scope="col" className={cn(head, "hidden sm:table-cell")}>Varav lån</th><th scope="col" className={cn(head, real && "hidden sm:table-cell")}>Kvar per år</th>{real && <th scope="col" className={head}>Mot verklig</th>}<th scope="col" className={cn(head, "hidden sm:table-cell")}>Kvar per månad</th></tr></thead>
        <tbody className="divide-y border-t">
          {years.map((months, i) => {
            const { year } = months[0];
            const sum = (f: (m: MonthSummary) => number) => months.reduce((n, m) => n + f(m), 0);
            // Ändringen mot året innan, så att löneökningen går att ställa mot utgifterna.
            const change = (f: (m: MonthSummary) => number) => i > 0 && <span className="block text-xs normal-nums text-muted">{percentChange(sum(f), years[i - 1].reduce((n, m) => n + f(m), 0))}</span>;
            const left = sum((m) => m.left);
            const diff = real ? left - real[i].reduce((n, m) => n + m.left, 0) : 0;
            return (
              <tr key={year} className={cn(year === current && "bg-brand/8")}>
                <th scope="row" className="font-semibold"><Link href={periodHref("/budget", { year, month: 1 }, { ...extra, vy: "ar" })} aria-current={year === current ? "page" : undefined} className="inline-flex min-h-11 items-center text-brand underline underline-offset-4">{year}</Link></th>
                <td className={cn(num, "font-semibold")}>{kr(monthly(months))}{i > 0 && <span className="block text-xs font-normal normal-nums text-muted">{percentChange(monthly(months), monthly(years[i - 1]))}</span>}</td>
                <td className={num}>{kr(sum((m) => m.income))}{change((m) => m.income)}</td><td className={num}>{kr(sum((m) => m.spent))}{change((m) => m.spent)}</td><td className={cn(num, "hidden sm:table-cell")}>{kr(sum((m) => m.byCategory.lan))}</td>
                <td className={cn(num, "font-semibold", real && "hidden sm:table-cell", left < 0 ? "text-neg" : "text-pos")}>{kr(left)}</td>{real && <td className={cn(num, diff < 0 ? "text-neg" : diff > 0 && "text-pos")}>{diff > 0 && "+"}{kr(diff)}</td>}<td className={cn(num, "hidden sm:table-cell", left < 0 && "text-neg")}>{kr(left / 12)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
