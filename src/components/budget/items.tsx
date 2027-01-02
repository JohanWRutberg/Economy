"use client";
import { Check, Copy, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Item } from "@/lib/budget";
import { categoryColor, categoryName, EXPENSE_CATEGORIES, guessCategory, INCOME_CATEGORY } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { formatKr, formatNumber, parseKr } from "@/lib/money";
import { clampDay, MONTHS, type Period } from "@/lib/period";
import { yearsAhead } from "@/lib/repeat";
import { type Sort, sortItems, SORTS } from "@/lib/sort";
import { addWish } from "@/server/wish-actions";
import { copyPreviousMonth, createItem, deleteItem, setPaid, updateItem } from "@/server/budget-actions";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Segmented, SelectField, TextField } from "../ui/form";
import { useAction } from "../use-action";
import { EditLoan, LoanForm } from "./loan";
import { noShare, type Partner, ReceivedItem, ShareFields, shareInput, shareOf, whole } from "./share";
import { RollForm } from "./roll-forward";
import { useSort } from "./use-sort";

type Kind = Item["kind"];

function CategorySelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <SelectField label="Kategori" value={value} onChange={(e) => onChange(e.target.value)}>
      {EXPENSE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </SelectField>
  );
}
function DaySelect({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <SelectField label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Ingen dag</option>
      {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>Den {i + 1}:e</option>)}
    </SelectField>
  );
}

/** wish: lägger till posten i den önskade budgeten i stället */
export function AddItem({ kind, period, partners = [], wish = false }: { kind: Kind; period: Period; partners?: Partner[]; wish?: boolean }) {
  const income = kind === "INCOME";
  const [pending, run] = useAction();
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const empty = { name: "", amount: "", category: income ? INCOME_CATEGORY : "ovrigt", dueDay: "", repeat: "ONCE", untilYear: yearsAhead(period.year).at(-1)! };
  const [f, setF] = useState(empty);
  const [chosen, setChosen] = useState(false);
  const [share, setShare] = useState(noShare);
  const nameInput = useRef<HTMLFormElement>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));

  if (!open) return <Button variant={income ? "soft" : "primary"} className={income ? "min-h-10 px-4" : undefined} onClick={() => setOpen(true)}><Plus />{income ? "Lägg till inkomst" : "Lägg till utgift"}</Button>;
  return (
    <form ref={nameInput} noValidate aria-label={income ? "Ny inkomst" : "Ny utgift"} className="grid w-full gap-4 rounded-2xl bg-sunken p-4" onSubmit={(e) => {
      e.preventDefault();
      const item = { ...f, kind, ...period, dueDay: f.dueDay ? Number(f.dueDay) : null };
      run(() => (wish ? addWish(item) : createItem({ ...item, ...shareInput(share) })), {
        done: `${f.name.trim()} är tillagd.`,
        onError: (r) => setErrors(r.fields ?? {}),
        onOk: () => { setErrors({}); setF({ ...empty, repeat: f.repeat, untilYear: f.untilYear }); setChosen(false); setShare(noShare); nameInput.current?.querySelector("input")?.focus(); },
      });
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Namn" autoFocus autoComplete="off" placeholder={income ? "Barnbidrag" : "Hyra"} value={f.name} error={errors.name}
          onChange={(e) => set({ name: e.target.value, ...(!income && !chosen ? { category: guessCategory(e.target.value) ?? "ovrigt" } : {}) })} />
        <TextField label={income ? "Belopp efter skatt" : "Belopp"} inputMode="decimal" autoComplete="off" placeholder="1 235" value={f.amount} error={errors.amount} onChange={(e) => set({ amount: e.target.value })} />
        {!income && <CategorySelect value={f.category} onChange={(category) => { setChosen(true); set({ category }); }} />}
        <DaySelect label={income ? "Kommer in" : "Förfaller"} value={f.dueDay} onChange={(dueDay) => set({ dueDay })} />
        <SelectField label="Upprepa" value={f.repeat} onChange={(e) => set({ repeat: e.target.value })}>
          <option value="ONCE">Bara i {MONTHS[period.month - 1].toLowerCase()}</option>
          <option value="MONTH">Varje månad</option>
          <option value="YEAR">En gång om året, i {MONTHS[period.month - 1].toLowerCase()}</option>
        </SelectField>
        {f.repeat !== "ONCE" && <SelectField label="Till och med" value={f.untilYear} onChange={(e) => set({ untilYear: Number(e.target.value) })}>{yearsAhead(period.year).map((y) => <option key={y} value={y}>December {y}</option>)}</SelectField>}
      </div>
      {!income && <ShareFields partners={partners} value={share} onChange={setShare} amount={parseKr(f.amount)} error={errors.ownerPercent} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Lägger till …" : "Lägg till"}</Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>Klar</Button>
      </div>
    </form>
  );
}

export function EditItem({ item, partners, onDone }: { item: Item; partners: Partner[]; onDone: () => void }) {
  const income = item.kind === "INCOME";
  const [pending, run] = useAction();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [f, setF] = useState({ name: item.name, amount: formatNumber(item.amount), category: item.category, dueDay: item.dueDay ? String(item.dueDay) : "" });
  const [scope, setScope] = useState<"one" | "forward">("one");
  const [asLoan, setAsLoan] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [share, setShare] = useState(shareOf(item));
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  if (asLoan) return <LoanForm period={item} itemId={item.id} submit="Gör om till lån" onDone={onDone} initial={{ name: f.name, dueDay: f.dueDay, mode: "FIXED", payment: f.amount }} />;
  return (
    <>
      <form noValidate className="grid gap-5" onSubmit={(e) => {
        e.preventDefault();
        run(() => updateItem({ ...f, ...shareInput(share), id: item.id, scope, dueDay: f.dueDay ? Number(f.dueDay) : null }), { done: "Ändringen är sparad.", onOk: onDone, onError: (r) => setErrors(r.fields ?? {}) });
      }}>
        <TextField label="Namn" autoComplete="off" value={f.name} error={errors.name} onChange={(e) => set({ name: e.target.value })} />
        <TextField label="Belopp" inputMode="decimal" autoComplete="off" value={f.amount} error={errors.amount} onChange={(e) => set({ amount: e.target.value })} />
        {!income && <CategorySelect value={f.category} onChange={(category) => set({ category })} />}
        {f.category === "lan" && <button type="button" onClick={() => setAsLoan(true)} className="min-h-8 justify-self-start font-semibold text-brand underline underline-offset-4">Räkna med ränta och amortering</button>}
        <DaySelect label={income ? "Kommer in" : "Förfaller"} value={f.dueDay} onChange={(dueDay) => set({ dueDay })} />
        {!income && <ShareFields partners={partners} value={share} onChange={setShare} amount={parseKr(f.amount)} error={errors.ownerPercent} />}
        <Segmented legend="Gäller för" value={scope} onChange={setScope} options={[{ value: "one", label: MONTHS[item.month - 1] }, { value: "forward", label: `${MONTHS[item.month - 1]} och framåt` }]} />
        <div className="flex flex-wrap justify-between gap-2">
          <Button type="submit" disabled={pending}>Spara</Button>
          <Button variant="danger" disabled={pending} onClick={() => run(() => deleteItem({ id: item.id, scope }), { done: `${item.name} är borttagen.`, onOk: onDone })}><Trash2 />{scope === "one" ? "Ta bort i månaden" : "Ta bort framåt"}</Button>
        </div>
      </form>
      <div className="mt-5 border-t pt-4">
        {rolling ? <><h3 className="mb-4 text-lg">Rulla på i upp till tio år</h3><RollForm seriesId={item.seriesId} onDone={onDone} /></> : <button type="button" onClick={() => setRolling(true)} className="min-h-8 font-semibold text-brand underline underline-offset-4">Rulla på i upp till tio år</button>}
      </div>
    </>
  );
}

export function SortSelect({ value, onChange }: { value: Sort; onChange: (v: Sort) => void }) {
  return (
    <label className="mb-1 flex w-fit items-center gap-1.5 text-sm text-muted">Sortera
      <select value={value} onChange={(e) => onChange(e.target.value as Sort)} className="min-h-11 cursor-pointer rounded-lg bg-transparent font-semibold text-ink">
        {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
    </label>
  );
}

/** showPaid: om det syns vilka räkningar som är betalda. Det hör bara till den verkliga budgeten. */
export function ItemList({ items, readOnly, partners = [], showPaid = true }: { items: Item[]; readOnly: boolean; partners?: Partner[]; showPaid?: boolean }) {
  const [editing, setEditing] = useState<Item | null>(null);
  const [pending, run] = useAction();
  const [optimistic, setOptimistic] = useState<Record<string, boolean>>({});
  const [sort, setSort] = useSort();
  const sortable = items.length > 1 && items[0].kind === "EXPENSE";
  const sorted = sortItems(items, sortable ? sort : "day");
  return (
    <>
      {sortable && <SortSelect value={sort} onChange={setSort} />}
      {showPaid && items[0]?.kind === "EXPENSE" && <p className="text-xs font-semibold text-muted">Betald</p>}
      <ul className="divide-y">
        {sorted.map((item) => {
          const expense = item.kind === "EXPENSE";
          const paid = showPaid && (optimistic[item.id] ?? item.paid);
          const received = item.shared?.mine === false;
          const body = (
            <>
              <span className="min-w-0 flex-1 text-left">
                <span className={cn("block truncate font-medium", paid && "text-muted")}>{item.name}</span>
                <span className="flex items-center gap-1.5 text-sm text-muted">
                  {item.who && <span className="shrink-0">{item.who}{(expense || item.dueDay) && " ·"}</span>}
                  {expense && <><span className="size-2 shrink-0 rounded-full" style={{ background: categoryColor(item.category) }} /><span className="truncate">{categoryName(item.category)}</span></>}
                  {item.dueDay && <span className="shrink-0">{expense && "· "}<span className={expense ? "hidden sm:inline" : undefined}>{expense ? "förfaller" : "kommer in"} </span>{clampDay(item, item.dueDay)}/{item.month}</span>}
                </span>
                {item.shared && <span className="block text-sm text-muted">{received ? `Delas av ${item.shared.partner}` : `Delas med ${item.shared.partner}`}, hela summan är <span className="num">{formatKr(item.shared.full)}</span></span>}
              </span>
              <span className={cn("num font-semibold", paid && "text-muted")}>{formatKr(item.amount)}</span>
            </>
          );
          return (
            <li key={item.id} className="flex items-center gap-1">
              {expense && showPaid && (readOnly || received ? (
                <span className={cn("grid shrink-0 place-items-center text-pos", readOnly ? "size-9" : "size-11")} aria-label={paid ? "Betald" : "Inte betald"} role="img">{paid && <Check className="size-5" />}</span>
              ) : (
                <button type="button" role="checkbox" aria-checked={paid} aria-label={`${item.name} är betald`} title={paid ? "Betald" : "Markera som betald"} disabled={pending}
                  onClick={() => {
                    setOptimistic((o) => ({ ...o, [item.id]: !paid }));
                    const clear = () => setOptimistic((o) => Object.fromEntries(Object.entries(o).filter(([id]) => id !== item.id)));
                    run(() => setPaid({ id: item.id, paid: !paid }), { onOk: clear, onError: clear });
                  }} className="grid size-11 shrink-0 place-items-center">
                  <span className={cn("grid size-6 place-items-center rounded-lg border-2 transition", paid ? "border-pos bg-pos text-surface" : "border-muted/60")}>{paid && <Check className="size-4" strokeWidth={3} />}</span>
                </button>
              ))}
              {readOnly ? <div className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2">{body}</div> : (
                <button type="button" aria-label={`${received ? "Visa" : "Ändra"} ${item.name}, ${formatKr(item.amount)}`} onClick={() => setEditing(received ? item : whole(item))} className={cn("-mr-2 flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl py-2 pr-2 hover:bg-sunken", expense ? "pl-1" : "-ml-2 pl-2")}>{body}</button>
              )}
            </li>
          );
        })}
      </ul>
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing?.loanId || editing?.shared?.mine === false ? editing.name : `Ändra ${editing?.name ?? ""}`}>
        {editing && (editing.shared?.mine === false ? <ReceivedItem item={editing} onDone={() => setEditing(null)} />
          : editing.loanId ? <EditLoan itemId={editing.id} onDone={() => setEditing(null)} />
            : <EditItem item={editing} partners={partners} onDone={() => setEditing(null)} />)}
      </Dialog>
    </>
  );
}

export function CopyMonth({ period, from }: { period: Period; from: string }) {
  const [pending, run] = useAction();
  return <Button variant="soft" disabled={pending} onClick={() => run(() => copyPreviousMonth(period), { done: "Månaden är kopierad." })}><Copy />Kopiera från {from}</Button>;
}

