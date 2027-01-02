import "server-only";
import { db } from "@/lib/db";
import { type PublicUser, publicUser } from "./friends";

export type ChatMessage = { id: string; body: string; mine: boolean; at: string };
/** Det senaste olästa meddelandet, och hur många olästa som finns från samma vän. */
export type LatestMessage = { body: string; at: string; count: number; from: PublicUser };

/** De senaste 200 meddelandena, äldst först. Markerar mottagna som lästa. */
export async function readThread(userId: string, otherId: string): Promise<ChatMessage[]> {
  const rows = await db.message.findMany({
    where: { OR: [{ senderId: userId, recipientId: otherId }, { senderId: otherId, recipientId: userId }] },
    orderBy: { createdAt: "desc" }, take: 200,
  });
  if (rows.some((m) => m.recipientId === userId && !m.readAt)) {
    await db.message.updateMany({ where: { senderId: otherId, recipientId: userId, readAt: null }, data: { readAt: new Date() } });
  }
  return rows.reverse().map((m) => ({ id: m.id, body: m.body, mine: m.senderId === userId, at: m.createdAt.toISOString() }));
}

export async function getBadges(userId: string) {
  const [unread, requests, last] = await Promise.all([
    db.message.groupBy({ by: ["senderId"], where: { recipientId: userId, readAt: null }, _count: true }),
    db.friendship.count({ where: { addresseeId: userId, status: "PENDING" } }),
    // Bara från vänner. Chatten med någon man inte längre är vän med går inte att öppna.
    db.message.findFirst({
      where: { recipientId: userId, readAt: null, sender: { OR: [{ sentRequests: { some: { addresseeId: userId, status: "ACCEPTED" } } }, { receivedRequests: { some: { requesterId: userId, status: "ACCEPTED" } } }] } },
      orderBy: { createdAt: "desc" }, select: { body: true, createdAt: true, sender: { select: publicUser } },
    }),
  ]);
  const latest: LatestMessage | null = last && { body: last.body.slice(0, 200), at: last.createdAt.toISOString(), count: unread.find((u) => u.senderId === last.sender.id)?._count ?? 1, from: last.sender };
  return { messages: unread.reduce((n, u) => n + u._count, 0), requests, latest, bySender: Object.fromEntries(unread.map((u) => [u.senderId, u._count])) as Record<string, number> };
}
