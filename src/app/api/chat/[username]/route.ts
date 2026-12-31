import { db } from "@/lib/db";
import { readThread } from "@/server/chat";
import { areFriends } from "@/server/friends";
import { getUser } from "@/server/session";

export async function GET(_: Request, { params }: { params: Promise<{ username: string }> }) {
  const me = await getUser();
  if (!me) return Response.json({ error: "Logga in igen." }, { status: 401 });
  const other = await db.user.findUnique({ where: { username: (await params).username }, select: { id: true } });
  if (!other || !(await areFriends(me.id, other.id))) return Response.json({ error: "Ni är inte vänner." }, { status: 403 });
  return Response.json(await readThread(me.id, other.id));
}
