import { type Browser, expect, type Page } from "@playwright/test";

export const PASSWORD = "ett-langt-losenord";
let n = 0;
const uid = () => `${Date.now().toString(36)}${process.pid}${n++}`;

/** Varje testperson får en egen adress, så att inloggningens hastighetsgräns gäller per person. */
export async function visitor(browser: Browser) {
  const ip = `10.${process.pid % 250}.${Math.floor(Math.random() * 250)}.${++n}`;
  return (await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip } })).newPage();
}

/** Hämtar länken ur det senaste mejlet till en adress. */
export async function mailLink(to: string, subject: string) {
  let html = "";
  await expect.poll(async () => {
    const list = await (await fetch(`http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:"${to}" subject:"${subject}"`)}`)).json();
    if (!list.messages?.length) return false;
    html = (await (await fetch(`http://localhost:8025/api/v1/message/${list.messages[0].ID}`)).json()).Text;
    return true;
  }, { message: `mejl till ${to}: ${subject}` }).toBe(true);
  return html.match(/https?:\/\/\S+/)![0];
}

export async function signUp(browser: Browser, name: string, email = `${name.toLowerCase()}-${uid()}@test.local`) {
  const page = await visitor(browser);
  await page.goto("/skapa-konto");
  await page.getByLabel("Namn").fill(name);
  await page.getByLabel("E-post").fill(email);
  await page.getByLabel("Lösenord").fill(PASSWORD);
  await page.getByRole("button", { name: "Skapa konto" }).click();
  await expect(page.getByRole("heading", { name: "Kolla din inkorg" })).toBeVisible();
  await page.goto(await mailLink(email, "Bekräfta din e-postadress"));
  await expect(page.getByRole("heading", { name: `Hej ${name}` })).toBeVisible();
  await page.goto("/profil");
  const username = await page.getByLabel("Användarnamn").inputValue();
  return { page, email, username };
}

export async function signIn(page: Page, email: string, password: string) {
  await page.goto("/logga-in");
  await page.getByLabel("E-post").fill(email);
  await page.getByLabel("Lösenord", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Logga in" }).click();
}

/** Den här månaden och framåt, så som sidan skriver dem. Lånesidan utgår alltid från dagens datum. */
export function monthFromNow(n: number) {
  const [y, m] = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(new Date()).split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  const name = d.toLocaleDateString("sv-SE", { month: "long", timeZone: "UTC" });
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, name, label: `${name} ${d.getUTCFullYear()}` };
}
