import Link from "next/link";
import { cn } from "@/lib/cn";
import { Avatar } from "../ui/avatar";
import { buttonClass } from "../ui/button";

export function PageHeader({ title, children }: { title: React.ReactNode; children?: React.ReactNode }) {
  return <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3"><h1 className="text-3xl sm:text-4xl">{title}</h1>{children}</div>;
}

export function Tabs({ label, items }: { label: string; items: { href: string; label: string; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex rounded-full border bg-surface p-1">
      {items.map((t) => <Link key={t.label} href={t.href} aria-current={t.active ? "page" : undefined} className={cn("grid min-h-10 place-items-center rounded-full px-5 text-sm font-semibold", t.active ? "bg-brand text-on-brand" : "text-muted hover:text-ink")}>{t.label}</Link>)}
    </nav>
  );
}

/** Påminner om att man tittar på någon annans sida. */
export function FriendBanner({ owner, back }: { owner: { name: string; username: string; image: string | null }; back: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-accent/40 bg-surface px-4 py-3">
      <Avatar user={owner} className="size-9" />
      <p className="flex-1">Du tittar på det <strong>{owner.name}</strong> delar med dig. Du kan inte ändra något här.</p>
      <Link href={back} className={buttonClass("soft", "min-h-10 px-4")}>Till min egen</Link>
    </div>
  );
}

export function NotShared() {
  return (
    <div className="card mx-auto mt-10 max-w-lg">
      <h1 className="text-2xl">Det här delas inte med dig</h1>
      <p className="mt-2 mb-5 text-muted">Ni behöver vara vänner och personen behöver ha slagit på delning med dig.</p>
      <Link href="/vanner" className={buttonClass()}>Till dina vänner</Link>
    </div>
  );
}
