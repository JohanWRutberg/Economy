"use server";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { isoDate, MIN_YEAR, today } from "@/lib/period";
import { rollOut, yearsAhead } from "@/lib/repeat";
import * as s from "@/lib/schemas";
import { run, UserError } from "./action";
import { getFoodSettings } from "./food";
import { getHousehold } from "./friends";

const MAX_LIST = 200;

/** Ett köp kan inte ligga i framtiden, då skulle det räknas av för tidigt. */
function purchaseDate(date: string) {
  const now = today();
  if (date > isoDate(now, now.day)) throw new UserError("Datumet har inte varit än.");
  if (Number(date.slice(0, 4)) < MIN_YEAR) throw new UserError(`Välj ett datum från ${MIN_YEAR} eller senare.`);
  return new Date(`${date}T00:00:00Z`);
}

async function ownRow(id: string, userId: string) {
  const row = await db.listItem.findFirst({ where: { id, userId }, include: { product: { include: { prices: true } } } });
  if (!row) throw new UserError("Varan finns inte längre på listan. Ladda om sidan.");
  return row;
}
const sameName = (userId: string, name: string) => db.product.findFirst({ where: { userId, name: { equals: name.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } }, include: { listItem: true } });

/** Lägger in matbudgeten som en vanlig utgift varje månad, så att den också räknas i budgeten. */
export async function createFoodBudget(input: unknown) {
  return run(s.foodBudget, input, async ({ amount, ...first }, user) => {
    const rows = [first, ...rollOut([{ ...first, amount }], "MONTH", { year: yearsAhead(first.year).at(-1)!, month: 12 })];
    const { favorite, stores, seriesId: chosen } = await getFoodSettings(user.id);
    // Saknas den valda posten just den här månaden fylls den på, i stället för att det blir två matbudgetar.
    const old = chosen ? await db.budgetItem.findFirst({ where: { userId: user.id, seriesId: chosen, loanId: null }, orderBy: [{ year: "desc" }, { month: "desc" }] }) : null;
    const seriesId = old?.seriesId ?? randomUUID();
    const base = old
      ? { name: old.name, category: old.category, dueDay: old.dueDay, sharedWithId: old.sharedWithId, split: old.split, ownerPercent: old.ownerPercent }
      : { name: "Mat", category: "ovrigt", dueDay: null };
    await db.$transaction([
      db.budgetItem.createMany({ data: rows.map(({ year, month }) => ({ ...base, kind: "EXPENSE" as const, seriesId, userId: user.id, year, month, amount })), skipDuplicates: true }),
      db.foodSettings.upsert({ where: { userId: user.id }, create: { userId: user.id, seriesId, favorite, stores }, update: { seriesId } }),
    ]);
  });
}

export async function saveFoodSettings(input: unknown) {
  return run(s.foodSettings, input, async (data, user) => {
    // Posten kan också ligga hos någon jag delar budget med.
    const owners = [user.id, ...(await getHousehold(user.id)).map((p) => p.id)];
    if (data.seriesId && !(await db.budgetItem.findFirst({ where: { seriesId: data.seriesId, loanId: null, kind: "EXPENSE", userId: { in: owners } }, select: { id: true } }))) throw new UserError("Posten finns inte längre. Ladda om sidan.");
    await db.foodSettings.upsert({ where: { userId: user.id }, create: { ...data, userId: user.id }, update: data });
  });
}

export async function addPurchase(input: unknown) {
  return run(s.purchase, input, async ({ date, ...data }, user) => {
    await db.purchase.create({ data: { ...data, date: purchaseDate(date), userId: user.id } });
  });
}

export async function deletePurchase(input: unknown) {
  return run(s.byId, input, async ({ id }, user) => {
    await db.purchase.deleteMany({ where: { id, userId: user.id } });
  });
}

/** Lägger till en vara i favoritbutiken. Finns den sedan tidigare följer de sparade priserna med. */
export async function addToList(input: unknown) {
  return run(s.addToList, input, async ({ name, price, size }, user) => {
    const [{ favorite }, known, count] = await Promise.all([getFoodSettings(user.id), sameName(user.id, name), db.listItem.count({ where: { userId: user.id } })]);
    if (known?.listItem) throw new UserError(`${known.name} finns redan på listan.`);
    if (count >= MAX_LIST) throw new UserError(`Listan får ha högst ${MAX_LIST} varor.`);
    await db.$transaction(async (tx) => {
      const productId = known?.id ?? (await tx.product.create({ data: { userId: user.id, name } })).id;
      if (price !== null) {
        // Utelämnas storleken gäller den som redan är sparad.
        const values = { price, checkedAt: new Date(), ...(size ?? {}) };
        await tx.productPrice.upsert({ where: { productId_store: { productId, store: favorite } }, create: { ...values, productId, store: favorite }, update: values });
      }
      await tx.listItem.create({ data: { userId: user.id, productId, store: favorite } });
    });
  });
}

export async function saveListItem(input: unknown) {
  return run(s.listItem, input, async ({ id, name, store, quantity, prices }, user) => {
    const { productId, product } = await ownRow(id, user.id);
    const taken = await sameName(user.id, name);
    if (taken && taken.id !== productId) throw new UserError(`Du har redan en vara som heter ${taken.name}.`);
    await db.$transaction(async (tx) => {
      await tx.product.update({ where: { id: productId }, data: { name } });
      await tx.listItem.update({ where: { id }, data: { store, quantity } });
      for (const { store, price, size, label, member, confirmed } of prices) {
        const key = { productId, store };
        if (price === null) { await tx.productPrice.deleteMany({ where: key }); continue; }
        const old = product.prices.find((p) => p.store === store);
        const values = { price, label, member, size: size?.size ?? null, unit: size?.unit ?? null };
        const fresh = confirmed || !old || old.price !== price || old.size !== values.size || old.unit !== values.unit;
        await tx.productPrice.upsert({ where: { productId_store: key }, create: { ...key, ...values }, update: { ...values, ...(fresh && { checkedAt: new Date() }) } });
      }
    });
  });
}

export async function moveListItem(input: unknown) {
  return run(s.moveItem, input, async ({ id, store }, user) => {
    const { count } = await db.listItem.updateMany({ where: { id, userId: user.id }, data: { store } });
    if (!count) throw new UserError("Varan finns inte längre på listan. Ladda om sidan.");
  });
}

export async function checkListItem(input: unknown) {
  return run(s.checkItem, input, async ({ id, checked }, user) => {
    await db.listItem.updateMany({ where: { id, userId: user.id }, data: { checked } });
  });
}

/** Priserna minns vi till nästa gång. En vara utan priser glöms, så att felskrivna namn inte ligger kvar som förslag. */
export async function removeListItem(input: unknown) {
  return run(s.byId, input, async ({ id }, user) => {
    const row = await ownRow(id, user.id);
    if (row.product.prices.length) await db.listItem.delete({ where: { id } });
    else await db.product.delete({ where: { id: row.productId } });
  });
}

/** Handlat klart i en butik: köpet räknas av mot matbudgeten och de avbockade varorna försvinner från listan. */
export async function finishStore(input: unknown) {
  return run(s.finishStore, input, async ({ store, date, amount }, user) => {
    const day = purchaseDate(date);
    await db.$transaction(async (tx) => {
      const { count } = await tx.listItem.deleteMany({ where: { userId: user.id, store, checked: true } });
      // Annars skulle ett dubbelklick räkna köpet två gånger.
      if (!count) throw new UserError("Bocka av det du har handlat först.");
      await tx.purchase.create({ data: { userId: user.id, store, date: day, amount, note: `${count} ${count === 1 ? "vara" : "varor"} från listan` } });
    });
  });
}
