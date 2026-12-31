import Link from "next/link";
import { cn } from "@/lib/cn";
import { getBadges } from "@/server/chat";
import { getFriends } from "@/server/friends";
import { Avatar } from "../ui/avatar";
import { buttonClass } from "../ui/button";

export async function ChatList({ userId, active, className }: { userId: string; active?: string; className?: string }) {
  const [{ friends }, { bySender }] = await Promise.all([getFriends(userId), getBadges(userId)]);
  return (
    <nav aria-label="Chattar" className={cn("card p-2 sm:p-2", className)}>
      {friends.length ? (
        <ul className="grid gap-1">
          {friends.map((f) => (
            <li key={f.id}>
              <Link href={`/chatt/${f.username}`} aria-current={active === f.username ? "page" : undefined} className={cn("flex min-h-14 items-center gap-3 rounded-2xl px-3", active === f.username ? "bg-sunken" : "hover:bg-sunken")}>
                <Avatar user={f} /><span className="min-w-0 flex-1 truncate font-semibold">{f.name}</span>
                {bySender[f.id] && active !== f.username && <span className="num rounded-full bg-accent px-2 text-sm font-bold text-surface">{bySender[f.id]}<span className="sr-only"> olästa</span></span>}
              </Link>
            </li>
          ))}
        </ul>
      ) : <div className="p-3"><p className="mb-4 text-muted">Du kan chatta med dina vänner. Lägg till någon först.</p><Link href="/vanner" className={buttonClass()}>Lägg till en vän</Link></div>}
    </nav>
  );
}
