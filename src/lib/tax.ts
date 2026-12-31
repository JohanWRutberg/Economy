import { TAX_YEARS } from "@/data/tax";
import type { Municipality, TaxYear } from "./tax-types";

/** Prisbasbelopp i kronor. Används bara för att uppskatta kyrkoavgiften i kronor. */
const PRICE_BASE: Record<number, number> = { 2025: 58_800, 2026: 59_200, 2027: 59_600 };

export type SalaryInput = {
  year: number;
  /** Bruttolön per månad i hela kronor */
  gross: number;
  municipalityCode: string;
  parish?: string | null;
  churchMember: boolean;
  senior: boolean;
};

export type NetSalary = {
  gross: number;
  tax: number;
  net: number;
  table: number;
  /** Summan av skattesatserna i procent, det som avgör tabellen */
  rate: number;
  municipalRate: number;
  regionRate: number;
  burialRate: number;
  churchRate: number;
  /** Ungefärlig kyrkoavgift per månad i kronor, även för den som inte är medlem */
  churchPerMonth: number;
  /** Tabellen med motsatt val för Svenska kyrkan */
  tableIfToggled: number;
  municipality: string;
  parish: string | null;
  /** Året skattetabellen gäller. Skiljer sig från valt år när Skatteverket inte publicerat det. */
  taxYear: number;
};

/** Exakt år om det finns, annars närmaste. */
export function taxYearFor(year: number): TaxYear {
  return TAX_YEARS.reduce((best, y) => (Math.abs(y.year - year) < Math.abs(best.year - year) ? y : best));
}

export function listMunicipalities(year: number): Municipality[] {
  return taxYearFor(year).municipalities;
}

/** Skatteverkets regel: decimaler till och med ,50 avrundas nedåt. Tabellerna går från 29 till 42. */
export function tableFor(rate: number): number {
  const hundredths = Math.round(rate * 100);
  const whole = Math.floor(hundredths / 100);
  return Math.min(42, Math.max(29, hundredths % 100 > 50 ? whole + 1 : whole));
}

/** Månadens skatteavdrag i hela kronor enligt skattetabellen. */
export function taxFromTable(data: TaxYear, table: number, gross: number, senior: boolean): number {
  const income = Math.floor(gross);
  if (income <= 0) return 0;
  const { amounts, percents } = data.tables[table];
  const column = senior ? 3 : 2;
  const amount = amounts.find(([from, to]) => income >= from && income <= to);
  if (amount) return amount[column];
  const percent = percents.find(([from, to]) => income >= from && (to === 0 || income <= to));
  if (!percent) throw new Error(`Ingen rad i tabell ${table} för ${income} kr`);
  return Math.floor((income * percent[column]) / 100);
}

/** Grundavdrag per år (den som inte fyllt 66), efter Skatteverkets tekniska beskrivning SKV 433. */
function basicDeduction(yearly: number, base: number): number {
  if (yearly <= 0.99 * base) return Math.min(yearly, 0.423 * base);
  if (yearly <= 2.72 * base) return 0.423 * base + 0.2 * (yearly - 0.99 * base);
  if (yearly <= 3.11 * base) return 0.77 * base;
  if (yearly <= 7.88 * base) return 0.77 * base - 0.1 * (yearly - 3.11 * base);
  return 0.293 * base;
}

export function calculateNet(input: SalaryInput): NetSalary | null {
  const data = taxYearFor(input.year);
  const m = data.municipalities.find((x) => x.code === input.municipalityCode);
  if (!m) return null;
  const parish = m.parishes.find(([name]) => name === input.parish) ?? m.parishes[0];
  const [parishName, churchRate, burialRate] = parish;

  const base = m.municipal + m.region + burialRate;
  const rate = base + (input.churchMember ? churchRate : 0);
  const table = tableFor(rate);
  const tax = taxFromTable(data, table, input.gross, input.senior);
  const yearly = input.gross * 12;
  const priceBase = PRICE_BASE[data.year] ?? Math.max(...Object.values(PRICE_BASE));

  return {
    gross: input.gross,
    tax,
    net: input.gross - tax,
    table,
    rate,
    municipalRate: m.municipal,
    regionRate: m.region,
    burialRate,
    churchRate,
    churchPerMonth: Math.round((Math.max(0, yearly - basicDeduction(yearly, priceBase)) * churchRate) / 100 / 12),
    tableIfToggled: tableFor(input.churchMember ? base : base + churchRate),
    municipality: m.name,
    parish: input.churchMember ? parishName : null,
    taxYear: data.year,
  };
}
