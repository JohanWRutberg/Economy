"use client";
import { X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import type { LatestMessage } from "@/server/chat";
import { Avatar } from "../ui/avatar";
import { buttonClass, IconButton } from "../ui/button";

/** Så länge ligger rutan kvar om man inte gör något */
const STAY = 5 * 60_000;

const listeners = new Set<() => void>();
// Det här besöket. Gäller även om webbläsaren inte låter oss spara.
const told = new Map<string, string>();
const key = (userId: string) => `chatt-sett-${userId}`;

/** När det senaste meddelandet man har fått veta om skickades. ISO-tider går att jämföra som text. */
function read(userId: string) {
  let saved = "";
  try { saved = localStorage.getItem(key(userId)) ?? ""; } catch {}
  const here = told.get(userId) ?? "";
  return saved > here ? saved : here;
}
/** save: kom ihåg det till nästa besök också */
function markTold(userId: string, at: string, save = true) {
  if (at <= read(userId)) return;
  told.set(userId, at);
  if (save) try { localStorage.setItem(key(userId), at); } catch {}
  listeners.forEach((l) => l());
}
/** storage kommer från andra flikar, så rutan stängs i alla på en gång. */
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => { listeners.delete(listener); window.removeEventListener("storage", listener); };
}

/**
 * En liten ruta om ett nytt meddelande, även ett som kom medan man var borta. Den låser inte sidan, så att man inte tappar
 * det man håller på med. Den ligger kvar tills man går till chatten, stänger den eller STAY har gått. Visas aldrig i chatten.
 */
export function MessageNotice({ userId, latest }: { userId: string; latest: LatestMessage | null }) {
  const pathname = usePathname();
  const chatting = pathname === "/chatt" || pathname.startsWith("/chatt/");
  // På servern vet vi inte vad som redan är visat. "9" är senare än alla tider, så där visas inget.
  const seen = useSyncExternalStore(subscribe, () => read(userId), () => "9");
  const at = latest?.at;
  // Det som kommer medan man är i chatten syns där, och ska inte dyka upp när man går därifrån.
  useEffect(() => { if (chatting && at) markTold(userId, at); }, [chatting, at, userId]);

  const show = latest !== null && !chatting && latest.at > seen;
  // Tiden räknas bara medan fliken syns, annars hinner rutan försvinna innan någon sett den. Har ingen stängt den
  // visas den igen vid nästa besök, så länge meddelandet är oläst.
  useEffect(() => {
    if (!show || !at) return;
    let timer: ReturnType<typeof setTimeout>;
    const start = () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") timer = setTimeout(() => markTold(userId, at, false), STAY);
    };
    start();
    document.addEventListener("visibilitychange", start);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", start); };
  }, [show, at, userId]);
  const close = () => { if (at) markTold(userId, at); };
  return (
    <div role="status" className="pointer-events-none fixed inset-x-3 bottom-24 z-50 sm:left-auto sm:w-96 md:right-6 lg:bottom-6" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
      {show && (
        <section aria-label="Nytt chattmeddelande" className="pointer-events-auto transition duration-200 starting:translate-y-6 starting:opacity-0 rounded-3xl border border-accent/50 bg-surface p-4 shadow-2xl">
          <div className="flex items-start gap-3">
            <Avatar user={latest.from} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{latest.count > 1 ? `${latest.count} nya meddelanden` : "Nytt meddelande"} från {latest.from.name}</p>
              <p className="mt-0.5 line-clamp-2 break-words text-muted">{latest.body}</p>
            </div>
            <IconButton label="Stäng" onClick={close} className="-mt-1.5 -mr-1.5"><X /></IconButton>
          </div>
          <Link href={`/chatt/${latest.from.username}`} onClick={close} className={buttonClass("primary", "mt-3 w-full")}>Öppna chatten</Link>
        </section>
      )}
    </div>
  );
}
