const whole = new Intl.NumberFormat("sv-SE", { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat("sv-SE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Öre till text utan enhet: 123500 → "1 235", 123550 → "1 235,50" */
export const formatNumber = (ore: number) => (ore % 100 === 0 ? whole : cents).format(ore / 100).replace("-", "−");
export const formatKr = (ore: number) => `${formatNumber(ore)} kr`;
/** Avrundat till hela kronor utan enhet, för årsvyn. + 0 gör om −0 till 0. */
export const formatWhole = (ore: number) => whole.format(Math.round(ore / 100) + 0).replace("-", "−");
/** Avrundat till hela kronor, för stora siffror och diagram. */
export const formatRounded = (ore: number) => `${formatWhole(ore)} kr`;

/** "1 235,50" → 123550. Returnerar null om texten inte är ett belopp. */
export function parseKr(text: string): number | null {
  const clean = text.replace(/kr|:-/gi, "").replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/** 595 → "5,95 %" */
export const formatRate = (rate: number) => `${(rate / 100).toLocaleString("sv-SE", { maximumFractionDigits: 2 })} %`;
