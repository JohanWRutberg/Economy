"use server";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { toIndex } from "@/lib/period";
import { netId } from "@/lib/raise";
import { yearsAhead } from "@/lib/repeat";
import * as s from "@/lib/schemas";
import { type WishChange, wishRows } from "@/lib/wish";
import { run, UserError } from "./action";
import { loadSeries, loadWish } from "./budget";

// Här ändras bara WishChange. Den verkliga budgeten läses, men skrivs aldrig.

async function save(userId: string, change: WishChange) {
  await db.$transaction([
    db.wishChange.deleteMany({ where: { userId, undone: true } }),
    db.wishChange.create({ data: { userId, change } }),
  ]);
}

/** Ser till att ett nytt belopp verkligen får plats, så att ingen ändring försvinner i tysthet. */
async function checkAmount(userId: string, change: Extract<WishChange, { type: "set" }>, list: WishChange[]): Promise<WishChange> {
  const { rows, loan } = (await loadSeries(userId, new Map([[change.seriesId, list]]))).get(change.seriesId)!;
  if (!rows.length) throw new UserError("Posten finns inte längre. Ladda om sidan.");
  if (change.amount === null) return change;
  const from = toIndex(change);
  const reaches = (l: WishChange[]) => wishRows(rows, l, loan).some((r) => (change.forward ? toIndex(r) >= from : toIndex(r) === from));
  // Finns posten inte alls från och med månaden läggs den in varje månad, till exempel en leasing som förlängs.
  const wanted = change.forward && !loan && !reaches(list.filter((c) => c.type !== "end")) ? { ...change, fillTo: yearsAhead(change.year).at(-1)! } : change;
  if (!reaches([...list, wanted])) throw new UserError("Lånet har ingen betalning den månaden i din önskade budget.");
  return wanted;
}

export async function changeWish(input: unknown) {
  return run(s.changeWish, input, async (data, user) => {
    if (data.type === "reset") return save(user.id, data);
    const change: WishChange = data.type === "set" && data.forward && data.amount === null ? { type: "end", seriesId: data.seriesId, year: data.year, month: data.month } : data;
    if (data.seriesId === netId(user.id)) return save(user.id, change);
    const list = (await loadWish(user.id)).get(data.seriesId) ?? [];
    if (change.type === "set") return save(user.id, await checkAmount(user.id, change, list));
    if (!list.length && !(await db.budgetItem.findFirst({ where: { userId: user.id, seriesId: data.seriesId }, select: { id: true } }))) throw new UserError("Posten finns inte längre. Ladda om sidan.");
    return save(user.id, change);
  });
}

/** En post som bara finns i den önskade budgeten. */
export async function addWish(input: unknown) {
  return run(s.addWish, input, (data, user) =>
    save(user.id, { ...data, type: "add", seriesId: randomUUID(), untilYear: Math.min(data.untilYear, yearsAhead(data.year).at(-1)!) }));
}

/** Ångrar den senaste ändringen, eller gör om den senast ångrade. */
export async function stepWish(input: unknown) {
  return run(s.stepWish, input, async ({ redo }, user) => {
    const step = await db.wishChange.findFirst({ where: { userId: user.id, undone: redo }, orderBy: { id: redo ? "asc" : "desc" } });
    if (!step) throw new UserError(redo ? "Det finns inget att göra om." : "Det finns inget att ångra.");
    await db.wishChange.update({ where: { id: step.id }, data: { undone: !redo } });
  });
}
