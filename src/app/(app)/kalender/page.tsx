import type { Metadata } from "next";
import { PeriodNav } from "@/components/budget/period-nav";
import { Calendar } from "@/components/calendar/calendar";
import { FriendBanner, NotShared, PageHeader } from "@/components/shell/page";
import { db } from "@/lib/db";
import { clampDay, isSame, label, payDate, periodFrom, periodHref, shift, today } from "@/lib/period";
import { getYear } from "@/server/budget";
import { resolveOwner } from "@/server/friends";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Kalender" };

export default async function CalendarPage({ searchParams }: PageProps<"/kalender">) {
  const [me, params] = await Promise.all([requireUser(), searchParams]);
  const [access, budgetAccess] = await Promise.all([resolveOwner(me, params.van, "calendar"), resolveOwner(me, params.van, "budget")]);
  if (!access) return <NotShared />;
  const { owner, readOnly } = access;
  const now = today();
  const period = periodFrom(params, now);
  const next = shift(period, 1);
  const van = readOnly ? owner.username : undefined;
  const [events, months] = await Promise.all([
    db.event.findMany({
      where: { userId: owner.id, date: { gte: new Date(Date.UTC(period.year, period.month - 1, 1)), lt: new Date(Date.UTC(next.year, next.month - 1, 1)) } },
      orderBy: [{ date: "asc" }, { time: { sort: "asc", nulls: "first" } }],
    }),
    // Räkningar och lön hör till budgeten och visas bara om även den är delad.
    budgetAccess ? getYear(owner.id, period.year, me.id) : null,
  ]);
  const m = months?.[period.month - 1];
  const bills = m ? [...m.incomes, ...m.expenses].filter((i) => i.dueDay) : [];
  return (
    <>
      {readOnly && <FriendBanner owner={owner} back={periodHref("/kalender", period)} />}
      <PageHeader title={label(period)} />
      <div className="mb-5"><PeriodNav base="/kalender" period={period} now={now} extra={{ van }} /></div>
      <Calendar key={`${owner.id}-${period.year}-${period.month}`} period={period} readOnly={readOnly} today={isSame(period, now) ? now.day : null} payday={m ? payDate(period, owner.payday) : null}
        events={events.map((e) => ({ id: e.id, day: e.date.getUTCDate(), title: e.title, time: e.time, note: e.note }))}
        bills={bills.map((b) => ({ id: b.id, day: clampDay(b, b.dueDay!), name: b.name, amount: b.amount, category: b.category, paid: b.paid, income: b.kind === "INCOME" }))} />
    </>
  );
}
