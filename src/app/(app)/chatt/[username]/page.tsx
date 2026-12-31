import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ChatList } from "@/components/social/chat-list";
import { ChatThread } from "@/components/social/chat";
import { readThread } from "@/server/chat";
import { getFriends } from "@/server/friends";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Chatt" };
export default async function ThreadPage({ params }: PageProps<"/chatt/[username]">) {
  const [me, { username }] = await Promise.all([requireUser(), params]);
  const { friends } = await getFriends(me.id);
  const f = friends.find((x) => x.username === decodeURIComponent(username));
  if (!f) redirect("/chatt");
  const messages = await readThread(me.id, f.id);
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[19rem_1fr]">
      <h1 className="sr-only">Chatt med {f.name}</h1>
      <ChatList userId={me.id} active={f.username} className="hidden lg:block" />
      <ChatThread key={f.id} friend={{ id: f.id, name: f.name, username: f.username, image: f.image }} initial={messages} />
    </div>
  );
}
