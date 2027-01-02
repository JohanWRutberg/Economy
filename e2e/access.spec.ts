import { expect, type Page, type Request, test } from "@playwright/test";
import pg from "pg";
import { TEST_DB } from "../playwright.config";
import { signUp, visitor } from "./helpers";

const db = new pg.Pool({ connectionString: TEST_DB, max: 2 });
test.afterAll(() => db.end());

type User = Awaited<ReturnType<typeof signUp>>;
const userId = async (u: User) => (await db.query('SELECT "id" FROM "User" WHERE "email" = $1', [u.email])).rows[0].id as string;
/** Allt en person har sparat, för att se att ingenting har ändrats. */
async function everything(id: string) {
  const rows = async (sql: string) => (await db.query(sql, [id])).rows;
  return JSON.stringify(await Promise.all([
    rows('SELECT * FROM "BudgetItem" WHERE "userId" = $1 ORDER BY "id"'),
    rows('SELECT * FROM "Loan" WHERE "userId" = $1 ORDER BY "id"'),
    rows('SELECT c.* FROM "LoanChange" c JOIN "Loan" l ON l."id" = c."loanId" WHERE l."userId" = $1 ORDER BY c."year", c."month"'),
    rows('SELECT * FROM "Event" WHERE "userId" = $1 ORDER BY "id"'),
    rows('SELECT * FROM "WishChange" WHERE "userId" = $1 ORDER BY "id"'),
    rows('SELECT * FROM "Share" WHERE "ownerId" = $1 ORDER BY "viewerId"'),
  ]));
}
const first = async (id: string, name: string) => (await db.query('SELECT "id", "seriesId", "loanId" FROM "BudgetItem" WHERE "userId" = $1 AND "name" = $2 ORDER BY "year", "month" LIMIT 1', [id, name])).rows[0] as { id: string; seriesId: string; loanId: string };

async function fill(page: Page, loan: string, debt: string, expense: string) {
  await page.goto("/lan");
  await page.getByRole("button", { name: "Lägg till lån" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Namn").fill(loan);
  await d.getByLabel("Kvar att betala").fill(debt);
  await d.getByLabel("Årsränta i procent").fill("5");
  await d.getByLabel("Månader kvar").fill("24");
  await d.getByRole("button", { name: "Lägg till lånet" }).click();
  await expect(d).toBeHidden();
  await page.goto("/budget");
  await page.getByRole("button", { name: "Lägg till utgift" }).click();
  const form = page.getByRole("form", { name: "Ny utgift" });
  await form.getByLabel("Namn").fill(expense);
  await form.getByLabel("Belopp").fill("777");
  await form.getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByRole("button", { name: new RegExp(`Ändra ${expense}`) })).toBeVisible();
}

test("ingen kommer åt någon annans uppgifter genom att förfalska anropen", async ({ browser }) => {
  const [anna, bo] = await Promise.all([signUp(browser, "Agnes"), signUp(browser, "Birger")]);
  await Promise.all([fill(anna.page, "Hemligt lån", "54 321", "Hemlig räkning"), fill(bo.page, "Mitt lån", "10 000", "Min räkning")]);
  const [annaId, boId] = await Promise.all([userId(anna), userId(bo)]);
  const [annaLoan, boLoan, annaItem, boItem] = await Promise.all([first(annaId, "Hemligt lån"), first(boId, "Mitt lån"), first(annaId, "Hemlig räkning"), first(boId, "Min räkning")]);
  const before = await everything(annaId);

  // Birger gör allt på sina egna poster, och anropen sparas.
  const calls: Request[] = [];
  bo.page.on("request", (r) => { if (r.method() === "POST" && r.headers()["next-action"]) calls.push(r); });
  const { page } = bo;
  const d = page.getByRole("dialog");
  const open = async (name: string) => { await page.getByRole("button", { name: new RegExp(`Ändra ${name}`) }).click(); };
  const submit = async (button: string) => { await d.getByRole("button", { name: button }).click(); await expect(d).toBeHidden(); };
  await open("Mitt lån");
  await d.getByLabel(/Betala extra i/).fill("100");
  await submit("Räkna om");
  await open("Mitt lån");
  await d.getByLabel(/Ny ränta från/).fill("6");
  await submit("Ändra räntan");
  await open("Mitt lån");
  await d.getByText(/Ändra alla villkor från/).click();
  await submit("Spara från");
  const paid = page.getByRole("checkbox", { name: "Min räkning är betald" });
  await paid.click();
  await expect(paid).toBeChecked();
  await expect(paid).toBeEnabled();
  await open("Min räkning");
  await d.getByLabel("Belopp").fill("778");
  await submit("Spara");
  await page.getByRole("link", { name: "År", exact: true }).click();
  for (const name of ["Min räkning", "Mitt lån"]) {
    const sent = calls.length;
    const cell = page.getByLabel(new RegExp(`^${name}, `)).first();
    await cell.fill("779");
    await cell.blur();
    await expect.poll(() => calls.length).toBeGreaterThan(sent);
  }
  await page.waitForLoadState("networkidle");
  // Lägg in räkningen en månad där den saknas.
  await page.getByRole("button", { name: "Min räkning (ändra)" }).click();
  const empty = await d.getByLabel("Månad", { exact: true }).getByRole("option", { name: "(tom)" }).first().getAttribute("value");
  await d.getByLabel("Månad", { exact: true }).selectOption(empty);
  await submit("Lägg in");
  // Samma sak i den önskade budgeten.
  const year = page.url();
  await page.getByRole("link", { name: "Önskad budget" }).click();
  for (const name of ["Min räkning", "Mitt lån"]) {
    await page.getByRole("button", { name: `Ändra ${name} framåt` }).click();
    await d.getByText("Försvinner", { exact: true }).click();
    await submit("Spara i önskad budget");
  }
  await page.goto(year);
  await page.getByRole("button", { name: "Rulla på Min räkning" }).click();
  await d.getByLabel("Hur ofta").selectOption("YEAR");
  await submit("Rulla på till");
  await page.goto("/budget");
  await open("Min räkning");
  await submit("Ta bort i månaden");
  await open("Mitt lån");
  await submit("Ta bort lånet från");
  await page.goto(`/budget?ar=${new Date().getFullYear() + 1}&manad=1&vy=ar`);
  await page.getByRole("button", { name: "Ta bort Min räkning" }).click();
  await submit("Ta bort raden");

  // Samma anrop igen, men med Agnes id:n. En gång som Birger och en gång utan inloggning.
  const swap = (body: string) => [[boLoan.id, annaLoan.id], [boLoan.seriesId, annaLoan.seriesId], [boLoan.loanId, annaLoan.loanId], [boItem.id, annaItem.id], [boItem.seriesId, annaItem.seriesId]].reduce((s, [mine, hers]) => s.replaceAll(mine, hers), body);
  const forged = calls.map((r) => ({ url: r.url(), action: r.headers()["next-action"], tree: r.headers()["next-router-state-tree"], own: r.postData() ?? "" })).filter((c) => swap(c.own) !== c.own);
  // Hämta, betala extra, ränta, villkor, betald, ändra, cell, hämta och rulla på räkning, fylla på, önska, ta bort, hämta och ta bort rad är olika åtgärder.
  expect(new Set(forged.map((c) => c.action)).size).toBeGreaterThanOrEqual(14);
  const stranger = await visitor(browser);
  for (const client of [page, stranger])
    for (const c of forged) {
      const r = await client.request.post(c.url, { maxRedirects: 0, headers: { "next-action": c.action, "next-router-state-tree": c.tree, accept: "text/x-component", "content-type": "text/plain;charset=UTF-8", origin: new URL(c.url).origin }, data: swap(c.own) });
      const text = await r.text();
      expect(text).not.toMatch(/Hemlig|5432100/);
      // Birgers anrop ska verkligen ha nått fram och fått nej, inte bara ha varit fel skickade.
      if (client === page && !/setPaid/.test(c.own) && !c.own.includes('"paid"')) expect(text).toContain('"ok":false');
    }
  expect(await everything(annaId)).toBe(before);

  // Direktlänkar och namn i adressen ger inget heller.
  await page.goto(`/lan/${annaLoan.loanId}`);
  await expect(page).toHaveURL(/\/lan$/);
  for (const path of ["/budget", "/lan", "/statistik", "/kalender"]) {
    await page.goto(`${path}?van=${anna.username}`);
    await expect(page.getByRole("heading", { name: "Det här delas inte med dig" })).toBeVisible();
    expect(await page.content()).not.toMatch(/Hemlig|5432100/);
  }
});

test("efter utloggning visar varken bakåtknappen eller adressen några uppgifter", async ({ browser }) => {
  const { page } = await signUp(browser, "Torsten");
  await fill(page, "Hemligt lån", "54 321", "Hemlig räkning");
  await page.goto("/lan");
  await expect(page.getByText("Hemligt lån").first()).toBeVisible();
  await page.getByRole("button", { name: "Din meny" }).click();
  await page.getByRole("button", { name: "Logga ut" }).click();
  await expect(page).toHaveURL(/logga-in/);
  await page.goBack();
  await expect(page).toHaveURL(/logga-in/);
  await expect(page.getByText(/Hemlig/)).toHaveCount(0);
  await page.goto("/lan");
  await expect(page).toHaveURL(/logga-in/);
});
