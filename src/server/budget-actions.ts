"use server";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { type LoanMonth, type LoanTerms, monthlyFor, nextMonth, payoff, schedule, termsFor } from "@/lib/loan";
import { salaryFor } from "@/lib/budget";
import { isSame, MAX_YEAR, type Period, shift, toIndex, today } from "@/lib/period";
import { guessRepeat, rollOut, YEARS_AHEAD } from "@/lib/repeat";
import * as s from "@/lib/schemas";
import { calculateNet, taxYearFor } from "@/lib/tax";
import { run, UserError } from "./action";
import { getPartners, getYear } from "./budget";
import { getHousehold } from "./friends";
import { getPlan } from "./loans";

const from = (p: Period) => ({ OR: [{ year: { gt: p.year } }, { year: p.year, month: { gte: p.month } }] });

async function ownItem(id: string, userId: string) {
  const item = await db.budgetItem.findFirst({ where: { id, userId } });
  if (!item) throw new UserError("Posten finns inte längre. Ladda om sidan.");
  return item;
}

type Sharing = { sharedWithId: string | null; split: "EQUAL" | "INCOME" | "CUSTOM"; ownerPercent: number };
/** Delningen följer med när en post kopieras, fylls i eller räknas om. */
const sharingOf = ({ sharedWithId, split, ownerPercent }: Sharing): Sharing => ({ sharedWithId, split, ownerPercent });

async function assertCanShare(userId: string, kind: "INCOME" | "EXPENSE", { sharedWithId }: Sharing) {
  if (!sharedWithId) return;
  if (kind !== "EXPENSE") throw new UserError("Bara utgifter går att dela.");
  if (!(await getHousehold(userId)).some((p) => p.id === sharedWithId)) throw new UserError("Ni behöver båda dela budget med varandra för att dela utgifter.");
}

export async function createItem(input: unknown) {
  return run(s.createItem, input, async ({ repeat, year, month, ...item }, user) => {
    await assertCanShare(user.id, item.kind, item);
    const count = repeat === "once" ? 1 : repeat === "year" ? 13 - month : repeat === "24" ? 24 : 13 - month + (YEARS_AHEAD - 1) * 12;
    const seriesId = randomUUID();
    await db.budgetItem.createMany({
      data: Array.from({ length: count }, (_, i) => ({ ...item, ...shift({ year, month }, i), seriesId, userId: user.id })).filter((r) => r.year <= MAX_YEAR),
    });
  });
}

export async function updateItem(input: unknown) {
  return run(s.updateItem, input, async ({ id, scope, ...data }, user) => {
    const item = await ownItem(id, user.id);
    if (item.loanId) throw new UserError("Lån ändras i låneformuläret.");
    await assertCanShare(user.id, item.kind, data);
    await db.budgetItem.updateMany({
      where: { userId: user.id, seriesId: item.seriesId, ...(scope === "forward" ? from(item) : { id }) },
      data,
    });
  });
}

export async function deleteItem(input: unknown) {
  return run(s.deleteItem, input, async ({ id, scope }, user) => {
    const item = await ownItem(id, user.id);
    if (item.loanId) {
      // Ett lån tas bort från och med månaden. Betald historik blir kvar.
      await db.budgetItem.deleteMany({ where: { loanId: item.loanId, ...from(item) } });
      await db.loan.deleteMany({ where: { id: item.loanId, items: { none: {} } } });
      return;
    }
    await db.budgetItem.deleteMany({ where: { userId: user.id, seriesId: item.seriesId, ...(scope === "forward" ? from(item) : { id }) } });
  });
}

/** Ändrar delningen från och med månaden, utan att röra något annat. Används för lån. */
export async function shareItem(input: unknown) {
  return run(s.shareItem, input, async ({ id, ...sharing }, user) => {
    const item = await ownItem(id, user.id);
    await assertCanShare(user.id, item.kind, sharing);
    await db.budgetItem.updateMany({ where: { userId: user.id, seriesId: item.seriesId, ...from(item) }, data: sharing });
  });
}

/** Den som fått en utgift delad med sig kan alltid tacka nej, från och med månaden. */
export async function leaveSharedItem(input: unknown) {
  return run(s.byId, input, async ({ id }, user) => {
    const item = await db.budgetItem.findFirst({ where: { id, sharedWithId: user.id } });
    if (!item) throw new UserError("Utgiften delas inte längre med dig. Ladda om sidan.");
    await db.budgetItem.updateMany({ where: { userId: item.userId, seriesId: item.seriesId, sharedWithId: user.id, ...from(item) }, data: { sharedWithId: null } });
  });
}

export async function setPaid(input: unknown) {
  return run(s.setPaid, input, async ({ id, paid }, user) => {
    await db.budgetItem.updateMany({ where: { id, userId: user.id }, data: { paid } });
  });
}

/** Ändrar en cell i årsvyn. Tomt belopp tar bort posten den månaden. */
export async function setCell(input: unknown) {
  return run(s.setCell, input, async ({ seriesId, year, month, amount }, user) => {
    const key = { userId: user.id, seriesId, year, month };
    if (await db.budgetItem.findFirst({ where: { userId: user.id, seriesId, loanId: { not: null } }, select: { id: true } })) {
      const item = await db.budgetItem.findFirst({ where: key, select: { id: true } });
      if (!item) throw new UserError("Lånet har ingen betalning den månaden.");
      const loan = await ownLoan(item.id, user.id);
      await db.$transaction((tx) => replan(tx, loan, { extra: (amount ?? 0) - nextMonth(loan.debt, termsFor(loan.history, loan.item)).amount }));
      return;
    }
    if (amount === null) {
      await db.budgetItem.deleteMany({ where: key });
      return;
    }
    const template = await db.budgetItem.findFirst({ where: { userId: user.id, seriesId }, orderBy: [{ year: "desc" }, { month: "desc" }] });
    if (!template) throw new UserError("Raden finns inte längre. Ladda om sidan.");
    const { kind, name, category, dueDay } = template;
    await db.budgetItem.upsert({
      where: { userId_seriesId_year_month: key },
      update: { amount },
      create: { ...key, amount, kind, name, category, dueDay, ...sharingOf(template) },
    });
  });
}

/** Fyller årets tomma månader efter den sista ifyllda med samma belopp. */
export async function fillRow(input: unknown) {
  return run(s.fillRow, input, async ({ seriesId, year }, user) => {
    const last = await db.budgetItem.findFirst({ where: { userId: user.id, seriesId, year }, orderBy: { month: "desc" } });
    if (!last || last.loanId) throw new UserError("Raden går inte att fylla. Ladda om sidan.");
    const { kind, name, category, dueDay, amount } = last;
    await db.budgetItem.createMany({
      data: Array.from({ length: 12 - last.month }, (_, i) => ({ userId: user.id, seriesId, year, month: last.month + 1 + i, kind, name, category, dueDay, amount, ...sharingOf(last) })),
      skipDuplicates: true,
    });
  });
}

const decadeEnd = (): Period => ({ year: Math.min(MAX_YEAR, today().year + YEARS_AHEAD - 1), month: 12 });

/** Mina räkningar och inkomster som fortfarande pågår, per serie i datumordning. Lån är redan utlagda och ingår inte. */
async function ongoingSeries(userId: string) {
  const rows = await db.budgetItem.findMany({ where: { userId, loanId: null }, orderBy: [{ year: "asc" }, { month: "asc" }] });
  const series = Map.groupBy(rows, (r) => r.seriesId);
  const [now, end] = [toIndex(today()), toIndex(decadeEnd())];
  return [...series.values()].filter((s) => { const last = toIndex(s.at(-1)!); return last >= now && last < end; });
}

/** Det som går att rulla på, med ett förslag på hur ofta det upprepas. */
export async function getRepeatable() {
  return run(s.nothing, undefined, async (_, user) => (await ongoingSeries(user.id)).map((rows) => {
    const { seriesId, kind, name, amount, year, month } = rows.at(-1)!;
    return { seriesId, kind, name, amount, last: { year, month }, count: rows.length, repeat: guessRepeat(rows) };
  }).sort((a, b) => b.kind.localeCompare(a.kind) || a.name.localeCompare(b.name, "sv")), { refresh: false });
}

/** Lägger ut valda serier till och med december om tio år. Det som redan är ifyllt ändras inte. */
export async function rollForward(input: unknown) {
  return run(s.rollForward, input, async ({ series }, user) => {
    const repeat = new Map(series.map((x) => [x.seriesId, x.repeat]));
    const chosen = (await ongoingSeries(user.id)).filter((rows) => repeat.has(rows[0].seriesId));
    if (!chosen.length) throw new UserError("Räkningarna finns inte längre. Ladda om sidan.");
    await db.budgetItem.createMany({
      data: chosen.flatMap((rows) => {
        const last = rows.at(-1)!;
        const { seriesId, kind, name, category, dueDay } = last;
        return rollOut(rows, repeat.get(seriesId)!, decadeEnd()).map((r) => ({ ...r, userId: user.id, seriesId, kind, name, category, dueDay, ...sharingOf(last) }));
      }),
      skipDuplicates: true,
    });
  });
}

async function copyInto(userId: string, source: Period, targets: Period[]) {
  // Lån är redan utlagda månad för månad och ska inte kopieras.
  const items = await db.budgetItem.findMany({ where: { userId, ...source, loanId: null } });
  if (!items.length) throw new UserError("Det finns inget att kopiera från månaden innan.");
  await db.budgetItem.createMany({
    data: targets.flatMap((t) => items.map((i) => ({ userId, kind: i.kind, seriesId: i.seriesId, name: i.name, amount: i.amount, category: i.category, dueDay: i.dueDay, ...sharingOf(i), year: t.year, month: t.month }))),
    skipDuplicates: true,
  });
}

export async function copyPreviousMonth(input: unknown) {
  return run(s.period, input, (p, user) => copyInto(user.id, shift(p, -1), [p]));
}

export async function copyDecember(input: unknown) {
  return run(s.onlyYear, input, ({ year }, user) =>
    copyInto(user.id, { year: year - 1, month: 12 }, Array.from({ length: 12 }, (_, i) => ({ year, month: i + 1 }))));
}

export async function previewSalary(input: unknown) {
  return run(s.salary, input, async (data) => {
    const net = calculateNet(data);
    if (!net) throw new UserError("Välj kommunen du bor i.");
    const parishes = taxYearFor(data.year).municipalities.find((m) => m.code === data.municipalityCode)!.parishes;
    return { net, parishes: parishes.map(([name, fee]): [string, number] => [name, fee]) };
  }, { refresh: false });
}

export async function saveSalary(input: unknown) {
  return run(s.saveSalary, input, async ({ scope, year, month, ...data }, user) => {
    if (!calculateNet({ ...data, year })) throw new UserError("Välj kommunen du bor i.");
    const here = { year, month };
    await db.$transaction(async (tx) => {
      const rows = await tx.salary.findMany({ where: { userId: user.id } });
      if (scope === "forward") {
        await tx.salary.deleteMany({ where: { userId: user.id, ...from(here) } });
      } else {
        // Bara den här månaden: låt den tidigare lönen ta vid igen månaden efter.
        const next = shift(here, 1);
        if (!rows.some((r) => toIndex(r) === toIndex(next))) {
          const { gross, municipalityCode, parish, churchMember, senior, raise, raiseMonth } = salaryFor(rows, next) ?? { ...data, gross: 0 };
          await tx.salary.create({ data: { userId: user.id, ...next, gross, municipalityCode, parish, churchMember, senior, raise, raiseMonth } });
        }
      }
      await tx.salary.upsert({
        where: { userId_year_month: { userId: user.id, year, month } },
        update: data,
        create: { userId: user.id, year, month, ...data },
      });
    });
  });
}

type Tx = Prisma.TransactionClient;
type LoanRow = Partial<Sharing> & { id?: string; userId: string; loanId: string; seriesId: string; name: string; dueDay: number | null; paid?: boolean };

const loanRow = (series: LoanRow, p: Period, { amount, interest, balance, extra }: LoanMonth) =>
  ({ ...series, year: p.year, month: p.month, amount, interest, balance, extra, kind: "EXPENSE" as const, category: "lan" });

/** Ett lån sett från en av sina månader, med skulden före månadens betalning. */
async function ownLoan(itemId: string, userId: string) {
  const row = await db.budgetItem.findFirst({ where: { id: itemId, userId }, include: { loan: { include: { changes: true } } } });
  if (!row?.loan || row.balance === null || row.interest === null) throw new UserError("Lånet finns inte längre. Ladda om sidan.");
  const { loan: history, ...item } = row;
  return { item, history, debt: row.balance + row.amount - row.interest - termsFor(history, row).fee };
}
type OwnLoan = Awaited<ReturnType<typeof ownLoan>>;

/** Räknar om lånet från och med månaden. Senare villkor, extra betalningar, delning och avbockade månader ligger kvar. */
async function replan(tx: Tx, { item, history, debt }: OwnLoan, change: { extra?: number; name?: string; dueDay?: number | null } = {}) {
  const old = await tx.budgetItem.findMany({ where: { loanId: history.id, ...from(item) } });
  const at = new Map(old.map((r) => [toIndex(r), r]));
  const start = toIndex(item);
  const months = schedule(debt, (i) => termsFor(history, shift(item, i)), (i) => (i === 0 && change.extra !== undefined ? change.extra : at.get(start + i)?.extra ?? 0));
  if (!months) throw new UserError("Då blir lånet aldrig betalt med nuvarande villkor. Öppna lånet och ändra dem i stället.");
  let series = old.find((r) => isSame(r, item)) ?? item;
  const data = months.slice(0, toIndex({ year: MAX_YEAR, month: 12 }) - start + 1).map((m, i) => {
    const here = at.get(start + i);
    series = here ?? series;
    return loanRow({
      id: here?.id, paid: here?.paid ?? false, userId: item.userId, loanId: history.id, seriesId: item.seriesId,
      name: change.name ?? series.name, dueDay: change.dueDay === undefined ? series.dueDay : change.dueDay, ...sharingOf(series),
    }, shift(item, i), m);
  });
  await tx.budgetItem.deleteMany({ where: { loanId: history.id, ...from(item) } });
  await tx.budgetItem.createMany({ data });
}

/** Sparar nya villkor från och med månaden. Gäller de från lånets första månad är det lånets egna villkor som ändras. */
async function changeTerms(tx: Tx, { item, history }: OwnLoan, terms: LoanTerms, replaceLater: boolean) {
  const { year, month } = item;
  const loanId = history.id;
  const before = await tx.budgetItem.count({ where: { loanId, NOT: from(item) } });
  if (replaceLater) await tx.loanChange.deleteMany({ where: { loanId, ...from(item) } });
  if (before) await tx.loanChange.upsert({ where: { loanId_year_month: { loanId, year, month } }, update: terms, create: { loanId, year, month, ...terms } });
  else await tx.loan.update({ where: { id: loanId }, data: terms });
  return tx.loan.findUniqueOrThrow({ where: { id: loanId }, include: { changes: true } });
}

export async function saveLoan(input: unknown) {
  return run(s.saveLoan, input, async ({ itemId, year, month, values }, user) => {
    const { name, kind, dueDay, debt, terms, months } = values;
    const item = itemId ? await ownItem(itemId, user.id) : null;
    if (item?.loanId) {
      const loan = await ownLoan(item.id, user.id);
      await db.$transaction(async (tx) => {
        await tx.loan.update({ where: { id: loan.history.id }, data: { kind } });
        const history = await changeTerms(tx, loan, terms, true);
        await replan(tx, { item: loan.item, history, debt }, { name, dueDay });
      });
      return;
    }
    const start = item ?? { year, month };
    await db.$transaction(async (tx) => {
      const loan = await tx.loan.create({ data: { ...terms, kind, userId: user.id } });
      // En vanlig utgift som görs om till lån: månaderna framåt byts ut.
      if (item) await tx.budgetItem.deleteMany({ where: { userId: user.id, seriesId: item.seriesId, ...from(item) } });
      const series = { userId: user.id, loanId: loan.id, seriesId: item?.seriesId ?? randomUUID(), name, dueDay, ...(item && sharingOf(item)) };
      const rows = months.map((m, i) => loanRow({ ...series, paid: i === 0 && (item?.paid ?? false) }, shift(start, i), m));
      await tx.budgetItem.createMany({ data: rows.filter((r) => r.year <= MAX_YEAR) });
    });
  });
}

/** Sätter vad som betalas extra på ett lån en viss månad och räknar om resten av lånet. */
export async function payExtra(input: unknown) {
  return run(s.extraPayment, input, async ({ itemId, amount }, user) => {
    const loan = await ownLoan(itemId, user.id);
    await db.$transaction((tx) => replan(tx, loan, { extra: amount }));
  });
}

/** Ny ränta från och med en månad. Senare ränteändringar ligger kvar. */
export async function changeRate(input: unknown) {
  return run(s.changeRate, input, async ({ itemId, rate, keep }, user) => {
    const loan = await ownLoan(itemId, user.id);
    const old = termsFor(loan.history, loan.item);
    const left = old.plan === "ANNUITY" && keep === "END" ? schedule(loan.debt, old)?.length : undefined;
    const terms = { ...old, rate, monthly: left ? monthlyFor("ANNUITY", loan.debt, rate, left) : old.monthly };
    if (!schedule(loan.debt, terms)) throw new UserError("Med den räntan räcker inte månadsbeloppet. Behåll slutdatumet i stället, eller ändra villkoren.");
    await db.$transaction(async (tx) => {
      const history = await changeTerms(tx, loan, terms, false);
      await replan(tx, { ...loan, history });
    });
  });
}

/** Ett lån sett från en av sina månader. Hämtas först när man öppnar det. */
export async function getLoan(input: unknown) {
  return run(s.byId, input, async ({ id }, user) => {
    const { item: { year, month, extra }, history, debt } = await ownLoan(id, user.id);
    const [months, partners, plan] = await Promise.all([getYear(user.id, year, user.id), getPartners(user.id, { year, month }), getPlan(history.id)]);
    return {
      // Inte ownLoans rad: här är delningen uträknad.
      item: months[month - 1].expenses.find((e) => e.id === id)!,
      kind: history.kind, terms: termsFor(history, { year, month }), debt, extra, partners,
      done: payoff(plan),
      changesLater: history.changes.some((c) => toIndex(c) > toIndex({ year, month })),
    };
  }, { refresh: false });
}
