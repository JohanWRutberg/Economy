import type { Metadata } from "next";
import Link from "next/link";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Logo } from "@/components/ui/guilloche";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Integritetspolicy", description: "Vilka uppgifter Economy sparar, varför och hur du får dem borttagna." };

const link = "font-semibold text-brand underline underline-offset-4";

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="mt-10"><h2 className="text-2xl">{title}</h2><div className="mt-3 grid gap-3 [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-2 [&_ul]:pl-5">{children}</div></section>;
}

export default function PrivacyPage() {
  const contact = env.CONTACT_EMAIL
    ? <>Skriv till <a href={`mailto:${env.CONTACT_EMAIL}`} className={link}>{env.CONTACT_EMAIL}</a>.</>
    : <>Svara på något av mejlen du fått från Economy. Loggar du in med Google hittar du kontaktadressen i Googles ruta när du godkänner inloggningen.</>;
  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
      <header className="flex h-18 items-center justify-between">
        <Link href="/" className="group flex min-h-11 items-center gap-2.5 font-display text-xl font-semibold tracking-tight"><Logo className="size-9" /> Economy</Link>
        <ThemeToggle />
      </header>
      <main className="mx-auto max-w-2xl pt-8 leading-relaxed">
        <h1 className="text-4xl">Integritetspolicy</h1>
        <p className="mt-4 text-lg">Economy sparar bara det som behövs för att du ska kunna planera din ekonomi. Vi säljer inga uppgifter, visar ingen reklam och använder inga spårnings- eller analysverktyg.</p>
        <p className="mt-2 text-sm text-muted">Uppdaterad 2 januari 2027</p>

        <Part title="Det här sparar vi">
          <ul>
            <li><strong>Ditt konto:</strong> namn, användarnamn, e-postadress, lönedag och profilbild om du lägger till en. Lösenordet sparas bara i krypterad form som inte går att läsa.</li>
            <li><strong>Din ekonomi:</strong> det du själv skriver in om lön, kommun, kyrkoavgift, inkomster, utgifter och lån, och det du provar i din önskade budget.</li>
            <li><strong>Dina matinköp:</strong> köp, inköpslista, priser och vilka butiker du har valt. Inget hämtas från butikerna, och inget skickas dit.</li>
            <li><strong>Kalender, vänner och chatt:</strong> dina händelser, vilka du är vän med, vad du delar och meddelandena ni skickar.</li>
            <li><strong>Inloggningar:</strong> IP-adress och typ av webbläsare, för att skydda kontot och stoppa upprepade inloggningsförsök.</li>
          </ul>
        </Part>

        <Part title="Om du loggar in med Google">
          <p>Vi får ditt namn, din e-postadress och din profilbild från Google, och sparar de tekniska nycklar som hör till inloggningen. Uppgifterna används bara för att skapa ditt konto och logga in dig. Vi får inte tillgång till din Gmail, dina kontakter, dina filer eller något annat i ditt Google-konto.</p>
        </Part>

        <Part title="Varför vi får spara det">
          <p>Vi behöver uppgifterna för att kunna ge dig tjänsten du skapat konto för. Uppgifter om inloggningar sparar vi för att vi har ett berättigat intresse av att hålla tjänsten säker. Om du är med i Svenska kyrkan är en känslig uppgift. Den är frivillig, används bara för att räkna ut din skatt och sparas med ditt samtycke när du slår på valet. Du kan slå av det när du vill.</p>
        </Part>

        <Part title="Vem som kan se dem">
          <ul>
            <li><strong>Dina vänner</strong> ser namn, användarnamn och profilbild. Budget, lån och kalender ser de bara om du själv väljer att dela dem, och du kan sluta dela när du vill. Delar du budgeten ingår den önskade budgeten och lånen, men du kan också dela bara lånen. Den du delar med kan se uppgifterna ihopräknade med sina egna. Delar du en utgift med någon syns den också i den personens budget. Delar ni budget med varandra och använder samma matbudget ser ni varandras matköp, men inte varandras inköpslistor.</li>
            <li><strong>Den som sköter Economy</strong> kan se och ändra kontouppgifter och har teknisk åtkomst till databasen, men läser inte din ekonomi eller dina meddelanden utan att du bett om hjälp.</li>
            <li><strong>Våra leverantörer</strong> behandlar uppgifterna åt oss: Vercel kör sidan och Neon lagrar databasen, båda på servrar i Frankfurt. Google skickar våra mejl. Företagen är amerikanska, så uppgifter kan i vissa fall behandlas utanför EU.</li>
          </ul>
        </Part>

        <Part title="Kakor">
          <p>Vi använder bara kakor som krävs för att logga in dig och hålla dig inloggad. Ditt val av ljust eller mörkt läge, hur du sorterar utgifter och när du senast fick veta om ett nytt chattmeddelande sparas i din webbläsare.</p>
        </Part>

        <Part title="Så länge sparar vi dem">
          <p>Uppgifterna finns kvar så länge du har ett konto. Du kan när som helst ta bort det under Min profil. Då raderas allt som hör till det, även chattmeddelanden du skickat och fått. Uppgifterna kan finnas kvar en kort tid i databasens säkerhetskopior.</p>
        </Part>

        <Part title="Dina rättigheter och kontakt">
          <p>Du kan rätta det mesta själv i appen. Du har också rätt att få veta vilka uppgifter vi har om dig, få ut en kopia, få fel rättade och invända mot hur uppgifterna används. {contact}</p>
          <p>Är du inte nöjd med hur vi hanterar dina uppgifter kan du klaga hos <a href="https://www.imy.se" className={link}>Integritetsskyddsmyndigheten</a>.</p>
        </Part>
      </main>
    </div>
  );
}
