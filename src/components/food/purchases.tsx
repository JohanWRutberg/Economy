"use client";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { OTHER_STORE, STORES, storeName } from "@/lib/food";
import { formatKr } from "@/lib/money";
import { isoDate, MONTHS, type Period } from "@/lib/period";
import type { FoodMonth } from "@/server/food";
import { addPurchase, deletePurchase } from "@/server/food-actions";
import { Button, IconButton } from "../ui/button";
import { SelectField, TextField } from "../ui/form";
import { useAction } from "../use-action";

type Purchase = FoodMonth["purchases"][number];

function AddPurchase({ initialDate, favorite, today }: { initialDate: string; favorite: string; today: string }) {
  const [pending, run] = useAction();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const empty = { amount: "", store: favorite, date: initialDate, note: "" };
  const [f, setF] = useState(empty);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  return (
    <form noValidate aria-label="Nytt köp" className="grid gap-4 rounded-2xl bg-sunken p-4" onSubmit={(e) => {
      e.preventDefault();
      run(() => addPurchase(f), { done: "Köpet är inlagt.", onError: (r) => setErrors(r.fields ?? {}), onOk: () => { setErrors({}); setF({ ...empty, store: f.store, date: f.date }); } });
    }}>
      <div className="grid gap-4 min-[26rem]:grid-cols-2">
        <TextField label="Belopp" inputMode="decimal" autoComplete="off" placeholder="489,50" value={f.amount} error={errors.amount} onChange={(e) => set({ amount: e.target.value })} />
        <SelectField label="Butik" value={f.store} onChange={(e) => set({ store: e.target.value })}>
          {STORES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          <option value={OTHER_STORE}>{storeName(OTHER_STORE)}</option>
        </SelectField>
        <TextField label="Datum" type="date" max={today} value={f.date} error={errors.date} onChange={(e) => set({ date: e.target.value })} />
        <TextField label="Anteckning" autoComplete="off" placeholder="Valfritt" value={f.note} error={errors.note} onChange={(e) => set({ note: e.target.value })} />
      </div>
      <Button type="submit" disabled={pending} className="justify-self-start"><Plus />Lägg in köpet</Button>
    </form>
  );
}

export function Purchases({ period, purchases, favorite, today, current }: { period: Period; purchases: Purchase[]; favorite: string; today: string; current: boolean }) {
  const [pending, run] = useAction();
  const month = MONTHS[period.month - 1].toLowerCase();
  const total = purchases.reduce((n, p) => n + p.amount, 0);
  const byStore = [...Map.groupBy(purchases, (p) => p.store)].map(([store, list]) => ({ store, total: list.reduce((n, p) => n + p.amount, 0) })).sort((a, b) => b.total - a.total);
  return (
    <section id="nytt-kop" aria-labelledby="kop" className="card min-w-0 scroll-mt-20">
      <div className="flex items-baseline justify-between gap-3"><h2 id="kop" className="text-2xl">Köp i {month}</h2><p className="num text-lg font-semibold">{formatKr(total)}</p></div>
      <p className="mt-1 mb-4 text-muted">Lägg in det som står på kvittot, så räknas det av från matbudgeten.</p>
      <AddPurchase initialDate={current ? today : isoDate(period, 1)} favorite={favorite} today={today} />
      {byStore.length > 1 && (
        <dl className="mt-5 grid gap-2" aria-label="Per butik">
          {byStore.map((s) => (
            <div key={s.store} className="grid grid-cols-[6rem_1fr_auto] items-center gap-3 text-sm">
              <dt className="truncate font-medium">{storeName(s.store)}</dt>
              <dd className="contents"><span className="h-2.5 rounded-full bg-sunken" aria-hidden><span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(2, (s.total / byStore[0].total) * 100)}%` }} /></span><span className="num font-semibold">{formatKr(s.total)}</span></dd>
            </div>
          ))}
        </dl>
      )}
      {purchases.length > 0 ? (
        <ul className="mt-4 divide-y" aria-label="Köpen">
          {purchases.map((p) => (
            <li key={p.id} className="flex min-h-14 items-center gap-2 py-1.5">
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{storeName(p.store)}</span><span className="block truncate text-sm text-muted">{p.day}/{period.month}{p.who && ` · ${p.who}`}{p.note && ` · ${p.note}`}</span></span>
              <span className="num font-semibold">{formatKr(p.amount)}</span>
              {p.who ? <span className="w-11" /> : <IconButton label={`Ta bort köpet ${storeName(p.store)}, ${formatKr(p.amount)}`} disabled={pending} onClick={() => run(() => deletePurchase({ id: p.id }), { done: "Köpet är borttaget." })}><Trash2 /></IconButton>}
            </li>
          ))}
        </ul>
      ) : <p className="mt-4 text-muted">Inga köp i {month} än.</p>}
    </section>
  );
}
