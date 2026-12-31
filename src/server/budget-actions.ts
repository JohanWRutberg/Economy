"use server";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { type LoanMonth, monthlyInterest, schedule } from "@/lib/loan";
import { MAX_YEAR, type Period, shift, toIndex } from "@/lib/period";
import * as s from "@/lib/schemas";
import { calculateNet, taxYearFor } from "@/lib/tax";
import { run, UserError } from "./action";
import { getHousehold } from "./friends";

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
    const count = repeat === "once" ? 1 : repeat === "year" ? 13 - month : 24;
    const seriesId = randomUUID();
    await db.budgetItem.createMany({
      data: Array.from({ length: count }, (_, i) => ({ ...item, ...shift({ year, month }, i), seriesId, userId: user.id })),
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
      await payLoan(user.id, key, amount ?? 0);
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
        const previous = rows.filter((r) => toIndex(r) <= toIndex(here)).sort((a, b) => toIndex(b) - toIndex(a))[0];
        if (!rows.some((r) => toIndex(r) === toIndex(next))) {
          const { gross, municipalityCode, parish, churchMember, senior } = previous ?? { ...data, gross: 0 };
          await tx.salary.create({ data: { userId: user.id, ...next, gross, municipalityCode, parish, churchMember, senior } });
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

type LoanSeries = Partial<Sharing> & { userId: string; loanId: string; seriesId: string; name: string; dueDay: number | null };

const loanRows = (series: LoanSeries, start: Period, months: LoanMonth[]) =>
  months.map((m, i) => ({ ...series, ...m, ...shift(start, i), kind: "EXPENSE" as const, category: "lan" })).filter((r) => r.year <= MAX_YEAR);

export async function saveLoan(input: unknown) {
  return run(s.saveLoan, input, async ({ itemId, year, month, values }, user) => {
    const { name, dueDay, terms, months } = values;
    const item = itemId ? await ownItem(itemId, user.id) : null;
    const start = item ?? { year, month };
    await db.$transaction(async (tx) => {
      const loan = item?.loanId
        ? await tx.loan.update({ where: { id: item.loanId }, data: terms })
        : await tx.loan.create({ data: { ...terms, userId: user.id } });
      // Gäller även en vanlig utgift som görs om till lån: månaderna framåt byts ut.
      if (item) await tx.budgetItem.deleteMany({ where: { userId: user.id, seriesId: item.seriesId, ...from(item) } });
      const rows = loanRows({ userId: user.id, loanId: loan.id, seriesId: item?.seriesId ?? randomUUID(), name, dueDay, ...(item && sharingOf(item)) }, start, months);
      if (item) rows[0] = { ...rows[0], paid: item.paid } as (typeof rows)[number];
      await tx.budgetItem.createMany({ data: rows });
    });
  });
}

/** Sätter vad som betalas på ett lån en viss månad och räknar om resten av lånet. */
async function payLoan(userId: string, key: { seriesId: string; year: number; month: number }, paidAmount: number) {
  const item = await db.budgetItem.findFirst({ where: { ...key, userId }, include: { loan: true } });
  if (!item?.loan || item.balance === null || item.interest === null) throw new UserError("Lånet har ingen betalning den månaden.");
  const { loan } = item;
  const debt = item.balance + item.amount - item.interest - loan.fee;
  const interest = monthlyInterest(debt, loan.rate);
  const amount = Math.min(paidAmount, debt + interest + loan.fee);
  const balance = debt + interest + loan.fee - amount;
  const rest = schedule(balance, loan);
  if (!rest) throw new UserError("Då blir lånet aldrig betalt med nuvarande villkor. Öppna lånet och ändra dem i stället.");
  const next = shift(item, 1);
  await db.$transaction([
    db.budgetItem.update({ where: { id: item.id }, data: { amount, interest, balance } }),
    db.budgetItem.deleteMany({ where: { loanId: loan.id, ...from(next) } }),
    db.budgetItem.createMany({ data: loanRows({ userId, loanId: loan.id, seriesId: item.seriesId, name: item.name, dueDay: item.dueDay, ...sharingOf(item) }, next, rest) }),
  ]);
}

export async function payExtra(input: unknown) {
  return run(s.extraPayment, input, async ({ itemId, amount }, user) => {
    const item = await ownItem(itemId, user.id);
    await payLoan(user.id, { seriesId: item.seriesId, year: item.year, month: item.month }, item.amount + amount);
  });
}

/** Villkoren behövs bara när låneformuläret öppnas, så de hämtas först då. */
export async function getLoan(input: unknown) {
  return run(s.byId, input, async ({ id }, user) => {
    const loan = await db.loan.findFirst({ where: { id, userId: user.id }, select: { plan: true, rate: true, fee: true, monthly: true } });
    if (!loan) throw new UserError("Lånet finns inte längre. Ladda om sidan.");
    return loan;
  }, { refresh: false });
}
