import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { mailLink, PASSWORD, signIn, signUp, visitor } from "./helpers";

test("oinloggad skickas till inloggningen", async ({ page }) => {
  await page.goto("/budget");
  await expect(page).toHaveURL(/logga-in/);
});

test("glömt lösenord: ny länk, nytt lösenord och gamla sessioner upphör", async ({ browser }) => {
  const { page, email } = await signUp(browser, "Glenn");
  const other = await visitor(browser);
  await signIn(other, email, "fel-losenord-helt");
  await expect(other.getByRole("alert").filter({ hasText: "Fel e-post eller lösenord" })).toBeVisible();
  await other.getByRole("link", { name: "Glömt lösenordet?" }).click();
  await expect(other.getByRole("heading", { name: "Glömt lösenordet?" })).toBeVisible();
  // Next behåller förra sidan dold, så leta bara bland synliga fält.
  await other.getByRole("textbox", { name: "E-post" }).fill(email);
  await other.getByRole("button", { name: "Skicka länken" }).click();
  await expect(other.getByRole("heading", { name: "Kolla din inkorg" })).toBeVisible();
  await other.goto(await mailLink(email, "Välj ett nytt lösenord"));
  await other.getByLabel("Nytt lösenord").fill("kort");
  await other.getByRole("button", { name: "Spara lösenordet" }).click();
  await expect(other.getByText("Lösenordet behöver minst 10 tecken.")).toBeVisible();
  await other.getByLabel("Nytt lösenord").fill("ett-helt-nytt-losenord");
  await other.getByRole("button", { name: "Spara lösenordet" }).click();
  await expect(other.getByRole("heading", { name: "Lösenordet är bytt" })).toBeVisible();
  await signIn(other, email, "ett-helt-nytt-losenord");
  await expect(other).toHaveURL(/oversikt/);
  await page.goto("/budget");
  await expect(page).toHaveURL(/logga-in/);
});

test("profil: användarnamn, bild, lösenord och e-post", async ({ browser }) => {
  const { page, email, username } = await signUp(browser, "Petra");
  const taken = await signUp(browser, "Paul");
  await page.getByLabel("Användarnamn").fill(taken.username);
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByLabel("Användarnamn")).toHaveAttribute("aria-invalid", "true");
  const fresh = `${username}x`.slice(-24);
  await page.getByLabel("Användarnamn").fill(fresh);
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Profilen är sparad.")).toBeVisible();

  const image = await sharp({ create: { width: 1200, height: 900, channels: 3, background: "#d9702b" } }).jpeg().toBuffer();
  await page.getByLabel("Välj profilbild").setInputFiles({ name: "jag.jpg", mimeType: "image/jpeg", buffer: image });
  await expect(page.getByText("Profilbilden är sparad.")).toBeVisible();
  const src = await page.locator("main img").first().getAttribute("src");
  expect((await page.request.get(src!)).headers()["content-type"]).toBe("image/webp");
  const anonymous = await visitor(browser);
  expect((await anonymous.request.get(src!)).status()).toBe(401);

  await page.getByLabel("Nuvarande lösenord").fill("inte-ratt-losen");
  await page.getByLabel("Nytt lösenord").fill("bytt-i-profilen-1");
  await page.getByRole("button", { name: "Byt lösenord" }).click();
  await expect(page.getByText("Det nuvarande lösenordet stämmer inte.")).toBeVisible();
  await page.getByLabel("Nuvarande lösenord").fill(PASSWORD);
  await page.getByRole("button", { name: "Byt lösenord" }).click();
  await expect(page.getByText("Lösenordet är sparat.")).toBeVisible();

  const newEmail = `ny-${email}`;
  await page.getByLabel("Ny e-postadress").fill(newEmail);
  await page.getByRole("button", { name: "Byt e-postadress" }).click();
  await expect(page.getByText("Godkänn bytet där")).toBeVisible();
  await page.goto(await mailLink(email, "Godkänn byte av e-postadress"));
  await page.goto(await mailLink(newEmail, "Bekräfta din e-postadress"));
  await expect(page.getByText(`Du loggar in med ${newEmail}`)).toBeVisible();
  const again = await visitor(browser);
  await signIn(again, newEmail, "bytt-i-profilen-1");
  await expect(again).toHaveURL(/oversikt/);
});

test("ljust och mörkt läge sparas", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Växla mellan/ }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("admin ändrar roll, spärrar och tar bort. Vanliga användare kommer inte in", async ({ browser }) => {
  const admin = await signUp(browser, "Adam", "admin@test.local");
  const user = await signUp(browser, "Ulla");
  // signUp slutar på profilsidan, där rollen ska synas.
  await expect(admin.page.getByText("Admin", { exact: true })).toBeVisible();
  await expect(user.page.getByText("User", { exact: true })).toBeVisible();
  await user.page.goto("/admin");
  await expect(user.page).toHaveURL(/oversikt/);

  const { page } = admin;
  // Admin ser inte andras ekonomi, och kan inte ta över ett konto genom att byta adressen.
  for (const path of ["/budget?van=", "/budget?ihop=", "/statistik?van=", "/statistik?ihop=", "/lan?van=", "/lan?ihop=", "/kalender?van="]) {
    await page.goto(path + user.username);
    await expect(page.getByRole("heading", { name: "Det här delas inte med dig" })).toBeVisible();
  }
  await page.goto("/profil");
  await page.getByRole("button", { name: "Ta bort mitt konto" }).click();
  await page.getByLabel("Skriv ditt lösenord").fill(PASSWORD);
  await page.getByRole("button", { name: "Ta bort för alltid" }).click();
  await expect(page.getByRole("dialog").getByText("Du är den enda admin")).toBeVisible();
  await page.goto("/admin");
  const open = async () => { await page.getByLabel("Sök användare").fill(user.email); await page.getByRole("button", { name: /^Ändra / }).click(); };
  await open();
  await expect(page.getByRole("dialog").getByRole("textbox", { name: "E-post" })).toHaveCount(0);
  await page.getByText("Admin", { exact: true }).last().click();
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Användaren är sparad.")).toBeVisible();
  await user.page.goto("/admin");
  await expect(user.page.getByRole("heading", { name: "Användare" })).toBeVisible();

  await open();
  await page.getByRole("switch", { name: "Spärra kontot" }).click();
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Spärrad")).toBeVisible();
  await user.page.goto("/budget");
  await expect(user.page).toHaveURL(/logga-in/);
  await signIn(user.page, user.email, PASSWORD);
  await expect(user.page.getByText("Kontot är spärrat")).toBeVisible();

  await open();
  await page.getByRole("button", { name: "Ta bort" }).click();
  await page.getByRole("button", { name: "Ta bort kontot" }).click();
  await expect(page.getByText("Ingen användare matchar")).toBeVisible();
});

test("integritetspolicyn går att läsa utan att logga in", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Integritetspolicy" }).click();
  await expect(page.getByRole("heading", { name: "Integritetspolicy" })).toBeVisible();
  await expect(page).toHaveURL(/\/integritet$/);
});

test("ta bort sitt eget konto", async ({ browser }) => {
  const { page, email } = await signUp(browser, "Greta");
  await page.getByRole("button", { name: "Ta bort mitt konto" }).click();
  await page.getByLabel("Skriv ditt lösenord").fill("fel-losenord-helt");
  await page.getByRole("button", { name: "Ta bort för alltid" }).click();
  await expect(page.getByRole("dialog").getByText("Lösenordet stämmer inte.")).toBeVisible();
  await page.getByLabel("Skriv ditt lösenord").fill(PASSWORD);
  await page.getByRole("button", { name: "Ta bort för alltid" }).click();
  await expect(page.getByText("Ditt konto och allt som hörde till det är borttaget.")).toBeVisible();
  await page.goto("/oversikt");
  await expect(page).toHaveURL(/logga-in/);
  await signIn(page, email, PASSWORD);
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toBeVisible();
});

test("loggan och namnet finns med när appen läggs på hemskärmen", async ({ page }) => {
  await page.goto("/logga-in");
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", "Economy");
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  const manifest = await (await page.request.get((await page.locator('link[rel="manifest"]').getAttribute("href"))!)).json();
  expect(manifest).toMatchObject({ short_name: "Economy", start_url: "/oversikt", display: "standalone" });
  for (const src of [apple!, ...manifest.icons.map((i: { src: string }) => i.src)]) {
    const r = await page.request.get(src);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toBe("image/png");
  }
});
