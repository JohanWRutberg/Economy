import { MAX_YEAR, type Period, shift, toIndex } from "./period";

export type Plan = "ANNUITY" | "STRAIGHT";
/** Belopp i öre, ränta i hundradels procent per år. */
export type LoanTerms = { plan: Plan; rate: number; fee: number; monthly: number };
/** extra = det som betalas utöver planen, minus om det är mindre. */
export type LoanMonth = { amount: number; interest: number; balance: number; extra: number };
/** Villkoren från start, och ändringarna som tar över från sin månad. */
export type LoanHistory = LoanTerms & { changes: (Period & LoanTerms)[] };

export const LOAN_KINDS = [
  { id: "MORTGAGE", name: "Bolån" },
  { id: "CAR", name: "Billån" },
  { id: "PRIVATE", name: "Privatlån" },
  { id: "STUDENT", name: "Studielån" },
  { id: "CREDIT_CARD", name: "Kreditkort" },
  { id: "INSTALLMENT", name: "Avbetalning" },
  { id: "OTHER", name: "Annat lån" },
] as const;
export type LoanKind = (typeof LOAN_KINDS)[number]["id"];
export const LOAN_KIND_IDS = LOAN_KINDS.map((k) => k.id) as [LoanKind, ...LoanKind[]];
export const loanKindName = (id: LoanKind) => LOAN_KINDS.find((k) => k.id === id)!.name;

/** Bolån för sig och allt annat för sig: de är så olika stora att de små annars inte syns. Tomma grupper är inte med. */
export function groupLoans<T extends { kind: LoanKind }>(loans: T[]): { id: "home" | "other"; name: string; loans: T[] }[] {
  return [
    { id: "home" as const, name: "Bolån", loans: loans.filter((l) => l.kind === "MORTGAGE") },
    { id: "other" as const, name: "Övriga lån", loans: loans.filter((l) => l.kind !== "MORTGAGE") },
  ].filter((g) => g.loans.length > 0);
}

export const MAX_LOAN_MONTHS = 600;
/** Så långt räknar vi. Ett bolån med en procents amortering tar hundra år. */
const MAX_SCHEDULE_MONTHS = 1440;

export const monthlyInterest = (balance: number, rate: number) => Math.round((balance * rate) / 10_000 / 12);
export const isInterestOnly = (t: LoanTerms) => t.plan === "STRAIGHT" && t.monthly === 0;
/** Så betalas lånet, i ord */
export const loanForm = (t: LoanTerms) => (t.plan === "ANNUITY" ? "annuitetslån" : isInterestOnly(t) ? "amorteringsfritt" : "rak amortering");

/** Månadsbeloppet som gör att skulden är betald efter ett visst antal månader. */
export function monthlyFor(plan: Plan, debt: number, rate: number, months: number): number {
  if (plan === "STRAIGHT" || rate === 0) return Math.ceil(debt / months);
  const r = rate / 10_000 / 12;
  return Math.ceil((debt * r) / (1 - (1 + r) ** -months));
}

/** En månads betalning. Det går aldrig att betala mer än det som är kvar. */
export function nextMonth(debt: number, t: LoanTerms, extra = 0): LoanMonth {
  const interest = monthlyInterest(debt, t.rate);
  const all = debt + interest + t.fee;
  const planned = Math.min(all, (t.plan === "STRAIGHT" ? t.monthly + interest : t.monthly) + t.fee);
  const amount = Math.max(0, Math.min(all, planned + extra));
  return { amount, interest, balance: all - amount, extra: amount - planned };
}

/** Villkoren som gäller en viss månad: den senaste ändringen som börjat gälla. */
export function termsFor({ changes, ...start }: LoanHistory, p: Period): LoanTerms {
  let current: (Period & LoanTerms) | null = null;
  for (const c of changes) if (toIndex(c) <= toIndex(p) && (!current || toIndex(c) > toIndex(current))) current = c;
  const { plan, rate, fee, monthly } = current ?? start;
  return { plan, rate, fee, monthly };
}

/**
 * Månad för månad tills skulden är noll. Null om den aldrig blir det.
 * Ett amorteringsfritt lån har inget slut, så det läggs ut så långt vi räknar.
 */
export function schedule(debt: number, terms: LoanTerms | ((i: number) => LoanTerms), extraAt: (i: number) => number = () => 0): LoanMonth[] | null {
  const at = typeof terms === "function" ? terms : () => terms;
  const months: LoanMonth[] = [];
  let balance = debt;
  while (balance > 0 && months.length < MAX_SCHEDULE_MONTHS) {
    const m = nextMonth(balance, at(months.length), extraAt(months.length));
    months.push(m);
    balance = m.balance;
  }
  return balance === 0 || isInterestOnly(at(months.length - 1)) ? months : null;
}

export type PlanMonth = Period & LoanMonth & {
  /** Posten i budgeten. Saknas efter det sista året som budgeten täcker. */
  itemId: string | null;
  repaid: number;
  /** Saknas när flera lån räknas ihop */
  rate: number | null;
  paid: boolean;
};
type StoredMonth = Period & LoanMonth & { id: string; paid: boolean };

const isLastStored = (p: Period) => p.year === MAX_YEAR && p.month === 12;

/** Lånets alla månader. Budgeten slutar efter MAX_YEAR, men lånet räknas ända till sista betalningen. */
export function planMonths(stored: StoredMonth[], loan: LoanHistory): PlanMonth[] {
  const row = (m: Period & LoanMonth, itemId: string | null, paid: boolean): PlanMonth => {
    const { rate, fee } = termsFor(loan, m);
    return { year: m.year, month: m.month, amount: m.amount, interest: m.interest, balance: m.balance, extra: m.extra, repaid: m.amount - m.interest - fee, rate, itemId, paid };
  };
  const rows = stored.map((m) => row(m, m.id, m.paid));
  const last = stored.at(-1);
  if (!last || last.balance === 0 || !isLastStored(last)) return rows;
  const terms = termsFor(loan, last);
  if (isInterestOnly(terms)) return rows;
  return [...rows, ...(schedule(last.balance, terms) ?? []).map((m, i) => row({ ...m, ...shift(last, i + 1) }, null, false))];
}

/** Månaden då lånet är färdigbetalt. Null om det saknar slut eller avslutas med skuld kvar. */
export function payoff(months: (Period & { balance: number })[]): Period | null {
  const last = months.at(-1);
  return last?.balance === 0 ? { year: last.year, month: last.month } : null;
}

/** Skulden just nu: betalningen den här månaden räknas av först när den är markerad som betald. */
export function debtNow(months: PlanMonth[], now: Period): number {
  const m = months.find((x) => toIndex(x) >= toIndex(now));
  if (!m) return 0;
  return toIndex(m) === toIndex(now) && m.paid ? m.balance : m.balance + m.repaid;
}

/** Flera lån ihop, månad för månad. Lån utan slut finns bara till och med MAX_YEAR, så då slutar summan där. */
export function combinePlans(plans: PlanMonth[][]): PlanMonth[] {
  const endless = plans.some((p) => p.length && p.at(-1)!.balance > 0 && isLastStored(p.at(-1)!));
  const sums = new Map<number, PlanMonth>();
  for (const m of plans.flat()) {
    if (endless && m.year > MAX_YEAR) continue;
    const sum = sums.get(toIndex(m)) ?? { year: m.year, month: m.month, amount: 0, interest: 0, balance: 0, extra: 0, repaid: 0, rate: null, itemId: null, paid: true };
    sums.set(toIndex(m), { ...sum, amount: sum.amount + m.amount, interest: sum.interest + m.interest, balance: sum.balance + m.balance, extra: sum.extra + m.extra, repaid: sum.repaid + m.repaid, paid: sum.paid && m.paid });
  }
  return [...sums.entries()].sort(([a], [b]) => a - b).map(([, m]) => m);
}
