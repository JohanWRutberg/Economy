"use client";
import { Settings2 } from "lucide-react";
import { useState } from "react";
import { STORES, type StoreId } from "@/lib/food";
import { formatKr } from "@/lib/money";
import { MONTHS, type Period } from "@/lib/period";
import type { FoodSettings } from "@/server/food";
import { createFoodBudget, saveFoodSettings } from "@/server/food-actions";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { SelectField, Switch, TextField } from "../ui/form";
import { useAction } from "../use-action";

type Choice = { seriesId: string; name: string };

/** Visas när månaden saknar matbudget: skriv en summa, eller välj en utgift som redan finns. */
export function BudgetForm({ period, choices, settings, bought }: { period: Period; choices: Choice[]; settings: FoodSettings; bought: number }) {
  const [pending, run] = useAction();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string>();
  const month = MONTHS[period.month - 1].toLowerCase();
  return (
    <section aria-labelledby="matbudget" className="card">
      <h2 id="matbudget" className="text-2xl">Vad får maten kosta?</h2>
      <p className="mt-1 max-w-prose text-muted">Skriv vad du vill lägga på mat i månaden, så ser du hela tiden hur mycket som är kvar. Summan läggs in som en utgift i din budget, från {month} och framåt.{bought > 0 && ` Du har redan handlat för ${formatKr(bought)} i ${month}.`}</p>
      <form noValidate className="mt-5 flex flex-wrap items-start gap-3" onSubmit={(e) => {
        e.preventDefault();
        run(() => createFoodBudget({ ...period, amount }), { done: "Matbudgeten är sparad.", onError: (r) => setError(r.fields?.amount) });
      }}>
        <TextField label="Matbudget per månad" inputMode="decimal" autoComplete="off" placeholder="5 000" value={amount} error={error} onChange={(e) => setAmount(e.target.value)} className="w-full sm:w-64" />
        <Button type="submit" disabled={pending} className="sm:mt-6.5">Spara matbudgeten</Button>
      </form>
      {choices.length > 0 && (
        <SelectField label="Finns maten redan bland dina utgifter?" value="" disabled={pending} className="mt-5 max-w-sm" onChange={(e) => run(() => saveFoodSettings({ ...settings, seriesId: e.target.value }), { done: "Matbudgeten är vald." })}>
          <option value="" disabled>Välj utgiften</option>
          {choices.map((c) => <option key={c.seriesId} value={c.seriesId}>{c.name}</option>)}
        </SelectField>
      )}
    </section>
  );
}

export function SettingsButton(props: { settings: FoodSettings; choices: Choice[]; current: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="soft" onClick={() => setOpen(true)}><Settings2 />Mina butiker</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Mina butiker"><SettingsForm {...props} onDone={() => setOpen(false)} /></Dialog>
    </>
  );
}

function SettingsForm({ settings, choices, current, onDone }: { settings: FoodSettings; choices: Choice[]; current: string | null; onDone: () => void }) {
  const [pending, run] = useAction();
  const [favorite, setFavorite] = useState<StoreId>(settings.favorite);
  const [stores, setStores] = useState<StoreId[]>(settings.stores);
  const [seriesId, setSeriesId] = useState(current ?? "");
  return (
    <form className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      // Är inget ändrat behålls valet, så att en gissad post inte låses fast.
      run(() => saveFoodSettings({ favorite, stores, seriesId: seriesId === (current ?? "") ? settings.seriesId : seriesId }), { done: "Butikerna är sparade.", onOk: onDone });
    }}>
      <SelectField label="Favoritbutik" hint="Här hamnar nya varor på listan, och hit jämförs priserna." value={favorite} onChange={(e) => setFavorite(e.target.value as StoreId)}>
        {STORES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </SelectField>
      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Jämför också med</legend>
        {STORES.filter((s) => s.id !== favorite).map((s) => <Switch key={s.id} label={s.name} checked={stores.includes(s.id)} onChange={(on) => setStores((x) => (on ? [...x, s.id] : x.filter((id) => id !== s.id)))} />)}
      </fieldset>
      {choices.length > 0 && (
        <SelectField label="Matbudgeten är utgiften" value={seriesId} onChange={(e) => setSeriesId(e.target.value)}>
          {!current && <option value="" disabled>Välj utgiften</option>}
          {choices.map((c) => <option key={c.seriesId} value={c.seriesId}>{c.name}</option>)}
        </SelectField>
      )}
      <Button type="submit" disabled={pending} className="justify-self-start">Spara</Button>
    </form>
  );
}
