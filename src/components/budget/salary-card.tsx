"use client";
import { Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import type { SalaryRow } from "@/lib/budget";
import { formatNumber, formatRate, formatRounded } from "@/lib/money";
import { label, MONTHS, type Period } from "@/lib/period";
import { type Raise, raiseText } from "@/lib/raise";
import type { NetSalary } from "@/lib/tax";
import { previewSalary, saveSalary } from "@/server/budget-actions";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Segmented, SelectField, Switch, TextField } from "../ui/form";
import { useAction } from "../use-action";

const kr = (n: number) => formatRounded(n * 100);
const pct = (n: number) => `${n.toLocaleString("sv-SE", { maximumFractionDigits: 3 })} %`;

export type MunicipalityOption = [code: string, name: string];
type Props = { period: Period; salary: NetSalary | null; row: SalaryRow | null; raise: Raise | null; municipalities: MunicipalityOption[]; readOnly: boolean };

/** Lönens väg från brutto till netto, rad för rad. */
function Breakdown({ net }: { net: NetSalary }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-y-1.5">
      <dt className="text-muted">Bruttolön</dt><dd className="num text-right">{kr(net.gross)}</dd>
      <dt className="text-muted">Skatt enligt tabell {net.table}</dt><dd className="num text-right text-neg">{net.tax ? `−${kr(net.tax)}` : kr(0)}</dd>
      <dt className="border-t pt-2 font-semibold">Nettolön</dt><dd className="num border-t pt-2 text-right text-lg font-semibold">{kr(net.net)}</dd>
    </dl>
  );
}

export function SalaryCard({ period, salary, row, raise, municipalities, readOnly }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-lg">Lön</h3>
        {!readOnly && <Button variant="soft" className="min-h-10 px-4" onClick={() => setOpen(true)}><Pencil />{salary ? "Ändra lön" : "Lägg in lön"}</Button>}
      </div>
      {salary ? (
        <>
          <Breakdown net={salary} />
          {raise && <p className="mt-3 rounded-xl bg-sunken px-3 py-2 text-sm"><strong>{raiseText(raise)}.</strong> Från {kr(raise.from)} till {kr(raise.to)} före skatt.</p>}
          {row && <p className="mt-3 text-sm text-muted">{row.raise > 0 ? <>Uppskattat: lönen höjs med {formatRate(row.raise)} varje {MONTHS[row.raiseMonth - 1].toLowerCase()} efter {label(row).toLowerCase()}.{!readOnly && " Blev det något annat ändrar du lönen från den månaden."}</> : "Ingen årlig löneökning är inräknad."}</p>}
          <details className="mt-3 text-sm">
            <summary className="min-h-8 font-medium text-brand">Så räknas skatten</summary>
            <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-muted">
              <dt>Kommunalskatt, {salary.municipality}</dt><dd className="num text-right">{pct(salary.municipalRate)}</dd>
              <dt>Regionskatt</dt><dd className="num text-right">{pct(salary.regionRate)}</dd>
              <dt>Begravningsavgift</dt><dd className="num text-right">{pct(salary.burialRate)}</dd>
              {salary.parish && <><dt>Kyrkoavgift, {salary.parish}</dt><dd className="num text-right">{pct(salary.churchRate)}</dd></>}
              <dt className="font-semibold text-ink">Summa, ger tabell {salary.table}</dt><dd className="num text-right font-semibold text-ink">{pct(salary.rate)}</dd>
            </dl>
            <p className="mt-2 text-muted">Tabellen räknar även in statlig skatt, grundavdrag och jobbskatteavdrag, så avdraget blir inte procentsatsen rakt av.</p>
          </details>
          {salary.taxYear !== period.year && <p className="mt-3 rounded-xl bg-sunken px-3 py-2 text-sm">Preliminärt: Skatteverkets tabeller för {period.year} finns inte här, så vi räknar med {salary.taxYear} års.</p>}
        </>
      ) : <p className="text-muted">{readOnly ? "Ingen lön är inlagd." : "Skriv din bruttolön och välj kommun, så räknar vi ut nettolönen."}</p>}
      <Dialog open={open} onClose={() => setOpen(false)} title={`Lön i ${label(period).toLowerCase()}`}>
        <SalaryForm period={period} row={row} municipalities={municipalities} onDone={() => setOpen(false)} />
      </Dialog>
    </div>
  );
}

export function SalaryForm({ period, row, municipalities, onDone }: { period: Period; row: SalaryRow | null; municipalities: MunicipalityOption[]; onDone: () => void }) {
  const [pending, run] = useAction();
  const [gross, setGross] = useState(row?.gross ? formatNumber(row.gross * 100) : "");
  const [municipalityCode, setMunicipality] = useState(row?.municipalityCode ?? "");
  const [parish, setParish] = useState(row?.parish ?? null);
  const [churchMember, setChurch] = useState(row?.churchMember ?? false);
  const [senior, setSenior] = useState(row?.senior ?? false);
  const [raise, setRaise] = useState(row ? String(row.raise / 100).replace(".", ",") : "2");
  const [raiseMonth, setRaiseMonth] = useState(row?.raiseMonth ?? 1);
  const [scope, setScope] = useState<"forward" | "one">("forward");
  const [preview, setPreview] = useState<{ net: NetSalary; parishes: [string, number][] } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const grossNumber = gross.trim() === "" ? NaN : Number(gross.replace(/\s|kr/g, "").replace(",", "."));
  const { year, month } = period;

  useEffect(() => {
    if (!municipalityCode) return;
    let stale = false;
    const t = setTimeout(async () => {
      const r = await previewSalary({ year, month, gross: Number.isInteger(grossNumber) ? grossNumber : 0, municipalityCode, parish, churchMember, senior }).catch(() => null);
      if (!stale && r?.ok) setPreview(r.data);
    }, 200);
    return () => { stale = true; clearTimeout(t); };
  }, [year, month, grossNumber, municipalityCode, parish, churchMember, senior]);

  const net = preview?.net;
  return (
    <form noValidate className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      if (!Number.isInteger(grossNumber)) return setErrors({ gross: "Skriv lönen i hela kronor, till exempel 38 000." });
      run(() => saveSalary({ year, month, gross: grossNumber, municipalityCode, parish: churchMember ? (parish ?? preview?.parishes[0]?.[0] ?? null) : null, churchMember, senior, raise: raise.trim() || "0", raiseMonth, scope }), { done: "Lönen är sparad.", onOk: onDone, onError: (r) => setErrors(r.fields ?? {}) });
    }}>
      <TextField label="Bruttolön per månad" inputMode="numeric" autoComplete="off" autoFocus placeholder="38 000" value={gross} onChange={(e) => setGross(e.target.value)} error={errors.gross} hint="Lönen före skatt." />
      <Segmented legend="Lönen gäller" value={scope} onChange={setScope} options={[{ value: "forward", label: "Från och med nu" }, { value: "one", label: "Bara den här månaden" }]} />
      {scope === "forward" && (
        <div className="grid gap-4 rounded-2xl bg-sunken p-4 sm:grid-cols-2">
          <TextField label="Löneökning per år, i procent" inputMode="decimal" autoComplete="off" placeholder="2" value={raise} onChange={(e) => setRaise(e.target.value)} error={errors.raise} hint="En uppskattning. Skriv 0 om du inte vill räkna med någon." />
          <SelectField label="Lönen höjs i" value={raiseMonth} onChange={(e) => setRaiseMonth(Number(e.target.value))} hint={`Månaden då den nya lönen betalas ut varje år. Första gången ${MONTHS[raiseMonth - 1].toLowerCase()} ${raiseMonth > month ? year : year + 1}.`}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </SelectField>
        </div>
      )}
      <SelectField label="Kommun" value={municipalityCode} onChange={(e) => { setMunicipality(e.target.value); setParish(null); }} error={errors.municipalityCode} hint="Där du var folkbokförd den 1 november året innan.">
        <option value="" disabled>Välj kommun</option>
        {municipalities.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </SelectField>
      <div className="grid gap-2">
        <Switch label="Medlem i Svenska kyrkan" checked={churchMember} onChange={setChurch} hint={net ? `Kyrkoavgiften är ${pct(net.churchRate)}, ungefär ${kr(net.churchPerMonth)} i månaden.` : "Medlemmar betalar kyrkoavgift via skatten."} />
        {churchMember && preview && preview.parishes.length > 1 && (
          <SelectField label="Församling" value={parish ?? preview.parishes[0][0]} onChange={(e) => setParish(e.target.value)}>
            {preview.parishes.map(([n, fee]) => <option key={n} value={n}>{n} ({pct(fee)})</option>)}
          </SelectField>
        )}
        {net && net.gross > 0 && net.table === net.tableIfToggled && <p className="text-sm text-muted">Skattetabellerna går i hela procent. Här hamnar du i tabell {net.table} oavsett medlemskap, så nettolönen blir densamma varje månad. Skillnaden regleras i deklarationen.</p>}
        <Switch label="Fyllt 66 år vid årets början" checked={senior} onChange={setSenior} hint="Ger lägre skatt på lönen." />
      </div>
      <div aria-live="polite" className="rounded-2xl bg-sunken p-4">{net && net.gross > 0 ? <Breakdown net={net} /> : <p className="text-muted">Fyll i lön och kommun så ser du nettolönen här.</p>}</div>
      <Button type="submit" disabled={pending}>{pending ? "Sparar …" : "Spara lönen"}</Button>
    </form>
  );
}
