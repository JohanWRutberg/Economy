"use client";
import { Check, ChevronRight } from "lucide-react";
import { Fragment, useState } from "react";
import { cn } from "@/lib/cn";
import type { PlanMonth } from "@/lib/loan";
import { formatNumber, formatRate } from "@/lib/money";
import { label, MONTHS, MONTHS_SHORT, type Period, toIndex } from "@/lib/period";
import { EditLoan } from "../budget/loan";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";

/** Hela kronor, så att fem kolumner får plats på en telefon. */
const kr = (ore: number) => formatNumber(Math.round(ore / 100) * 100);
const num = "num py-2.5 pl-1.5 text-right sm:pl-6";
const YEARS_SHOWN = 10;

/** Lånet månad för månad, samlat per år. Med editName går månaderna att öppna och ändra. */
export function PlanTable({ months, now, editName }: { months: PlanMonth[]; now: Period; editName?: string }) {
  const years = [...new Set(months.map((m) => m.year))];
  const current = years.find((y) => y >= now.year) ?? years[0];
  const [open, setOpen] = useState<Set<number>>(new Set([current]));
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState<PlanMonth | null>(null);
  const shown = all ? years : years.filter((y) => y < current + YEARS_SHOWN);
  const toggle = (y: number) => setOpen((o) => { const next = new Set(o); if (!next.delete(y)) next.add(y); return next; });
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs tracking-tight sm:text-[0.925rem] sm:tracking-normal">
          <thead className="text-muted sm:text-sm">
            <tr>
              <th scope="col" className="py-2 font-medium">Kronor</th>
              <th scope="col" className="pl-2 text-right font-medium sm:pl-6">Betalas</th>
              <th scope="col" className="pl-2 text-right font-medium sm:pl-6">Ränta</th>
              <th scope="col" className="pl-2 text-right font-medium sm:pl-6"><abbr title="Amortering" className="no-underline sm:hidden">Amort.</abbr><span className="hidden sm:inline">Amortering</span></th>
              <th scope="col" className="pl-2 text-right font-medium sm:pl-6">Kvar<span className="hidden sm:inline"> efteråt</span></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((year) => {
              const rows = months.filter((m) => m.year === year);
              const sum = (k: "amount" | "interest" | "repaid") => rows.reduce((n, m) => n + m[k], 0);
              const isOpen = open.has(year);
              return (
                <Fragment key={year}>
                  <tr className="border-t font-semibold">
                    <th scope="row"><button type="button" aria-expanded={isOpen} aria-label={`Visa månaderna ${year}`} onClick={() => toggle(year)} className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-lg pr-2"><ChevronRight className={cn("size-4 text-muted transition-transform", isOpen && "rotate-90")} />{year}</button></th>
                    <td className={num}>{kr(sum("amount"))}</td><td className={num}>{kr(sum("interest"))}</td><td className={num}>{kr(sum("repaid"))}</td><td className={num}>{kr(rows.at(-1)!.balance)}</td>
                  </tr>
                  {isOpen && rows.map((m) => {
                    const before = months[months.indexOf(m) - 1];
                    const isNow = toIndex(m) === toIndex(now);
                    const name = <><span className="sm:hidden">{MONTHS_SHORT[m.month - 1]}</span><span className="hidden sm:inline">{MONTHS[m.month - 1]}</span></>;
                    return (
                      <tr key={m.month} className={cn("align-baseline", isNow && "bg-brand/8", toIndex(m) < toIndex(now) && "text-muted")}>
                        <th scope="row" className="py-1 pl-3 font-medium sm:pl-4">
                          <span className="inline-flex items-center gap-1.5">
                            {editName && m.itemId ? <button type="button" aria-label={`Ändra ${editName} i ${label(m).toLowerCase()}`} onClick={() => setEditing(m)} className="min-h-9 rounded-lg text-left font-medium text-brand underline underline-offset-4">{name}</button> : name}
                            {m.paid && <Check className="size-4 text-pos" aria-label="Betald" />}
                          </span>
                          {editName && m.extra !== 0 && <span className="block text-xs font-normal text-muted">{m.extra > 0 ? "Extra" : "Mindre"} <span className="whitespace-nowrap">{formatNumber(Math.abs(m.extra))}</span></span>}
                          {before && m.rate !== null && before.rate !== m.rate && <span className="block text-xs font-normal text-muted">Ny ränta <span className="whitespace-nowrap">{formatRate(m.rate)}</span></span>}
                        </th>
                        <td className={num}>{kr(m.amount)}</td><td className={num}>{kr(m.interest)}</td><td className={num}>{kr(m.repaid)}</td><td className={cn(num, "font-semibold")}>{kr(m.balance)}</td>
                      </tr>
                    );
                  })}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {shown.length < years.length && <Button variant="soft" className="mt-4" onClick={() => setAll(true)}>Visa alla år till {years.at(-1)}</Button>}
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing ? `${editName}, ${label(editing).toLowerCase()}` : ""}>
        {editing && <EditLoan itemId={editing.itemId!} onDone={() => setEditing(null)} />}
      </Dialog>
    </>
  );
}

/** Genväg till den första månaden som går att ändra. */
export function ChangeLoan({ itemId, title }: { itemId: string; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Ändra lånet</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title}><EditLoan itemId={itemId} onDone={() => setOpen(false)} /></Dialog>
    </>
  );
}
