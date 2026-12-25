import type { Locator, Page } from "@playwright/test";
import { expect, test } from "@sharadox/test-web-library/end-to-end-test";
import {
  call,
  codeFor,
  signInByApi,
  signUp,
  solve,
  unique,
} from "@sharadox/sharadox-account-web-application/test/end-to-end-account";

// The site runs on Postgres in memory (playwright.config.ts): owner@example.com owns the site's Application and its
// Rules from the first request. The owner gets one code a minute, so what signs the owner in through the API runs once,
// on the desktop project, with one Access for the whole file.
test.describe.configure({ mode: "serial" });
let ownerAccess: Promise<string> | undefined;

/** The bar's Sign In button: in the bar on wide screens, in the menu on phones. */
async function accountButton(page: Page, phone: boolean) {
  if (phone) await page.getByRole("banner").getByRole("button", { name: "Menu", exact: true }).click();
  return phone
    ? page.locator("#menu").getByRole("link", { name: "Sign In", exact: true })
    : page.getByRole("banner").getByRole("link", { name: "Sign In", exact: true });
}
const owner = (request: Parameters<typeof signInByApi>[0]) =>
  (ownerAccess ??= signInByApi(request, "owner@example.com"));

test("signed out: the bar's Sign In button, and the account leads to signing in", async ({ page }, testInfo) => {
  await page.goto("/en/access");
  // Signing in comes back to the page that asked for it.
  await expect(page).toHaveURL(/\/en\/authentication\?return=%2Fen%2Faccess$/);
  await expect(page.getByRole("heading", { name: "Sign In or Create Account" })).toBeVisible();
  // A public page of the account site (its root, Account Settings, sends a signed out visitor to sign in).
  await page.goto("/en/rules");
  await expect(page.getByRole("banner").getByRole("button", { name: "Communications" })).toHaveCount(0);
  // Signing in from it comes back to this page.
  await expect(await accountButton(page, testInfo.project.name === "phone")).toHaveAttribute(
    "href",
    "/en/authentication?return=%2Fen%2Frules",
  );
});

test("a new Email signs up, changes its Name, sees every area, and signs out", async ({ page }, testInfo) => {
  const identifier = `ana-${unique()}`;
  await signUp(page, `${identifier}@example.com`, identifier);
  const header = page.getByRole("banner");
  await expect(header.getByRole("button", { name: "Account Menu: Ana Silva" })).toBeVisible();
  await expect(header.getByRole("link", { name: "Sign In", exact: true })).toHaveCount(0);

  await page.getByRole("region", { name: "Name" }).getByRole("button", { name: "Edit" }).click();
  await page.getByRole("region", { name: "Name" }).getByRole("textbox").fill("Ana Pires");
  await page.getByRole("region", { name: "Name" }).getByRole("button", { name: "Save" }).click();
  await expect(header.getByRole("button", { name: "Account Menu: Ana Pires" })).toBeVisible();

  // The account's one language: the page's at Create Account (English here), changed among the site's.
  const language = page.getByRole("region", { name: "Language" });
  await expect(language.getByText("English", { exact: true })).toBeVisible();
  await language.getByRole("button", { name: "Edit" }).click();
  await language.getByRole("combobox", { name: "Language" }).click();
  await language.getByRole("option", { name: "Portuguese" }).click();
  await language.getByRole("button", { name: "Save" }).click();
  await expect(language.getByText("Portuguese", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("region", { name: "Language" }).getByText("Portuguese")).toBeVisible();

  for (const [area, text] of [
    ["Authentication", `${identifier}@example.com`],
    ["Access", "Current"],
    ["Communications", "Authentication Codes"],
    ["Applications", "Application Accounts"],
    ["Applications", "No Applications yet."],
    ["Data", "Download My Data"],
  ]) {
    await page.getByRole("link", { name: area, exact: true }).first().click();
    await expect(page.getByRole("main").getByText(text!).first()).toBeVisible();
  }
  // Communications per Email: the inactivity warnings turned off for this Email only, and kept off.
  await page.getByRole("link", { name: "Communications", exact: true }).first().click();
  const warnings = () =>
    page.getByRole("group", { name: "Inactivity Warnings" }).getByRole("switch", { name: `${identifier}@example.com` });
  await expect(warnings()).toHaveAttribute("aria-checked", "true");
  await warnings().click();
  await expect(warnings()).toHaveAttribute("aria-checked", "false");
  await page.reload();
  await expect(warnings()).toHaveAttribute("aria-checked", "false");
  const download = await page.request.get("/api/account/export/download");
  expect(download.headers()["content-disposition"]).toContain("attachment");

  await header.getByRole("button", { name: "Account Menu: Ana Pires" }).click();
  await header.getByRole("button", { name: "Sign Out", exact: true }).click();
  await expect(await accountButton(page, testInfo.project.name === "phone")).toBeVisible();
});

test("one account: no Sign Out of All Accounts, its only Email kept; signed out on a settings page, Sign In again (never the last steps)", async ({
  page,
}) => {
  const identifier = `eva-${unique()}`;
  await signUp(page, `${identifier}@example.com`, identifier, "Eva Pires");
  const header = page.getByRole("banner");
  // The only Email can't be removed: Remove is disabled, with a tip saying why.
  await page.getByRole("link", { name: "Authentication", exact: true }).first().click();
  const emails = page.getByRole("region", { name: "Emails" });
  await expect(emails.getByRole("button", { name: "Remove" })).toBeDisabled();
  await expect(emails.getByRole("tooltip", { includeHidden: true })).toHaveText(
    "You Must Keep at Least One Contact Authentication Method",
  );
  await page.getByRole("link", { name: "Data", exact: true }).first().click();
  await expect(page.getByText("Download My Data").first()).toBeVisible();
  await header.getByRole("button", { name: "Account Menu: Eva Pires" }).click();
  await expect(header.getByRole("button", { name: "Sign Out", exact: true })).toBeVisible();
  await expect(header.getByRole("button", { name: "Sign Out of All Accounts" })).toHaveCount(0);
  await header.getByRole("button", { name: "Sign Out", exact: true }).click();
  // The sign-in page from its beginning, not where this account's sign-up had left it, coming back to Data.
  await expect(page).toHaveURL(/\/en\/authentication\?return=%2Fen%2Fdata$/);
  await expect(page.getByRole("heading", { name: "Sign In or Create Account" })).toBeVisible();
  await page.goto("/en");
  await expect(page.getByRole("heading", { name: "Sign In or Create Account" })).toBeVisible();
});

test("an account under a Ban: the same pages, a notice where it may not read, what it may not do disabled; lifted, all back", async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "the owner signs in once");
  const identifier = `rui-${unique()}`;
  await signUp(page, `${identifier}@example.com`, identifier, "Rui Pires");
  const token = await owner(request);
  const applications = (await call(request, "application/list", {}, token)).body.applications as {
    id: string;
    identifier: string;
  }[];
  // The site's own Application.
  const site = applications.find((application) => application.identifier === "sharadox-web-application")!;
  const detail = await call(request, "application/read", { applicationId: site.id }, token);
  const rules = (detail.body.rules as { items: { id: string; identifier: string }[] }).items;
  const spam = rules.find((rule) => rule.identifier === "spam")!;
  expect((await call(request, "punishment/issue", { ruleId: spam.id, identifier }, token)).body).toMatchObject({
    status: "done",
  });
  // The owner sees it among the site's Punishments.
  const punishments = (await call(request, "issued-punishment/list", { applicationId: site.id }, token)).body
    .punishments as { identifier: string; issuedPunishmentId: string }[];
  const issued = punishments.find((punishment) => punishment.identifier === identifier)!;
  expect(issued).toBeDefined();
  const prohibited = "One of your Roles prohibits that.";

  // The Account page draws as always, its areas across the top; a notice where the content would be.
  await page.goto("/en");
  const areas = page.getByRole("navigation", { name: "Account Settings Areas" });
  for (const area of ["Profile", "Authentication", "Access", "Communications", "Applications", "Punishments", "Data"])
    await expect(areas.getByRole("link", { name: area, exact: true })).toBeVisible();
  const name = page.getByRole("region", { name: "Name" });
  await expect(name.getByRole("note")).toHaveText(prohibited);
  await expect(page.getByText("@" + identifier, { exact: true })).toHaveCount(0);
  // The same on other pages; and what it may not do is disabled up front, with a tip saying why.
  await areas.getByRole("link", { name: "Access", exact: true }).click();
  await expect(page.getByRole("region", { name: "Accesses" }).getByRole("note")).toHaveText(prohibited);
  const create = page.getByRole("region", { name: "Create Access" });
  await expect(create.getByRole("button", { name: "Create Access" })).toBeDisabled();
  await expect(create.getByRole("tooltip", { includeHidden: true })).toHaveText(prohibited);
  await areas.getByRole("link", { name: "Applications", exact: true }).click();
  await expect(page.getByRole("region", { name: "Your Applications" }).getByRole("note")).toHaveText(prohibited);

  // Still: its Punishments, and asking for a Punishment Review.
  await areas.getByRole("link", { name: "Punishments", exact: true }).click();
  const held = page.getByRole("region", { name: "Punishments in Force" });
  await expect(held.getByText("Spam and Fake Activity").first()).toBeVisible();
  await held.getByRole("button", { name: "Ask for a Punishment Review" }).first().click();
  await page.getByRole("textbox", { name: "Why Should This Punishment Be Reviewed?" }).fill("It was not spam.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  // The owner gets it to decide.
  await expect
    .poll(async () => {
      const reviews = (await call(request, "punishment-review/list", {}, token)).body.reviews as {
        statement: string;
      }[];
      return reviews.some(({ statement }) => statement === "It was not spam.");
    })
    .toBe(true);
  // Its Communication settings: the inbox is prohibited, the switches work (required ones stay locked).
  await areas.getByRole("link", { name: "Communications", exact: true }).click();
  await expect(page.getByRole("region", { name: "Inbox" }).getByRole("note")).toHaveText(prohibited);
  const switches = page
    .getByRole("region", { name: "Communications", exact: true })
    .locator('[role="switch"]:not([disabled])');
  await expect(switches.first()).toBeVisible();
  // Its data, and Delete Account (enabled; it asks first).
  await areas.getByRole("link", { name: "Data", exact: true }).click();
  await expect(page.getByRole("link", { name: "Download My Data" })).toBeVisible();
  const download = await page.request.get("/api/account/export/download");
  expect(download.status()).toBe(200);
  await expect(
    page.getByRole("region", { name: "Delete Account" }).getByRole("button", { name: "Delete Account" }),
  ).toBeEnabled();

  // Lifted: the issued Punishment is deleted, its Ban Role goes, and everything is back.
  expect(
    (await call(request, "punishment/lift", { issuedPunishmentId: issued.issuedPunishmentId }, token)).body,
  ).toEqual({ status: "done" });
  await page.goto("/en");
  await expect(page.getByText("@" + identifier, { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Name" }).getByRole("button", { name: "Edit" })).toBeEnabled();
  // It signs out through the menu as always.
  const header = page.getByRole("banner");
  await header.getByRole("button", { name: "Account Menu: Rui Pires" }).click();
  await header.getByRole("button", { name: "Sign Out", exact: true }).click();
  await expect(await accountButton(page, false)).toBeVisible();
});

test("agents: everything through the API with an Access, described by /openapi.json and /llms.txt", async ({
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "the owner signs in once");
  const openapi = await (await request.get("/openapi.json")).json();
  expect(Object.keys(openapi.paths)).toContain("/api/account/name/set");
  expect(await (await request.get("/llms.txt")).text()).toContain("/openapi.json");
  expect((await call(request, "read")).status).toBe(401);

  const token = await owner(request);
  expect((await call(request, "read", {}, token)).body).toMatchObject({
    account: { identifier: "Sharadox" },
  });
  const avatar = await request.post("/api/account/avatar/set", {
    headers: { authorization: `Bearer ${token}` },
    multipart: {
      file: {
        name: "a.svg",
        mimeType: "image/svg+xml",
        buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'),
      },
    },
  });
  expect(avatar.status()).toBe(200);
  const address = ((await call(request, "avatar/read", {}, token)).body.avatar as { fileId: string }).fileId;
  const file = await request.get(`/avatar/${address}.svg`);
  expect(file.status()).toBe(200);
  expect(file.headers()).toMatchObject({
    "content-type": "image/svg+xml",
    "x-content-type-options": "nosniff",
    "content-disposition": 'attachment; filename="avatar.svg"',
  });
  expect(file.headers()["content-security-policy"]).toContain("sandbox");
});

/** The type shown on each Access card (the summary of its Type panel). */
const typeOf = (card: Locator) => card.locator('[data-part="summary"]').filter({ hasText: /^Type|^Tipo/ });

test("Create Access: a type must be chosen, any of the three; each card shows its type, edited with Edit, Save and Cancel", async ({
  page,
}) => {
  const identifier = `eva-${unique()}`;
  await signUp(page, `${identifier}@example.com`, identifier, "Eva Pires");
  await page.goto("/en/access");
  const accesses = page.getByRole("region", { name: "Accesses" });
  // This browser signed in: a Human Access.
  const current = accesses.getByRole("article").filter({ hasText: "Current" });
  await expect(typeOf(current)).toContainText("Human");
  const create = page.getByRole("region", { name: "Create Access" });
  const make = async (type: string | null) => {
    await create.getByRole("button", { name: "Create Access" }).click();
    const choice = create.getByRole("combobox", { name: "Type" });
    await expect(choice).toContainText("Choose a Type");
    if (type) {
      await choice.click();
      await expect(page.getByRole("option")).toHaveText(["Human", "Artificial Intelligence", "Application"]);
      await page.getByRole("option", { name: type, exact: true }).click();
    }
    await create.getByRole("button", { name: "Create", exact: true }).click();
  };
  // No type: refused on the spot, nothing made.
  await make(null);
  await expect(create.getByRole("alert")).toHaveText("Choose the Access's type.");
  await create.getByRole("button", { name: "Cancel" }).click();
  for (const type of ["Human", "Artificial Intelligence", "Application"]) {
    await make(type);
    await expect(create.getByText(/shown only once/)).toBeVisible();
    await create.getByRole("button", { name: "Close" }).click();
  }
  await page.reload();
  const cards = page.getByRole("region", { name: "Accesses" }).getByRole("article");
  await expect(cards).toHaveCount(4);
  const texts = await cards.allTextContents();
  for (const type of ["Human", "Artificial Intelligence", "Application"])
    expect(texts.some((text) => text.includes(type))).toBe(true);
  // The sign-in's own type switched: Edit, the choice, Save shows it at once and keeps it after a reload; Cancel
  // leaves it.
  const signedIn = page.getByRole("region", { name: "Accesses" }).getByRole("article").filter({ hasText: "Current" });
  // While edited, the card shows its form in place of its details (the Current mark too): the one with Save.
  const editing = page
    .getByRole("region", { name: "Accesses" })
    .getByRole("article")
    .filter({ has: page.getByRole("button", { name: "Save" }) });
  // The cookie panel sits over the lower options on a phone until answered.
  await page.getByRole("button", { name: "Deny", exact: true }).click();
  await signedIn.getByRole("button", { name: "Edit" }).click();
  await editing.getByRole("combobox", { name: "Type" }).click();
  await page.getByRole("option", { name: "Artificial Intelligence", exact: true }).click();
  await editing.getByRole("button", { name: "Cancel" }).click();
  await expect(typeOf(signedIn)).toContainText("Human");
  await signedIn.getByRole("button", { name: "Edit" }).click();
  // The card being edited stays marked as the current one.
  await expect(editing.getByText("Current", { exact: true })).toBeVisible();
  // Tapped like a person would: the open list's last option is never painted over by Sign Out of All below the card.
  await editing.getByRole("combobox", { name: "Type" }).click();
  await page.getByRole("option", { name: "Application", exact: true }).click();
  await editing.getByRole("button", { name: "Save" }).click();
  await expect(typeOf(signedIn)).toContainText("Application");
  await page.reload();
  await expect(
    typeOf(page.getByRole("region", { name: "Accesses" }).getByRole("article").filter({ hasText: "Current" })),
  ).toContainText("Application");
  await page.goto("/pt/access");
  const acessos = page.getByRole("region", { name: "Acessos" });
  for (const type of ["Humano", "Inteligência Artificial", "Aplicação"])
    await expect(acessos.getByText(type, { exact: true }).first()).toBeVisible();
});

test("agents: access/create requires a type, any of the three; access/type/set switches it; access/list shows each one's", async ({
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "the owner signs in once");
  const token = await owner(request);
  for (const input of [{}, { type: "robot" }])
    expect(
      (await call(request, "access/create", { ...input, applicationIdentifier: "sharadox-web-application" }, token))
        .body,
    ).toMatchObject({ status: "refused", reason: "input" });
  const made: string[] = [];
  for (const type of ["human", "artificial-intelligence", "application"]) {
    const created = await call(
      request,
      "access/create",
      { type, applicationIdentifier: "sharadox-web-application" },
      token,
    );
    expect(created.body).toMatchObject({ status: "done", token: expect.any(String) });
    made.push(String(created.body.accessId));
  }
  const listed = async () =>
    (await call(request, "access/list", {}, token)).body.accesses as { id: string; type: string; current: boolean }[];
  expect((await listed()).find(({ current }) => current)!.type).toBe("human");
  const types = await listed();
  expect(made.map((id) => types.find((access) => access.id === id)!.type)).toEqual([
    "human",
    "artificial-intelligence",
    "application",
  ]);
  expect((await call(request, "access/type/set", { accessId: made[0], type: "application" }, token)).body).toEqual({
    status: "done",
  });
  expect((await call(request, "access/type/set", { accessId: made[0], type: "robot" }, token)).body).toMatchObject({
    status: "refused",
    reason: "input",
  });
  expect((await listed()).find((access) => access.id === made[0])!.type).toBe("application");
  for (const accessId of made)
    expect((await call(request, "access/delete", { accessId }, token)).body).toEqual({ status: "done" });
});

test("the public Rules, with their Punishments, open to everyone", async ({ page }) => {
  await page.goto("/pt/rules");
  await expect(page.getByRole("heading", { level: 1, name: "As Regras" })).toBeVisible();
  await expect(page.getByText("Spam e Atividade Falsa")).toBeVisible();
  await expect(page.getByText("Banimento Permanente").first()).toBeVisible();
});

test("agents: Communications in the bell and per Email, Application Accounts, languages and Punishments", async ({
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "the owner signs in once");
  const token = await owner(request);
  // Adding an Email tells the account's other Emails, and its bell.
  const address = `owner-${unique()}@example.com`;
  const requested = await call(request, "contact/add/request", { address, solution: await solve(request) }, token);
  expect(requested.body).toMatchObject({ status: "done", outcome: "sent" });
  const confirmed = await call(
    request,
    "contact/add/confirm",
    { contactId: requested.body.contactId, code: await codeFor(address) },
    token,
  );
  expect(confirmed.body).toMatchObject({ status: "done" });
  await expect
    .poll(async () => {
      const bell = (await call(request, "communication/list", {}, token)).body.communications as {
        identifier: string;
      }[];
      return bell.map(({ identifier }) => identifier);
    })
    .toContain("contact-added");
  // Turned off for the new Email only.
  const contactId = String(requested.body.contactId);
  const off = { identifier: "inactivity-warning", type: "contact", contactId };
  expect((await call(request, "communication/disable", off, token)).body).toEqual({ status: "done" });
  const settings = (await call(request, "communication-setting/list", {}, token)).body.communications as {
    identifier: string;
    contacts: { contactId: string; enabled: boolean }[] | null;
  }[];
  const warnings = settings.find(({ identifier }) => identifier === "inactivity-warning")!.contacts!;
  expect(warnings.find((contact) => contact.contactId === contactId)!.enabled).toBe(false);
  expect(warnings.filter((contact) => contact.contactId !== contactId).every(({ enabled }) => enabled)).toBe(true);
  expect((await call(request, "contact/remove", { contactId }, token)).body).toEqual({ status: "done" });

  // The site's own Application Account, which goes only with the account.
  const applicationAccounts = (await call(request, "application-account/list", {}, token)).body.applicationAccounts as {
    applicationId: string;
    hosting: boolean;
  }[];
  const hosting = applicationAccounts.find((applicationAccount) => applicationAccount.hosting)!;
  expect(
    (await call(request, "application-account/delete", { applicationId: hosting.applicationId }, token)).body,
  ).toEqual({ status: "refused", reason: "hosting-application" });

  // The site's languages, read by its owner; the public Rules of any Application.
  expect(
    (await call(request, "application/language/list", { applicationId: hosting.applicationId }, token)).body,
  ).toEqual({ status: "done", languages: ["en", "pt"] });
  const rules = (await call(request, "rule/list", { applicationIdentifier: "sharadox-web-application" }, token)).body
    .rules as { identifier: string }[];
  expect(rules.map(({ identifier }) => identifier)).toContain("spam");
});
