import type { Page } from "@playwright/test";
import { expect, test } from "@sharadox/test-web-library/end-to-end-test";
import { signUp, unique } from "@sharadox/sharadox-account-web-application/test/end-to-end-account";

// Passkeys and end-to-end encryption: Sign In With a Passkey, the Authentication area's passkeys and the Encryption
// area. The site runs on Postgres in memory (playwright.config.ts); its relying party is `localhost`.

/** A Chromium virtual authenticator (platform, resident keys, user verification, PRF), as a phone's or a laptop's. */
async function addVirtualAuthenticator(page: Page) {
  const session = await page.context().newCDPSession(page);
  await session.send("WebAuthn.enable");
  await session.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      ctap2Version: "ctap2_1",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      hasPrf: true,
      automaticPresenceSimulation: true,
    },
  });
}

test("the sign-in page offers Sign In With a Passkey from its first view", async ({ page }) => {
  await page.goto("/en/authentication");
  await expect(page.getByRole("button", { name: "Sign In With a Passkey" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Email", exact: true })).toBeVisible();
});

test("Authentication lists the passkeys and Encryption shows the keys and what is stored, each section described", async ({
  page,
}) => {
  const identifier = `pia-${unique()}`;
  await signUp(page, `${identifier}@example.com`, identifier);
  await page.goto("/en/authentication-methods");
  await expect(page.getByRole("heading", { name: "Passkeys", exact: true })).toBeVisible();
  await expect(page.getByText("A passkey lets you sign in with your fingerprint")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add Passkey" })).toBeVisible();

  await page.goto("/en/encryption");
  await expect(page).toHaveURL(/\/en\/encryption$/);
  await expect(page.getByRole("heading", { name: "Your Keys", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Passkeys That Open Your Data", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What We Store", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Set Up Encryption" })).toBeVisible();
  // The area is in Account Settings' menu, in both languages.
  await page.goto("/pt/encryption");
  await expect(page.getByRole("heading", { name: "As Suas Chaves", exact: true })).toBeVisible();
});

test("a passkey is added in Authentication from the device", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "the virtual authenticator is Chromium's");
  await addVirtualAuthenticator(page);
  const identifier = `pia-${unique()}`;
  await signUp(page, `${identifier}@example.com`, identifier);
  await page.goto("/en/authentication-methods");
  await page.getByRole("button", { name: "Add Passkey" }).click();
  // Signed up just now: a recent Authentication, so the passkey is added at once.
  const passkeys = page.locator("#passkeys");
  await expect(passkeys.getByRole("button", { name: /Delete/ })).toBeVisible();
  await expect(passkeys.getByText("No passkey yet.")).toHaveCount(0);
});

// Fixme until account-web-library accepts ML-DSA signatures: @simplewebauthn/server offers ML-DSA-44 first, Chromium's
// virtual authenticator takes it, and its 2420-byte signature is over AUTHENTICATION_RESPONSE_SHAPE's 1024 characters.
test.fixme("a passkey signs in again with no Identifier", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "the virtual authenticator is Chromium's");
  await addVirtualAuthenticator(page);
  const identifier = `pia-${unique()}`;
  await signUp(page, `${identifier}@example.com`, identifier);
  await page.goto("/en/authentication-methods");
  await page.getByRole("button", { name: "Add Passkey" }).click();
  await expect(page.locator("#passkeys").getByRole("button", { name: /Delete/ })).toBeVisible();
  // Signed out, the device's passkey names the account.
  await page.context().clearCookies();
  await page.goto("/en/authentication");
  await page.getByRole("button", { name: "Sign In With a Passkey" }).click();
  await page.getByRole("button", { name: "Use Passkey" }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByText(`@${identifier}`)).toBeVisible();
});

test("a key route refuses a change from a foreign origin, and anything without an Access", async ({ request }) => {
  const foreign = await request.post("/api/passkey/registration/start", {
    headers: { origin: "https://evil.example", "content-type": "text/plain" },
    data: "{}",
  });
  expect(foreign.status()).toBe(401);
  expect(foreign.headers()["access-control-allow-origin"]).toBeUndefined();
  const read = await request.get("/api/account/key/read");
  expect(read.status()).toBe(401);
  expect(read.headers()["cache-control"]).toContain("no-store");
});
