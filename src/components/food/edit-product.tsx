"use client";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { formatSize, type StoreId, storeName } from "@/lib/food";
import { formatNumber } from "@/lib/money";
import type { FoodSettings, ListRow } from "@/server/food";
import { removeListItem, saveListItem } from "@/server/food-actions";
import { Button } from "../ui/button";
import { SelectField, TextField } from "../ui/form";
import { useAction } from "../use-action";

/** Varans antal, butik och pris i var och en av de valda butikerna. */
export function EditProduct({ item, settings, onDone }: { item: ListRow; settings: FoodSettings; onDone: () => void }) {
  const [pending, run] = useAction();
  const [error, setError] = useState<{ text: string; fields: Record<string, string> } | null>(null);
  // Butiken varan ligger i ska alltid gå att välja, även om man har slutat jämföra med den.
  const stores = [settings.favorite, ...settings.stores.filter((s) => s !== settings.favorite), ...(settings.stores.includes(item.store as StoreId) ? [] : [item.store as StoreId])];
  const [f, setF] = useState({ name: item.name, quantity: String(item.quantity), store: item.store });
  const [prices, setPrices] = useState(stores.map((store) => {
    const p = item.prices.find((x) => x.store === store);
    return { store, price: p ? formatNumber(p.price) : "", size: p?.size && p.unit ? formatSize({ size: p.size, unit: p.unit }) : "", label: p?.label ?? "", member: p?.member ?? false, confirmed: false, stale: p?.stale ? p.date : null };
  }));
  const setPrice = (store: string, patch: Partial<(typeof prices)[number]>) => setPrices((list) => list.map((p) => (p.store === store ? { ...p, ...patch } : p)));
  const check = "flex min-h-11 items-center gap-2.5 text-sm font-medium [&_input]:size-5 [&_input]:accent-brand";
  return (
    <form noValidate className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      run(() => saveListItem({ ...f, id: item.id, quantity: Number(f.quantity), prices: prices.map(({ store, price, size, label, member, confirmed }) => ({ store, price, size, label, member, confirmed })) }),
        { done: "Varan är sparad.", onOk: onDone, onError: (r) => setError({ text: r.error, fields: r.fields ?? {} }) });
    }}>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-[2fr_1fr_1fr]">
        <TextField label="Vara" autoComplete="off" value={f.name} error={error?.fields.name} onChange={(e) => setF({ ...f, name: e.target.value })} className="col-span-2 sm:col-span-1" />
        <TextField label="Antal" inputMode="numeric" autoComplete="off" value={f.quantity} error={error?.fields.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} />
        <SelectField label="Köp på" value={f.store} onChange={(e) => setF({ ...f, store: e.target.value })}>{stores.map((s) => <option key={s} value={s}>{storeName(s)}</option>)}</SelectField>
      </div>
      <div>
        <h3 className="text-lg">Pris i butikerna</h3>
        <p className="mt-1 text-sm text-muted">Skriv priset för en förpackning. Med storleken ifylld kan olika stora förpackningar jämföras per kilo eller liter.</p>
      </div>
      {prices.map((p) => (
        <fieldset key={p.store} className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-sunken p-4">
          <legend className="contents"><span className="col-span-2 font-semibold">{storeName(p.store)}</span></legend>
          <TextField label="Pris" inputMode="decimal" autoComplete="off" placeholder="59,90" value={p.price} onChange={(e) => setPrice(p.store, { price: e.target.value })} />
          <TextField label="Storlek" autoComplete="off" placeholder="500 g" value={p.size} onChange={(e) => setPrice(p.store, { size: e.target.value })} />
          <TextField label="Märke eller sort" autoComplete="off" placeholder="Valfritt" value={p.label} onChange={(e) => setPrice(p.store, { label: e.target.value })} className="col-span-2" />
          <div className="col-span-2 flex flex-wrap gap-x-6">
            <label className={check}><input type="checkbox" checked={p.member} onChange={(e) => setPrice(p.store, { member: e.target.checked })} />Medlemspris</label>
            {p.stale && <label className={check}><input type="checkbox" checked={p.confirmed} onChange={(e) => setPrice(p.store, { confirmed: e.target.checked })} />Priset från {p.stale} stämmer fortfarande</label>}
          </div>
        </fieldset>
      ))}
      {error && <p role="alert" className="text-sm text-neg">{error.text}</p>}
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="submit" disabled={pending}>Spara</Button>
        <Button variant="danger" disabled={pending} onClick={() => run(() => removeListItem({ id: item.id }), { done: `${item.name} är borta från listan.`, onOk: onDone })}><Trash2 />Ta bort från listan</Button>
      </div>
    </form>
  );
}
