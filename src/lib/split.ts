export type Split = "EQUAL" | "INCOME" | "CUSTOM";
export type SplitTerms = { split: Split; ownerPercent: number };

/** Den del av en gemensam utgift som ligger på den som lade in den, i öre. Resten är den andras. */
export function ownerPart(amount: number, { split, ownerPercent }: SplitTerms, ownerIncome: number, partnerIncome: number) {
  if (split === "CUSTOM") return Math.round((amount * ownerPercent) / 100);
  const both = ownerIncome + partnerIncome;
  // Utan inkomster finns inget att gå efter, så då delas det lika.
  if (split === "INCOME" && both > 0) return Math.round((amount * ownerIncome) / both);
  return Math.round(amount / 2);
}

type Owed = { amount: number; shared?: { mine: boolean; partnerId: string } };
/** Vad en person är skyldig en annan för utgifter som den andra har lagt in. */
export const owedTo = (expenses: Owed[], partnerId: string) =>
  expenses.reduce((n, e) => (e.shared && !e.shared.mine && e.shared.partnerId === partnerId ? n + e.amount : n), 0);
