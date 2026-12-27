import { afterEach, expect, test } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { prepareAccountSystem } from "@sharadox/account-web-library/account-prepare";
import { activeIssuedPunishments } from "@sharadox/account-web-library/punishment-list";
import { listPunishmentReviews } from "@sharadox/account-web-library/punishment-review";
import { findEmailContact } from "@sharadox/account-web-library/email-contact";
import { preparedRules } from "@sharadox/sharadox-web-library/content/account-rule";
import {
  TEST_ACCOUNTS,
  prepareTestAccountStates,
} from "@sharadox/sharadox-account-web-application/server/test-account";

let testServer: TestServer | undefined;
afterEach(async () => testServer?.close());

const owner = { name: "Sharadox", identifier: "Sharadox", email: "administration@sharadox.com" };

/** The account of an Email, or undefined. */
async function accountOf(testServer: TestServer, email: string) {
  const contact = await findEmailContact(testServer.server.database, testServer.server.keyring, email);
  if (!contact) return undefined;
  const row = await testServer.server.database
    .selectFrom("account_contact")
    .select("account_id")
    .where("contact_id", "=", contact.contactId)
    .executeTakeFirst();
  return row?.account_id;
}

test("the test accounts are plus addresses of the owner's, each showing one state, with Rules the site has", () => {
  const identifiers = new Set(preparedRules().map(({ identifier }) => identifier));
  for (const account of TEST_ACCOUNTS) {
    expect(account.email).toMatch(/^administration\+[a-z-]+@sharadox\.com$/);
    if (account.state !== "normal") expect(identifiers.has(account.rule)).toBe(true);
  }
  expect(TEST_ACCOUNTS.map(({ state }) => state)).toEqual([
    "normal",
    "temporary-ban",
    "permanent-ban",
    "punishment-review",
  ]);
});

test("on a development branch: each test account in its state, once however often it runs", async () => {
  testServer = await createTestServer();
  const { server } = testServer;
  const prepared = (await prepareAccountSystem(server, {
    owner,
    rules: preparedRules(),
    previewAccounts: TEST_ACCOUNTS,
  }))!;
  for (let run = 0; run < 2; run += 1) await prepareTestAccountStates(server, prepared);
  const punishments = async (email: string) =>
    activeIssuedPunishments(server.database, { accountId: (await accountOf(testServer!, email))! });
  const [normal, temporary, permanent, reviewed] = await Promise.all(
    TEST_ACCOUNTS.map(({ email }) => punishments(email)),
  );
  expect(normal).toEqual([]);
  expect(temporary).toEqual([
    expect.objectContaining({
      punishmentIdentifier: "ban",
      roleIdentifiers: ["ban"],
      ruleIdentifier: "spam",
      endsAt: expect.any(Date),
    }),
  ]);
  expect(permanent).toEqual([
    expect.objectContaining({ punishmentIdentifier: "ban", ruleIdentifier: "illegal-content", endsAt: null }),
  ]);
  expect(reviewed).toEqual([
    expect.objectContaining({ punishmentIdentifier: "ban", ruleIdentifier: "harassment", reviewCount: 1 }),
  ]);
  const { items: reviews } = await listPunishmentReviews(server.database, {
    keyring: server.keyring,
    actorAccountId: prepared.ownerAccountId,
  });
  expect(reviews).toEqual([expect.objectContaining({ ruleIdentifier: "harassment", decision: null })]);
  // Test accounts are never told: no Email, no bell entry, every run.
  expect(testServer.communications).toEqual([]);
  expect(await server.database.selectFrom("application_communication").selectAll().execute()).toEqual([]);
});

test("on index (production) nothing: no test account exists there", async () => {
  testServer = await createTestServer();
  const { server } = testServer;
  const production = { ...server, application: { ...server.application, branch: "index" } };
  const prepared = (await prepareAccountSystem(production, {
    owner,
    rules: preparedRules(),
    previewAccounts: TEST_ACCOUNTS,
  }))!;
  await prepareTestAccountStates(production, prepared);
  for (const { email } of TEST_ACCOUNTS) expect(await accountOf(testServer, email)).toBeUndefined();
});

test("a test account preparing didn't make (or one deleted since) is left alone", async () => {
  testServer = await createTestServer();
  const { server } = testServer;
  const prepared = (await prepareAccountSystem(server, { owner, rules: preparedRules() }))!;
  await prepareTestAccountStates(server, prepared);
  for (const { email } of TEST_ACCOUNTS) expect(await accountOf(testServer, email)).toBeUndefined();
});
