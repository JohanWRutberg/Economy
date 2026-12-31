import { ArrowRight, CalendarDays, Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BudgetNote } from "@/components/budget/note";
import { PageHeader } from "@/components/shell/page";
import { Avatar } from "@/components/ui/avatar";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { db } from "@/lib/db";
import { formatKr, formatRounded } from "@/lib/money";
import { clampDay, isoDate, MONTHS, MONTHS_SHORT, payDate, periodHref, shift, today } from "@/lib/period";
import { getYear } from "@/server/budget";
import { getFriends } from "@/server/friends";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Översikt" };

export default async function OverviewPage() {
  const me = await requireUser();
  const now = today();
  const [months, { friends }, events] = await Promise.all([
    getYear(me.id, now.year, me.id),
    getFriends(me.id),
    db.event.findMany({ where: { userId: me.id, date: { gte: new Date(`${isoDate(now, now.day)}T00:00:00Z`) } }, orderBy: [{ date: "asc" }, { time: "asc" }], take: 4 }),
  ]);
  const m = months[now.month - 1];
  const bills = m.expenses.filter((e) => !e.paid).sort((a, b) => (a.dueDay ?? 99) - (b.dueDay ?? 99));
  // received.budget är bara sant när vi är vänner och vännen har slagit på delning.
  const sharing = await Promise.all(friends.filter((f) => f.received.budget).map(async (f) => ({ ...f, together: m.left + (await getYear(f.id, now.year, me.id))[now.month - 1].left })));
  const steps = [
    { done: Boolean(m.salary), title: "Lägg in din lön", text: "Bruttolön och kommun, så räknar vi ut nettot." },
    { done: m.expenses.length > 0, title: "Lägg till dina utgifter", text: "Hyra, lån och abonnemang. Låt dem upprepas." },
    { done: friends.length > 0, title: "Bjud in någon", text: "Planera ihop med en partner eller vän." },
  ];
  const starting = !steps[0].done || !steps[1].done;

  const thisPay = payDate(now, me.payday);
  const nextMonth = shift(now, 1);
  const daysToPay = thisPay >= now.day ? thisPay - now.day : clampDay(now, 31) - now.day + payDate(nextMonth, me.payday);
  const peak = Math.max(1, ...months.map((x) => Math.abs(x.left)));
  const hasYear = months.some((x) => x.income || x.spent);

  return (
    <>
      <PageHeader title={`Hej ${me.name.split(" ")[0]}`}>
        <p className="text-muted">{daysToPay === 0 ? "Lönen kommer i dag." : daysToPay === 1 ? "Lönen kommer i morgon." : <>Det är <span className="num font-semibold text-ink">{daysToPay} dagar</span> till lön.</>}</p>
      </PageHeader>
      <BudgetNote month={m}><Link href="/budget" className={buttonClass("note")}>Öppna månaden<ArrowRight /></Link></BudgetNote>

      {starting && (
        <section aria-labelledby="start" className="card mt-5">
          <h2 id="start" className="text-xl">Kom igång</h2>
          <ol className="mt-4 grid gap-4 sm:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title}>
                <Link href={i === 2 ? "/vanner" : "/budget"} className="flex h-full gap-3 rounded-2xl border p-4 hover:border-brand">
                  <span className={cn("num grid size-8 shrink-0 place-items-center rounded-full font-bold", s.done ? "bg-pos text-surface" : "bg-sunken")}>{s.done ? <Check className="size-4" aria-label="Klart" /> : i + 1}</span>
                  <span><span className="block font-semibold">{s.title}</span><span className="text-sm text-muted">{s.text}</span></span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
        <section aria-labelledby="rakningar" className="card">
          <div className="flex items-baseline justify-between gap-3"><h2 id="rakningar" className="text-xl">Att betala</h2>{bills.length > 0 && <p className="num font-semibold">{formatKr(m.spent - m.paid)}</p>}</div>
          {bills.length ? (
            <ul className="mt-2 divide-y">
              {bills.slice(0, 6).map((b) => {
                const late = b.dueDay !== null && clampDay(b, b.dueDay) < now.day;
                return <li key={b.id} className="flex min-h-12 items-center gap-3 py-2"><span className="min-w-0 flex-1 truncate font-medium">{b.name}</span>{b.dueDay && <span className={cn("text-sm", late ? "font-semibold text-neg" : "text-muted")}>{late ? "Förföll" : "Senast"} {clampDay(b, b.dueDay)}/{b.month}</span>}<span className="num font-semibold">{formatKr(b.amount)}</span></li>;
              })}
            </ul>
          ) : <p className="mt-2 text-muted">{m.expenses.length ? "Allt är betalt den här månaden." : "Inga räkningar inlagda än."}</p>}
          {bills.length > 6 && <Link href="/budget" className="mt-3 inline-block font-semibold text-brand underline underline-offset-4">Visa alla {bills.length}</Link>}
        </section>

        <div className="grid gap-5">
          <section aria-labelledby="aret" className="card">
            <h2 id="aret" className="text-xl">Kvar per månad {now.year}</h2>
            {hasYear ? (
              <ul className="mt-4 grid h-36 grid-cols-12 gap-1">
                {months.map((x) => (
                  <li key={x.month}>
                    <Link href={periodHref("/budget", x)} aria-label={`${MONTHS_SHORT[x.month - 1]}: ${formatRounded(x.left)}`} title={formatRounded(x.left)} className="group flex h-full flex-col items-center justify-end gap-1.5 rounded-lg">
                      <span className={cn("w-full max-w-6 rounded-t-[4px] transition-opacity group-hover:opacity-75", x.left < 0 ? "bg-neg" : x.month === now.month ? "bg-brand" : "bg-brand/40")} style={{ height: `${Math.max(2, (Math.abs(x.left) / peak) * 76)}%` }} />
                      <span className={cn("text-xs", x.month === now.month ? "font-bold" : "text-muted")}>{MONTHS_SHORT[x.month - 1]}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-muted">När du lagt in lön och utgifter ser du hela året här.</p>}
          </section>

          <section aria-labelledby="kommande" className="card">
            <div className="flex items-baseline justify-between gap-3"><h2 id="kommande" className="text-xl">Kommande i kalendern</h2><Link href="/kalender" className="font-semibold text-brand underline underline-offset-4">Öppna</Link></div>
            {events.length ? (
              <ul className="mt-2 divide-y">{events.map((e) => <li key={e.id} className="flex min-h-12 items-center gap-3 py-2"><CalendarDays className="size-5 text-muted" aria-hidden /><span className="min-w-0 flex-1 truncate font-medium">{e.title}</span><span className="text-sm whitespace-nowrap text-muted">{e.date.getUTCDate()}/{e.date.getUTCMonth() + 1}{e.time && ` ${e.time}`}</span></li>)}</ul>
            ) : <p className="mt-2 text-muted">Inget inplanerat.</p>}
          </section>

          {sharing.length > 0 && (
            <section aria-labelledby="delat" className="card">
              <h2 id="delat" className="text-xl">Delas med dig</h2>
              <ul className="mt-2 divide-y">
                {sharing.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                    <Avatar user={f} />
                    <div className="min-w-0 flex-1 basis-40"><Link href={periodHref("/budget", {}, { van: f.username })} className="block truncate font-semibold hover:underline">{f.name}</Link><p className="text-sm text-muted">{f.together < 0 ? "Saknas ihop" : "Kvar ihop"} i {MONTHS[now.month - 1].toLowerCase()}: <span className={cn("num font-semibold", f.together < 0 ? "text-neg" : "text-ink")}>{formatRounded(f.together)}</span></p></div>
                    <Link href={periodHref("/budget", {}, { ihop: f.username })} className={buttonClass("soft", "min-h-10 px-4")}>Tillsammans</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
