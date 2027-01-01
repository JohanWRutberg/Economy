import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { shortNames } from "@/lib/names";

export const publicUser = { id: true, name: true, username: true, image: true } as const;
export type PublicUser = { id: string; name: string; username: string; image: string | null };
/** Lånen ingår i budgeten, så loans är sant också när bara budgeten är delad. */
export type Shared = { budget: boolean; calendar: boolean; loans: boolean };
const sharedFrom = (s: Shared | null | undefined): Shared => ({ budget: s?.budget ?? false, calendar: s?.calendar ?? false, loans: Boolean(s?.budget || s?.loans) });
export type Friend = PublicUser & {
  friendshipId: string;
  /** Vad jag delar med vännen */
  given: Shared;
  /** Vad vännen delar med mig */
  received: Shared;
};

export const pairKey = (a: string, b: string) => [a, b].sort().join(":");

export async function areFriends(a: string, b: string) {
  const f = await db.friendship.findUnique({ where: { pairKey: pairKey(a, b) }, select: { status: true } });
  return f?.status === "ACCEPTED";
}

export const getFriends = cache(async (userId: string) => {
  const [rows, shares] = await Promise.all([
    db.friendship.findMany({
      where: { OR: [{ requesterId: userId }, { addresseeId: userId }] },
      include: { requester: { select: publicUser }, addressee: { select: publicUser } },
      orderBy: { createdAt: "desc" },
    }),
    db.share.findMany({ where: { OR: [{ ownerId: userId }, { viewerId: userId }] } }),
  ]);
  const share = (ownerId: string, viewerId: string) => sharedFrom(shares.find((x) => x.ownerId === ownerId && x.viewerId === viewerId));
  const other = (r: (typeof rows)[number]) => (r.requesterId === userId ? r.addressee : r.requester);
  const friends: Friend[] = rows
    .filter((r) => r.status === "ACCEPTED")
    .map((r) => ({ ...other(r), friendshipId: r.id, given: share(userId, other(r).id), received: share(other(r).id, userId) }))
    .sort((a, b) => a.name.localeCompare(b.name, "sv"));
  const pending = rows.filter((r) => r.status === "PENDING");
  return {
    friends,
    incoming: pending.filter((r) => r.addresseeId === userId).map((r) => ({ id: r.id, user: r.requester })),
    outgoing: pending.filter((r) => r.requesterId === userId).map((r) => ({ id: r.id, user: r.addressee })),
  };
});

/** De som jag delar budget med åt båda hållen. Bara med dem går det att dela utgifter. */
export const getHousehold = async (userId: string) => (await getFriends(userId)).friends.filter((f) => f.given.budget && f.received.budget);

/**
 * Vems uppgifter ska visas? Utan ?van= är det mina egna. Med en vän krävs både
 * accepterad vänskap och att vännen har slagit på delning. Annars null.
 */
export async function resolveOwner(me: PublicUser & { payday: number }, van: string | string[] | undefined, what: keyof Shared) {
  if (!van) return { owner: { id: me.id, name: me.name, username: me.username, image: me.image, payday: me.payday }, readOnly: false };
  const owner = await db.user.findUnique({ where: { username: String(van) }, select: { ...publicUser, payday: true } });
  if (!owner) return null;
  if (owner.id === me.id) return { owner, readOnly: false };
  const [friends, share] = await Promise.all([
    areFriends(me.id, owner.id),
    db.share.findUnique({ where: { ownerId_viewerId: { ownerId: owner.id, viewerId: me.id } } }),
  ]);
  return friends && sharedFrom(share)[what] ? { owner, readOnly: true } : null;
}

export type Owner = PublicUser & { payday: number };
export type BudgetView = {
  kind: "mine" | "friend" | "together";
  /** Jag först när budgetarna visas ihop */
  people: (Owner & { short: string })[];
  readOnly: boolean;
  viewerId: string;
  /** Följer med i länkarna */
  extra: { van?: string; ihop?: string };
};

/** Vems budget eller lån ska visas? ?van= visar en väns, ?ihop= lägger ihop dem med mina. Båda går genom resolveOwner. */
export async function resolveBudget(me: Owner, params: Record<string, string | string[] | undefined>, what: "budget" | "loans" = "budget"): Promise<BudgetView | null> {
  const together = Boolean(params.ihop);
  const access = await resolveOwner(me, together ? params.ihop : params.van, what);
  if (!access) return null;
  const mine = { id: me.id, name: me.name, username: me.username, image: me.image, payday: me.payday };
  const named = (people: Owner[]) => { const short = shortNames(people); return people.map((p, i) => ({ ...p, short: short[i] })); };
  const { owner } = access;
  if (!access.readOnly) return { kind: "mine", viewerId: me.id, people: named([mine]), readOnly: false, extra: {} };
  if (together) return { kind: "together", viewerId: me.id, people: named([mine, owner]), readOnly: true, extra: { ihop: owner.username } };
  return { kind: "friend", viewerId: me.id, people: named([owner]), readOnly: true, extra: { van: owner.username } };
}
