import { type MonthSummary, monthlyAverage, salaryOfYear, type SeriesRow } from "@/lib/budget";
import { cn } from "@/lib/cn";
import { formatRounded, formatWhole, percentChange, signedWhole } from "@/lib/money";
import { MONTHS } from "@/lib/period";
import { raiseText } from "@/lib/raise";
import { Fold } from "./fold";

type Year = { months: MonthSummary[]; /** Nettolönen, en rad per person */ salaries: SeriesRow[] };
const folded = "group-data-[open=false]/fold:hidden";
const same = (ore: number) => formatWhole(ore) === "0";
const verb = (ore: number) => (same(ore) ? "är oförändrad" : `${ore > 0 ? "ökar" : "minskar"} med ${formatRounded(Math.abs(ore))}`);

/**
 * Månadslönen och vad man gör av med i månaden, mot året innan. Allt är per månad, för ett år som bara är
 * ifyllt till hälften går inte att ställa mot ett helt. Månadslönen syns alltid, resten fäller man ut.
 */
export function YearChange({ year, now, before }: { year: number; now: Year; before: Year }) {
  const mean = monthlyAverage(now.months), was = monthlyAverage(before.months);
  if (!mean.filled) return null;
  const compare = was.filled > 0;
  const ids = [...new Set([...now.salaries, ...before.salaries].map((r) => r.seriesId))];
  const people = ids.map((id) => {
    const row = now.salaries.find((r) => r.seriesId === id), old = before.salaries.find((r) => r.seriesId === id);
    return { id, who: (row ?? old)!.who, now: salaryOfYear(row), was: salaryOfYear(old), raises: row?.cells.flatMap((c, i) => (c?.raise ? [raiseText(c.raise, `i ${MONTHS[i].toLowerCase()}`)] : [])) ?? [] };
  });
  const canPay = people.length > 0 && people.every((p) => p.now && p.was);
  const pay = people.reduce((n, p) => n + (p.now?.net ?? 0) - (p.was?.net ?? 0), 0);
  const canSpend = mean.monthsOut > 0 && was.monthsOut > 0;
  const text = [
    canPay && `${people.length > 1 ? "Era månadslöner ihop" : "Månadslönen"} efter skatt ${verb(pay).replace("oförändrad", people.length > 1 ? "oförändrade" : "oförändrad")}.`,
    canSpend && `Utgifterna ${verb(mean.spent - was.spent).replace("oförändrad", "oförändrade")} i månaden i snitt.`,
  ].filter(Boolean).join(" ");
  const partial = ([[year - 1, was], [year, mean]] as const).filter(([, t]) => t.monthsIn < 12 || t.monthsOut < 12);

  const num = "num py-2 pl-3 text-right align-top whitespace-nowrap sm:pl-6";
  const line = (label: React.ReactNode, a: number | null, b: number | null, { good = 1, big = false }: { good?: 1 | -1; big?: boolean } = {}) => {
    const diff = a !== null && b !== null ? b - a : null;
    return (
      <tr className={cn(big && "text-lg font-semibold")}>
        <th scope="row" className={cn("py-2 align-top", big ? "font-semibold" : "font-medium")}>{label}</th>
        {compare && <td className={cn(num, "font-normal text-muted")}>{a === null ? "–" : formatWhole(a)}</td>}
        <td className={num}>{b === null ? "–" : formatWhole(b)}</td>
        {compare && <td className={cn(num, "font-semibold", diff !== null && !same(diff) && (diff * good < 0 ? "text-neg" : "text-pos"))}>{diff === null ? <span className="font-normal text-muted">–</span> : <>{signedWhole(diff)}<span className="block text-sm font-normal normal-nums text-muted sm:ml-2 sm:inline">{percentChange(b!, a!)}</span></>}</td>}
      </tr>
    );
  };
  /** En årslön på bara några månader är ingen årslön, så då står det hur många det är. */
  const yearly = (label: string, pick: "yearNet" | "yearGross", p: (typeof people)[number]) => {
    const value = (s: typeof p.now) => (!s || s[pick] === null ? "–" : s.months < 12 ? `${s.months} mån inlagd${s.months > 1 ? "a" : ""}` : formatWhole(s[pick]!));
    return <tr className={cn("text-sm text-muted", folded)}><th scope="row" className="py-1 font-normal">{label}</th>{compare && <td className={cn(num, "py-1")}>{value(p.was)}</td>}<td className={cn(num, "py-1")}>{value(p.now)}</td>{compare && <td />}</tr>;
  };
  const named = (name: string, what: string) => <>{name} <span className="block text-sm font-normal whitespace-nowrap text-muted sm:inline">{what}</span></>;
  const group = (title: string, note?: string) => <tr><th scope="colgroup" colSpan={4} className="border-t pt-4 pb-1 text-left"><span className="font-display text-lg">{title}</span>{note && <span className="block text-sm font-normal text-muted">{note}</span>}</th></tr>;

  return (
    <section aria-labelledby="mot" className="card mb-5">
      <h2 id="mot" className="text-2xl">{compare ? `${year} jämfört med ${year - 1}` : `Lön och utgifter ${year}`}</h2>
      {compare && text && <p className="mt-1 max-w-prose">{text}</p>}
      <Fold more="Visa årslön, utgifter och snitt" less="Visa mindre">
      <table className="mt-3 w-full text-left">
        <thead className={cn("text-sm text-muted", !people.length && folded)}><tr><th scope="col" className="py-2 font-medium">Kronor</th>{compare && <th scope="col" className="pl-3 text-right font-medium sm:pl-6">{year - 1}</th>}<th scope="col" className="pl-3 text-right font-medium sm:pl-6">{year}</th>{compare && <th scope="col" className="pl-3 text-right font-medium sm:pl-6">Ändring</th>}</tr></thead>
        {people.map((p) => (
          <tbody key={p.id}>
            {group(p.who ? `Månadslön, ${p.who}` : "Månadslön", p.raises.length ? `${p.raises.join(". ")}. Här visas lönen vid årets slut.` : undefined)}
            {line(named("Netto", "efter skatt"), p.was?.net ?? null, p.now?.net ?? null, { big: true })}
            {line(named("Brutto", "före skatt"), p.was?.gross ?? null, p.now?.gross ?? null)}
            {yearly("Årslön netto", "yearNet", p)}
            {yearly("Årslön brutto", "yearGross", p)}
          </tbody>
        ))}
        <tbody className={folded}>
          {group("I snitt per månad")}
          {line("Alla inkomster", was.monthsIn ? was.income : null, mean.monthsIn ? mean.income : null)}
          {line("Utgifter", was.monthsOut ? was.spent : null, mean.monthsOut ? mean.spent : null, { good: -1 })}
          {line("Kvar att leva på", was.monthsIn && was.monthsOut ? was.left : null, mean.monthsIn && mean.monthsOut ? mean.left : null)}
        </tbody>
      </table>
      {compare && partial.length > 0 && <p className={cn("mt-3 rounded-xl bg-sunken px-3 py-2 text-sm", folded)}>Allt är inte ifyllt: {partial.map(([y, t]) => `${y} har inkomster i ${t.monthsIn} och utgifter i ${t.monthsOut} av 12 månader`).join(", och ")}. Snittet räknas på de månader som är ifyllda.</p>}
      </Fold>
    </section>
  );
}
