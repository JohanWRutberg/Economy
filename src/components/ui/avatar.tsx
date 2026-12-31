import { cn } from "@/lib/cn";

const TONES = ["--cat-boende", "--cat-lan", "--cat-transport", "--cat-abonnemang", "--cat-forsakring", "--cat-ovrigt"];

export function Avatar({ user, className }: { user: { name: string; username: string; image: string | null }; className?: string }) {
  const tone = TONES[[...user.username].reduce((n, c) => n + c.charCodeAt(0), 0) % TONES.length];
  const initials = user.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center overflow-hidden rounded-full text-sm font-bold text-white", className)} style={{ background: `color-mix(in oklab, var(${tone}) 78%, black)` }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- liten, redan optimerad och kräver inloggning */}
      {user.image ? <img src={user.image} alt="" referrerPolicy="no-referrer" className="size-full object-cover" /> : initials}
    </span>
  );
}
