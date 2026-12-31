# Economy

Planera din privatekonomi månad för månad: från bruttolön till det som är kvar att leva på.

## Kom igång lokalt

Kräver Node 24 eller senare och Docker.

```bash
npm install
cp .env.example .env      # fyll i BETTER_AUTH_SECRET (openssl rand -base64 32) och ADMIN_EMAILS
npm run setup             # startar Postgres och Mailpit, skapar tabellerna
npm run dev               # http://localhost:3000
```

Alla mejl (bekräfta konto, glömt lösenord, byt e-post) fångas lokalt av Mailpit: <http://localhost:8025>.
Adresser i `ADMIN_EMAILS` blir Admin när kontot **skapas**. Därefter ändras roller under Hantera användare.

## Kommandon

| Kommando | Gör |
| --- | --- |
| `npm run dev` | Utvecklingsserver |
| `npm run db:up` / `db:down` | Startar och stoppar Docker |
| `npm run db:migrate` | Skapar en migrering efter ändring i `prisma/schema.prisma` |
| `npm run db:studio` | Bläddra i databasen |
| `npm test` | Enhetstester: skatt, lån, budget, datum |
| `npm run test:e2e` | Bygger och testar hela flöden i en egen databas (`economy_test`) |
| `npm run typecheck` / `npm run lint` | Typkontroll och lint |
| `npm run tax:update -- 2028` | Hämtar ett nytt års skatt från Skatteverket |

## Produktion: Vercel och Neon

1. Skapa en databas på [Neon](https://neon.tech). Kopiera både den poolade och den direkta adressen.
2. Importera repot på Vercel. `vercel-build` kör migreringarna och bygger. Låt förhandsversioner ha en egen databas, annars migrerar de produktionen.
3. Lägg in miljövariablerna:

| Variabel | Värde |
| --- | --- |
| `DATABASE_URL` | Neons poolade adress |
| `DIRECT_URL` | Neons direkta adress |
| `BETTER_AUTH_SECRET` | Ny hemlighet, inte samma som lokalt |
| `BETTER_AUTH_URL` | `https://din-domän.se` |
| `SMTP_URL`, `EMAIL_FROM` | Från valfri mejltjänst. Krävs för att kunna skapa konto |
| `ADMIN_EMAILS` | Din adress |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Se nedan |

### Google-inloggning

Skapa ett OAuth-klient-ID (webbapp) i [Google Cloud Console](https://console.cloud.google.com/apis/credentials) med dessa omdirigerings-URI:er:

- `http://localhost:3000/api/auth/callback/google`
- `https://din-domän.se/api/auth/callback/google`

Knappen visas först när båda variablerna är ifyllda.

## Så räknas det

- **Skatten** slås upp i Skatteverkets skattetabeller (kolumn 1, eller 3 för den som fyllt 66), på samma sätt som arbetsgivaren gör. Tabellen avgörs av kommunal- och regionskatt, begravningsavgift och eventuell kyrkoavgift, avrundat till hela procent. Data ligger i `src/data/tax` och kommer från Skatteverkets öppna data. Saknas ett år används närmaste, och sidan säger till.
- **Lönen** gäller från en viss månad tills en ny tar över.
- **Lån** läggs ut månad för månad. Räntan är årsräntan delad med tolv på aktuell skuld, så banken kan skilja på några kronor.
- **Belopp** lagras i öre som heltal.

## Var saker finns

- `src/lib` ren logik utan databas (skatt, lån, budget, datum) och zod-scheman
- `src/server` databas, behörigheter och serveråtgärder. Allt går via `run()`, som kräver inloggning och validerar med zod
- `src/server/friends.ts` `resolveOwner` avgör vem som får se vems uppgifter
- `src/components`, `src/app` gränssnittet
