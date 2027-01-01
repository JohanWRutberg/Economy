import { type Browser, expect, type Page, test } from "@playwright/test";
import { signUp } from "./helpers";

const JAN = "/budget?ar=2027&manad=1";
type User = Awaited<ReturnType<typeof signUp>>;

async function befriend(a: User, b: User, bShares = true) {
  await a.page.goto("/vanner");
  await a.page.getByLabel("Användarnamn eller e-post").fill(b.username);
  await a.page.getByRole("button", { name: "Skicka förfrågan" }).click();
  await expect(a.page.getByText("Väntar på svar")).toBeVisible();
  await b.page.goto("/vanner");
  await b.page.getByRole("button", { name: "Acceptera" }).click();
  await a.page.reload();
  for (const [me, other] of bShares ? [[a, b], [b, a]] : [[a, b]]) await share(me.page, other.username);
}
const budgetSwitch = (page: Page, username: string) => page.getByRole("listitem").filter({ hasText: `@${username}` }).getByRole("switch", { name: "Budget och statistik" });
async function share(page: Page, username: string, on = true) {
  await page.goto("/vanner");
  await budgetSwitch(page, username).click();
  await expect(budgetSwitch(page, username)).toBeChecked({ checked: on });
  await expect(budgetSwitch(page, username)).toBeEnabled();
}
async function income(page: Page, amount: string) {
  await page.goto(JAN);
  await page.getByRole("button", { name: "Lägg till inkomst" }).click();
  const form = page.getByRole("form", { name: "Ny inkomst" });
  await form.getByLabel("Namn").fill("Pension");
  await form.getByLabel("Belopp efter skatt").fill(amount);
  await form.getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByRole("button", { name: /Ändra Pension/ })).toBeVisible();
}
const couple = async (browser: Browser) => {
  const [anna, bo] = await Promise.all([signUp(browser, "Annika"), signUp(browser, "Bertil")]);
  await befriend(anna, bo);
  await Promise.all([income(anna.page, "30 000"), income(bo.page, "10 000")]);
  return { anna, bo };
};
const row = (page: Page, name: string) => page.getByRole("listitem").filter({ hasText: name });

test("gemensam utgift: delas, syns hos båda, räknas en gång ihop och kan avslutas", async ({ browser }) => {
  const { anna, bo } = await couple(browser);
  const cia = await signUp(browser, "Cia");
  await befriend(anna, cia, false);

  await anna.page.goto(JAN);
  await anna.page.getByRole("button", { name: "Lägg till utgift" }).click();
  const form = anna.page.getByRole("form", { name: "Ny utgift" });
  await form.getByLabel("Namn").fill("Hyra");
  await form.getByLabel("Belopp").fill("8 000");
  await form.getByLabel("Upprepa").selectOption("MONTH");
  await form.getByLabel("Till och med").selectOption("2027");
  // Cia delar inte tillbaka, så med Cia går det inte att dela utgifter.
  await expect(form.getByLabel("Dela med").getByRole("option")).toHaveText(["Ingen, den är bara min", "Bertil"]);
  await form.getByLabel("Dela med").selectOption({ label: "Bertil" });
  await expect(form.getByText(/Du betalar 4\s000 kr och Bertil 4\s000 kr/)).toBeVisible();
  await form.getByText("Efter inkomst").click();
  await expect(form.getByText(/Du betalar 6\s000 kr och Bertil 2\s000 kr/)).toBeVisible();
  await form.getByRole("button", { name: "Lägg till" }).click();
  await expect(anna.page.getByRole("button", { name: /Ändra Hyra, 6\s000 kr/ })).toBeVisible();

  await bo.page.goto(JAN);
  await expect(row(bo.page, "Hyra")).toContainText(/Delas av Annika, hela summan är 8\s000 kr/);
  await expect(bo.page.getByRole("region", { name: "Kvar i januari" })).toContainText(/8\s000 kr/); // 10 000 − 2 000
  await expect(bo.page.getByRole("checkbox", { name: "Hyra är betald" })).toHaveCount(0);

  await bo.page.getByRole("link", { name: "Tillsammans" }).click();
  await expect(bo.page.getByRole("row", { name: /^Ihop/ })).toHaveText(/40\s000 kr.*8\s000 kr.*32\s000 kr/);
  await expect(bo.page.getByText(/Bertil för över 2\s000 kr till Annika/)).toBeVisible();
  await expect(row(bo.page, "Hyra")).toHaveCount(1);
  await expect(row(bo.page, "Hyra")).toContainText("Bertil och Annika");

  // Cia ser Annikas del, men varken Bertil eller hela summan.
  await cia.page.goto(`${JAN}&van=${anna.username}`);
  await expect(row(cia.page, "Hyra")).toContainText(/6\s000 kr/);
  await expect(cia.page.locator("main")).not.toContainText("Bertil");
  await expect(cia.page.locator("main")).not.toContainText(/8\s000 kr/);

  // Ändringen börjar från hela summan, inte från den egna delen.
  await anna.page.getByRole("button", { name: /Ändra Hyra/ }).click();
  const dialog = anna.page.getByRole("dialog");
  await expect(dialog.getByLabel("Belopp")).toHaveValue(/^8\s000$/);
  await dialog.getByText("Egen andel").click();
  await dialog.getByLabel("Din andel i procent").fill("120");
  await dialog.getByRole("button", { name: "Spara" }).click();
  await expect(dialog.getByText("Skriv en andel mellan 1 och 99 procent.")).toBeVisible();
  await dialog.getByLabel("Din andel i procent").fill("90");
  await dialog.getByRole("button", { name: "Spara" }).click();
  await expect(dialog).toBeHidden();
  await expect(anna.page.getByRole("button", { name: /Ändra Hyra, 7\s200 kr/ })).toBeVisible();

  // Årsvyn: januari 7 200, resten efter inkomst. Inkomst finns bara i januari, så då delas lika.
  await anna.page.goto("/budget?ar=2027&vy=ar");
  await expect(anna.page.getByRole("row", { name: /Hyra/ })).toContainText(/7\s200.*4\s000/);
  await expect(anna.page.getByLabel("Hyra, Mars")).toHaveCount(0);

  // Bertil tackar nej från mars.
  await bo.page.goto("/budget?ar=2027&manad=3");
  await bo.page.getByRole("button", { name: /Visa Hyra/ }).click();
  await bo.page.getByRole("button", { name: "Sluta dela från mars" }).click();
  await expect(bo.page.getByRole("button", { name: /Visa Hyra/ })).toHaveCount(0);
  await anna.page.goto("/budget?ar=2027&manad=3");
  await expect(anna.page.getByRole("button", { name: /Ändra Hyra, 8\s000 kr/ })).toBeVisible();
  await anna.page.goto("/budget?ar=2027&manad=2");
  await expect(anna.page.getByRole("button", { name: /Ändra Hyra, 4\s000 kr/ })).toBeVisible();

  // När någon slutar dela budget upphör även utgiftsdelningen.
  await share(bo.page, anna.username, false);
  await bo.page.goto(JAN);
  await expect(bo.page.getByRole("heading", { name: "Januari 2027" })).toBeVisible();
  await expect(bo.page.getByRole("button", { name: /Visa Hyra/ })).toHaveCount(0);
  await anna.page.goto(JAN);
  await expect(anna.page.getByRole("button", { name: /Ändra Hyra, 8\s000 kr/ })).toBeVisible();
});

test("gemensamt lån: delningen finns kvar när lånet räknas om", async ({ browser }) => {
  const { anna, bo } = await couple(browser);
  await anna.page.goto(JAN);
  await anna.page.getByRole("button", { name: "Lägg till lån" }).click();
  const dialog = anna.page.getByRole("dialog");
  await dialog.getByLabel("Namn").fill("Bolån");
  await dialog.getByLabel("Kvar att betala").fill("12 000");
  await dialog.getByLabel("Årsränta i procent").fill("0");
  await dialog.getByLabel("Månader kvar").fill("12");
  await dialog.getByRole("button", { name: "Lägg till lånet" }).click();
  await expect(dialog).toBeHidden();

  await anna.page.getByRole("button", { name: /Ändra Bolån/ }).click();
  await dialog.getByText("Dela lånet från januari").click();
  await dialog.getByLabel("Dela med").selectOption({ label: "Bertil" });
  await dialog.getByRole("button", { name: "Spara delningen" }).click();
  await expect(anna.page.getByRole("button", { name: /Ändra Bolån, 500 kr/ })).toBeVisible();

  await anna.page.getByRole("button", { name: /Ändra Bolån/ }).click();
  await dialog.getByLabel("Betala extra i januari").fill("1 000");
  await dialog.getByRole("button", { name: "Räkna om" }).click();
  await expect(anna.page.getByRole("button", { name: /Ändra Bolån, 1\s000 kr/ })).toBeVisible(); // hälften av 2 000
  await bo.page.goto("/budget?ar=2027&manad=2");
  await expect(bo.page.getByRole("button", { name: /Visa Bolån, 500 kr/ })).toBeVisible();
  await bo.page.goto("/statistik?ar=2027");
  await expect(bo.page.getByText("Största utgifterna")).toBeVisible();
});

test("ihop: bruttolönen visas per person och tillsammans", async ({ browser }) => {
  const [anna, bo] = await Promise.all([signUp(browser, "Annika"), signUp(browser, "Bertil")]);
  await befriend(anna, bo);
  const salary = async (page: Page, gross: string) => {
    await page.goto(JAN);
    await page.getByRole("button", { name: "Lägg in lön" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Bruttolön per månad").fill(gross);
    await dialog.getByLabel("Kommun").selectOption("0114");
    await expect(dialog.getByText("Skatt enligt tabell 32")).toBeVisible();
    await dialog.getByRole("button", { name: "Spara lönen" }).click();
    await expect(dialog).toBeHidden();
  };
  await salary(bo.page, "24 100");
  await anna.page.goto(`${JAN}&ihop=${bo.username}`);
  await expect(row(anna.page, "Nettolön")).toContainText(/Bertil · 24\s100 kr brutto/);
  // Med bara en lön vore summan samma siffra en gång till.
  await expect(anna.page.getByText("Bruttolön ihop")).toHaveCount(0);
  await salary(anna.page, "30 000");
  await anna.page.goto(`${JAN}&ihop=${bo.username}`);
  await expect(row(anna.page, "Nettolön")).toHaveCount(2);
  await expect(anna.page.getByText(/Bruttolön ihop: 54\s100 kr/)).toBeVisible();
  await expect(anna.page.getByRole("row", { name: /^Bertil/ })).toContainText(/24\s100 brutto/);
  await expect(anna.page.getByRole("row", { name: /^Ihop/ })).toContainText(/54\s100 brutto/);
});
