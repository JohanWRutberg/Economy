"use server";
import { db } from "@/lib/db";
import * as s from "@/lib/schemas";
import { run, UserError } from "./action";
import { areFriends, pairKey } from "./friends";

export async function sendFriendRequest(input: unknown) {
  return run(s.friendRequest, input, async ({ who }, user) => {
    const other = await db.user.findFirst({ where: { OR: [{ username: who.replace(/^@/, "") }, { email: who }], blocked: false, emailVerified: true }, select: { id: true } });
    if (!other) throw new UserError("Vi hittar ingen med det användarnamnet eller den adressen.");
    if (other.id === user.id) throw new UserError("Det där är du själv.");
    const key = pairKey(user.id, other.id);
    const existing = await db.friendship.findUnique({ where: { pairKey: key } });
    if (existing?.status === "ACCEPTED") throw new UserError("Ni är redan vänner.");
    if (existing?.requesterId === user.id) throw new UserError("Du har redan skickat en förfrågan.");
    if (existing) {
      // Den andra har redan frågat, så då är ni överens.
      await db.friendship.update({ where: { id: existing.id }, data: { status: "ACCEPTED" } });
      return "accepted" as const;
    }
    await db.friendship.create({ data: { requesterId: user.id, addresseeId: other.id, pairKey: key } });
    return "sent" as const;
  });
}

export async function acceptFriend(input: unknown) {
  return run(s.byId, input, async ({ id }, user) => {
    const { count } = await db.friendship.updateMany({ where: { id, addresseeId: user.id, status: "PENDING" }, data: { status: "ACCEPTED" } });
    if (!count) throw new UserError("Förfrågan finns inte längre.");
  });
}

/** Tackar nej, ångrar en förfrågan eller tar bort en vän. All delning mellan er upphör. */
export async function removeFriend(input: unknown) {
  return run(s.byId, input, async ({ id }, user) => {
    const f = await db.friendship.findFirst({ where: { id, OR: [{ requesterId: user.id }, { addresseeId: user.id }] } });
    if (!f) return;
    const [a, b] = [f.requesterId, f.addresseeId];
    await db.$transaction([
      db.budgetItem.updateMany({ where: { OR: [{ userId: a, sharedWithId: b }, { userId: b, sharedWithId: a }] }, data: { sharedWithId: null } }),
      db.share.deleteMany({ where: { OR: [{ ownerId: f.requesterId, viewerId: f.addresseeId }, { ownerId: f.addresseeId, viewerId: f.requesterId }] } }),
      db.friendship.delete({ where: { id } }),
    ]);
  });
}

export async function setShare(input: unknown) {
  return run(s.share, input, async ({ friendId, what, on }, user) => {
    if (!(await areFriends(user.id, friendId))) throw new UserError("Ni är inte vänner längre.");
    await db.share.upsert({
      where: { ownerId_viewerId: { ownerId: user.id, viewerId: friendId } },
      update: { [what]: on },
      create: { ownerId: user.id, viewerId: friendId, [what]: on },
    });
  });
}

export async function sendMessage(input: unknown) {
  return run(s.message, input, async ({ username, body }, user) => {
    const other = await db.user.findUnique({ where: { username }, select: { id: true } });
    if (!other || !(await areFriends(user.id, other.id))) throw new UserError("Ni behöver vara vänner för att chatta.");
    const m = await db.message.create({ data: { senderId: user.id, recipientId: other.id, body } });
    return { id: m.id, body: m.body, mine: true, at: m.createdAt.toISOString() };
  }, { refresh: false });
}

export async function saveEvent(input: unknown) {
  return run(s.event, input, async ({ id, date, ...data }, user) => {
    const values = { ...data, date: new Date(`${date}T00:00:00Z`) };
    if (!id) {
      await db.event.create({ data: { ...values, userId: user.id } });
      return;
    }
    const { count } = await db.event.updateMany({ where: { id, userId: user.id }, data: values });
    if (!count) throw new UserError("Händelsen finns inte längre.");
  });
}

export async function deleteEvent(input: unknown) {
  return run(s.byId, input, async ({ id }, user) => {
    await db.event.deleteMany({ where: { id, userId: user.id } });
  });
}
