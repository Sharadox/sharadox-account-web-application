import { readFile } from "node:fs/promises";
import type { APIRequestContext, Page } from "@playwright/test";
import { solveChallenge } from "@sharadox/protection-web-library/proof-of-work-solver";
import { expect } from "@sharadox/test-web-library/end-to-end-test";
import { OUTBOX } from "@sharadox/sharadox-account-web-application/test/outbox";

/** A short random word, so every test's accounts are new. */
export const unique = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function sent(address: string): Promise<string[]> {
  const lines = (await readFile(OUTBOX, "utf8").catch(() => "")).trim().split("\n").filter(Boolean);
  return lines
    .map((line) => JSON.parse(line) as { to: string; code?: string })
    .filter(({ to, code }) => to === address && code)
    .map(({ code }) => code!);
}

/** The newest code "emailed" to an address after the first `after` (the site under test writes them to the outbox). */
export async function codeFor(address: string, after = 0): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(async () => {
      const codes = await sent(address);
      code = codes.length > after ? codes.at(-1) : undefined;
      return code;
    })
    .toBeTruthy();
  return code!;
}

/** Signs a new Email up through the Authentication screen, ending on Account Settings (Profile). */
export async function signUp(page: Page, address: string, identifier: string, name = "Ana Silva"): Promise<void> {
  await page.goto("/en/authentication");
  await page.getByRole("button", { name: "Email", exact: true }).click();
  await page.getByRole("main").getByRole("textbox").first().fill(address);
  // The Access never expires unless the person asks: the box starts unchecked.
  await expect(page.getByRole("checkbox", { name: "Delete this Access after 30 days" })).not.toBeChecked();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Send Code" }).click();
  await page.getByRole("textbox", { name: "Code, digit 1 of 6" }).fill(await codeFor(address));
  await expect(page.getByRole("heading", { name: "Create Account" })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Identifier").fill(identifier);
  await page.getByRole("button", { name: "Create Account" }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByText(`@${identifier}`)).toBeVisible();
}

/** Calls an account operation as an agent would (`POST /api/account/<path>`). */
export async function call(request: APIRequestContext, path: string, body: unknown = {}, token?: string) {
  const response = await request.post(`/api/account/${path}`, {
    data: body,
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  return { status: response.status(), body: (await response.json()) as Record<string, unknown> };
}

/** A solved proof of work, as an agent makes one for every Authentication step (each solution works once). */
export async function solve(request: APIRequestContext) {
  const challenge = (await call(request, "challenge/issue")).body.challenge as { salt: string; difficulty: number };
  return { challenge, nonce: await solveChallenge(challenge) };
}

/** Signs an existing Email in through the API, as an agent would; returns the Access token. */
export async function signInByApi(request: APIRequestContext, address: string): Promise<string> {
  type View = { ticket: string; step: string; methods: { reference: string }[] };
  const before = (await sent(address)).length;
  let view = (
    await call(request, "authentication/start", {
      identification: { type: "email", address },
      solution: await solve(request),
    })
  ).body.view as View;
  const reference = view.methods[0]!.reference;
  view = (
    await call(request, "authentication-code/request", {
      ticket: view.ticket,
      reference,
      solution: await solve(request),
    })
  ).body.view as View;
  const code = await codeFor(address, before);
  view = (
    await call(request, "authentication/prove", {
      ticket: view.ticket,
      reference,
      code,
      solution: await solve(request),
    })
  ).body.view as View;
  const completed = await call(request, "authentication/complete", {
    ticket: view.ticket,
    solution: await solve(request),
  });
  expect(completed.body).toMatchObject({ status: "done", outcome: "signed-in" });
  return completed.body.token as string;
}

/**
 * Creates an account for a new Email on the Authentication page the browser is on (the Email, its code, a Name and an
 * Identifier), without waiting for where it leads. A new Email each time: an Email gets one code a minute.
 */
export async function createAccountHere(page: Page, name = "Ana Silva"): Promise<string> {
  const identifier = `ana-${unique()}`;
  const address = `${identifier}@example.com`;
  await page.getByRole("button", { name: "Email", exact: true }).click();
  await page.getByRole("main").getByRole("textbox").first().fill(address);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Send Code" }).click();
  await page.getByRole("textbox", { name: "Code, digit 1 of 6" }).fill(await codeFor(address));
  await expect(page.getByRole("heading", { name: "Create Account" })).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Identifier").fill(identifier);
  await page.getByRole("button", { name: "Create Account" }).click();
  return address;
}
