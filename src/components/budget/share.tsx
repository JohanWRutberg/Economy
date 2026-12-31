"use client";
import { useState } from "react";
import type { Item } from "@/lib/budget";
import { formatKr } from "@/lib/money";
import { MONTHS } from "@/lib/period";
import { ownerPart, type Split } from "@/lib/split";
import { leaveSharedItem, shareItem } from "@/server/budget-actions";
import { Button } from "../ui/button";
import { Segmented, SelectField, TextField } from "../ui/form";
import { useAction } from "../use-action";

/** Någon jag kan dela utgifter med, och bådas inkomster den här månaden */
export type Partner = { id: string; short: string; myIncome: number; theirIncome: number };
export type ShareValue = { sharedWithId: string; split: Split; ownerPercent: string };

export const noShare: ShareValue = { sharedWithId: "", split: "EQUAL", ownerPercent: "50" };
export const shareOf = ({ shared }: Item): ShareValue => (shared ? { sharedWithId: shared.partnerId, split: shared.split, ownerPercent: String(shared.ownerPercent) } : noShare);
/** Andelen spelar bara roll när man valt en egen, så annars skickas en giltig siffra. */
export const shareInput = (v: ShareValue) => ({ sharedWithId: v.sharedWithId || null, split: v.split, ownerPercent: v.sharedWithId && v.split === "CUSTOM" ? Number(v.ownerPercent.replace("%", "")) : 50 });
/** Posten med hela summan, så som den ska ändras. */
export const whole = (item: Item): Item => (item.shared ? { ...item, amount: item.shared.full } : item);

export function ShareFields({ partners, value: v, onChange, amount, error }: { partners: Partner[]; value: ShareValue; onChange: (v: ShareValue) => void; amount: number | null; error?: string }) {
  if (!partners.length) return null;
  const partner = partners.find((p) => p.id === v.sharedWithId);
  const terms = shareInput(v);
  const mine = partner && amount !== null && terms.ownerPercent >= 0 && terms.ownerPercent <= 100 ? ownerPart(amount, terms, partner.myIncome, partner.theirIncome) : null;
  return (
    <div className="grid gap-4">
      <SelectField label="Dela med" value={v.sharedWithId} onChange={(e) => onChange({ ...v, sharedWithId: e.target.value })}>
        <option value="">Ingen, den är bara min</option>
        {partners.map((p) => <option key={p.id} value={p.id}>{p.short}</option>)}
      </SelectField>
      {partner && (
        <>
          <Segmented legend="Så delar ni" value={v.split} onChange={(split) => onChange({ ...v, split })} options={[{ value: "EQUAL", label: "Lika" }, { value: "INCOME", label: "Efter inkomst" }, { value: "CUSTOM", label: "Egen andel" }]} />
          {v.split === "CUSTOM" && <TextField label="Din andel i procent" inputMode="numeric" autoComplete="off" value={v.ownerPercent} onChange={(e) => onChange({ ...v, ownerPercent: e.target.value })} error={error} />}
          <div aria-live="polite" className="text-sm">
            {mine !== null && amount !== null && <p>Du betalar <strong className="num">{formatKr(mine)}</strong> och {partner.short} <strong className="num">{formatKr(amount - mine)}</strong>.</p>}
            {v.split === "INCOME" && <p className="text-muted">{partner.myIncome + partner.theirIncome > 0 ? "Räknas om varje månad efter vad ni får in." : "Ingen av er har lagt in någon inkomst än, så det delas lika tills vidare."}</p>}
          </div>
        </>
      )}
    </div>
  );
}

/** Delning av ett lån. Lånets övriga villkor rörs inte. */
export function ShareLoan({ item, partners, onDone }: { item: Item; partners: Partner[]; onDone: () => void }) {
  const [pending, run] = useAction();
  const [v, setV] = useState(shareOf(item));
  const [error, setError] = useState<string>();
  if (!partners.length) return null;
  const month = MONTHS[item.month - 1].toLowerCase();
  return (
    <details className="border-t pt-4" open={Boolean(item.shared)}>
      <summary className="min-h-8 font-semibold">Dela lånet från {month}</summary>
      <form noValidate className="mt-4 grid gap-4" onSubmit={(e) => {
        e.preventDefault();
        run(() => shareItem({ id: item.id, ...shareInput(v) }), { done: "Delningen är sparad.", onOk: onDone, onError: (r) => setError(r.fields?.ownerPercent) });
      }}>
        <ShareFields partners={partners} value={v} onChange={setV} amount={item.amount} error={error} />
        <Button type="submit" variant="soft" disabled={pending} className="justify-self-start">Spara delningen</Button>
      </form>
    </details>
  );
}

/** Det man ser när man öppnar en utgift som någon annan har delat med en. */
export function ReceivedItem({ item, onDone }: { item: Item; onDone: () => void }) {
  const [pending, run] = useAction();
  const { full, partner, split } = item.shared!;
  const month = MONTHS[item.month - 1].toLowerCase();
  return (
    <div className="grid gap-5">
      <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 rounded-2xl bg-sunken p-4">
        <dt className="text-muted">Hela summan</dt><dd className="num text-right">{formatKr(full)}</dd>
        <dt className="text-muted">Delas</dt><dd className="text-right">{split === "EQUAL" ? "lika" : split === "INCOME" ? "efter inkomst" : "med egna andelar"}</dd>
        <dt className="text-muted">{partner}</dt><dd className="num text-right">{formatKr(full - item.amount)}</dd>
        <dt className="border-t pt-2 font-semibold">Din del</dt><dd className="num border-t pt-2 text-right text-lg font-semibold">{formatKr(item.amount)}</dd>
      </dl>
      <p className="text-muted">{partner} har lagt in utgiften och är den som kan ändra den eller markera den som betald.</p>
      <Button variant="danger" className="justify-self-start" disabled={pending} onClick={() => run(() => leaveSharedItem({ id: item.id }), { done: `${item.name} delas inte längre med dig.`, onOk: onDone })}>Sluta dela från {month}</Button>
    </div>
  );
}
