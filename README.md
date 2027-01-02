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

Alla mejl (bekräfta konto, glömt lösenord, byt e-post) fångas lokalt av Mailpit: <http://localhost:8025>. Länken skrivs också ut i terminalen där `npm run dev` körs.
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

1. **Importera repot** på [vercel.com/new](https://vercel.com/new). Lägg in variablerna nedan innan du trycker på Deploy. Första bygget misslyckas eftersom databasen saknas, det är väntat.
2. **Skapa databasen:** projektet på Vercel → Storage → Create Database → Neon. Välj region Frankfurt, samma som servern (`vercel.json`). Koppla den till projektet och kryssa i Preview under "Create database branch for deployment", så att förhandsversioner får en egen kopia i stället för att migrera produktionen.
3. **Bygg om:** Deployments → senaste → Redeploy. `vercel-build` skapar tabellerna och bygger.

| Variabel | Värde |
| --- | --- |
| `BETTER_AUTH_SECRET` | Ny hemlighet, inte samma som lokalt: `openssl rand -base64 32` |
| `SMTP_URL`, `EMAIL_FROM` | Från valfri mejltjänst. Krävs för att bygga och för att kunna bekräfta konton |
| `ADMIN_EMAILS` | Din adress. Måste finnas innan du skapar kontot |
| `CONTACT_EMAIL` | Valfritt. Visas som kontaktadress i integritetspolicyn, synlig för alla |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Valfritt, se nedan |

Välj både Production och Preview när du lägger in `BETTER_AUTH_SECRET`, `SMTP_URL` och `EMAIL_FROM`. Annars misslyckas bygget av andra grenar än `main`. Ge Preview en egen `BETTER_AUTH_SECRET`.

`DATABASE_URL` och `DATABASE_URL_UNPOOLED` lägger Neon-kopplingen in själv. Sidans adress hämtas från Vercel. Sätt `BETTER_AUTH_URL` bara om du vill styra den själv.

**Mejl via Gmail** räcker för en liten grupp. Slå på tvåstegsverifiering, skapa ett [applösenord](https://myaccount.google.com/apppasswords) och ange `SMTP_URL` som `smtps://namn%40gmail.com:applösenord@smtp.gmail.com:465` (`@` i adressen skrivs `%40`, applösenordet utan mellanslag) och `EMAIL_FROM` som `Economy <namn@gmail.com>`.

### Google-inloggning

Skapa ett OAuth-klient-ID (webbapp) i [Google Cloud Console](https://console.cloud.google.com/apis/credentials) med dessa omdirigerings-URI:er:

- `http://localhost:3000/api/auth/callback/google`
- `https://din-domän.se/api/auth/callback/google`

Google kräver en startsida och en integritetspolicy innan appen kan publiceras. Ange `https://din-domän.se` och `https://din-domän.se/integritet` under Branding, och publicera sedan under Audience. Policyn finns i `src/app/integritet/page.tsx`: uppdatera den när appen börjar spara något nytt.

Knappen visas först när båda variablerna är ifyllda.

## Så räknas det

- **Skatten** slås upp i Skatteverkets skattetabeller (kolumn 1, eller 3 för den som fyllt 66), på samma sätt som arbetsgivaren gör. Tabellen avgörs av kommunal- och regionskatt, begravningsavgift och eventuell kyrkoavgift, avrundat till hela procent. Data ligger i `src/data/tax` och kommer från Skatteverkets öppna data. Saknas ett år används närmaste, och sidan säger till.
- **Lönen** gäller från en viss månad tills en ny tar över. `Salary.raise` höjer den en gång om året, varje `raiseMonth` efter månaden då raden börjar gälla (`src/lib/budget.ts`). För år utan skattetabell används närmaste, så framtida år är en uppskattning. Årsvyn visar lönen överst, en rad per person, med höjningen i sin månad (`raiseAt`), och jämför månadslönen med året innan (`salaryOfYear`). Inkomster och utgifter jämförs som snitt per ifylld månad (`monthlyAverage`), så att ett halvfärdigt år inte ser ut som en löneökning.
- **Tio år framåt.** Räkningar är en rad per månad. Årsvyn visar tio år i taget, och en räkning rullas på till och med december det år man väljer, högst tio år framåt (`src/lib/repeat.ts`). Det som redan är ifyllt ändras inte, och varje månad går att ändra efteråt.
- **Månadsvyn och årsvyn** läser samma rader, så en ändring i den ena syns i den andra. En räkning är alla `BudgetItem` med samma `seriesId`. I årsvyn öppnar namnet samma formulär som i månadsvyn (`src/components/budget/edit-row.tsx`), och månadsvyn listar de räkningar som finns andra månader under året men inte i den som visas (`src/components/budget/fill-item.tsx`). Tomma månader fylls med `fillItem`, som aldrig skriver över en månad som redan har ett belopp.
- **Lån** läggs ut månad för månad som utgifter i budgeten, och lånesidan läser samma rader. Räntan är årsräntan delad med tolv på aktuell skuld, så banken kan skilja på några kronor.
- **Ändringar på ett lån** gäller från sin månad. `Loan` har villkoren från start, `LoanChange` de som tar över senare och `BudgetItem.extra` det som betalas utöver planen. Räknas lånet om från en tidigare månad ligger senare ändringar kvar. Bolån och övriga lån summeras var för sig (`groupLoans`). Budgeten slutar 2045, men lånesidan räknar ända till sista betalningen.
- **Gemensamma utgifter** lagras en gång, hos den som lade in dem, med hela summan. Delarna räknas ut när budgeten visas (`src/lib/split.ts`) och bara så länge båda delar budget med varandra.
- **Den som får se någons budget eller lån** ser bara ägarens del av det som delas med en tredje person, aldrig hela summan eller vem det är. Annars går det att räkna ut den tredjes inkomst.
- **Önskad budget** är en sandlåda ovanpå den verkliga. Varje ändring är en rad i `WishChange`, och raderna spelas upp i ordning när budgeten visas (`src/lib/wish.ts`). Det som inte är ändrat följer den verkliga budgeten, ångra och gör om flyttar bara en markering, och ändrade lån räknas om i farten. En önskad lön fortsätter höjas varje år i samma takt som den verkliga. Åtgärderna i `src/server/wish-actions.ts` skriver aldrig i den verkliga budgeten. Den som får se någons budget ser också den önskade.
- **Belopp** lagras i öre som heltal.

## Var saker finns

- `src/lib` ren logik utan databas (skatt, lån, budget, datum) och zod-scheman
- `src/server` databas, behörigheter och serveråtgärder. Allt går via `run()`, som kräver inloggning och validerar med zod
- `src/server/friends.ts` `resolveOwner` avgör vem som får se vems uppgifter
- `src/components`, `src/app` gränssnittet
