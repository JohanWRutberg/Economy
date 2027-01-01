import Link from "next/link";
import type { MonthSummary } from "@/lib/budget";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/money";
import { periodHref } from "@/lib/period";

const kr = (ore: number) => formatNumber(Math.round(ore / 100) * 100);

/** Ett år per rad, så att man ser vart ekonomin är på väg. */
export function DecadeTable({ years, current, extra }: { years: MonthSummary[][]; current: number; extra?: Record<string, string | undefined> }) {
  const num = "num py-3 pl-2 text-right sm:pl-6";
  const head = "py-2 pl-2 text-right font-medium sm:pl-6";
  return (
    <div role="region" aria-label="Tio år framåt" tabIndex={0} className="overflow-x-auto">
      <table className="w-full text-left text-[0.8rem] sm:text-base">
        <thead className="text-muted sm:text-sm"><tr className="align-bottom"><th scope="col" className="py-2 font-medium">Kronor</th><th scope="col" className={head}>In</th><th scope="col" className={head}>Ut</th><th scope="col" className={head}>Varav lån</th><th scope="col" className={head}>Kvar</th><th scope="col" className={cn(head, "hidden sm:table-cell")}>Kvar per månad</th></tr></thead>
        <tbody className="divide-y border-t">
          {years.map((months) => {
            const { year } = months[0];
            const sum = (f: (m: MonthSummary) => number) => months.reduce((n, m) => n + f(m), 0);
            const left = sum((m) => m.left);
            return (
              <tr key={year} className={cn(year === current && "bg-brand/8")}>
                <th scope="row" className="font-semibold"><Link href={periodHref("/budget", { year, month: 1 }, { ...extra, vy: "ar" })} aria-current={year === current ? "page" : undefined} className="inline-flex min-h-11 items-center text-brand underline underline-offset-4">{year}</Link></th>
                <td className={num}>{kr(sum((m) => m.income))}</td><td className={num}>{kr(sum((m) => m.spent))}</td><td className={num}>{kr(sum((m) => m.byCategory.lan))}</td>
                <td className={cn(num, "font-semibold", left < 0 ? "text-neg" : "text-pos")}>{kr(left)}</td><td className={cn(num, "hidden sm:table-cell", left < 0 && "text-neg")}>{kr(left / 12)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
