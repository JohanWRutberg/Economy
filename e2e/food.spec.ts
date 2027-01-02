import { type Browser, expect, type Page, test } from "@playwright/test";
import { monthFromNow, signUp } from "./helpers";

const now = monthFromNow(0);
const note = (page: Page) => page.getByRole("region", { name: `Matbudget i ${now.name}` });
const store = (page: Page, name: string) => page.getByRole("region", { name: `Köp på ${name}` });

async function setBudget(page: Page, amount: string) {
  await page.goto("/matinkop");
  await page.getByLabel("Matbudget per månad").fill(amount);
  await page.getByRole("button", { name: "Spara matbudgeten" }).click();
  await expect(note(page)).toBeVisible();
}
async function buy(page: Page, amount: string, where: string) {
  const form = page.getByRole("form", { name: "Nytt köp" });
  await form.getByLabel("Belopp").fill(amount);
  await form.getByLabel("Butik").selectOption({ label: where });
  await form.getByRole("button", { name: "Lägg in köpet" }).click();
  await expect(form.getByLabel("Belopp")).toHaveValue("");
}
async function add(page: Page, name: string, price = "", size = "") {
  const form = page.getByRole("form", { name: "Ny vara" });
  await form.getByLabel("Vara").fill(name);
  await form.getByLabel(/^Pris på/).fill(price);
  await form.getByLabel("Storlek").fill(size);
  await form.getByRole("button", { name: "Lägg till på listan" }).click();
}

test("matbudgeten: läggs in i budgeten, räknas ner av köp och varnar när den är slut", async ({ browser }) => {
  const { page } = await signUp(browser, "Maja");
  await page.goto("/matinkop");
  await page.getByRole("button", { name: "Spara matbudgeten" }).click();
  await expect(page.locator("main").getByText("Skriv ett belopp, till exempel")).toBeVisible();
  await setBudget(page, "4 000");
  await expect(note(page)).toContainText(/4\s000 kr/);

  await buy(page, "1 000", "Willys");
  await buy(page, "500,50", "Annan butik");
  await expect(note(page)).toContainText(/Kvar att handla mat för.*2\s500 kr/);
  await expect(note(page)).toContainText("38 % av budgeten är använd");

  await buy(page, "3 000", "ICA");
  await expect(note(page)).toContainText(/Över matbudgeten.*501 kr/);
  await page.getByRole("button", { name: /Ta bort köpet ICA/ }).click();
  await expect(note(page)).toContainText(/2\s500 kr/);

  // Den är en vanlig utgift i budgeten, varje månad.
  for (const p of [now, monthFromNow(1)]) {
    await page.goto(`/budget?ar=${p.year}&manad=${p.month}`);
    await expect(page.getByRole("button", { name: /Ändra Mat, 4\s000 kr/ })).toBeVisible();
  }
});

test("inköpslistan: jämför butiker, flyttar varor, minns priser och räknas av mot budgeten", async ({ browser }) => {
  const { page } = await signUp(browser, "Nils");
  await setBudget(page, "3 000");
  await add(page, "Kaffe", "60", "500 g");
  await add(page, "Mjölk", "15", "1 l");
  await expect(store(page, "ICA")).toContainText(/75 kr/);
  await add(page, "kaffe");
  await expect(page.getByRole("form", { name: "Ny vara" }).getByLabel("Vara")).toHaveValue("kaffe"); // texten kommer tillbaka
  await expect(page.getByText("Kaffe finns redan på listan.")).toBeVisible();
  await page.getByRole("form", { name: "Ny vara" }).getByLabel("Vara").fill("");

  await page.getByRole("button", { name: "Ändra Kaffe" }).click();
  const dialog = page.getByRole("dialog");
  const price = (name: string) => dialog.getByRole("group", { name });
  await dialog.getByLabel("Antal").fill("2");
  await price("Willys").getByLabel("Pris", { exact: true }).fill("45");
  await price("Willys").getByLabel("Storlek").fill("stor");
  await dialog.getByRole("button", { name: "Spara" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Skriv storleken som 500 g, 1,5 l eller 6 st.");
  await price("Willys").getByLabel("Storlek").fill("500 g");
  await price("Lidl").getByLabel("Pris", { exact: true }).fill("40");
  await price("Lidl").getByLabel("Storlek").fill("250 g");
  await price("Lidl").getByLabel("Medlemspris").check();
  await dialog.getByRole("button", { name: "Spara" }).click();
  await expect(dialog).toBeHidden();

  const offers = page.getByRole("list", { name: "Kaffe i andra butiker" });
  await expect(offers.getByRole("listitem")).toHaveText([/Willys 45 kr \(500 g\) · 15 kr billigare/, /Lidl 40 kr \(250 g, medlemspris\) · 40 kr dyrare per kg/]);
  await offers.getByRole("button", { name: "Köp Kaffe på Willys" }).click();
  await expect(store(page, "Willys")).toContainText(/90 kr/);
  await expect(store(page, "ICA")).not.toContainText("Kaffe");
  await expect(note(page)).toContainText(/Inköpslistan kostar omkring 105 kr/);

  await store(page, "Willys").getByRole("checkbox", { name: "Kaffe ligger i korgen" }).click();
  await page.getByRole("button", { name: "Klar på Willys" }).click();
  await expect(dialog.getByLabel("Summa på kvittot")).toHaveValue("90");
  await dialog.getByLabel("Summa på kvittot").fill("92,50");
  await dialog.getByRole("button", { name: "Lägg in köpet" }).click();
  await expect(store(page, "Willys")).toHaveCount(0);
  await expect(store(page, "ICA")).toContainText("Mjölk");
  await expect(note(page)).toContainText(/2\s908 kr/);

  // Priserna finns kvar nästa gång.
  await add(page, "kaffe");
  await expect(store(page, "ICA").getByRole("button", { name: "Ändra Kaffe" })).toContainText("60 kr");
  await expect(offers).toContainText("15 kr billigare");
});

test("gemensam matbudget: bådas köp räknas, och listan är privat", async ({ browser }) => {
  const [anna, bo] = await couple(browser);
  await anna.page.goto(`/budget?ar=${now.year}&manad=${now.month}`);
  await anna.page.getByRole("button", { name: "Lägg till utgift" }).click();
  const form = anna.page.getByRole("form", { name: "Ny utgift" });
  await form.getByLabel("Namn").fill("Mat");
  await form.getByLabel("Belopp").fill("6 000");
  await form.getByLabel("Dela med").selectOption({ label: "Bertil" });
  await form.getByRole("button", { name: "Lägg till" }).click();
  await expect(anna.page.getByRole("button", { name: /Ändra Mat, 3\s000 kr/ })).toBeVisible();

  await anna.page.goto("/matinkop");
  await expect(note(anna.page)).toContainText(/6\s000 kr/);
  await buy(anna.page, "1 000", "ICA");
  await add(anna.page, "Hemlig present");
  await expect(store(anna.page, "ICA")).toContainText("Hemlig present");
  await bo.page.goto("/matinkop");
  await expect(note(bo.page)).toContainText(/5\s000 kr/);
  const purchases = bo.page.getByRole("list", { name: "Köpen" });
  await expect(purchases).toContainText("Annika");
  await expect(purchases.getByRole("button")).toHaveCount(0);
  await expect(bo.page.locator("main")).not.toContainText("Hemlig present");
});

test("partnerns matbudget: syns hos båda utan att delas, går att välja, och försvinner när delningen tar slut", async ({ browser }) => {
  const [anna, bo] = await couple(browser);
  const budget = `/budget?ar=${now.year}&manad=${now.month}`;
  const expense = async (name: string, amount: string) => {
    await anna.page.goto(budget);
    await anna.page.getByRole("button", { name: "Lägg till utgift" }).click();
    const form = anna.page.getByRole("form", { name: "Ny utgift" });
    await form.getByLabel("Namn").fill(name);
    await form.getByLabel("Belopp").fill(amount);
    await form.getByRole("button", { name: "Lägg till" }).click();
    await expect(anna.page.getByRole("button", { name: `Ändra ${name},` })).toBeVisible();
  };
  await expense("Hushållet", "8 000");

  // Namnet avslöjar inte att det är mat, så Bertil väljer den själv.
  await bo.page.goto("/matinkop");
  await bo.page.getByLabel("Finns maten redan i en budget?").selectOption({ label: "Hushållet (Annika)" });
  await expect(note(bo.page)).toContainText(/8\s000 kr/);

  // Annikas köp räknas inte hos Bertil förrän hon använder samma matbudget.
  await expense("Mat", "10 000");
  await anna.page.goto("/matinkop");
  await expect(note(anna.page)).toContainText(/10\s000 kr/);
  await bo.page.goto("/matinkop");
  await bo.page.getByRole("button", { name: "Mina butiker" }).click();
  await bo.page.getByRole("dialog").getByLabel("Matbudgeten är utgiften").selectOption({ label: "Mat (Annika)" });
  await bo.page.getByRole("dialog").getByRole("button", { name: "Spara" }).click();
  await expect(bo.page.getByRole("dialog")).toBeHidden();
  await expect(note(bo.page)).toContainText(/10\s000 kr.*Mat hos Annika. Köpen från dig och Annika räknas av/);
  // Ett påbörjat köp finns kvar när sidan uppdateras av något annat.
  const amount = bo.page.getByRole("form", { name: "Nytt köp" }).getByLabel("Belopp");
  await amount.fill("77");
  await add(bo.page, "Bröd");
  await expect(store(bo.page, "ICA")).toContainText("Bröd");
  await expect(amount).toHaveValue("77");
  await buy(bo.page, "1 000", "ICA");
  await expect(note(bo.page)).toContainText(/9\s000 kr/);
  await anna.page.reload();
  await expect(note(anna.page)).toContainText(/9\s000 kr/);
  await expect(anna.page.getByRole("list", { name: "Köpen" })).toContainText("Bertil");

  // Bertils egen budget påverkas inte.
  await bo.page.goto(budget);
  await expect(bo.page.getByText("Inga utgifter", { exact: false }).or(bo.page.getByText("Lägg till hyra, lån", { exact: false }))).toBeVisible();

  await anna.page.goto("/vanner");
  const toggle = anna.page.getByRole("switch", { name: "Budget och statistik" });
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(toggle).toBeEnabled();
  await bo.page.goto("/matinkop");
  await expect(bo.page.getByRole("heading", { name: "Vad får maten kosta?" })).toBeVisible();
  await expect(bo.page.locator("main")).not.toContainText("Annika");
  await anna.page.goto("/matinkop");
  await expect(note(anna.page)).toContainText(/Kvar att handla mat för.*10\s000 kr/);
});

test("partnerns matbudget hittas av sig själv när den heter Mat", async ({ browser }) => {
  const [anna, bo] = await couple(browser);
  await setBudget(anna.page, "10 000");
  await bo.page.goto("/matinkop");
  await expect(note(bo.page)).toContainText(/10\s000 kr/);
  await expect(note(bo.page)).toContainText("hos Annika");
});

async function couple(browser: Browser) {
  const [anna, bo] = await Promise.all([signUp(browser, "Annika"), signUp(browser, "Bertil")]);
  await anna.page.goto("/vanner");
  await anna.page.getByLabel("Användarnamn eller e-post").fill(bo.username);
  await anna.page.getByRole("button", { name: "Skicka förfrågan" }).click();
  await expect(anna.page.getByText("Väntar på svar")).toBeVisible();
  await bo.page.goto("/vanner");
  await bo.page.getByRole("button", { name: "Acceptera" }).click();
  await expect(bo.page.getByRole("switch", { name: "Budget och statistik" })).toBeVisible();
  await Promise.all([[anna, bo], [bo, anna]].map(async ([me, other]) => {
    await me.page.goto("/vanner");
    const toggle = me.page.getByRole("listitem").filter({ hasText: `@${other.username}` }).getByRole("switch", { name: "Budget och statistik" });
    await toggle.click();
    await expect(toggle).toBeChecked();
    await expect(toggle).toBeEnabled();
  }));
  return [anna, bo] as const;
}
