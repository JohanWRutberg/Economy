export type TaxYear = {
  year: number;
  municipalities: Municipality[];
  tables: Record<string, { amounts: Bracket[]; percents: Bracket[] }>;
};
export type Municipality = {
  code: string;
  name: string;
  municipal: number;
  region: number;
  /** [namn, kyrkoavgift %, begravningsavgift %] */
  parishes: [string, number, number][];
};
/** [från, till (0 = uppåt), under 66 år, 66 år och äldre] */
export type Bracket = [number, number, number, number];
