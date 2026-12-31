"use client";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, type TooltipContentProps, XAxis, YAxis } from "recharts";
import { EXPENSE_CATEGORIES } from "@/lib/categories";
import { formatRounded } from "@/lib/money";
import { MONTHS, MONTHS_SHORT } from "@/lib/period";

export type StatMonth = { month: number; income: number; spent: number; left: number; total: number; byCategory: Record<string, number> };

const axis = { tick: { fill: "var(--muted)", fontSize: 13 }, tickLine: false, axisLine: false } as const;
const thousands = (v: number) => (v === 0 ? "0" : (Math.abs(v) < 100_000 ? formatRounded(v) : `${(v / 100_000).toLocaleString("sv-SE", { maximumFractionDigits: 1 })} tkr`));
const cursor = { fill: "var(--ink)", opacity: 0.06 };

function Tip({ active, payload, label, sum }: Partial<TooltipContentProps<number, string>> & { sum?: boolean }) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter((p) => Number(p.value) !== 0);
  return (
    <div className="rounded-xl border bg-surface px-3.5 py-2.5 text-sm shadow-lg">
      <p className="mb-1 font-semibold">{MONTHS[Number(label) - 1]}</p>
      <ul className="grid gap-0.5">
        {rows.map((p) => <li key={String(p.dataKey)} className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: p.color }} /><span className="text-muted">{p.name}</span><span className="num ml-auto pl-4 font-semibold">{formatRounded(Number(p.value))}</span></li>)}
        {sum && rows.length > 1 && <li className="mt-1 flex border-t pt-1"><span className="text-muted">Totalt</span><span className="num ml-auto pl-4 font-semibold">{formatRounded(rows.reduce((n, p) => n + Number(p.value), 0))}</span></li>}
      </ul>
    </div>
  );
}

export function Legend({ items }: { items: { name: string; color: string }[] }) {
  return <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">{items.map((i) => <li key={i.name} className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: i.color }} />{i.name}</li>)}</ul>;
}

const frame = { margin: { top: 8, right: 4, left: 0, bottom: 0 } };
const months = <XAxis dataKey="month" tickFormatter={(m: number) => MONTHS_SHORT[m - 1]} interval="preserveStartEnd" minTickGap={4} {...axis} />;
/** Jämna steg på axeln (1, 2 eller 5 gånger en tiopotens), alltid från noll. */
function amounts(values: number[]) {
  const max = Math.max(...values, 100), min = Math.min(...values, 0);
  const rough = (max - min) / 4, power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
  const from = Math.floor(min / step), to = Math.ceil(max / step);
  const ticks = Array.from({ length: to - from + 1 }, (_, i) => (from + i) * step);
  return <YAxis ticks={ticks} domain={[ticks[0], ticks.at(-1)!]} interval={0} tickFormatter={thousands} width={58} {...axis} />;
}
const grid = <CartesianGrid vertical={false} stroke="var(--line)" />;

export function InOutChart({ data }: { data: StatMonth[] }) {
  return (
    <>
      <Legend items={[{ name: "Inkomster", color: "var(--cat-transport)" }, { name: "Utgifter", color: "var(--cat-lan)" }]} />
      <div className="h-72">
        <ResponsiveContainer>
          <BarChart data={data} barGap={2} {...frame} accessibilityLayer>
            {grid}{months}{amounts(data.flatMap((m) => [m.income, m.spent]))}
            <Tooltip cursor={cursor} content={<Tip />} />
            <Bar dataKey="income" name="Inkomster" fill="var(--cat-transport)" radius={[4, 4, 0, 0]} maxBarSize={20} />
            <Bar dataKey="spent" name="Utgifter" fill="var(--cat-lan)" radius={[4, 4, 0, 0]} maxBarSize={20} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}

export function CategoryChart({ data }: { data: StatMonth[] }) {
  const used = EXPENSE_CATEGORIES.filter((c) => data.some((m) => m.byCategory[c.id]));
  return (
    <>
      <Legend items={used.map((c) => ({ name: c.name, color: `var(--cat-${c.id})` }))} />
      <div className="h-72">
        <ResponsiveContainer>
          <BarChart data={data} {...frame} accessibilityLayer>
            {grid}{months}{amounts(data.map((m) => m.spent))}
            <Tooltip cursor={cursor} content={<Tip sum />} />
            {used.map((c) => <Bar key={c.id} dataKey={(m: StatMonth) => m.byCategory[c.id]} name={c.name} stackId="a" fill={`var(--cat-${c.id})`} stroke="var(--surface)" strokeWidth={1} maxBarSize={28} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}

export function SavingsChart({ data }: { data: StatMonth[] }) {
  return (
    <div className="h-64">
      <ResponsiveContainer>
        <LineChart data={data} {...frame} accessibilityLayer>
          {grid}{months}{amounts(data.map((m) => m.total))}
          <Tooltip cursor={{ stroke: "var(--muted)" }} content={<Tip />} />
          {data.some((m) => m.total < 0) && <ReferenceLine y={0} stroke="var(--muted)" />}
          <Line dataKey="total" name="Kvar sedan januari" stroke="var(--cat-transport)" strokeWidth={2} dot={{ r: 4, fill: "var(--cat-transport)", stroke: "var(--surface)", strokeWidth: 2 }} activeDot={{ r: 6, stroke: "var(--surface)", strokeWidth: 2 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
