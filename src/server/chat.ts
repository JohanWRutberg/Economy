import "server-only";
import { db } from "@/lib/db";

export type ChatMessage = { id: string; body: string; mine: boolean; at: string };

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
  const [unread, requests] = await Promise.all([
    db.message.groupBy({ by: ["senderId"], where: { recipientId: userId, readAt: null }, _count: true }),
    db.friendship.count({ where: { addresseeId: userId, status: "PENDING" } }),
  ]);
  return { messages: unread.reduce((n, u) => n + u._count, 0), requests, bySender: Object.fromEntries(unread.map((u) => [u.senderId, u._count])) as Record<string, number> };
}
