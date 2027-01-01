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
  for (const [name, amount, repeat] of [["Bredband", "400", "10y"], ["Hyra", "8 000", "once"], ["Julklappar", "3 000", "once"]]) {
    await form.getByLabel("Namn").fill(name);
    await form.getByLabel("Belopp").fill(amount);
    await form.getByLabel("Upprepa").selectOption(repeat);
    await form.getByRole("button", { name: "Lägg till" }).click();
    await expect(page.getByRole("button", { name: `Ändra ${name}` })).toBeVisible();
  }
  await page.getByRole("link", { name: "10 år" }).click();
  await page.getByRole("button", { name: `Rulla på räkningar till ${last}` }).click();
  await expect(d.getByRole("combobox")).toHaveCount(2); // bredbandet är redan utlagt
  await d.getByLabel("Upprepa Hyra").selectOption("MONTH");
  await d.getByLabel("Upprepa Julklappar").selectOption("YEAR");
  await d.getByRole("button", { name: "Rulla på 2 av 2" }).click();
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
});
