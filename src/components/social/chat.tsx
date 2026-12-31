"use client";
import { ArrowLeft, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/cn";
import { sendMessage } from "@/server/social-actions";
import type { ChatMessage } from "@/server/chat";
import type { PublicUser } from "@/server/friends";
import { Avatar } from "../ui/avatar";

const TZ = "Europe/Stockholm";
const time = new Intl.DateTimeFormat("sv-SE", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const day = new Intl.DateTimeFormat("sv-SE", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });

export function ChatThread({ friend, initial }: { friend: PublicUser; initial: ChatMessage[] }) {
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    const r = await fetch(`/api/chat/${encodeURIComponent(friend.username)}`).catch(() => null);
    if (r?.ok) setMessages(await r.json());
  }, [friend.username]);

  useEffect(() => {
    const timer = setInterval(load, 3000);
    document.addEventListener("visibilitychange", load);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", load); };
  }, [load]);

  const lastId = messages.at(-1)?.id;
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [lastId]);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    const r = await sendMessage({ username: friend.username, body }).catch(() => null);
    setSending(false);
    if (!r?.ok) { toast.error(r?.error ?? "Meddelandet skickades inte. Försök igen."); return; }
    setText("");
    setMessages((m) => (m.some((x) => x.id === r.data.id) ? m : [...m, r.data]));
  }

  return (
    <section aria-label={`Chatt med ${friend.name}`} className="card flex h-[calc(100dvh-13rem)] min-h-96 flex-col p-0 sm:p-0 md:h-[calc(100dvh-9rem)]">
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <Link href="/chatt" aria-label="Alla chattar" className="-ml-2 grid size-11 place-items-center rounded-full hover:bg-sunken lg:hidden"><ArrowLeft className="size-5" /></Link>
        <Avatar user={friend} /><h2 className="text-lg">{friend.name}</h2>
      </header>
      <div ref={list} role="log" aria-label="Meddelanden" tabIndex={0} className="flex-1 overflow-y-auto px-4 py-4">
        {!messages.length && <p className="text-muted">Skriv det första meddelandet till {friend.name}.</p>}
        <ol className="grid gap-1.5">
          {messages.map((m, i) => {
            const d = day.format(new Date(m.at));
            const newDay = i === 0 || d !== day.format(new Date(messages[i - 1].at));
            return (
              <li key={m.id} className="grid">
                {newDay && <span className="my-3 justify-self-center text-sm text-muted first-letter:uppercase">{d}</span>}
                <div className={cn("max-w-[80%] rounded-2xl px-3.5 py-2 break-words whitespace-pre-wrap", m.mine ? "justify-self-end rounded-br-md bg-brand text-on-brand" : "justify-self-start rounded-bl-md bg-sunken")}>
                  <span className="sr-only">{m.mine ? "Du" : friend.name}: </span>{m.body}
                  <time dateTime={m.at} className={cn("float-right mt-1 ml-3 text-xs", m.mine ? "opacity-80" : "text-muted")}>{time.format(new Date(m.at))}</time>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <form className="flex items-end gap-2 border-t p-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <textarea aria-label="Meddelande" rows={1} maxLength={2000} placeholder="Skriv ett meddelande" className="input field-sizing-content max-h-36 resize-none" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
        <button type="submit" aria-label="Skicka" disabled={sending || !text.trim()} className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-on-brand disabled:opacity-50"><SendHorizontal className="size-5" /></button>
      </form>
    </section>
  );
}
