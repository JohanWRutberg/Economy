import { getBadges } from "@/server/chat";
import { getUser } from "@/server/session";

export async function GET() {
  const me = await getUser();
  if (!me) return Response.json({ error: "Logga in igen." }, { status: 401 });
  return Response.json(await getBadges(me.id));
}
