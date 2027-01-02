import { z } from "zod";
import { CATEGORY_IDS } from "./categories";
import { OTHER_STORE, parseSize, STORE_IDS } from "./food";
import { LOAN_KIND_IDS, MAX_LOAN_MONTHS, monthlyFor, monthlyInterest, schedule } from "./loan";
import { parseKr } from "./money";
import { MAX_YEAR, MIN_YEAR } from "./period";

/** "5,95" → 595 */
const percent = (message: string) => z.string().transform((v, ctx) => {
  const clean = v.replace(/[\s%]/g, "").replace(",", ".");
  const n = Number(clean);
  if (!/^\d+(\.\d{1,2})?$/.test(clean) || n > 100) { ctx.addIssue({ code: "custom", message }); return z.NEVER; }
  return Math.round(n * 100);
});
const MAX_ORE = 1_000_000_000; // 10 miljoner kronor, ryms i databasens heltal

export const year = z.int().min(MIN_YEAR).max(MAX_YEAR);
export const month = z.int().min(1).max(12);
const id = z.string().min(1).max(64);

/** Belopp som text ("1 235,50") till öre. */
export const amount = z.string().transform((v, ctx) => {
  const ore = parseKr(v);
  if (ore === null) ctx.addIssue({ code: "custom", message: "Skriv ett belopp, till exempel 1 235 eller 99,50." });
  else if (ore > MAX_ORE) ctx.addIssue({ code: "custom", message: "Beloppet får vara högst 10 miljoner kronor." });
  return ore ?? z.NEVER;
});

export const name = z.string().trim().min(2, "Namnet behöver minst 2 tecken.").max(60, "Namnet får ha högst 60 tecken.");
export const email = z.string().trim().toLowerCase().pipe(z.email("Skriv en giltig e-postadress."));
export const password = z.string().min(10, "Lösenordet behöver minst 10 tecken.").max(128, "Lösenordet får ha högst 128 tecken.");
export const username = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,24}$/, "Använd 3 till 24 tecken: a–z, siffror, punkt, bindestreck eller understreck.");

const itemFields = {
  name: z.string().trim().min(1, "Ge posten ett namn.").max(60, "Namnet får ha högst 60 tecken."),
  amount,
  category: z.enum([...CATEGORY_IDS, "inkomst"]),
  dueDay: z.int().min(1).max(31).nullable(),
};
const scope = z.enum(["one", "forward"]);
const sharing = {
  sharedWithId: id.nullable(),
  split: z.enum(["EQUAL", "INCOME", "CUSTOM"]),
  ownerPercent: z.int("Skriv en andel mellan 1 och 99 procent.").min(1, "Skriv en andel mellan 1 och 99 procent.").max(99, "Skriv en andel mellan 1 och 99 procent."),
};

export const createItem = z.object({ ...itemFields, ...sharing, kind: z.enum(["INCOME", "EXPENSE"]), year, month, repeat: z.enum(["ONCE", "MONTH", "YEAR"]), untilYear: year });
export const updateItem = z.object({ ...itemFields, ...sharing, id, scope });
const cell = { seriesId: id, year, month };
/** Ändringar i den önskade budgeten. Tomt belopp = tom ruta, eller att posten försvinner när det gäller framåt. */
export const changeWish = z.discriminatedUnion("type", [
  z.object({ ...cell, type: z.literal("set"), forward: z.boolean(), amount: z.union([z.literal("").transform(() => null), amount]) }),
  z.object({ ...cell, type: z.literal("end") }),
  z.object({ ...cell, type: z.literal("resetMonth") }),
  z.object({ type: z.literal("keep"), seriesId: id }),
  z.object({ type: z.literal("reset"), seriesId: id.nullable() }),
]);
export const addWish = z.object({ ...itemFields, kind: z.enum(["INCOME", "EXPENSE"]), year, month, repeat: z.enum(["ONCE", "MONTH", "YEAR"]), untilYear: year });
export const stepWish = z.object({ redo: z.boolean() });
export const shareItem = z.object({ ...sharing, id });
export const deleteItem = z.object({ id, scope });
export const series = z.object({ seriesId: id });
export const deleteSeries = z.object({ seriesId: id, fromYear: year.nullable() });
export const setPaid = z.object({ id, paid: z.boolean() });
export const setCell = z.object({ seriesId: id, year, month, amount: z.union([z.literal("").transform(() => null), amount]) });
/** Lägger in en rad där den saknas. untilYear null = bara den månaden. */
export const fillItem = z.object({ seriesId: id, year, month, amount, untilYear: year.nullable() });
export const rollForward = z.object({ series: z.array(z.object({ seriesId: id, repeat: z.enum(["MONTH", "YEAR"]) })).min(1, "Välj minst en räkning.").max(500), untilYear: year });
export const repeatable = z.object({ seriesId: id.nullable() });
export const period = z.object({ year, month });
export const onlyYear = z.object({ year });

export const salary = z.object({
  year, month,
  gross: z.int("Skriv lönen i hela kronor.").min(0).max(10_000_000, "Lönen får vara högst 10 miljoner kronor."),
  municipalityCode: z.string().regex(/^\d{4}$/, "Välj kommunen du bor i."),
  parish: z.string().max(100).nullable(),
  churchMember: z.boolean(),
  senior: z.boolean(),
});
export const saveSalary = salary.extend({ scope, raise: percent("Skriv höjningen i procent, till exempel 2 eller 2,5. Skriv 0 om du inte vill räkna med någon."), raiseMonth: month });

export const event = z.object({
  id: id.nullable(),
  title: z.string().trim().min(1, "Ge händelsen ett namn.").max(80, "Namnet får ha högst 80 tecken."),
  date: z.iso.date("Välj ett datum."),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Skriv tiden som 14:30.").or(z.literal("").transform(() => null)).nullable(),
  note: z.string().trim().max(500, "Anteckningen får ha högst 500 tecken.").transform((v) => v || null).nullable(),
});
export const byId = z.object({ id });

export const friendRequest = z.object({ who: z.string().trim().toLowerCase().min(3, "Skriv ett användarnamn eller en e-postadress.").max(254) });
export const share = z.object({ friendId: id, what: z.enum(["budget", "calendar", "loans"]), on: z.boolean() });
export const message = z.object({ username: z.string().min(1).max(64), body: z.string().trim().min(1, "Skriv något först.").max(2000, "Meddelandet får ha högst 2 000 tecken.") });

export const profile = z.object({ name, username, payday: z.int().min(1, "Välj en dag mellan 1 och 31.").max(31, "Välj en dag mellan 1 och 31.") });
export const newPassword = z.object({ password });
export const deleteAccount = z.object({ confirm: z.string().max(128) });
/** E-posten ingår inte. Den som kan byta den kan också ta över kontot och se personens ekonomi. */
export const adminUser = z.object({ id, name, username, role: z.enum(["USER", "ADMIN"]), blocked: z.boolean() });

export const onlyEmail = z.object({ email });
export const signIn = z.object({ email, password: z.string().min(1, "Skriv ditt lösenord.") });
export const signUp = z.object({ name, email, password });

export const rate = percent("Skriv räntan i procent, till exempel 5,95.");
export const loan = z.object({
  name: itemFields.name,
  kind: z.enum(LOAN_KIND_IDS),
  debt: amount.refine((v) => v > 0, "Skriv hur mycket som är kvar av lånet."),
  rate,
  fee: z.literal("").transform(() => 0).or(amount),
  dueDay: itemFields.dueDay,
  mode: z.enum(["ANNUITY", "STRAIGHT", "FIXED", "REPAY", "ANNUITY_REPAY"]),
  months: z.string().trim(),
  repay: z.string().trim(),
  payment: z.string().trim(),
}).transform((v, ctx) => {
  const plan = v.mode === "STRAIGHT" || v.mode === "REPAY" ? "STRAIGHT" as const : "ANNUITY" as const;
  let monthly: number;
  if (v.mode === "FIXED") {
    const paid = parseKr(v.payment);
    if (!paid) { ctx.addIssue({ code: "custom", path: ["payment"], message: "Skriv vad du betalar varje månad." }); return z.NEVER; }
    monthly = paid - v.fee;
  } else if (v.mode === "REPAY") {
    const repay = parseKr(v.repay);
    if (repay === null) { ctx.addIssue({ code: "custom", path: ["repay"], message: "Skriv hur mycket du amorterar varje månad. Skriv 0 om lånet är amorteringsfritt." }); return z.NEVER; }
    monthly = repay;
  } else if (v.mode === "ANNUITY_REPAY") {
    const repay = parseKr(v.repay);
    if (!repay) { ctx.addIssue({ code: "custom", path: ["repay"], message: "Skriv hur mycket du amorterar den här månaden." }); return z.NEVER; }
    // Amorteringen ändras varje månad på ett annuitetslån, men summan är alltid densamma.
    monthly = repay + monthlyInterest(v.debt, v.rate);
  } else {
    const n = Number(v.months);
    if (!Number.isInteger(n) || n < 1 || n > MAX_LOAN_MONTHS) { ctx.addIssue({ code: "custom", path: ["months"], message: "Skriv antal månader, mellan 1 och 600." }); return z.NEVER; }
    monthly = monthlyFor(plan, v.debt, v.rate, n);
  }
  const terms = { plan, rate: v.rate, fee: v.fee, monthly };
  const plannedMonths = schedule(v.debt, terms);
  if (!plannedMonths) {
    ctx.addIssue({ code: "custom", path: [{ FIXED: "payment", REPAY: "repay", ANNUITY_REPAY: "repay", ANNUITY: "months", STRAIGHT: "months" }[v.mode]], message: v.mode === "REPAY" || v.mode === "ANNUITY_REPAY" ? "Med så låg amortering tar lånet mer än 120 år." : "Lånet blir aldrig betalt. Beloppet behöver vara större än räntan och avgiften." });
    return z.NEVER;
  }
  return { name: v.name, kind: v.kind, dueDay: v.dueDay, debt: v.debt, terms, months: plannedMonths };
});
/** itemId = null skapar ett nytt lån från och med månaden, annars räknas lånet om därifrån. */
export const saveLoan = z.object({ itemId: id.nullable(), year, month, values: loan });
/** Tomt eller 0 tar bort den extra betalningen. */
export const extraPayment = z.object({ itemId: id, amount: z.literal("").transform(() => 0).or(amount) });
/** keep: vad som ska vara oförändrat när räntan ändras på ett lån med samma summa varje månad. */
export const changeRate = z.object({ itemId: id, rate, keep: z.enum(["PAYMENT", "END"]) });

const store = z.enum(STORE_IDS);
const aboveZero = amount.refine((v) => v > 0, "Skriv ett belopp som är större än 0.");
/** Tomt pris = varan har inget pris i butiken. confirmed: priset stämmer fortfarande och ska få dagens datum. */
const priceFields = {
  price: z.literal("").transform(() => null).or(aboveZero),
  size: z.string().trim().transform((v, ctx) => {
    if (!v) return null;
    const size = parseSize(v);
    if (!size) ctx.addIssue({ code: "custom", message: "Skriv storleken som 500 g, 1,5 l eller 6 st." });
    return size;
  }),
};
const product = z.string().trim().min(1, "Skriv vad du ska köpa.").max(60, "Namnet får ha högst 60 tecken.");
const note = z.string().trim().max(60, "Anteckningen får ha högst 60 tecken.").transform((v) => v || null);

export const foodBudget = z.object({ year, month, amount: aboveZero });
export const foodSettings = z.object({ seriesId: id.nullable(), favorite: store, stores: z.array(store).max(STORE_IDS.length) })
  .transform((v) => ({ ...v, stores: STORE_IDS.filter((s) => s === v.favorite || v.stores.includes(s)) }));
export const purchase = z.object({ store: z.enum([...STORE_IDS, OTHER_STORE]), date: z.iso.date("Välj ett datum."), amount: aboveZero, note });
export const addToList = z.object({ name: product, ...priceFields });
export const listItem = z.object({
  id, name: product, store,
  quantity: z.int("Skriv ett antal mellan 1 och 99.").min(1, "Skriv ett antal mellan 1 och 99.").max(99, "Skriv ett antal mellan 1 och 99."),
  prices: z.array(z.object({ store, ...priceFields, label: note, member: z.boolean(), confirmed: z.boolean() })).max(STORE_IDS.length),
});
export const moveItem = z.object({ id, store });
export const checkItem = z.object({ id, checked: z.boolean() });
export const finishStore = z.object({ store, date: z.iso.date("Välj ett datum."), amount: aboveZero });
