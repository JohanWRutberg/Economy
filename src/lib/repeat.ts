import { fromIndex, MAX_YEAR, type Period, toIndex } from "./period";

/** MONTH: varje månad med det senaste beloppet. YEAR: samma månader och belopp som det senaste året. */
export type Repeat = "MONTH" | "YEAR";
type Row = Period & { amount: number };

/** Så många år visas och rullas räkningar på, det här året inräknat. */
export const YEARS_AHEAD = 10;
export const yearsAhead = (from: number) => Array.from({ length: YEARS_AHEAD }, (_, i) => from + i).filter((y) => y <= MAX_YEAR);

/** Det senaste året, räknat bakåt från sista raden. */
const lastYear = (rows: Row[]) => rows.filter((r) => toIndex(r) > toIndex(rows.at(-1)!) - 12);

/** Hur en räkning troligen upprepas. Null om den bara finns en gång, då går det inte att veta. Raderna ska vara i datumordning. */
export function guessRepeat(rows: Row[]): Repeat | null {
  if (rows.length < 2) return null;
  const recent = lastYear(rows);
  const covered = toIndex(recent.at(-1)!) - toIndex(recent[0]) + 1;
  const seasonal = covered === 12 && new Set(recent.map((r) => r.amount)).size > 2;
  return seasonal || recent.length <= covered / 2 ? "YEAR" : "MONTH";
}

/** Nya månader efter den sista, till och med `until`. */
export function rollOut(rows: Row[], repeat: Repeat, until: Period): Row[] {
  const last = rows.at(-1)!;
  const amounts = new Map(lastYear(rows).map((r) => [toIndex(r), r.amount]));
  const added: Row[] = [];
  for (let i = toIndex(last) + 1; i <= toIndex(until); i++) {
    const amount = repeat === "MONTH" ? last.amount : amounts.get(i - 12);
    if (amount === undefined) continue;
    amounts.set(i, amount);
    added.push({ ...fromIndex(i), amount });
  }
  return added;
}
