import { type MonthSummary, yearTotals } from "@/lib/budget";
import { cn } from "@/lib/cn";
import { formatRounded, formatWhole, percentChange, signedWhole } from "@/lib/money";

const same = (ore: number) => formatWhole(ore) === "0";
const verb = (ore: number) => (same(ore) ? "är oförändrade" : `${ore > 0 ? "ökar" : "minskar"} med ${formatRounded(Math.abs(ore))}`);

/** Årets inkomster och utgifter mot året innan, så att löneökningen går att ställa mot vad som händer med utgifterna. */
export function YearChange({ year, months, before }: { year: number; months: MonthSummary[]; before: MonthSummary[] }) {
  const now = yearTotals(months), was = yearTotals(before);
  // Ett tomt år har inget att jämföra med.
  if (!(now.monthsIn + now.monthsOut) || !(was.monthsIn + was.monthsOut)) return null;
  const income = now.income - was.income, spent = now.spent - was.spent, left = now.left - was.left;
  const partial = ([[year - 1, was], [year, now]] as const).filter(([, t]) => t.monthsIn < 12 || t.monthsOut < 12);
  const rows = [
    { label: "Lön efter skatt", now: now.salary, was: was.salary, good: 1 },
    { label: "Övriga inkomster", now: now.other, was: was.other, good: 1 },
    { label: "Utgifter", now: now.spent, was: was.spent, good: -1 },
    { label: "Kvar att leva på", now: now.left, was: was.left, good: 1 },
  ].filter((r) => r.now || r.was);
  const num = "num py-2.5 pl-3 text-right whitespace-nowrap sm:pl-6";
  return (
    <section aria-labelledby="mot" className="card mb-5">
      <h2 id="mot" className="text-2xl">{year} jämfört med {year - 1}</h2>
      <p className="mt-1 max-w-prose">{same(income) && same(spent) ? "Både inkomsterna och utgifterna är oförändrade." : <>Inkomsterna {verb(income)} och utgifterna {verb(spent)}. {same(left) ? "Det blir lika mycket kvar att leva på." : <>Det blir <strong className={left < 0 ? "text-neg" : "text-pos"}>{formatRounded(Math.abs(left))} {left < 0 ? "mindre" : "mer"}</strong> kvar att leva på.</>}</>}</p>
      <table className="mt-3 w-full text-left">
        <thead className="text-sm text-muted"><tr><th scope="col" className="py-2 font-medium">Kronor</th><th scope="col" className="hidden pl-3 text-right font-medium sm:table-cell sm:pl-6">{year - 1}</th><th scope="col" className="pl-3 text-right font-medium sm:pl-6">{year}</th><th scope="col" className="pl-3 text-right font-medium sm:pl-6">Ändring</th></tr></thead>
        <tbody className="divide-y border-t">
          {rows.map((r) => {
            const diff = r.now - r.was;
            return (
              <tr key={r.label}>
                <th scope="row" className="py-2.5 font-medium">{r.label}</th>
                <td className={cn(num, "hidden text-muted sm:table-cell")}>{formatWhole(r.was)}</td>
                <td className={num}>{formatWhole(r.now)}</td>
                <td className={cn(num, "font-semibold", !same(diff) && (diff * r.good < 0 ? "text-neg" : "text-pos"))}>{signedWhole(diff)}<span className="block text-sm font-normal normal-nums text-muted sm:ml-2 sm:inline">{percentChange(r.now, r.was)}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {partial.length > 0 && <p className="mt-3 rounded-xl bg-sunken px-3 py-2 text-sm">Jämförelsen haltar: {partial.map(([y, t]) => `${y} har inkomster i ${t.monthsIn} och utgifter i ${t.monthsOut} av 12 månader`).join(", och ")}.</p>}
    </section>
  );
}
