/** Ordningen är fast: den styr vilken diagramfärg varje kategori får. */
export const EXPENSE_CATEGORIES = [
  { id: "boende", name: "Boende", hint: "Hyra, avgift, el" },
  { id: "lan", name: "Lån & krediter", hint: "Banklån, CSN, delbetalning" },
  { id: "transport", name: "Transport", hint: "Bil, leasing, busskort, parkering" },
  { id: "abonnemang", name: "Abonnemang", hint: "Mobil, bredband, tv, musik" },
  { id: "forsakring", name: "Försäkring & avgifter", hint: "Försäkringar, fack, a-kassa" },
  { id: "ovrigt", name: "Vardag & övrigt", hint: "Mat, nöje och allt annat" },
] as const;

export type CategoryId = (typeof EXPENSE_CATEGORIES)[number]["id"];
export const CATEGORY_IDS = EXPENSE_CATEGORIES.map((c) => c.id) as [CategoryId, ...CategoryId[]];
export const INCOME_CATEGORY = "inkomst";
export const categoryName = (id: string) => EXPENSE_CATEGORIES.find((c) => c.id === id)?.name ?? "Vardag & övrigt";
export const categoryColor = (id: string) => `var(--cat-${EXPENSE_CATEGORIES.some((c) => c.id === id) ? id : "ovrigt"})`;

const GUESSES: [CategoryId, RegExp][] = [
  ["forsakring", /försäk|forsak|unionen|a-kassa|akassa|fack|länsförs|trygg|folksam|lassie/i],
  ["boende", /hyra|hsb|riksbyggen|avgift brf|bostad|(^|\s)el($|\s)|elnät|elhandel|vatten|sopor|värme/i],
  ["lan", /lån|csn|klarna|bank|santander|ikano|resurs|avida|kredit|kort$|delbetal|ränta|amortering/i],
  ["transport", /bil|buss|leasing|parkering|bensin|diesel|laddning|(^|\s)sl($|\s)|västtrafik|skånetrafiken|tåg|garage/i],
  ["abonnemang", /tele|telia|tre$|comviq|bredband|mobil|telefon|spotify|netflix|hbo|max$|disney|viaplay|icloud|google|youtube|tv|gym|tidning|abonnemang/i],
];
/** Gissar kategori utifrån namnet, så att man oftast slipper välja. */
export const guessCategory = (name: string): CategoryId | null => GUESSES.find(([, re]) => re.test(name))?.[0] ?? null;
