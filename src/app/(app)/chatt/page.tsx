import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page";
import { ChatList } from "@/components/social/chat-list";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Chatt" };
export default async function ChatPage() {
  const me = await requireUser();
  return <><PageHeader title="Chatt" /><ChatList userId={me.id} className="max-w-xl" /></>;
}
