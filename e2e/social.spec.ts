import { type Browser, expect, test } from "@playwright/test";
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

test.describe("ruta om nytt chattmeddelande", () => {
  /** Två vänner. Klockan hos den första går att spola fram, så att testet slipper vänta på nästa hämtning. */
  async function pair(browser: Browser, a: string, b: string) {
    const [anna, bo] = await Promise.all([signUp(browser, a), signUp(browser, b)]);
    await bo.page.goto("/vanner");
    await bo.page.getByLabel("Användarnamn eller e-post").fill(anna.username);
    await bo.page.getByRole("button", { name: "Skicka förfrågan" }).click();
    await expect(bo.page.getByText("Väntar på svar")).toBeVisible();
    await anna.page.clock.install();
    await anna.page.goto("/vanner");
    await anna.page.getByRole("button", { name: "Acceptera" }).click();
    await expect(anna.page.getByRole("switch", { name: "Budget och statistik" })).toBeVisible();
    await bo.page.goto(`/chatt/${anna.username}`);
    const send = async (text: string) => {
      await bo.page.getByLabel("Meddelande", { exact: true }).fill(text);
      await bo.page.getByLabel("Meddelande", { exact: true }).press("Enter");
      await expect(bo.page.getByRole("log")).toContainText(text);
    };
    /** Tio sekunder senare har olästa meddelanden hämtats igen. */
    const poll = async () => {
      const answer = anna.page.waitForResponse("**/api/badges");
      await anna.page.clock.fastForward(10_000);
      await answer;
    };
    return { page: anna.page, bo: bo.page, send, poll, notice: anna.page.getByRole("region", { name: "Nytt chattmeddelande" }) };
  }

  test("kommer upp medan man gör annat, och stängd är stängd", async ({ browser }) => {
    const { page, bo, send, poll, notice } = await pair(browser, "Siri", "Nils");
    await page.goto("/budget");
    await page.getByRole("button", { name: "Lägg till utgift" }).click();
    await page.getByLabel("Namn").fill("Halvfärdig");
    await expect(notice).toHaveCount(0);
    await send("Har du betalt hyran?");
    await poll();
    await expect(notice).toContainText("Nytt meddelande från Nils");
    await expect(notice).toContainText("Har du betalt hyran?");
    await expect(page.getByLabel("Namn")).toHaveValue("Halvfärdig");
    await expect(page.getByLabel("Namn")).toBeFocused();

    await notice.getByRole("button", { name: "Stäng" }).click();
    await expect(notice).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("link", { name: "Chatt, 1 olästa" })).toBeVisible();
    await poll();
    await expect(notice).toHaveCount(0);
    await send("Hallå?");
    await poll();
    await expect(notice).toContainText("2 nya meddelanden från Nils");
    // Ingen ruta från någon man inte längre är vän med, för den chatten går inte att öppna.
    await bo.goto("/vanner");
    await bo.getByRole("button", { name: "Ta bort vän" }).click();
    await bo.getByRole("dialog").getByRole("button", { name: "Ta bort vän" }).click();
    await expect(bo.getByRole("heading", { name: "Inga vänner än" })).toBeVisible();
    await poll();
    await expect(notice).toHaveCount(0);
  });

  test("finns där när man kommer till sidan, och ligger kvar i fem minuter", async ({ browser }) => {
    const { page, send, notice } = await pair(browser, "Tova", "Olle");
    await page.goto("about:blank");
    await send("Ring mig");
    await page.goto("/oversikt");
    await expect(notice).toContainText("Ring mig");
    await page.getByRole("navigation", { name: "Huvudmeny" }).getByRole("link", { name: "Budget" }).click();
    await page.waitForURL("**/budget");
    await page.clock.fastForward("04:30");
    await expect(notice).toBeVisible();
    await page.clock.fastForward("00:40");
    await expect(notice).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Chatt, 1 olästa" })).toBeVisible();
    // Ingen har stängt den, så den kommer tillbaka vid nästa besök.
    await page.reload();
    await expect(notice).toContainText("Ring mig");
    await notice.getByRole("link", { name: "Öppna chatten" }).click();
    await expect(page.getByRole("log")).toContainText("Ring mig");
    await expect(notice).toHaveCount(0);
  });

  test("visas aldrig i chatten, och inte efteråt för det som kom där", async ({ browser }) => {
    const { page, send, poll, notice } = await pair(browser, "Vera", "Adam");
    await page.goto("/chatt");
    await send("Ser du listan?");
    await poll();
    await expect(page.getByRole("link", { name: "Chatt, 1 olästa" })).toBeVisible();
    await expect(notice).toHaveCount(0);
    await page.getByRole("navigation", { name: "Huvudmeny" }).getByRole("link", { name: "Översikt" }).click();
    await page.waitForURL("**/oversikt");
    await poll();
    await expect(notice).toHaveCount(0);
  });
});
