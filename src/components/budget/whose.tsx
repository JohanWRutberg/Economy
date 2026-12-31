import { shortNames } from "@/lib/names";
import { type Period, periodHref } from "@/lib/period";
import { type BudgetView, getFriends } from "@/server/friends";
import { Tabs } from "../shell/page";

/** Växlar mellan min budget, en väns och båda ihop. Syns bara när någon delar sin budget med mig. */
export async function WhoseBudget({ meId, view, base, period, vy }: { meId: string; view: BudgetView; base: string; period: Partial<Period>; vy?: string }) {
  const sharing = (await getFriends(meId)).friends.filter((f) => f.received.budget);
  if (!sharing.length) return null;
  const short = shortNames(sharing);
  const other = view.people.at(-1)!;
  const to = (extra: BudgetView["extra"]) => periodHref(base, period, { ...extra, vy });
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
      <Tabs label="Vems budget" items={[
        { label: "Min", active: view.kind === "mine", href: to({}) },
        ...sharing.flatMap((f, i) => [
          { label: short[i], active: view.extra.van === f.username, href: to({ van: f.username }) },
          { label: sharing.length > 1 ? `Ihop med ${short[i]}` : "Tillsammans", active: view.extra.ihop === f.username, href: to({ ihop: f.username }) },
        ]),
      ]} />
      {view.kind === "friend" && <p className="text-sm text-muted">Det här delar {other.name} med dig. Du kan inte ändra något här.</p>}
      {view.kind === "together" && <p className="text-sm text-muted">Din och {other.short}s budget ihopräknade. Ändringar gör ni i er egen.</p>}
    </div>
  );
}
