import { shortNames } from "@/lib/names";
import { type Period, periodHref } from "@/lib/period";
import { type BudgetView, getFriends } from "@/server/friends";
import { Tabs } from "../shell/page";

/** Växlar mellan mitt, en väns och båda ihop. Syns bara när någon delar sin budget, eller sina lån, med mig. */
export async function WhoseBudget({ meId, view, base, period, vy, plan, what = "budget" }: { meId: string; view: BudgetView; base: string; period: Partial<Period>; vy?: string; plan?: string; what?: "budget" | "loans" }) {
  const sharing = (await getFriends(meId)).friends.filter((f) => f.received[what]);
  if (!sharing.length) return null;
  const loans = what === "loans";
  const short = shortNames(sharing);
  const other = view.people.at(-1)!;
  const to = (extra: BudgetView["extra"]) => periodHref(base, period, { ...extra, vy, plan });
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
      <Tabs label={loans ? "Vems lån" : "Vems budget"} items={[
        { label: loans ? "Mina" : "Min", active: view.kind === "mine", href: to({}) },
        ...sharing.flatMap((f, i) => [
          { label: short[i], active: view.extra.van === f.username, href: to({ van: f.username }) },
          { label: sharing.length > 1 ? `Ihop med ${short[i]}` : "Tillsammans", active: view.extra.ihop === f.username, href: to({ ihop: f.username }) },
        ]),
      ]} />
      {view.kind === "friend" && <p className="text-sm text-muted">Det här delar {other.name} med dig. Du kan inte ändra något här.</p>}
      {view.kind === "together" && <p className="text-sm text-muted">{loans ? `Dina och ${other.short}s lån` : `Din och ${other.short}s budget`} ihopräknade. Ändringar gör ni {loans ? "på era egna sidor" : "i er egen"}.</p>}
    </div>
  );
}
