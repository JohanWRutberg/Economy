import Link from "next/link";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Guilloche, Logo } from "@/components/ui/guilloche";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <main className="flex flex-col px-5 py-5 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="group flex min-h-11 items-center gap-2.5 font-display text-xl font-semibold tracking-tight"><Logo className="size-9" /> Economy</Link>
          <ThemeToggle />
        </div>
        <div className="mx-auto my-auto w-full max-w-sm py-10">{children}</div>
        <Link href="/integritet" className="inline-flex min-h-11 items-center self-start text-sm text-muted underline underline-offset-4 hover:text-ink">Integritetspolicy</Link>
      </main>
      <aside className="relative m-3 hidden overflow-hidden rounded-[2rem] bg-note text-note-ink lg:block">
        <Guilloche draw className="absolute -right-1/4 -bottom-1/4 w-[120%] opacity-55" />
        <p className="relative max-w-md p-12 font-display text-4xl leading-tight font-medium text-balance">Vet vad du har kvar innan månaden börjar.</p>
      </aside>
    </div>
  );
}
