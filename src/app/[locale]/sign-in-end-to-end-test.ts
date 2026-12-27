import type { Page } from "@playwright/test";
import { expect, test } from "@sharadox/test-web-library/end-to-end-test";
import {
  call,
  codeFor,
  createAccountHere,
  solve,
  unique,
} from "@sharadox/sharadox-account-web-application/test/end-to-end-account";

// Signing in from anywhere comes back there; the sign-in page itself leads to Account Settings; every option at once.
// The site runs on Postgres in memory (playwright.config.ts), with codes in the outbox.

/** The bar's Sign In button: in the bar at every width (its icon alone below 1440px, its words still its name). */
function accountButton(page: Page) {
  return page.getByRole("banner").getByRole("link", { name: "Sign In", exact: true });
}

test("the logo is one link to the main site's home, in both languages; signed out, Account Settings asks to sign in", async ({
  page,
}) => {
  await page.goto("/en/rules");
  const header = page.getByRole("banner");
  // A local server has no branch: the main site is production's.
  await expect(header.getByRole("link", { name: "Sharadox Home", exact: true })).toHaveAttribute(
    "href",
    "https://sharadox.com/en",
  );
  await page.goto("/pt/rules");
  await expect(header.getByRole("link", { name: "Página Inicial da Sharadox", exact: true })).toHaveAttribute(
    "href",
    "https://sharadox.com/pt",
  );
  await page.goto("/pt");
  // Signed out, Account Settings asks to sign in first.
  await expect(page).toHaveURL(/\/pt\/authentication$/);
});

test("the sign-in page only loads while nobody touches it: no server action, so no bot check and no proof of work", async ({
  page,
}) => {
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  await page.goto("/en/authentication");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForTimeout(3000);
  expect(posts).toEqual([]);
  // The first touch starts the work, ready before anything is sent.
  await page.mouse.click(5, 300);
  await expect.poll(() => posts.length).toBeGreaterThan(0);
});

test("signing in from a page comes back to that exact page, path and query", async ({ page }) => {
  await page.goto("/en/rules?from=header");
  // The cookie panel sits over the page's lower buttons until answered.
  await page.getByRole("button", { name: "Got It", exact: true }).click();
  await accountButton(page).click();
  await expect(page).toHaveURL(/\/en\/authentication\?return=%2Fen%2Frules%3Ffrom%3Dheader$/);
  // Creating an account and signing in end alike: back where the person was.
  await createAccountHere(page);
  await expect(page).toHaveURL(/\/en\/rules\?from=header$/);
  await expect(page.getByRole("banner").getByRole("button", { name: "Account Menu: Ana Silva" })).toBeVisible();
});

test("a page of Account Settings sends a signed-out visitor to sign in, then back to that page, path and query", async ({
  page,
}) => {
  await page.goto("/en/access?from=mail");
  await expect(page).toHaveURL(/\/en\/authentication\?return=%2Fen%2Faccess%3Ffrom%3Dmail$/);
  await createAccountHere(page, "Lia Mota");
  await expect(page).toHaveURL(/\/en\/access\?from=mail$/);
  await expect(page.getByRole("heading", { name: "Create Access" })).toBeVisible();
  // Every area, in each language; the Profile, where signing in leads anyway, needs no return address.
  await page.context().clearCookies({ name: /access/ });
  await page.goto("/pt/data");
  await expect(page).toHaveURL(/\/pt\/authentication\?return=%2Fpt%2Fdata$/);
  await page.goto("/en/authentication-methods");
  await expect(page).toHaveURL(/\/en\/authentication\?return=%2Fen%2Fauthentication-methods$/);
  await page.goto("/pt");
  await expect(page).toHaveURL(/\/pt\/authentication$/);
  // A forged address header is replaced by the page's own.
  await page.setExtraHTTPHeaders({ "x-page-address": "https://elsewhere.example/en" });
  await page.goto("/en/punishments");
  await expect(page).toHaveURL(/\/en\/authentication\?return=%2Fen%2Fpunishments$/);
});

test("signing in on the sign-in page itself leads to Account Settings, even after Account Settings sent you there", async ({
  page,
}) => {
  // Account Settings first (the browser remembers its address as a step to the sign-in page), then sign in.
  await page.goto("/en");
  await expect(page).toHaveURL(/\/en\/authentication$/);
  await createAccountHere(page, "Bea Costa");
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByText("Bea Costa").first()).toBeVisible();
  // Signed in, the sign-in page leads on: to Account Settings, or to where it was asked to go back to.
  await page.goto("/en/authentication");
  await expect(page).toHaveURL(/\/en$/);
  await page.goto("/en/authentication?return=%2Fen%2Frules");
  await expect(page).toHaveURL(/\/en\/rules$/);
  // Add Account still signs another account in.
  await page.goto("/en/authentication?add");
  await expect(page.getByRole("heading", { name: "Sign In or Create Account" })).toBeVisible();
});

test("a return address that could lead elsewhere is refused: Account Settings instead", async ({ page }) => {
  await page.goto(`/en/authentication?return=${encodeURIComponent("https://elsewhere.example/en")}`);
  await createAccountHere(page, "Rui Dias");
  await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/en$/);
  for (const elsewhere of [
    "//elsewhere.example/en",
    "/\\elsewhere.example",
    "javascript:alert(1)",
    "https://sharadox.com.elsewhere.example/en",
    "https://development.sharadox.com/en",
  ]) {
    await page.goto(`/en/authentication?return=${encodeURIComponent(elsewhere)}`);
    await expect(page, elsewhere).toHaveURL(/^http:\/\/localhost:\d+\/en$/);
  }
});

test("every Authentication Method shows at once when any one is enough, nothing to open first", async ({
  page,
  request,
}) => {
  await page.goto("/en/authentication");
  await createAccountHere(page, "Eva Pires");
  await expect(page).toHaveURL(/\/en$/);
  const identifier = (await page
    .getByText(/^@ana-/)
    .first()
    .textContent())!.slice(1);
  // The browser's Access (its cookie: tokens joined by dots, the newest last) adds a second Email, as an agent would.
  const cookie = (await page.context().cookies()).find(({ name }) => name.endsWith("access"))!;
  const token = cookie.value.split(".").at(-1)!;
  const second = `second-${unique()}@example.com`;
  const added = await call(request, "contact/add/request", { address: second, solution: await solve(request) }, token);
  expect(added.body).toMatchObject({ status: "done" });
  const confirmed = await call(
    request,
    "contact/add/confirm",
    { contactId: added.body.contactId, code: await codeFor(second) },
    token,
  );
  expect(confirmed.body).toMatchObject({ status: "done" });
  // Neither Required: any one of them is enough.
  const methods = (await call(request, "authentication-method/list", {}, token)).body.methods as { id: string }[];
  expect(methods).toHaveLength(2);
  for (const { id } of methods)
    expect(
      (await call(request, "authentication-method/require", { authenticationMethodId: id, required: false }, token))
        .body,
    ).toMatchObject({ status: "done" });
  await page.context().clearCookies({ name: /access/ });
  // Signing in by Identifier (an Email named to sign in is always the one to prove): both Emails, each its own card.
  await page.goto("/en/authentication");
  await page.getByRole("button", { name: "Identifier", exact: true }).click();
  await page.getByRole("main").getByRole("textbox").first().fill(identifier);
  await page.getByRole("button", { name: "Continue" }).click();
  const main = page.getByRole("main");
  await expect(main.getByText("Choose one of your Authentication Methods and prove it.")).toBeVisible();
  await expect(main.getByRole("article")).toHaveCount(2);
  await expect(main.getByRole("button", { name: "Send Code" })).toHaveCount(2);
  await expect(main.getByRole("combobox")).toHaveCount(0);
});

test("the session routes: this browser's own read, and nothing for another origin or a change without one", async ({
  request,
}) => {
  const own = await request.get("/api/session/read");
  expect(own.status()).toBe(200);
  expect(await own.json()).toEqual({ accounts: null, unread: 0 });
  expect(own.headers()["cache-control"]).toBe("private, no-store");
  for (const origin of ["https://elsewhere.example", "https://sharadox.com", "null"]) {
    const refused = await request.get("/api/session/read", { headers: { origin } });
    expect(refused.status()).toBe(403);
    expect(refused.headers()["access-control-allow-origin"]).toBeUndefined();
  }
  const forged = await request.post("/api/session/sign-out", { data: '{"account":""}', headers: { origin: "" } });
  expect(forged.status()).toBe(403);
});

/** The names of the bar's and the footer's links and buttons, as a person (or an agent) reads them. */
async function frameNames(page: Page) {
  const names = async (region: "banner" | "contentinfo") =>
    page
      .getByRole(region)
      .locator("a, button")
      .evaluateAll((elements) => elements.map((element) => element.getAttribute("aria-label") ?? element.textContent));
  return { bar: await names("banner"), footer: await names("contentinfo") };
}

test("the 404 has the same bar and footer as every other page, account part included", async ({ page }) => {
  // Signed out: the Sign In button signs in and comes back to the 404's address.
  const response = await page.goto("/pt/nada-aqui?de=email");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Esta página está fora do mapa.");
  await expect(
    page.locator(`a[href="/pt/authentication?return=${encodeURIComponent("/pt/nada-aqui?de=email")}"]`),
  ).toHaveCount(1);
  // Signed in: the bell and the Avatar, and every link and button of the Rules' bar and footer, in the same order.
  await page.goto("/en/authentication");
  await createAccountHere(page, "Noa Reis");
  await expect(page).toHaveURL(/\/en$/);
  await page.goto("/en/rules");
  const header = page.getByRole("banner");
  await expect(header.getByRole("button", { name: "Account Menu: Noa Reis" })).toBeVisible();
  await expect(header.getByRole("button", { name: /^Communications/ })).toBeVisible();
  const rules = await frameNames(page);
  // An address no route answers (the global 404) and a file that isn't there.
  for (const missing of ["/en/nothing-here", "/en/source/nothing-here.png"]) {
    expect((await page.goto(missing))?.status(), missing).toBe(404);
    await expect(header.getByRole("button", { name: "Account Menu: Noa Reis" })).toBeVisible();
    await expect(header.getByRole("button", { name: /^Communications/ })).toBeVisible();
    expect(await frameNames(page), missing).toEqual(rules);
  }
});

test("the sign-in page holds its size while the screen streams in: the screen's box and the footer stand where they end up (no layout shift)", async ({
  browser,
  page,
}) => {
  const screenBox = (on: typeof page) =>
    on
      .locator("section", { has: on.getByRole("heading", { level: 1 }) })
      .last()
      .boundingBox();
  // What a slow connection shows first: the page's shell, up to the parts streamed in after it (React's hidden "S:"
  // segments), without JavaScript to fill them in.
  const shell = await browser.newContext({ javaScriptEnabled: false, baseURL: test.info().project.use.baseURL });
  const first = await shell.newPage();
  await first.setViewportSize(page.viewportSize()!);
  await first.route("**/en/authentication", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    const streamed = body.indexOf('<div hidden id="S:');
    expect(streamed).toBeGreaterThan(0);
    await route.fulfill({ response, body: body.slice(0, streamed) });
  });
  await first.goto("/en/authentication");
  const before = { screen: await screenBox(first), footer: (await first.locator("footer").boundingBox())!.y };
  await shell.close();
  await page.goto("/en/authentication");
  await expect(page.getByRole("button", { name: "Identifier" })).toBeEnabled();
  expect(await screenBox(page)).toEqual(before.screen);
  // Only development deployments add Reset Test Data below the screen once the request is known (never in
  // production): the footer moves by that section's height and nothing more.
  const reset = (await page.locator("#test-data").boundingBox())?.height ?? 0;
  const after = (await page.locator("footer").boundingBox())!.y;
  expect(Math.abs(after - before.footer - reset)).toBeLessThan(2);
});
