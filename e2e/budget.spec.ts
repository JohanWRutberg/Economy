import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test("lön, utgifter, årsvy och statistik hänger ihop", async ({ browser }) => {
  const { page } = await signUp(browser, "Berit");
  await page.goto("/budget?ar=2027&manad=3");
  await expect(page.getByRole("heading", { name: "Mars 2027" })).toBeVisible();

  // Upplands Väsby 2027: tabell 32 utan och 33 med kyrkoavgift.
  await page.getByRole("button", { name: "Lägg in lön" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Bruttolön per månad").fill("24 100");
  await dialog.getByLabel("Kommun").selectOption("0114");
  await expect(dialog.getByText("Skatt enligt tabell 32")).toBeVisible();
  await dialog.getByRole("switch", { name: "Medlem i Svenska kyrkan" }).click();
  await expect(dialog.getByText("Skatt enligt tabell 33")).toBeVisible();
  await expect(dialog.getByText("19 686 kr")).toBeVisible(); // 24 100 − 4 414
  await dialog.getByRole("button", { name: "Spara lönen" }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Lägg till utgift" }).click();
  const form = page.getByRole("form", { name: "Ny utgift" });
  await form.getByLabel("Namn").fill("Hyra");
  await expect(form.getByLabel("Kategori")).toHaveValue("boende");
  await form.getByLabel("Belopp").fill("inget");
  await form.getByRole("button", { name: "Lägg till" }).click();
  await expect(form.getByText("Skriv ett belopp")).toBeVisible();
  await form.getByLabel("Belopp").fill("8 614,50");
  await form.getByLabel("Förfaller").selectOption("31");
  await form.getByLabel("Upprepa").selectOption("MONTH");
  await form.getByLabel("Till och med").selectOption("2027");
  await form.getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByRole("button", { name: /Ändra Hyra/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Kvar i mars" })).toContainText("11 072 kr"); // 19 686 − 8 614,50

  await page.getByRole("checkbox", { name: "Hyra är betald" }).click();
  await expect(page.getByText("Allt är betalt den här månaden.")).toBeVisible();

  // Ändra framåt från april: mars ska vara orörd.
  await page.getByRole("link", { name: "April 2027" }).click();
  await expect(page.getByRole("heading", { name: "April 2027" })).toBeVisible();
  await page.getByRole("button", { name: /Ändra Hyra/ }).click();
  await page.getByRole("dialog").getByLabel("Belopp").fill("9000");
  await page.getByText("April och framåt").click();
  await page.getByRole("dialog").getByRole("button", { name: "Spara" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  await page.getByRole("link", { name: "År", exact: true }).click();
  const table = page.getByRole("region", { name: "Budget 2027" });
  await expect(table.getByLabel("Hyra, Mars")).toHaveValue(/^8\s615$/); // årsvyn visar hela kronor
  // Att bara gå in i och ut ur rutan får inte avrunda det sparade beloppet.
  await table.getByLabel("Hyra, Mars").focus();
  await table.getByLabel("Hyra, Mars").press("Enter");
  await expect(table.getByLabel("Hyra, December")).toHaveValue(/^9\s000$/);
  await table.getByLabel("Hyra, Maj").fill("");
  await table.getByLabel("Hyra, Maj").press("Enter");
  await table.getByLabel("Hyra, Juni").fill("7500");
  await table.getByLabel("Hyra, Juni").press("Enter");
  await expect(table.getByRole("row", { name: /Hyra/ })).toContainText(/79\s115/); // 79 114,50 = 8 614,50 + 9 000×7 + 7 500

  await expect(table).not.toContainText(",");
  await page.goto("/budget?ar=2027&manad=3");
  await expect(page.getByRole("button", { name: /Ändra Hyra, 8\s614,50 kr/ })).toBeVisible();

  await page.getByRole("link", { name: "Kalender" }).first().click();
  await page.goto("/kalender?ar=2027&manad=4");
  await page.getByRole("button", { name: /^30 april/ }).click(); // 31:a blir 30 april
  await expect(page.getByRole("region", { name: "Fredag 30 april" })).toContainText("Hyra");
  await page.getByRole("button", { name: "Ny händelse" }).click();
  await page.getByLabel("Vad händer?").fill("Ring banken");
  await page.getByRole("dialog").getByRole("button", { name: "Spara" }).click();
  await expect(page.getByRole("button", { name: "Ändra Ring banken" })).toBeVisible();

  await page.goto("/statistik?ar=2027");
  await expect(page.getByText("Största utgifterna")).toBeVisible();
  await expect(page.locator(".recharts-bar-rectangle").first()).toBeVisible();
});

test("lön bara en månad, och kopiering från förra månaden", async ({ browser }) => {
  const { page } = await signUp(browser, "Klas");
  const salary = async (month: number, gross: string, once: boolean) => {
    await page.goto(`/budget?ar=2027&manad=${month}`);
    await page.getByRole("button", { name: /Lägg in lön|Ändra lön/ }).click();
    const d = page.getByRole("dialog");
    await d.getByLabel("Bruttolön per månad").fill(gross);
    await d.getByLabel("Kommun").selectOption("0180");
    if (once) await d.getByText("Bara den här månaden").click();
    await d.getByRole("button", { name: "Spara lönen" }).click();
    await expect(d).toBeHidden();
  };
  await salary(1, "40000", false);
  await salary(2, "52000", true);
  await page.goto("/budget?ar=2027&manad=2");
  await expect(page.getByText("52 000 kr", { exact: true })).toBeVisible();
  await page.goto("/budget?ar=2027&manad=3");
  await expect(page.getByText("40 000 kr", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Lägg till utgift" }).click();
  await page.getByLabel("Namn").fill("Spotify");
  await page.getByLabel("Belopp").fill("249");
  await page.getByRole("form").getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByRole("button", { name: /Ändra Spotify/ })).toBeVisible();
  await page.goto("/budget?ar=2027&manad=4");
  await page.getByRole("button", { name: "Kopiera från mars" }).click();
  await expect(page.getByRole("button", { name: /Ändra Spotify/ })).toBeVisible();
});

test("utgifterna går att sortera, och valet finns kvar", async ({ browser }) => {
  const { page } = await signUp(browser, "Doris");
  await page.goto("/budget?ar=2027&manad=3");
  await page.getByRole("button", { name: "Lägg till utgift" }).click();
  const form = page.getByRole("form", { name: "Ny utgift" });
  for (const [name, amount, day] of [["Övrigt", "300", "1"], ["Hyra", "8 000", "28"], ["Bil", "900", "12"]]) {
    await form.getByLabel("Namn").fill(name);
    await form.getByLabel("Belopp").fill(amount);
    await form.getByLabel("Förfaller").selectOption(day);
    await form.getByRole("button", { name: "Lägg till" }).click();
    await expect(page.getByRole("button", { name: `Ändra ${name}` })).toBeVisible();
  }
  const rows = page.getByRole("region", { name: "Utgifter" }).getByRole("button", { name: /^Ändra / });
  const sort = page.getByLabel("Sortera");
  await expect(rows).toHaveText([/^Övrigt/, /^Bil/, /^Hyra/]);
  await sort.selectOption("amount");
  await expect(rows).toHaveText([/^Hyra/, /^Bil/, /^Övrigt/]);
  await sort.selectOption("name");
  await expect(rows).toHaveText([/^Bil/, /^Hyra/, /^Övrigt/]);
  await page.reload();
  await expect(rows).toHaveText([/^Bil/, /^Hyra/, /^Övrigt/]);
  await expect(sort).toHaveValue("name");
});

test("pilarna går en månad över nyår och annars ett år", async ({ browser }) => {
  const { page } = await signUp(browser, "Nils");
  const nav = page.getByRole("navigation", { name: "Välj period" });
  const go = async (to: string, heading: string) => { await nav.getByRole("link", { name: `Gå till ${to}` }).click(); await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible(); };
  await page.goto("/budget?ar=2027&manad=1");
  await go("december 2026", "December 2026");
  await go("januari 2027", "Januari 2027");
  await page.goto("/budget?ar=2027&manad=12");
  await go("januari 2028", "Januari 2028");
  await page.goto("/budget?ar=2027&manad=6");
  await go("juni 2026", "Juni 2026");
});

test("en hel rad tas bort från årsvyn, men först efter ett ja", async ({ browser }) => {
  const { page } = await signUp(browser, "Elna");
  const d = page.getByRole("dialog");
  const form = page.getByRole("form", { name: "Ny utgift" });
  const add = async (month: number, amount: string, until: string) => {
    await page.goto(`/budget?ar=2027&manad=${month}`);
    await page.getByRole("button", { name: "Lägg till utgift" }).click();
    await form.getByLabel("Namn").fill("El");
    await form.getByLabel("Belopp").fill(amount);
    await form.getByLabel("Upprepa").selectOption("MONTH");
    await form.getByLabel("Till och med").selectOption(until);
    await form.getByRole("button", { name: "Lägg till" }).click();
    await expect(page.getByRole("button", { name: /Ändra El/ }).last()).toBeVisible();
  };
  // Två rader med samma namn: en bara i december och en från januari 2027 till 2029.
  await add(12, "1 100", "2027");
  await add(1, "200", "2029");
  await page.getByRole("checkbox", { name: "El är betald" }).click();
  await expect(page.getByRole("checkbox", { name: "El är betald" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "El är betald" })).toBeEnabled();

  await page.getByRole("link", { name: "År", exact: true }).click();
  const rows = page.getByRole("region", { name: "Budget 2027" }).getByRole("row", { name: /^El/ });
  await expect(rows).toHaveCount(2);
  const single = rows.filter({ hasText: /1\s100/ });
  // Behåll, krysset och Escape rör ingenting.
  for (const no of ["Behåll", "Stäng"]) {
    await single.getByRole("button", { name: "Ta bort El" }).click();
    await expect(d).toContainText(/December 2027En månad, 1\s100 kr\./);
    await d.getByRole("button", { name: no }).click();
    await expect(d).toBeHidden();
  }
  await single.getByRole("button", { name: "Ta bort El" }).click();
  await page.keyboard.press("Escape");
  await expect(d).toBeHidden();
  await page.reload();
  await expect(rows).toHaveCount(2);
  await single.getByRole("button", { name: "Ta bort El" }).click();
  await d.getByRole("button", { name: "Ta bort raden" }).click();
  await expect(d).toBeHidden();
  await expect(rows).toHaveCount(1);
  await expect(page.getByLabel("El, Januari")).toHaveValue("200");

  // Från ett senare år är historiken kvar om man inte väljer annat.
  const visit = (year: number) => page.goto(`/budget?ar=${year}&manad=1&vy=ar`);
  await visit(2028);
  await page.getByRole("button", { name: "Ta bort El" }).click();
  await expect(d).toContainText("Januari 2028 till december 2029");
  await d.getByText("Alla år").click();
  await expect(d).toContainText(/Januari 2027 till december 202936 månader, 7\s200 kr ihop\. 1 av dem är markerat som betalt/);
  await d.getByText("Från och med 2028").click();
  await d.getByRole("button", { name: "Ta bort raden" }).click();
  await expect(d).toBeHidden();
  await expect(page.getByLabel("El, Januari")).toHaveCount(0);
  await visit(2029);
  await expect(page.getByText("Inga utgifter i år.", { exact: false })).toBeVisible();
  await visit(2027);
  await expect(page.getByLabel("El, December")).toHaveValue("200");

  // Ett lån försvinner också från lånesidan.
  await page.goto("/budget?ar=2027&manad=1");
  await page.getByRole("button", { name: "Lägg till lån" }).click();
  await d.getByLabel("Namn").fill("Billån");
  await d.getByLabel("Kvar att betala").fill("12 000");
  await d.getByLabel("Årsränta i procent").fill("0");
  await d.getByLabel("Månader kvar").fill("12");
  await d.getByRole("button", { name: "Lägg till lånet" }).click();
  await expect(d).toBeHidden();
  await page.getByRole("link", { name: "År", exact: true }).click();
  await page.getByRole("button", { name: "Ta bort Billån" }).click();
  await expect(d).toContainText("försvinner också från lånesidan");
  await d.getByRole("button", { name: "Ta bort raden" }).click();
  await expect(d).toBeHidden();
  await page.goto("/lan");
  await expect(page.getByRole("main")).not.toContainText("Billån");
  // Den önskade budgeten är en sandlåda och har pennan i stället.
  await page.goto("/budget?ar=2027&manad=1&vy=ar&plan=onskad");
  await expect(page.getByRole("button", { name: "Ändra El framåt" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ta bort El" })).toHaveCount(0);
});
