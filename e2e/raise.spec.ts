import { expect, type Page, test } from "@playwright/test";
import { signUp } from "./helpers";

const table = (page: Page, year: number) => page.getByRole("region", { name: `Budget ${year}` });
const unfold = (page: Page) => page.getByRole("button", { name: "Visa årslön, utgifter och snitt" }).click();
const kr = (n: number) => n.toLocaleString("sv-SE").replace(/\s/g, "\\s");

async function salary(page: Page, gross: string, raise: string, month: string, from = "ar=2027&manad=1") {
  const d = page.getByRole("dialog");
  await page.goto(`/budget?${from}`);
  await page.getByRole("button", { name: "Lägg in lön" }).click();
  await d.getByLabel("Bruttolön per månad").fill(gross);
  await d.getByLabel("Löneökning per år, i procent").fill(raise);
  await d.getByLabel("Lönen höjs i").selectOption({ label: month });
  await expect(d.getByText(`Första gången ${month.toLowerCase()} 2027.`)).toBeVisible();
  await d.getByLabel("Kommun").selectOption("0114");
  await d.getByRole("button", { name: "Spara lönen" }).click();
  await expect(d).toBeHidden();
}

test("löneökningen syns i årsvyn, mot utgifterna och i den önskade budgeten, med var sin månad för två", async ({ browser }) => {
  const [anna, bo] = await Promise.all([signUp(browser, "Ronja"), signUp(browser, "Birk")]);
  await salary(anna.page, "40 000", "2", "Juli");
  await salary(bo.page, "30 000", "3", "April");
  const { page } = anna;
  const d = page.getByRole("dialog");

  await page.getByRole("button", { name: "Lägg till utgift" }).click();
  const form = page.getByRole("form", { name: "Ny utgift" });
  for (const [name, amount, until] of [["Hyra", "8 000", "2028"], ["Billån", "2 000", "2027"]]) {
    await form.getByLabel("Namn").fill(name);
    await form.getByLabel("Belopp").fill(amount);
    await form.getByLabel("Upprepa").selectOption("MONTH");
    await form.getByLabel("Till och med").selectOption(until);
    await form.getByRole("button", { name: "Lägg till" }).click();
    await expect(page.getByRole("button", { name: `Ändra ${name}` })).toBeVisible();
  }

  // Månaden då höjningen kommer, och månaden innan.
  await page.goto("/budget?ar=2027&manad=7");
  await expect(page.getByText(/Höjs med 2\s% den här månaden/)).toBeVisible();
  await expect(page.getByText(/Från 40\s000 kr till 40\s800 kr före skatt/)).toBeVisible();
  await page.goto("/budget?ar=2027&manad=6");
  await expect(page.getByText(/lönen höjs med 2\s% varje juli/)).toBeVisible();
  await expect(page.getByText(/^Höjs med/)).toHaveCount(0);

  // Årsvyn: lönen överst, höjningen i juli. 2026 är tomt, så det finns inget att jämföra med.
  await page.getByRole("link", { name: "År", exact: true }).click();
  const net = table(page, 2027).getByRole("row", { name: /^Nettolön/ });
  await expect(net).toContainText(/Höjs med 2\s% i juli/);
  await expect(net.getByRole("cell").nth(6)).toContainText(/\+2\s%/);
  await expect(net.getByRole("cell").nth(5)).not.toContainText("%");
  await expect(table(page, 2027).getByRole("row").nth(2)).toContainText("Nettolön");
  await expect(page.getByRole("heading", { name: "2027 jämfört med 2026" })).toHaveCount(0);

  // Nytt år: lönen upp, utgifterna ner med billånet.
  await page.getByRole("navigation", { name: "Välj period" }).getByRole("link", { name: "Visa 2028" }).click();
  const change = page.getByRole("region", { name: "2028 jämfört med 2027" });
  await expect(change).toContainText(/Månadslönen efter skatt ökar med .* kr\. Utgifterna minskar med 2\s000 kr i månaden i snitt/);
  await unfold(page);
  await expect(change.getByRole("row", { name: /^Utgifter/ })).toContainText(/−2\s000−20\s%/);
  await expect(change.getByRole("row", { name: /^Brutto/ })).toContainText(/40\s800.*41\s616.*\+816.*\+2\s%/);
  await expect(page.getByRole("region", { name: "Tio år framåt" }).getByRole("row", { name: /^2028/ })).toContainText(/−20\s%/);

  // Räkningar som inte är rullade vidare får inte se ut som en besparing.
  await page.getByRole("navigation", { name: "Välj period" }).getByRole("link", { name: "Visa 2029" }).click();
  await expect(page.getByRole("heading", { name: "2029 jämfört med 2028" })).toBeVisible();
  await unfold(page); // ihopfälld igen när man byter år
  await expect(page.getByText("Allt är inte ifyllt: 2029 har inkomster i 12 och utgifter i 0 av 12 månader.")).toBeVisible();

  // En önskad lön höjs vidare i samma takt, och den verkliga är orörd.
  await page.goto("/budget?ar=2027&manad=1&vy=ar&plan=onskad");
  await expect(table(page, 2027).getByRole("row", { name: /^Nettolön/ })).toContainText(/Höjs med 2\s% i juli/);
  await page.getByRole("button", { name: "Ändra Nettolön framåt" }).click();
  await d.getByLabel("Belopp", { exact: true }).fill("35 000");
  await expect(d.getByText("Löneökningen varje år räknas på det här beloppet.")).toBeVisible();
  await d.getByRole("button", { name: "Spara i önskad budget" }).click();
  await expect(d).toBeHidden();
  const wished = (month: string, year = 2027) => table(page, year).getByLabel(`Nettolön, ${month}`);
  await expect(wished("Juni")).toHaveValue(new RegExp(`^${kr(35_000)}$`));
  await expect(wished("Juli")).toHaveValue(/^35\s[4-7]\d\d$/);
  const raised = await wished("Juli").inputValue();
  await page.getByRole("navigation", { name: "Välj period" }).getByRole("link", { name: "Visa 2028" }).click();
  await expect(wished("Juni", 2028)).toHaveValue(raised);
  await expect(wished("Juli", 2028)).toHaveValue(/^36\s[0-4]\d\d$/);

  // Ihop: var och en har sin rad och sin månad.
  await page.goto("/vanner");
  await page.getByLabel("Användarnamn eller e-post").fill(bo.username);
  await page.getByRole("button", { name: "Skicka förfrågan" }).click();
  await expect(page.getByText("Väntar på svar")).toBeVisible();
  await bo.page.goto("/vanner");
  await bo.page.getByRole("button", { name: "Acceptera" }).click();
  const share = bo.page.getByRole("switch", { name: "Budget och statistik" });
  await share.click();
  await expect(share).toBeChecked();
  await expect(share).toBeEnabled();
  for (const plan of ["", "&plan=onskad"]) {
    await page.goto(`/budget?ar=2027&manad=1&vy=ar&ihop=${bo.username}${plan}`);
    const rows = table(page, 2027).getByRole("row", { name: /^Nettolön/ });
    await expect(rows).toHaveCount(2);
    await expect(rows.filter({ hasText: "Ronja" })).toContainText(/Höjs med 2\s% i juli/);
    await expect(rows.filter({ hasText: "Birk" })).toContainText(/Höjs med 3\s% i april/);
  }
});

test("månadslön jämförs med månadslön, även när året innan bara har en månad inlagd", async ({ browser }) => {
  const { page } = await signUp(browser, "Mattis");
  await salary(page, "40 000", "2", "Juli", "ar=2026&manad=12");
  await page.goto("/budget?ar=2027&manad=1&vy=ar");
  const change = page.getByRole("region", { name: "2027 jämfört med 2026" });
  await expect(change.getByRole("row", { name: /^Brutto/ })).toContainText(/40\s000.*40\s800.*\+800.*\+2\s%/);
  // Ihopfälld från början: månadslönen netto och brutto syns, resten inte.
  await expect(change.getByRole("row", { name: /^Netto/ })).toBeVisible();
  for (const hidden of [/^Årslön netto/, /^Årslön brutto/, /^Alla inkomster/, /^Utgifter/, /^Kvar att leva på/]) await expect(change.getByRole("row", { name: hidden })).toHaveCount(0);
  await expect(change.getByText("Allt är inte ifyllt")).toBeHidden();
  await unfold(page);
  // Årslönen står för sig, och en enda månad kallas aldrig årslön.
  await expect(change.getByRole("row", { name: /^Årslön brutto/ })).toContainText(/1 mån inlagd.*484\s800/);
  await expect(change.getByRole("row", { name: /^Utgifter/ })).toContainText("–––");
  await expect(change).toContainText("2026 har inkomster i 1 och utgifter i 0 av 12 månader");
  await change.getByRole("button", { name: "Visa mindre" }).click();
  await expect(change.getByRole("row", { name: /^Årslön/ })).toHaveCount(0);
});
