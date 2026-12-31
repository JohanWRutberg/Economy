export type Plan = "ANNUITY" | "STRAIGHT";
/** Belopp i öre, ränta i hundradels procent per år. */
export type LoanTerms = { plan: Plan; rate: number; fee: number; monthly: number };
export type LoanMonth = { amount: number; interest: number; balance: number };

export const MAX_LOAN_MONTHS = 600;

export const monthlyInterest = (balance: number, rate: number) => Math.round((balance * rate) / 10_000 / 12);

/** Månadsbeloppet som gör att skulden är betald efter ett visst antal månader. */
export function monthlyFor(plan: Plan, debt: number, rate: number, months: number): number {
  if (plan === "STRAIGHT" || rate === 0) return Math.ceil(debt / months);
  const r = rate / 10_000 / 12;
  return Math.ceil((debt * r) / (1 - (1 + r) ** -months));
}

/** En månads betalning. Sista gången betalas bara det som är kvar. */
export function nextMonth(balance: number, t: LoanTerms): LoanMonth {
  const interest = monthlyInterest(balance, t.rate);
  const repay = Math.min(balance, t.plan === "STRAIGHT" ? t.monthly : t.monthly - interest);
  return { amount: repay + interest + t.fee, interest, balance: balance - repay };
}

/** Månad för månad tills skulden är noll. Null om betalningen inte täcker räntan. */
export function schedule(debt: number, t: LoanTerms): LoanMonth[] | null {
  const months: LoanMonth[] = [];
  let balance = debt;
  while (balance > 0) {
    const m = nextMonth(balance, t);
    if (m.balance >= balance || months.length >= MAX_LOAN_MONTHS) return null;
    months.push(m);
    balance = m.balance;
  }
  return months;
}
