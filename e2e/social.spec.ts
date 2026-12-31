import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test("vänner, delning och chatt", async ({ browser }) => {
  const [anna, bo] = await Promise.all([signUp(browser, "Anna"), signUp(browser, "Bosse")]);
  await anna.page.goto("/budget");
  await anna.page.getByRole("button", { name: "Lägg till utgift" }).click();
  await anna.page.getByLabel("Namn").fill("Hemlig räkning");
  await anna.page.getByLabel("Belopp").fill("321");
  await anna.page.getByRole("form").getByRole("button", { name: "Lägg till" }).click();
  await expect(anna.page.getByRole("button", { name: /Ändra Hemlig räkning/ })).toBeVisible();

  const peek = async () => { await bo.page.goto(`/budget?van=${anna.username}`); };
  const denied = bo.page.getByRole("heading", { name: "Det här delas inte med dig" });
  await peek();
  await expect(denied).toBeVisible();
  expect((await bo.page.request.get(`/api/chat/${anna.username}`)).status()).toBe(403);

  await bo.page.goto("/vanner");
  await bo.page.getByLabel("Användarnamn eller e-post").fill(anna.username);
  await bo.page.getByRole("button", { name: "Skicka förfrågan" }).click();
  await expect(bo.page.getByText("Väntar på svar")).toBeVisible();
  await anna.page.goto("/vanner");
  await anna.page.getByRole("button", { name: "Acceptera" }).click();
  await expect(anna.page.getByRole("switch", { name: "Budget och statistik" })).toBeVisible();

  // Vänskap räcker inte, delningen måste slås på.
  await peek();
  await expect(denied).toBeVisible();
  await bo.page.goto(`/budget?ihop=${anna.username}`);
  await expect(denied).toBeVisible();
  await anna.page.getByRole("switch", { name: "Budget och statistik" }).click();
  await expect(anna.page.getByRole("switch", { name: "Budget och statistik" })).toBeChecked();
  await expect(anna.page.getByRole("switch", { name: "Budget och statistik" })).toBeEnabled();
  await peek();
  await expect(bo.page.getByText("Hemlig räkning")).toBeVisible();
  await expect(bo.page.getByRole("button", { name: "Lägg till utgift" })).toHaveCount(0);

  // Ihopslaget: Bosses inkomst och Annas utgift i samma budget.
  await bo.page.goto("/budget");
  await bo.page.getByRole("button", { name: "Lägg till inkomst" }).click();
  await bo.page.getByLabel("Namn").fill("Extrajobb");
  await bo.page.getByLabel("Belopp efter skatt").fill("1000");
  await bo.page.getByRole("form").getByRole("button", { name: "Lägg till" }).click();
  await expect(bo.page.getByRole("button", { name: /Ändra Extrajobb/ })).toBeVisible();
  await bo.page.getByRole("link", { name: "Tillsammans" }).click();
  await expect(bo.page.getByRole("heading", { name: "Vem står för vad" })).toBeVisible();
  await expect(bo.page.getByRole("row", { name: /^Ihop/ })).toHaveText(/1\s000 kr.*321 kr.*679 kr/);
  await expect(bo.page.getByText("Hemlig räkning")).toBeVisible();
  await bo.page.goto(`/statistik?ihop=${anna.username}`);
  await expect(bo.page.getByText("Kvar över året")).toBeVisible();
  await bo.page.goto("/oversikt");
  await expect(bo.page.getByText(/Kvar ihop i .*679 kr/)).toBeVisible();
  // Bosse har inte delat något, så Anna kan inte se eller slå ihop hans.
  await anna.page.goto(`/budget?ihop=${bo.username}`);
  await expect(anna.page.getByRole("heading", { name: "Det här delas inte med dig" })).toBeVisible();

  await bo.page.goto(`/kalender?van=${anna.username}`);
  await expect(denied).toBeVisible();

  await bo.page.goto(`/chatt/${anna.username}`);
  await bo.page.getByLabel("Meddelande", { exact: true }).fill("Hej Anna!");
  await bo.page.getByLabel("Meddelande", { exact: true }).press("Enter");
  await anna.page.goto("/oversikt");
  await expect(anna.page.getByRole("link", { name: "Chatt, 1 olästa" })).toBeVisible();
  await anna.page.goto(`/chatt/${bo.username}`);
  await expect(anna.page.getByRole("log")).toContainText("Hej Anna!");
  await anna.page.getByLabel("Meddelande", { exact: true }).fill("Hej Bosse!");
  await anna.page.getByRole("button", { name: "Skicka" }).click();
  await expect(bo.page.getByRole("log")).toContainText("Hej Bosse!"); // kommer utan omladdning

  await anna.page.goto("/vanner");
  await anna.page.getByRole("button", { name: "Ta bort vän" }).click();
  await anna.page.getByRole("dialog").getByRole("button", { name: "Ta bort vän" }).click();
  await expect(anna.page.getByRole("heading", { name: "Inga vänner än" })).toBeVisible();
  await peek();
  await expect(denied).toBeVisible();
  await bo.page.goto(`/budget?ihop=${anna.username}`);
  await expect(denied).toBeVisible();
});
