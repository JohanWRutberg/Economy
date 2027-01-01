import { expect, type Page, test } from "@playwright/test";
import { monthFromNow, signUp } from "./helpers";

const { year } = monthFromNow(0);
const last = year + 9;
const open = (page: Page, y: number, m: number) => page.goto(`/budget?ar=${y}&manad=${m}`);
const gross = (page: Page, n: number) => expect(page.getByRole("region", { name: "Inkomster" })).toContainText(new RegExp(`Bruttolön${n.toLocaleString("sv-SE").replace(/\s/g, "\\s")} kr`));

test("tio år framåt: räkningar rullas på, lönen höjs, och allt går att ändra längs vägen", async ({ browser }) => {
  const { page } = await signUp(browser, "Tilda");
  const d = page.getByRole("dialog");
  await open(page, year, 1);
  await page.getByRole("button", { name: "Lägg in lön" }).click();
  await d.getByLabel("Bruttolön per månad").fill("40000");
  await d.getByLabel("Kommun").selectOption("0180");
  await expect(d.getByLabel("Löneökning per år, i procent")).toHaveValue("2");
  await d.getByLabel("Löneökning per år, i procent").fill("två");
  await d.getByRole("button", { name: "Spara lönen" }).click();
  await expect(d.getByText("Skriv höjningen i procent")).toBeVisible();
  await d.getByLabel("Löneökning per år, i procent").fill("2");
  await d.getByRole("button", { name: "Spara lönen" }).click();
  await expect(d).toBeHidden();
  await gross(page, 40_000);

  // En räkning läggs ut tio år direkt, två läggs bara in i december och rullas på efteråt.
  await open(page, year, 12);
  await page.getByRole("button", { name: "Lägg till utgift" }).click();
  const form = page.getByRole("form", { name: "Ny utgift" });
  for (const [name, amount, repeat] of [["Bredband", "400", "MONTH"], ["Hyra", "8 000", "ONCE"], ["Julklappar", "3 000", "ONCE"]]) {
    await form.getByLabel("Namn").fill(name);
    await form.getByLabel("Belopp").fill(amount);
    await form.getByLabel("Upprepa").selectOption(repeat);
    await form.getByRole("button", { name: "Lägg till" }).click();
    await expect(page.getByRole("button", { name: `Ändra ${name}` })).toBeVisible();
  }
  // Pilen på raden rullar på en enskild räkning, så länge man vill.
  await page.getByRole("link", { name: "År", exact: true }).click();
  const thisYear = page.getByRole("region", { name: `Budget ${year}` });
  await expect(thisYear.getByRole("button", { name: "Rulla på Bredband" })).toHaveCount(0); // redan utlagd
  await thisYear.getByRole("button", { name: "Rulla på Hyra" }).click();
  await d.getByLabel("Till och med").selectOption(String(year + 2));
  await d.getByRole("button", { name: `Rulla på till ${year + 2}` }).click();
  await expect(d).toBeHidden();
  const nav = page.getByRole("navigation", { name: "Välj period" });
  await nav.getByRole("link", { name: `Visa ${year + 2}` }).click();
  await expect(page.getByRole("region", { name: `Budget ${year + 2}` }).getByLabel("Hyra, December")).toHaveValue(/^8\s000$/);
  await nav.getByRole("link", { name: `Visa ${year + 3}` }).click();
  await expect(page.getByRole("region", { name: `Budget ${year + 3}` }).getByLabel("Bredband, Januari")).toHaveValue("400");
  await expect(page.getByLabel("Hyra, Januari")).toHaveCount(0);

  // Samma sak går att göra från månaden.
  await open(page, year, 12);
  await page.getByRole("button", { name: /Ändra Hyra/ }).click();
  await d.getByRole("button", { name: "Rulla på i upp till tio år" }).click();
  await expect(d.getByText(`inlagd till december ${year + 2}`)).toBeVisible();
  await d.getByRole("button", { name: `Rulla på till ${last}` }).click();
  await expect(d).toBeHidden();

  // Och flera på en gång under årets tabell.
  await page.getByRole("link", { name: "År", exact: true }).click();
  await page.getByRole("button", { name: "Rulla på flera räkningar" }).click();
  await expect(d.getByLabel(/^Upprepa/)).toHaveCount(1);
  await d.getByLabel("Upprepa Julklappar").selectOption("YEAR");
  await d.getByRole("button", { name: "Rulla på 1 av 1" }).click();
  await expect(d).toBeHidden();

  const table = page.getByRole("region", { name: "Tio år framåt" });
  await expect(table.getByRole("row")).toHaveCount(11);
  await expect(table.getByRole("row", { name: new RegExp(`^${last}`) })).toContainText(/103\s800/); // 12 × 8 400 + 3 000
  await table.getByRole("link", { name: String(last) }).click();
  const yearTable = page.getByRole("region", { name: `Budget ${last}` });
  await expect(yearTable.getByLabel("Hyra, December")).toHaveValue(/^8\s000$/);
  await expect(yearTable.getByLabel("Julklappar, December")).toHaveValue(/^3\s000$/);
  await expect(yearTable.getByLabel("Julklappar, November")).toHaveValue("");
  await open(page, last, 1);
  await gross(page, Math.round(40_000 * 1.02 ** 9));

  // Hyran höjs om tre år och lönen ändras om fyra. Åren före är orörda, åren efter följer med.
  await open(page, year + 3, 1);
  await page.getByRole("button", { name: /Ändra Hyra/ }).click();
  await d.getByLabel("Belopp").fill("9 000");
  await d.getByText("Januari och framåt").click();
  await d.getByRole("button", { name: "Spara" }).click();
  await expect(d).toBeHidden();
  await open(page, year + 4, 3);
  await page.getByRole("button", { name: "Ändra lön" }).click();
  await expect(d.getByLabel("Bruttolön per månad")).toHaveValue(new RegExp(`^${Math.round(40_000 * 1.02 ** 4).toLocaleString("sv-SE").replace(/\s/g, "\\s")}$`));
  await d.getByLabel("Bruttolön per månad").fill("50 000");
  await d.getByLabel("Löneökning per år, i procent").fill("3");
  await d.getByLabel("Lönen höjs i").selectOption({ label: "April" });
  await d.getByRole("button", { name: "Spara lönen" }).click();
  await expect(d).toBeHidden();
  await open(page, year + 2, 12);
  await expect(page.getByRole("button", { name: /Ändra Hyra, 8\s000 kr/ })).toBeVisible();
  await gross(page, 41_616);
  await open(page, year + 4, 2);
  await gross(page, Math.round(40_000 * 1.02 ** 4));
  await open(page, year + 4, 4);
  await gross(page, 51_500);
  await open(page, last, 12);
  await expect(page.getByRole("button", { name: /Ändra Hyra, 9\s000 kr/ })).toBeVisible();

  // En räkning som kommer en gång om året och redan når sista året har inget kvar att rulla på.
  await open(page, year, 1);
  await page.getByRole("button", { name: "Lägg till utgift" }).click();
  await form.getByLabel("Namn").fill("Bilskatt");
  await form.getByLabel("Belopp").fill("1 800");
  await form.getByLabel("Upprepa").selectOption("YEAR");
  await form.getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByRole("button", { name: "Ändra Bilskatt" })).toBeVisible();
  await page.getByRole("link", { name: "År", exact: true }).click();
  await expect(thisYear.getByLabel("Bilskatt, Januari")).toHaveValue(/^1\s800$/);
  await expect(page.getByRole("button", { name: "Rulla på Bilskatt" })).toHaveCount(0);
});
