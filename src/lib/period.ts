export type Period = { year: number; month: number };

export const MIN_YEAR = 2020;
export const MAX_YEAR = 2045;
export const MONTHS = ["Januari", "Februari", "Mars", "April", "Maj", "Juni", "Juli", "Augusti", "September", "Oktober", "November", "December"];
export const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "Maj", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dec"];

export const toIndex = (p: Period) => p.year * 12 + p.month - 1;
export const fromIndex = (i: number): Period => ({ year: Math.floor(i / 12), month: (i % 12) + 1 });
export const shift = (p: Period, months: number) => fromIndex(toIndex(p) + months);
/** Pilarna bredvid året. De byter år, men går bara en månad när de passerar ett nyår: januari → december och december → januari. */
export const stepYear = (p: Period, by: 1 | -1) => shift(p, p.month === (by === 1 ? 12 : 1) ? by : by * 12);
export const isSame = (a: Period, b: Period) => a.year === b.year && a.month === b.month;
export const label = (p: Period) => `${MONTHS[p.month - 1]} ${p.year}`;
/** Månadsnummer i ordning till text: [1, 2, 3, 6] → "januari–mars och juni" */
export function monthSpans(months: number[]) {
  const spans: [number, number][] = [];
  for (const m of months) {
    const last = spans.at(-1);
    if (last && last[1] === m - 1) last[1] = m; else spans.push([m, m]);
  }
  const text = spans.map(([a, b]) => (a === b ? MONTHS[a - 1] : `${MONTHS[a - 1]}–${MONTHS[b - 1]}`).toLowerCase());
  return text.length > 1 ? `${text.slice(0, -1).join(", ")} och ${text.at(-1)}` : text.join("");
}
export const daysIn = (p: Period) => new Date(Date.UTC(p.year, p.month, 0)).getUTCDate();
/** Vald dag, eller månadens sista om månaden är kortare. */
export const clampDay = (p: Period, day: number) => Math.min(day, daysIn(p));
/** 0 = måndag */
export const weekday = (p: Period, day: number) => (new Date(Date.UTC(p.year, p.month - 1, day)).getUTCDay() + 6) % 7;
export const isoDate = (p: Period, day: number) => `${p.year}-${String(p.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/** ISO-veckonummer */
export function weekNumber(p: Period, day: number) {
  const d = new Date(Date.UTC(p.year, p.month - 1, day));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86_400_000 + 1) / 7);
}

/** Dagens datum i svensk tid, oavsett var servern står. */
export function today(now = new Date()): Period & { day: number } {
  const [year, month, day] = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(now).split("-").map(Number);
  return { year, month, day };
}

/** Utbetalningsdag: infaller lönen på en helg betalas den ut fredagen innan. */
export function payDate(p: Period, payday: number) {
  const day = clampDay(p, payday);
  const wd = weekday(p, day);
  return wd > 4 ? Math.max(1, day - (wd - 4)) : day;
}

type Params = Record<string, string | string[] | undefined>;
const int = (v: string | string[] | undefined, min: number, max: number) => {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};
/** Läser ?ar=&manad= och faller tillbaka på aktuell månad. */
export function periodFrom(params: Params, now: Period = today()): Period {
  return { year: int(params.ar, MIN_YEAR, MAX_YEAR) ?? now.year, month: int(params.manad, 1, 12) ?? now.month };
}

export function periodHref(base: string, p: Partial<Period>, extra: Record<string, string | undefined> = {}) {
  const q = new URLSearchParams();
  if (p.year) q.set("ar", String(p.year));
  if (p.month) q.set("manad", String(p.month));
  for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v);
  return `${base}?${q}`;
}
