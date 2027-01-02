import { expect, type Page, test } from "@playwright/test";
import { signUp } from "./helpers";

const YEAR = "/budget?ar=2027&manad=1&vy=ar&plan=onskad";
const cell = (page: Page, name: string, month: string) => page.getByRole("region", { name: "Budget 2027" }).getByLabel(`${name}, ${month}`);
const sum = (page: Page, name: string) => page.getByRole("region", { name: "Budget 2027" }).getByRole("row", { name: new RegExp(`^${name}`) });

async function add(page: Page, kind: "inkomst" | "utgift", name: string, amount: string, repeat = "MONTH") {
  await page.getByRole("button", { name: `Lägg till ${kind}` }).click();
  const form = page.getByRole("form", { name: `Ny ${kind}` });
  await form.getByLabel("Namn").fill(name);
  await form.getByLabel(/^Belopp/).fill(amount);
  await form.getByLabel("Upprepa").selectOption(repeat);
  await form.getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByRole("button", { name: new RegExp(`Ändra ${name}`) })).toBeVisible();
  await form.getByRole("button", { name: "Klar" }).click();
}

test("önskad budget: ändra, flytta, ångra och återställ utan att röra den verkliga", async ({ browser }) => {
  const { page } = await signUp(browser, "Wilma");
  const d = page.getByRole("dialog");
  await page.goto("/budget?ar=2027&manad=1");
  await page.getByRole("button", { name: "Lägg in lön" }).click();
  await d.getByLabel("Bruttolön per månad").fill("24 100");
  await d.getByLabel("Kommun").selectOption("0114");
  await d.getByRole("button", { name: "Spara lönen" }).click();
  await expect(d).toBeHidden();
  await add(page, "utgift", "Hyra", "8 000,40");
  await page.getByRole("button", { name: "Lägg till lån" }).click();
  await d.getByLabel("Namn").fill("Santander");
  await d.getByLabel("Kvar att betala").fill("12 000");
  await d.getByLabel("Årsränta i procent").fill("0");
  await d.getByLabel("Månader kvar").fill("12");
  await d.getByRole("button", { name: "Lägg till lånet" }).click();
  await expect(d).toBeHidden();
  const list = page.getByRole("region", { name: "Utgifter" });
  await expect(list.getByText("Betald", { exact: true })).toBeVisible();

  // Den verkliga är standard, och den önskade börjar som en spegel av den.
  await page.getByRole("link", { name: "År", exact: true }).click();
  await expect(page.getByRole("link", { name: "Verklig budget" })).toHaveAttribute("aria-current", "page");
  const real = await sum(page, "Kvar att leva på").innerText();
  await page.getByRole("link", { name: "Önskad budget" }).click();
  await expect(page.getByText("Inget är ändrat än.")).toBeVisible();
  expect(await sum(page, "Kvar att leva på").innerText()).toBe(real);
  await expect(cell(page, "Nettolön", "Januari")).not.toHaveValue("");

  // Lånet försvinner i juli, sedan i oktober i stället. Cellerna emellan kommer tillbaka.
  const gone = async (month: string) => {
    await page.getByRole("button", { name: "Ändra Santander framåt" }).click();
    await d.getByText("Försvinner", { exact: true }).click();
    await d.getByLabel("Månad").selectOption({ label: month });
    await d.getByRole("button", { name: "Spara i önskad budget" }).click();
    await expect(d).toBeHidden();
  };
  await gone("Juli");
  await expect(cell(page, "Santander", "Juni")).toHaveValue(/^1\s000$/);
  await expect(cell(page, "Santander", "Juli")).toHaveValue("");
  await expect(sum(page, "Skillnad")).toContainText(/\+1\s000.*\+6\s000/);
  await gone("Oktober");
  await expect(cell(page, "Santander", "Juli")).toHaveValue(/^1\s000$/);
  await expect(cell(page, "Santander", "Oktober")).toHaveValue("");
  await expect(sum(page, "Skillnad")).toContainText(/\+3\s000/);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(cell(page, "Santander", "Juli")).toHaveValue("");
  await page.getByRole("button", { name: "Gör om" }).click();
  await expect(cell(page, "Santander", "Juli")).toHaveValue(/^1\s000$/);

  // En cell ändras och skrivs tillbaka. Då är skillnaden exakt noll, trots att beloppet har ören.
  await cell(page, "Hyra", "Mars").fill("7 000");
  await cell(page, "Hyra", "Mars").press("Enter");
  await expect(sum(page, "Skillnad")).toContainText(/\+4\s000/);
  await cell(page, "Hyra", "Mars").fill("8000");
  await cell(page, "Hyra", "Mars").press("Enter");
  await expect(sum(page, "Skillnad")).toContainText(/\+3\s000/);
  await page.goto("/budget?ar=2027&manad=3&plan=onskad");
  await expect(list.getByRole("button", { name: /Ändra Hyra, 8\s000,40 kr/ })).toBeVisible();
  await expect(list.getByRole("checkbox")).toHaveCount(0);

  // En post som bara finns i sandlådan, och en borttagen som går att ta tillbaka från månaden.
  await add(page, "utgift", "Tesla", "5 000");
  await page.goto("/budget?ar=2027&manad=10&plan=onskad");
  await expect(page.getByRole("region", { name: "Kvar i oktober" })).toContainText(/Mot den: −4\s000 kr/);
  await page.getByRole("button", { name: "Ändra Santander, borttagen" }).click();
  await d.getByRole("button", { name: "Låt den vara kvar" }).click();
  await expect(page.getByRole("button", { name: /Ändra Santander, 1\s000 kr/ })).toBeVisible();

  // Betalar man mer blir lånet klart tidigare. Den verkliga budgeten är orörd hela tiden.
  await page.goto(YEAR);
  await cell(page, "Santander", "Februari").fill("6 000");
  await cell(page, "Santander", "Februari").press("Enter");
  await expect(cell(page, "Santander", "Juli")).toHaveValue(/^1\s000$/);
  await expect(cell(page, "Santander", "Augusti")).toHaveValue("");
  await cell(page, "Santander", "December").fill("500");
  await cell(page, "Santander", "December").press("Enter");
  await expect(page.getByText("Lånet har ingen betalning den månaden i din önskade budget.")).toBeVisible();
  await expect(cell(page, "Santander", "December")).toHaveValue("");
  await expect(page.getByRole("columnheader", { name: "Mot verklig" })).toBeVisible();
  await page.getByRole("link", { name: "Verklig budget" }).click();
  await expect(page.getByRole("region", { name: "Önskad budget" })).toHaveCount(0);
  await expect(sum(page, "Nettolön")).toBeVisible();
  expect(await sum(page, "Kvar att leva på").innerText()).toBe(real);
  await expect(page.getByLabel("Tesla, April")).toHaveCount(0);

  await page.goto(YEAR);
  await page.getByRole("button", { name: "Återställ allt" }).click();
  await expect(page.getByText("Inget är ändrat än.")).toBeVisible();
  expect(await sum(page, "Kvar att leva på").innerText()).toBe(real);
  await page.getByRole("button", { name: "Ångra" }).click();
  await expect(cell(page, "Tesla", "April")).toHaveValue(/^5\s000$/);
});

test("önskad budget ihop: båda ser varandras, och en delad utgift räknas rätt", async ({ browser }) => {
  const [anna, bo] = await Promise.all([signUp(browser, "Alma"), signUp(browser, "Bosse")]);
  await anna.page.goto("/vanner");
  await anna.page.getByLabel("Användarnamn eller e-post").fill(bo.username);
  await anna.page.getByRole("button", { name: "Skicka förfrågan" }).click();
  await expect(anna.page.getByText("Väntar på svar")).toBeVisible();
  await bo.page.goto("/vanner");
  await bo.page.getByRole("button", { name: "Acceptera" }).click();
  await expect(bo.page.getByRole("switch", { name: "Budget och statistik" })).toBeVisible();
  for (const [me, other] of [[anna, bo], [bo, anna]]) {
    await me.page.goto("/vanner");
    const s = me.page.getByRole("listitem").filter({ hasText: `@${other.username}` }).getByRole("switch", { name: "Budget och statistik" });
    await s.click();
    await expect(s).toBeChecked();
    await expect(s).toBeEnabled();
  }
  const { page } = anna;
  await page.goto("/budget?ar=2027&manad=1");
  await page.getByRole("button", { name: "Lägg till utgift" }).click();
  const form = page.getByRole("form", { name: "Ny utgift" });
  await form.getByLabel("Namn").fill("Hyra");
  await form.getByLabel("Belopp").fill("8 000");
  await form.getByLabel("Dela med").selectOption({ label: "Bosse" });
  await form.getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByRole("button", { name: /Ändra Hyra, 4\s000 kr/ })).toBeVisible();

  // Dialogen visar hela summan. Ändringen syns i Almas önskade budget och i den gemensamma, men inte i Bosses egen.
  await page.getByRole("link", { name: "Önskad budget" }).click();
  await expect(page.getByRole("region", { name: "Önskad budget" })).toBeVisible(); // knappen heter likadant i båda
  await page.getByRole("button", { name: /Ändra Hyra, 4\s000 kr/ }).click();
  const d = page.getByRole("dialog");
  await expect(d.getByLabel("Belopp", { exact: true })).toHaveValue(/^8\s000$/);
  await d.getByLabel("Belopp", { exact: true }).fill("6 000");
  await d.getByRole("button", { name: "Spara i önskad budget" }).click();
  await expect(page.getByRole("button", { name: /Ändra Hyra, 3\s000 kr/ })).toBeVisible();

  await bo.page.goto("/budget?ar=2027&manad=1&plan=onskad");
  const out = bo.page.getByRole("region", { name: "Utgifter" });
  await expect(out.getByRole("listitem").filter({ hasText: "Hyra" })).toContainText(/4\s000 kr/);
  await bo.page.getByRole("link", { name: "Tillsammans" }).click();
  await expect(bo.page.getByRole("link", { name: "Önskad budget" })).toHaveAttribute("aria-current", "page");
  await expect(out.getByRole("listitem").filter({ hasText: "Hyra" })).toContainText(/6\s000 kr/);
  await bo.page.getByRole("link", { name: "Alma", exact: true }).click();
  await expect(out.getByRole("listitem").filter({ hasText: "Hyra" })).toContainText(/3\s000 kr/);
  await expect(out.getByRole("button", { name: /Ändra/ })).toHaveCount(0);
  await bo.page.getByRole("link", { name: "Verklig budget" }).click();
  await expect(out.getByRole("listitem").filter({ hasText: "Hyra" })).toContainText(/4\s000 kr/);
});
