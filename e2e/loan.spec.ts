import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test("lån räknas ut, följer med framåt och räknas om vid extra betalning", async ({ browser }) => {
  const { page } = await signUp(browser, "Lasse");
  await page.goto("/budget?ar=2027&manad=1");
  await page.getByRole("button", { name: "Lägg till lån" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Namn").fill("Ikano");
  await d.getByLabel("Kvar att betala").fill("12 000");
  await d.getByLabel("Årsränta i procent").fill("12");
  await d.getByText("Belopp", { exact: true }).click();
  await d.getByLabel("Du betalar per månad").fill("100");
  await d.getByRole("button", { name: "Lägg till lånet" }).click();
  await expect(d.getByText("Lånet blir aldrig betalt")).toBeVisible();
  await d.getByText("Rak amortering", { exact: true }).click();
  await d.getByLabel("Månader kvar").fill("12");
  await expect(d.getByText("december 2027")).toBeVisible();
  await d.getByRole("button", { name: "Lägg till lånet" }).click();
  await expect(d).toBeHidden();

  // 1 000 kr amortering plus 1 % ränta på det som är kvar.
  await expect(page.getByRole("button", { name: /Ändra Ikano, 1\s120 kr/ })).toBeVisible();
  await page.getByRole("link", { name: "År", exact: true }).click();
  const table = page.getByRole("region", { name: "Budget 2027" });
  await expect(table.getByLabel("Ikano, Februari")).toHaveValue(/^1\s110$/);
  await expect(table.getByLabel("Ikano, December")).toHaveValue(/^1\s010$/);

  // 5 000 kr extra i februari: lånet blir klart fem månader tidigare.
  await page.goto("/budget?ar=2027&manad=2");
  await page.getByRole("button", { name: /Ändra Ikano/ }).click();
  await d.getByLabel("Betala extra i februari").fill("5000");
  await d.getByRole("button", { name: "Räkna om" }).click();
  await expect(d).toBeHidden();
  await page.goto("/budget?ar=2027&manad=2&vy=ar");
  await expect(table.getByLabel("Ikano, Januari")).toHaveValue(/^1\s120$/);
  await expect(table.getByLabel("Ikano, Februari")).toHaveValue(/^6\s110$/);
  await expect(table.getByLabel("Ikano, Mars")).toHaveValue(/^1\s050$/);
  await expect(table.getByLabel("Ikano, Juli")).toHaveValue(/^1\s010$/);
  await expect(table.getByLabel("Ikano, Augusti")).toHaveCount(0);

  await page.goto("/statistik?ar=2027");
  await expect(page.getByRole("row", { name: /Ikano/ })).toContainText("juli 2027");
});

test("annuitetslån där man bara vet amorteringen: summan och tiden räknas ut", async ({ browser }) => {
  const { page } = await signUp(browser, "Amelie");
  await page.goto("/budget?ar=2027&manad=1");
  await page.getByRole("button", { name: "Lägg till lån" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Namn").fill("Privatlånet");
  await d.getByLabel("Kvar att betala").fill("300 211,76");
  await d.getByLabel("Nominell årsränta i procent").fill("7,99");
  await d.getByText("Amortering", { exact: true }).first().click();
  await d.getByRole("button", { name: "Lägg till lånet" }).click();
  await expect(d.getByText("Skriv hur mycket du amorterar den här månaden.")).toBeVisible();
  await d.getByLabel("Amortering i januari").fill("3 380,66");
  await expect(d.getByText("oktober 2032")).toBeVisible();
  await d.getByRole("button", { name: "Lägg till lånet" }).click();
  await expect(d).toBeHidden();
  await expect(page.getByRole("button", { name: /Ändra Privatlånet, 5\s379,57 kr/ })).toBeVisible();
});
