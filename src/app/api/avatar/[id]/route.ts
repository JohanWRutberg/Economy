import { db } from "@/lib/db";
import { getUser } from "@/server/session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getUser())) return new Response(null, { status: 401 });
  const avatar = await db.avatar.findUnique({ where: { userId: (await params).id } });
  if (!avatar) return new Response(null, { status: 404 });
  return new Response(avatar.data, {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
