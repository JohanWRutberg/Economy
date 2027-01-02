"use client";
import { CalendarDays, ChartColumn, House, Landmark, LogOut, MessageCircle, ShieldCheck, ShoppingBasket, UserRound, Users, WalletCards } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/cn";
import type { LatestMessage } from "@/server/chat";
import type { CurrentUser } from "@/server/session";
import { MessageNotice } from "../social/message-notice";
import { Avatar } from "../ui/avatar";
import { Logo } from "../ui/guilloche";
import { RoleBadge } from "../ui/role-badge";
import { ThemeToggle } from "./theme-toggle";

const LINKS = [
  { href: "/oversikt", label: "Översikt", icon: House },
  { href: "/budget", label: "Budget", icon: WalletCards },
  { href: "/matinkop", label: "Matinköp", short: "Mat", icon: ShoppingBasket },
  { href: "/lan", label: "Lån", icon: Landmark },
  { href: "/statistik", label: "Statistik", icon: ChartColumn },
  { href: "/kalender", label: "Kalender", icon: CalendarDays },
  { href: "/vanner", label: "Vänner", icon: Users },
] as const;

type Badges = { messages: number; requests: number; latest: LatestMessage | null };

function Badge({ n, className }: { n: number; className?: string }) {
  if (!n) return null;
  return <span className={cn("num grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-xs font-bold text-surface", className)}>{n > 99 ? "99+" : n}</span>;
}

/** Räknar olästa meddelanden och vänförfrågningar medan fliken är synlig, och direkt när man kommer tillbaka till den. */
function useBadges(initial: Badges) {
  const [badges, setBadges] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) { setSeen(initial); setBadges(initial); }
  const pathname = usePathname();
  useEffect(() => {
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      const r = await fetch("/api/badges").catch(() => null);
      if (r?.ok) setBadges(await r.json());
    };
    const first = setTimeout(load, 1500);
    const timer = setInterval(load, 10_000);
    document.addEventListener("visibilitychange", load);
    return () => { clearTimeout(first); clearInterval(timer); document.removeEventListener("visibilitychange", load); };
  }, [pathname]);
  return badges;
}

export function Nav({ user, badges: initial }: { user: CurrentUser; badges: Badges }) {
  const pathname = usePathname();
  const badges = useBadges(initial);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <header className="sticky top-0 z-40 bg-bg/90 backdrop-blur-sm">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/oversikt" className="group flex min-h-11 items-center gap-2.5 font-display text-xl font-semibold tracking-tight">
            <Logo className="size-9" /> Economy
          </Link>
          <nav aria-label="Huvudmeny" className="hidden rounded-full border bg-surface p-1 lg:block">
            <ul className="flex">
              {LINKS.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link href={href} aria-current={active(href) ? "page" : undefined}
                    className={cn("relative flex min-h-11 items-center gap-2 rounded-full px-3 text-[0.95rem] font-semibold transition-colors xl:px-4", active(href) ? "text-on-brand" : "text-muted hover:text-ink")}>
                    {active(href) && <motion.span layoutId="nav-coin" className="absolute inset-0 rounded-full bg-brand" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                    <motion.span className="relative hidden xl:block" initial={false} animate={{ rotateY: active(href) ? 360 : 0 }} transition={{ duration: 0.6 }}><Icon className="size-[1.15rem]" /></motion.span>
                    <span className="relative">{label}</span>
                    {href === "/vanner" && <Badge n={badges.requests} className="relative" />}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center">
            <Link href="/chatt" aria-label={badges.messages ? `Chatt, ${badges.messages} olästa` : "Chatt"} title="Chatt" aria-current={active("/chatt") ? "page" : undefined}
              className={cn("relative grid size-11 place-items-center rounded-full transition hover:bg-surface", active("/chatt") ? "bg-surface text-brand" : "text-muted")}>
              <MessageCircle className="size-[1.35rem]" />
              <Badge n={badges.messages} className="absolute top-0 right-0" />
            </Link>
            <ThemeToggle />
            <UserMenu user={user} />
          </div>
        </div>
      </header>

      {/* På mobilen får sex länkar plats. Kalendern ligger då i din meny i stället. */}
      <nav aria-label="Huvudmeny" className="fixed inset-x-3 bottom-3 z-40 rounded-3xl border bg-surface p-1 shadow-lg sm:mx-auto sm:max-w-2xl lg:hidden" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
        <ul className="grid grid-cols-6 sm:grid-cols-7">
          {LINKS.map(({ href, label, icon: Icon, ...link }) => (
            <li key={href} className={href === "/kalender" ? "hidden sm:block" : undefined}>
              <Link href={href} aria-current={active(href) ? "page" : undefined} className={cn("relative grid min-h-14 place-items-center content-center gap-0.5 rounded-[1.25rem] text-[0.65rem] font-semibold min-[22.5rem]:text-xs", active(href) ? "text-on-brand" : "text-muted")}>
                {active(href) && <motion.span layoutId="dock-coin" className="absolute inset-0 rounded-[1.25rem] bg-brand" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}
                <Icon className="relative size-5" />
                <span className="relative">{"short" in link ? link.short : label}</span>
                {href === "/vanner" && <Badge n={badges.requests} className="absolute top-0.5 right-1.5" />}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <MessageNotice userId={user.id} latest={badges.latest} />
    </>
  );
}

function UserMenu({ user }: { user: CurrentUser }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();
  useLayoutEffect(() => () => setOpen(false), []);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("focusin", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const item = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 font-medium hover:bg-sunken [&_svg]:size-[1.15rem] [&_svg]:text-muted";
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} aria-label="Din meny" onClick={() => setOpen(!open)} className="grid size-11 place-items-center rounded-full"><Avatar user={user} className="size-9" /></button>
      {open && (
        <div className="absolute top-full right-0 mt-2 w-64 rounded-2xl border bg-surface p-2 shadow-xl">
          <div className="flex items-center gap-3 border-b px-3 pt-1 pb-3"><div className="min-w-0 flex-1"><p className="truncate font-semibold">{user.name}</p><p className="truncate text-sm text-muted">@{user.username}</p></div><RoleBadge role={user.role} /></div>
          <div className="pt-2">
            <Link href="/profil" onClick={() => setOpen(false)} className={item}><UserRound />Min profil</Link>
            <Link href="/kalender" onClick={() => setOpen(false)} className={cn(item, "sm:hidden")}><CalendarDays />Kalender</Link>
            {user.role === "ADMIN" && <Link href="/admin" onClick={() => setOpen(false)} className={item}><ShieldCheck />Hantera användare</Link>}
            <button type="button" className={item} onClick={async () => { await authClient.signOut(); router.replace("/logga-in"); router.refresh(); }}><LogOut />Logga ut</button>
          </div>
        </div>
      )}
    </div>
  );
}
