import { CalendarDays, ChartColumn, Percent, Users } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { buttonClass } from "@/components/ui/button";
import { Guilloche, Logo } from "@/components/ui/guilloche";

const PARTS = [
  { label: "Skatt", share: 21, color: "var(--note-muted)" },
  { label: "Boende", share: 22, color: "#7db2ea" },
  { label: "Lån", share: 14, color: "#f0a36b" },
  { label: "Transport", share: 12, color: "#79c4be" },
  { label: "Kvar", share: 31, color: "#f1f8f5" },
];
const FEATURES = [
  { icon: Percent, title: "Rätt nettolön direkt", text: "Skriv din bruttolön och välj kommun. Skatten hämtas ur Skatteverkets tabeller, med eller utan kyrkoavgift." },
  { icon: CalendarDays, title: "Månad för månad", text: "Lägg in räkningar en gång och låt dem upprepas. Kalendern visar när de ska betalas och när lönen kommer." },
  { icon: ChartColumn, title: "Hela året på en sida", text: "Årsvyn fungerar som ett kalkylark, och statistiken visar vart pengarna tar vägen." },
  { icon: Users, title: "Planera ihop", text: "Bjud in en vän eller partner. Du väljer själv vem som får se din budget och kalender." },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
      <header className="flex h-18 items-center justify-between">
        <Link href="/" className="group flex min-h-11 items-center gap-2.5 font-display text-xl font-semibold tracking-tight"><Logo className="size-9" /> Economy</Link>
        <div className="flex items-center gap-1"><ThemeToggle /><Link href="/logga-in" className={buttonClass("ghost")}>Logga in</Link></div>
      </header>
      <main>
        <section className="on-note relative overflow-hidden rounded-[2rem] bg-note px-6 py-14 text-note-ink sm:px-12 sm:py-20">
          <Guilloche draw className="absolute top-1/2 -right-72 w-[36rem] -translate-y-1/2 opacity-40 sm:-right-24 sm:w-[46rem] lg:opacity-60" />
          <div className="relative max-w-2xl">
            <h1 className="text-4xl leading-[1.05] sm:text-6xl">Vad har du kvar att leva på?</h1>
            <p className="mt-5 max-w-lg text-lg text-note-muted">Economy räknar från bruttolön till det som blir över när allt är betalt. För varje månad, hela året.</p>
            <div className="mt-8 flex flex-wrap gap-3"><Link href="/skapa-konto" className={buttonClass("note")}>Skapa konto</Link></div>
            <figure className="mt-14">
              <figcaption className="mb-3 text-sm text-note-muted">Exempel: så fördelas en månadslön</figcaption>
              <div className="flex h-14 gap-0.5 overflow-hidden rounded-xl">
                {PARTS.map((p) => <span key={p.label} style={{ width: `${p.share}%`, background: p.color }} />)}
              </div>
              <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                {PARTS.map((p) => <li key={p.label} className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: p.color }} />{p.label} {p.share} %</li>)}
              </ul>
            </figure>
          </div>
        </section>
        <section aria-label="Det här får du" className="mt-14 grid gap-x-12 gap-y-10 sm:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-4 border-t pt-6">
              <Icon className="mt-0.5 size-6 shrink-0 text-accent" aria-hidden />
              <div><h2 className="text-xl">{title}</h2><p className="mt-1.5 max-w-prose text-muted">{text}</p></div>
            </div>
          ))}
        </section>
      </main>
      <footer className="mt-14 border-t pt-4"><Link href="/integritet" className="inline-flex min-h-11 items-center text-muted underline underline-offset-4 hover:text-ink">Integritetspolicy</Link></footer>
    </div>
  );
}
