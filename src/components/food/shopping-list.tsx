"use client";
import { ArrowRight, Check, Plus, Share2 } from "lucide-react";
import { useOptimistic, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { compare, formatSize, missingText, offerText, sameBasket, type StoreId, storeName, totalFor } from "@/lib/food";
import { formatKr, formatNumber } from "@/lib/money";
import type { FoodSettings, ListRow } from "@/server/food";
import { addToList, checkListItem, finishStore, moveListItem } from "@/server/food-actions";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { TextField } from "../ui/form";
import { useAction } from "../use-action";
import { EditProduct } from "./edit-product";

const empty = { name: "", price: "", size: "" };
function AddRow({ known, favorite }: { known: string[]; favorite: StoreId }) {
  const [pending, run] = useAction();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [f, setF] = useState(empty);
  const form = useRef<HTMLFormElement>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const remembered = known.some((k) => k.toLowerCase() === f.name.trim().toLowerCase());
  return (
    <form ref={form} noValidate aria-label="Ny vara" className="grid gap-4 rounded-2xl bg-sunken p-4" onSubmit={(e) => {
      e.preventDefault();
      // Töms direkt, så att nästa vara går att skriva medan den förra sparas. Gick det inte kommer texten tillbaka.
      setErrors({});
      setF(empty);
      form.current?.querySelector("input")?.focus();
      run(() => addToList(f), { onError: (r) => { setErrors(r.fields ?? {}); setF((now) => (now.name || now.price || now.size ? now : f)); } });
    }}>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-[2fr_1fr_1fr]">
        <TextField label="Vara" list="varor" autoComplete="off" placeholder="Kaffe" value={f.name} error={errors.name} onChange={(e) => set({ name: e.target.value })} className="col-span-2 sm:col-span-1" />
        <datalist id="varor">{known.map((k) => <option key={k} value={k} />)}</datalist>
        <TextField label={`Pris på ${storeName(favorite)}`} inputMode="decimal" autoComplete="off" placeholder="Valfritt" value={f.price} error={errors.price} onChange={(e) => set({ price: e.target.value })} />
        <TextField label="Storlek" autoComplete="off" placeholder="500 g" value={f.size} error={errors.size} onChange={(e) => set({ size: e.target.value })} />
      </div>
      {remembered && <p className="text-sm text-muted">Du har köpt varan förut. Lämna priset tomt för att använda det sparade.</p>}
      <Button type="submit" aria-busy={pending} className="justify-self-start"><Plus />Lägg till på listan</Button>
    </form>
  );
}

function FinishForm({ store, total, missing, today, onDone }: { store: string; total: number; missing: number; today: string; onDone: () => void }) {
  const [pending, run] = useAction();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [amount, setAmount] = useState(total ? formatNumber(total) : "");
  const [date, setDate] = useState(today);
  return (
    <form noValidate className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      run(() => finishStore({ store, amount, date }), { done: "Köpet är inlagt och varorna är borta från listan.", onOk: onDone, onError: (r) => setErrors(r.fields ?? {}) });
    }}>
      <p className="text-muted">Skriv summan från kvittot. Den räknas av från matbudgeten, och varorna du har bockat av försvinner från listan.</p>
      <TextField label="Summa på kvittot" inputMode="decimal" autoComplete="off" value={amount} error={errors.amount} onChange={(e) => setAmount(e.target.value)}
        hint={total ? `Förslaget är räknat på dina sparade priser${missing ? `, men ${missingText(missing)}` : ""}.` : undefined} />
      <TextField label="Datum" type="date" max={today} value={date} error={errors.date} onChange={(e) => setDate(e.target.value)} />
      <Button type="submit" disabled={pending} className="justify-self-start">Lägg in köpet</Button>
    </form>
  );
}

function Row({ item, stores, favorite, onCheck, onEdit }: { item: ListRow; stores: StoreId[]; favorite: StoreId; onCheck: () => void; onEdit: () => void }) {
  const [pending, run] = useAction();
  const price = item.prices.find((p) => p.store === item.store);
  // En vara som har flyttats kan alltid jämföras med favoritbutiken igen.
  const offers = compare(price, item.prices.filter((p) => p.store !== item.store && (stores as string[]).includes(p.store)));
  const details = [price?.label, price?.size && price.unit ? formatSize({ size: price.size, unit: price.unit }) : null, price?.member && "medlemspris", price?.stale && `pris från ${price.date}`].filter(Boolean).join(" · ");
  return (
    <li className="py-1.5">
      <div className="flex items-center gap-1">
        <button type="button" role="checkbox" aria-checked={item.checked} aria-label={`${item.name} ligger i korgen`} onClick={onCheck} className="grid size-11 shrink-0 place-items-center">
          <span className={cn("grid size-6 place-items-center rounded-lg border-2 transition", item.checked ? "border-pos bg-pos text-surface" : "border-muted/60")}>{item.checked && <Check className="size-4" strokeWidth={3} />}</span>
        </button>
        <button type="button" onClick={onEdit} aria-label={`Ändra ${item.name}`} className="-mr-2 flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl py-1 pr-2 pl-1 text-left hover:bg-sunken">
          <span className="min-w-0 flex-1">
            <span className={cn("block font-medium wrap-anywhere", item.checked && "text-muted line-through")}>{item.name}{item.quantity > 1 && <span className="num"> × {item.quantity}</span>}</span>
            {details && <span className="block text-sm text-muted">{details}</span>}
          </span>
          {price ? <span className={cn("num font-semibold", item.checked && "text-muted")}>{formatKr(price.price * item.quantity)}</span> : <span className="text-sm font-semibold text-brand underline underline-offset-4">Lägg till pris</span>}
        </button>
      </div>
      {!item.checked && offers.length > 0 && (
        <ul className="ml-12 grid gap-1" aria-label={`${item.name} i andra butiker`}>
          {offers.map((o) => {
            const text = offerText(o);
            const cheaper = o.diff !== null && o.diff < 0;
            const about = [o.label, o.size && o.unit ? formatSize({ size: o.size, unit: o.unit }) : null, o.member && "medlemspris"].filter(Boolean).join(", ");
            return (
              <li key={o.store} className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0"><span className="font-medium">{storeName(o.store)}</span> <span className="num">{formatKr(o.price)}</span>{about && <span className="text-muted"> ({about})</span>}{text && <span className={cheaper ? "font-semibold text-pos" : "text-muted"}> · {text}</span>}</span>
                {(cheaper || o.store === favorite) && <button type="button" disabled={pending} aria-label={`Köp ${item.name} på ${storeName(o.store)}`} onClick={() => run(() => moveListItem({ id: item.id, store: o.store }), { done: `${item.name} köps på ${storeName(o.store)}.` })} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-1 font-semibold text-brand underline underline-offset-4">Köp där<ArrowRight className="size-4" /></button>}
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

/** Vad samma varor kostar i varje butik. Med bara en vara säger raden i listan redan allt. */
function StoreTotals({ items, stores }: { items: ListRow[]; stores: StoreId[] }) {
  const basket = sameBasket(items, stores);
  if (basket.stores.length < 2 || basket.count < 2) return null;
  return (
    <section aria-label="Samma varor i varje butik" className="mt-6 rounded-2xl bg-sunken p-4">
      <h3 className="text-lg">Samma varor i varje butik</h3>
      <ul className="mt-2 divide-y">{basket.stores.map((t) => <li key={t.store} className="flex items-baseline justify-between gap-3 py-2"><span className="font-medium">{storeName(t.store)}</span><span className="num font-semibold">{formatKr(t.total)}</span></li>)}</ul>
      <p className="mt-2 text-sm text-muted">Räknat på {basket.count === items.length ? "hela listan" : `de ${basket.count} av ${items.length} varor som har pris i alla butikerna`}. Förpackningarna kan vara olika stora.</p>
    </section>
  );
}

export function ShoppingList({ items, known, settings, today }: { items: ListRow[]; known: string[]; settings: FoodSettings; today: string }) {
  const [, run] = useAction();
  const [rows, setChecked] = useOptimistic(items, (list, { id, checked }: { id: string; checked: boolean }) => list.map((i) => (i.id === id ? { ...i, checked } : i)));
  const [editing, setEditing] = useState<ListRow | null>(null);
  const [finishing, setFinishing] = useState<string | null>(null);
  const { favorite, stores } = settings;
  const groups = [...Map.groupBy(rows, (i) => i.store)].map(([store, list]) => ({ store, list })).sort((a, b) => Number(b.store === favorite) - Number(a.store === favorite) || storeName(a.store).localeCompare(storeName(b.store), "sv"));
  const total = totalFor(rows);
  const finished = rows.filter((i) => i.store === finishing && i.checked);

  const share = async () => {
    const left = groups.map((g) => ({ ...g, list: g.list.filter((i) => !i.checked) })).filter((g) => g.list.length);
    const text = left.map((g) => [...(left.length > 1 ? [`${storeName(g.store)}:`] : []), ...g.list.map((i) => (i.quantity > 1 ? `${i.name} × ${i.quantity}` : i.name))].join("\n")).join("\n\n");
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast.success("Listan är kopierad."); }
    } catch (e) {
      // Att stänga delningsrutan är inget fel.
      if (!(e instanceof DOMException && e.name === "AbortError")) toast.error("Det gick inte att dela listan.");
    }
  };

  return (
    <section aria-labelledby="lista" className="card min-w-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div><h2 id="lista" className="text-2xl">Inköpslista</h2>{rows.length > 0 && <p className="text-muted">Omkring <span className="num font-semibold text-ink">{formatKr(total.total)}</span>{total.missing > 0 && `, ${missingText(total.missing)}`}</p>}</div>
        {rows.some((i) => !i.checked) && <Button variant="ghost" className="px-4" onClick={share}><Share2 />Dela listan</Button>}
      </div>
      <AddRow known={known} favorite={favorite} />
      {!rows.length && <p className="mt-4 text-muted">Listan är tom. Lägg till det du ska köpa. Priset behöver du bara skriva en gång, sedan minns appen det och jämför med dina andra butiker.</p>}
      {groups.map(({ store, list }) => {
        const sum = totalFor(list);
        const inCart = list.filter((i) => i.checked).length;
        return (
          <section key={store} aria-label={`Köp på ${storeName(store)}`} className="mt-5">
            <h3 className="flex items-baseline justify-between gap-3 border-b pb-2 text-lg"><span>{storeName(store)} <span className="font-sans text-sm font-normal tracking-normal text-muted">{inCart} av {list.length} i korgen</span></span><span className="num">{formatKr(sum.total)}</span></h3>
            <ul className="divide-y">
              {list.map((i) => <Row key={i.id} item={i} stores={stores} favorite={favorite} onEdit={() => setEditing(i)}
                onCheck={() => run(() => { setChecked({ id: i.id, checked: !i.checked }); return checkListItem({ id: i.id, checked: !i.checked }); })} />)}
            </ul>
            {inCart > 0 && <Button className="mt-3" onClick={() => setFinishing(store)}><Check />Klar på {storeName(store)}</Button>}
          </section>
        );
      })}
      <StoreTotals items={rows} stores={stores} />
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing?.name ?? ""}>{editing && <EditProduct item={editing} settings={settings} onDone={() => setEditing(null)} />}</Dialog>
      <Dialog open={finishing !== null} onClose={() => setFinishing(null)} title={`Klar på ${storeName(finishing ?? "")}`}>{finishing && <FinishForm store={finishing} {...totalFor(finished)} today={today} onDone={() => setFinishing(null)} />}</Dialog>
    </section>
  );
}
