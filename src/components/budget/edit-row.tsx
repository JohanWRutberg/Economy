"use client";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import type { SalaryRow, SeriesRow } from "@/lib/budget";
import { MONTHS, type Period } from "@/lib/period";
import { setPaid } from "@/server/budget-actions";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { SelectField, Switch } from "../ui/form";
import { useAction } from "../use-action";
import { FillForm } from "./fill-item";
import { AddItem, EditItem } from "./items";
import { AddLoan, EditLoan } from "./loan";
import { type MunicipalityOption, SalaryForm } from "./salary-card";
import { type Partner, ReceivedItem, whole } from "./share";

/** Det som behövs för att göra månadsvyns ändringar i årsvyn. En plats per månad. */
export type YearTools = { partners: Partner[][]; salaries: (SalaryRow | null)[]; municipalities: MunicipalityOption[] };

/** Samma ändringar som i månadsvyn, för den månad man väljer. */
export function EditRow({ row, year, start, partners, onClose }: { row: SeriesRow | undefined; year: number; start: number; partners: Partner[][]; onClose: () => void }) {
  return <Dialog open={row !== undefined} onClose={onClose} title={row?.foreign ? row.name : `Ändra ${row?.name ?? ""}`}>{row && <RowForm key={row.seriesId} row={row} year={year} start={start} partners={partners} onDone={onClose} />}</Dialog>;
}

function RowForm({ row, year, start, partners, onDone }: { row: SeriesRow; year: number; start: number; partners: Partner[][]; onDone: () => void }) {
  const [month, setMonth] = useState(row.cells[start - 1] ? start : row.cells.findIndex(Boolean) + 1);
  const [pending, run] = useAction();
  const item = row.cells[month - 1];
  const name = MONTHS[month - 1].toLowerCase();
  return (
    <div className="grid gap-5">
      <SelectField label="Månad" value={month} onChange={(e) => setMonth(Number(e.target.value))}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m} {year}{row.cells[i] ? "" : " (tom)"}</option>)}</SelectField>
      {item && item.kind === "EXPENSE" && !row.foreign && <Switch label={`Betald i ${name}`} checked={item.paid} disabled={pending} onChange={(paid) => run(() => setPaid({ id: item.id, paid }))} />}
      <div key={month}>
        {item
          ? row.foreign ? <ReceivedItem item={item} onDone={onDone} /> : item.loanId ? <EditLoan itemId={item.id} onDone={onDone} /> : <EditItem item={whole(item)} partners={partners[month - 1]} onDone={onDone} />
          : row.loan || row.foreign ? <p className="text-muted">{row.name} har inget belopp i {name}.</p> : <FillForm row={row} period={{ year, month }} onDone={onDone} />}
      </div>
    </div>
  );
}

/** Lönen från den månad man väljer. */
export function SalaryDialog({ open, onClose, year, start, tools }: { open: boolean; onClose: () => void; year: number; start: number; tools: YearTools }) {
  return <Dialog open={open} onClose={onClose} title={`Lön ${year}`}><SalaryYear year={year} start={start} tools={tools} onDone={onClose} /></Dialog>;
}
function SalaryYear({ year, start, tools, onDone }: { year: number; start: number; tools: YearTools; onDone: () => void }) {
  const [month, setMonth] = useState(start);
  return (
    <div className="grid gap-5">
      <SelectField label="Lönen från och med" value={month} onChange={(e) => setMonth(Number(e.target.value))}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m} {year}</option>)}</SelectField>
      <SalaryForm key={month} period={{ year, month }} row={tools.salaries[month - 1]} municipalities={tools.municipalities} onDone={onDone} />
    </div>
  );
}

/** Lägg till från årsvyn. Utan tools är det den önskade budgeten. */
export function YearActions({ year, start, tools, onSalary }: { year: number; start: number; tools?: YearTools; onSalary: () => void }) {
  const [month, setMonth] = useState(start);
  const period: Period = { year, month };
  return (
    <section aria-label="Lägg till i årets budget" className="card flex flex-wrap items-end gap-3 [&>button]:min-h-11">
      <SelectField label="Lägg till från" className="w-44" value={month} onChange={(e) => setMonth(Number(e.target.value))}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</SelectField>
      <AddItem kind="EXPENSE" period={period} partners={tools?.partners[month - 1]} wish={!tools} />
      <AddItem kind="INCOME" period={period} wish={!tools} />
      {tools && <AddLoan period={period} />}
      {tools && <Button variant="soft" onClick={onSalary}>{tools.salaries.some((s) => s?.gross) ? <><Pencil />Ändra lön</> : <><Plus />Lägg in lön</>}</Button>}
    </section>
  );
}
