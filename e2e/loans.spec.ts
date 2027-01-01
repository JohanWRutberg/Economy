import { expect, type Page, test } from "@playwright/test";
import { monthFromNow, signUp } from "./helpers";

const kr = (n: number) => new RegExp(`^${n.toLocaleString("sv-SE").replace(/\s/g, "\\s")}$`);
const budget = (n: number) => { const { year, month } = monthFromNow(n); return `/budget?ar=${year}&manad=${month}`; };

async function addLoan(page: Page, v: { name: string; kind: string; debt: string; rate: string; repay: string }) {
  await page.goto("/lan");
  await page.getByRole("button", { name: "Lägg till lån" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Namn").fill(v.name);
  await d.getByLabel("Typ av lån").selectOption({ label: v.kind });
  await d.getByLabel("Kvar att betala").fill(v.debt);
  await d.getByLabel("Årsränta i procent").fill(v.rate);
  await d.getByText("Rak amortering", { exact: true }).click();
  await d.getByText("Amortering", { exact: true }).first().click();
  await d.getByLabel("Amortering per månad").fill(v.repay);
  await d.getByRole("button", { name: "Lägg till lånet" }).click();
  await expect(d).toBeHidden();
}
/** Öppnar en månad i uppställningen. Bara innevarande år är utfällt från början. */
async function openMonth(page: Page, loan: string, n: number) {
  const { year, label } = monthFromNow(n);
  const button = page.getByRole("button", { name: `Ändra ${loan} i ${label}` });
  const group = page.getByRole("button", { name: `Visa månaderna ${year}` });
  await expect(group).toBeVisible();
  if ((await group.getAttribute("aria-expanded")) === "false") await group.click();
  await button.click();
  return page.getByRole("dialog");
}

test("lånesidan: lägg till, ändra ränta och betala extra i valfri ordning, och budgeten följer med", async ({ browser }) => {
  const { page } = await signUp(browser, "Lova");
  await addLoan(page, { name: "Billånet", kind: "Billån", debt: "12 000", rate: "12", repay: "1 000" });
  await expect(page.getByText(`Färdigbetalt ${monthFromNow(11).label}`)).toBeVisible();

  // Amortering och ränta var för sig: den här månaden, och allt som är kvar.
  const top = page.getByRole("region", { name: "Kvar att betala" });
  await expect(top).toContainText(/Amortering i \S+1\s000 kr/);
  await expect(top).toContainText(/Ränta i \S+120 kr/);
  const parts = page.getByRole("region", { name: "Amortering och ränta" });
  await expect(parts.getByRole("row", { name: /^Amortering/ })).toHaveText(/12\s000 kr12\s000 kr$/);
  await expect(parts.getByRole("row", { name: /^Ränta/ })).toHaveText(/780 kr780 kr$/);

  // Samma belopp ligger direkt bland utgifterna, även kommande månader.
  await page.goto(budget(0));
  await expect(page.getByRole("button", { name: /Ändra Billånet, 1\s120 kr/ })).toBeVisible();
  await page.goto(budget(3));
  await expect(page.getByRole("button", { name: /Ändra Billånet, 1\s090 kr/ })).toBeVisible();

  await page.goto("/lan");
  await page.getByRole("region", { name: "Lånet" }).getByRole("link", { name: /Billånet/ }).click();
  await expect(page.getByRole("heading", { name: "Billånet" })).toBeVisible();

  // Först en planerad ränteändring, sedan en extra betalning före den. Båda ska gälla.
  let d = await openMonth(page, "Billånet", 5);
  await d.getByLabel(/Ny ränta från/).fill("24");
  await d.getByRole("button", { name: "Ändra räntan" }).click();
  await expect(d).toBeHidden();
  d = await openMonth(page, "Billånet", 2);
  await d.getByLabel(/Betala extra i/).fill("2 000");
  await d.getByRole("button", { name: "Räkna om" }).click();
  await expect(d).toBeHidden();
  const timeline = page.getByRole("region", { name: "Tidslinje" });
  await expect(timeline.getByText("Räntan ändras från 12 % till 24 %")).toBeVisible();
  await expect(timeline.getByText(/2\s000 kr betalas extra/)).toBeVisible();
  await expect(timeline.getByText("Lånet är färdigbetalt")).toBeVisible();

  const inBudget = async (n: number, amount: number) => {
    await page.goto(budget(n));
    await expect(page.getByRole("button", { name: new RegExp(`Ändra Billånet, ${String(amount).replace(/(\d)(\d{3})$/, "$1\\s$2")} kr`) })).toBeVisible();
  };
  await inBudget(2, 3_100); // 1 000 + 2 000 + 1 % av 10 000
  await inBudget(3, 1_070); // 1 % av 7 000, fortfarande gamla räntan
  await inBudget(5, 1_100); // 2 % av 5 000
  await page.goto(budget(10));
  await expect(page.getByText("Billånet")).toHaveCount(0);

  // Ångra den extra betalningen. Räntan från månad fem ligger kvar.
  await page.goto("/lan");
  await page.getByRole("region", { name: "Lånet" }).getByRole("link", { name: /Billånet/ }).click();
  d = await openMonth(page, "Billånet", 2);
  await expect(d.getByLabel(/Betala extra i/)).toHaveValue(/^2\s000$/);
  await d.getByLabel(/Betala extra i/).fill("");
  await d.getByRole("button", { name: "Räkna om" }).click();
  await expect(d).toBeHidden();
  await expect(timeline.getByText(/betalas extra/)).toHaveCount(0);
  await inBudget(5, 1_140); // 2 % av 7 000

  // När lånet tas bort försvinner det ur budgeten också.
  await page.goto("/lan");
  await page.getByRole("region", { name: "Lånet" }).getByRole("link", { name: /Billånet/ }).click();
  await page.getByRole("button", { name: "Ändra lånet" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Ta bort lånet från/ }).click();
  await expect(page.getByRole("heading", { name: "Inga lån" })).toBeVisible();
  await page.goto(budget(0));
  await expect(page.getByText("Billånet")).toHaveCount(0);
});

test("lån delas med en vän: syns, räknas ihop och går inte att ändra", async ({ browser }) => {
  const [anna, bo] = await Promise.all([signUp(browser, "Alva"), signUp(browser, "Bosse")]);
  await Promise.all([
    addLoan(anna.page, { name: "Bolånet", kind: "Bolån", debt: "2 000 000", rate: "3", repay: "0" }),
    addLoan(bo.page, { name: "Kortet", kind: "Kreditkort", debt: "10 000", rate: "18", repay: "1 000" }),
  ]);
  await expect(anna.page.getByRole("region", { name: "Kvar att betala" })).toContainText("Inget slutdatum");
  await anna.page.getByRole("region", { name: "Lånet" }).getByRole("link", { name: /Bolånet/ }).click();
  await expect(anna.page.getByRole("heading", { name: "Bolånet" })).toBeVisible();
  const url = anna.page.url();

  // Utan delning går lånet inte att se ens med direktlänk.
  await bo.page.goto(url);
  await expect(bo.page).toHaveURL(/\/lan$/);

  await bo.page.goto("/vanner");
  await bo.page.getByLabel("Användarnamn eller e-post").fill(anna.username);
  await bo.page.getByRole("button", { name: "Skicka förfrågan" }).click();
  await expect(bo.page.getByText("Väntar på svar")).toBeVisible();
  await bo.page.goto(url);
  await expect(bo.page).toHaveURL(/\/lan$/);
  await anna.page.goto("/vanner");
  await anna.page.getByRole("button", { name: "Acceptera" }).click();
  const budgetSwitch = anna.page.getByRole("switch", { name: "Budget och statistik" });
  const share = anna.page.getByRole("switch", { name: "Lån" });
  await share.click();
  await expect(share).toBeChecked();
  await expect(share).toBeEnabled();
  await expect(budgetSwitch).not.toBeChecked();

  // Bara lånen är delade, inget annat.
  for (const path of ["/budget?van=", "/budget?ihop=", "/statistik?van=", "/kalender?van="]) {
    await bo.page.goto(path + anna.username);
    await expect(bo.page.getByRole("heading", { name: "Det här delas inte med dig" })).toBeVisible();
  }
  await bo.page.goto("/budget");
  await expect(bo.page.getByRole("navigation", { name: "Vems budget" })).toHaveCount(0);

  await bo.page.goto("/vanner");
  await bo.page.getByRole("main").getByRole("link", { name: "Lån" }).click();
  await expect(bo.page.getByRole("region", { name: "Kvar att betala" })).toContainText(/2\s000\s000 kr/);
  await expect(bo.page.getByRole("button", { name: "Lägg till lån" })).toHaveCount(0);
  await bo.page.getByRole("link", { name: "Tillsammans" }).click();
  await expect(bo.page.getByRole("region", { name: "Kvar att betala" })).toContainText(/2\s010\s000 kr/);
  // Bådas lån ihop: 1 000 kr amortering och 5 000 + 150 kr ränta.
  await expect(bo.page.getByRole("region", { name: "Kvar att betala" })).toContainText(/Amortering i \S+1\s000 kr.*Ränta i \S+5\s150 kr/);
  // Bolån för sig och övriga för sig. Bolånet har inget slut, men kortet har det och visas ända dit.
  const split = bo.page.getByRole("region", { name: "Amortering och ränta" });
  const rows = (table: string) => split.getByRole("table", { name: table, exact: true });
  await expect(rows("Bolån").getByRole("row", { name: /^Ränta/ })).toHaveText(/60\s000 kr$/);
  await expect(rows("Övriga lån").getByRole("row", { name: /^Ränta/ })).toHaveText(/825 kr825 kr$/);
  await expect(rows("Alla lån").getByRole("row", { name: /^Ränta/ })).toHaveText(/60\s825 kr$/);
  await expect(split.getByRole("columnheader", { name: "Tills allt är betalt" })).toHaveCount(1);
  const list = bo.page.getByRole("region", { name: "Lånen" });
  await expect(list.getByRole("heading", { name: /^Bolån\s*2\s000\s000 kr/ })).toBeVisible();
  await expect(list.getByRole("heading", { name: /^Övriga lån\s*10\s000 kr/ })).toBeVisible();
  const plan = bo.page.getByRole("region", { name: "Månad för månad" });
  await expect(plan.getByRole("cell", { name: kr(2_009_000) })).toBeVisible();
  await plan.getByText("Övriga lån", { exact: true }).click();
  await expect(plan.getByRole("cell", { name: kr(9_000) })).toBeVisible();
  await expect(plan.getByRole("cell", { name: kr(2_009_000) })).toHaveCount(0);
  await bo.page.getByRole("region", { name: "Lånen" }).getByRole("link", { name: /Bolånet/ }).click();
  await expect(bo.page.getByText("Det här delar Alva med dig")).toBeVisible();
  await expect(bo.page.getByRole("button", { name: /^Ändra/ })).toHaveCount(0);
  await expect(bo.page.getByRole("cell", { name: kr(5_000) }).first()).toBeVisible();

  // Lånen ingår i budgeten. Slås budgeten av är de fortfarande delade, tills även de slås av.
  await budgetSwitch.click();
  await expect(budgetSwitch).toBeChecked();
  await expect(budgetSwitch).toBeEnabled();
  await expect(share).toBeChecked();
  await expect(share).toBeDisabled();
  await budgetSwitch.click();
  await expect(budgetSwitch).not.toBeChecked();
  await expect(share).toBeEnabled();
  await share.click();
  await expect(share).not.toBeChecked();
  await expect(share).toBeEnabled();
  await bo.page.goto(url);
  await expect(bo.page).toHaveURL(/\/lan$/);
  await bo.page.goto(`/lan?van=${anna.username}`);
  await expect(bo.page.getByRole("heading", { name: "Det här delas inte med dig" })).toBeVisible();
});

test("ett lån som två delar visar inte hela betalningen för en tredje", async ({ browser }) => {
  const [anna, bo, cia] = await Promise.all([signUp(browser, "Annika"), signUp(browser, "Bertil"), signUp(browser, "Cia")]);
  const befriend = async (a: typeof anna, b: typeof anna) => {
    await a.page.goto("/vanner");
    await a.page.getByLabel("Användarnamn eller e-post").fill(b.username);
    await a.page.getByRole("button", { name: "Skicka förfrågan" }).click();
    await expect(a.page.getByText("Väntar på svar")).toBeVisible();
    await b.page.goto("/vanner");
    await b.page.getByRole("button", { name: "Acceptera" }).click();
    await expect(b.page.getByRole("switch", { name: "Budget och statistik" })).toBeVisible();
  };
  const share = async (page: Page, username: string) => {
    await page.goto("/vanner");
    const s = page.getByRole("listitem").filter({ hasText: `@${username}` }).getByRole("switch", { name: "Budget och statistik" });
    await s.click();
    await expect(s).toBeChecked();
    await expect(s).toBeEnabled();
  };
  await befriend(anna, bo);
  await befriend(anna, cia);
  await share(anna.page, bo.username);
  await share(anna.page, cia.username);
  await share(bo.page, anna.username);
  await addLoan(anna.page, { name: "Huslånet", kind: "Bolån", debt: "120 000", rate: "0", repay: "3 000" });
  await anna.page.getByRole("region", { name: "Lånet" }).getByRole("link", { name: /Huslånet/ }).click();
  await anna.page.getByRole("button", { name: "Ändra lånet" }).click();
  const d = anna.page.getByRole("dialog");
  await d.getByText(/Dela lånet från/).click();
  await d.getByLabel("Dela med").selectOption({ label: "Bertil" });
  await d.getByRole("button", { name: "Spara delningen" }).click();
  await expect(d).toBeHidden();

  await bo.page.goto("/lan");
  const received = bo.page.getByRole("region", { name: "Delas med dig" });
  await expect(received).toContainText(/Annika äger lånet\. Din del i .* är 1\s500 kr/);
  await received.getByRole("link", { name: "Visa" }).click();
  await expect(bo.page.getByRole("heading", { name: "Huslånet" })).toBeVisible();

  await cia.page.goto(`/lan?van=${anna.username}`);
  const main = cia.page.locator("main");
  await expect(main.getByText("Huslånet").first()).toBeVisible();
  await expect(main).toContainText(/1\s500 kr/);
  const secret = async () => {
    // Hela betalningen, skulden nu och vid årets slut, och vem lånet delas med. Inte heller i det som skickas till webbläsaren.
    await expect(main).not.toContainText(/3\s000|120\s000|117\s000|84\s000|Bertil/);
    expect(await cia.page.content()).not.toMatch(/12000000|11700000|8400000|(amount|payment|full)[\\"]+:300000\b|Bertil/);
  };
  await secret();
  for (const path of ["/lan?ihop=", "/budget?van=", "/budget?ihop=", "/statistik?van=", "/statistik?ihop="]) {
    await cia.page.goto(path + anna.username);
    await expect(main.getByText("Huslånet").first()).toBeVisible();
    await secret();
  }
  await cia.page.goto(anna.page.url());
  await expect(cia.page).toHaveURL(/\/lan$/);
});

test("klick utanför rutan stänger den inte, och det man fyllt i finns kvar", async ({ browser }) => {
  const { page } = await signUp(browser, "Ronja");
  await page.goto("/lan");
  await page.getByRole("button", { name: "Lägg till lån" }).click();
  const d = page.getByRole("dialog");
  await d.getByLabel("Namn").fill("Billånet");
  await d.getByLabel("Kvar att betala").fill("12 000");
  await page.mouse.click(5, 5);
  await page.mouse.click(5, 400);
  await expect(d).toBeVisible();
  await expect(d.getByLabel("Namn")).toHaveValue("Billånet");
  await expect(d.getByLabel("Kvar att betala")).toHaveValue(/^12\s000$/);
  await d.getByRole("button", { name: "Stäng" }).click();
  await expect(d).toBeHidden();
});
