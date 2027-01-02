import type { Metadata } from "next";
import { BudgetForm, SettingsButton } from "@/components/food/budget";
import { FoodNote } from "@/components/food/note";
import { Purchases } from "@/components/food/purchases";
import { ShoppingList } from "@/components/food/shopping-list";
import { PeriodNav } from "@/components/budget/period-nav";
import { PageHeader } from "@/components/shell/page";
import { foodStatus, totalFor } from "@/lib/food";
import { isoDate, isSame, periodFrom, toIndex, today } from "@/lib/period";
import { getFoodMonth, getFoodSettings, getShoppingList } from "@/server/food";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Matinköp" };

export default async function FoodPage({ searchParams }: PageProps<"/matinkop">) {
  const [me, params] = await Promise.all([requireUser(), searchParams]);
  const now = today();
  const period = periodFrom(params, now);
  const settings = await getFoodSettings(me.id);
  const [{ budget, choices, purchases }, list] = await Promise.all([getFoodMonth(me.id, period, settings), getShoppingList(me.id)]);
  const current = isSame(period, now);
  const bought = purchases.reduce((n, p) => n + p.amount, 0);
  const todayIso = isoDate(now, now.day);
  const key = `${period.year}-${period.month}`;

  return (
    <>
      <PageHeader title="Matinköp"><SettingsButton settings={settings} choices={choices} current={budget?.seriesId ?? null} /></PageHeader>
      <div className="mb-5"><PeriodNav base="/matinkop" period={period} now={now} /></div>
      {budget
        ? <FoodNote period={period} budget={budget} bought={bought} status={foodStatus(budget.amount, bought, period, now)} list={current && list.items.length ? totalFor(list.items) : null} />
        : <BudgetForm key={key} period={period} choices={choices} settings={settings} bought={bought} />}
      <div className={current ? "mt-5 grid items-start gap-5 lg:grid-cols-[7fr_5fr]" : "mt-5"}>
        {/* Listan är alltid den aktuella, så den hör bara hemma i den här månaden. */}
        {current && <ShoppingList items={list.items} known={list.known} settings={settings} today={todayIso} />}
        {toIndex(period) <= toIndex(now) && <Purchases key={key} period={period} purchases={purchases} favorite={settings.favorite} today={todayIso} current={current} />}
      </div>
    </>
  );
}
