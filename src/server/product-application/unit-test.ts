import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { prepareAccountSystem } from "@sharadox/account-web-library/account-prepare";
import { preparedRules } from "@sharadox/sharadox-web-library/content/account-rule";
import { ACCOUNT_APPLICATION } from "@sharadox/sharadox-web-library/content/account";
import { PRODUCT_APPLICATIONS } from "@sharadox/sharadox-account-web-application/server/product-application";
import {
  CALENDAR_APPLICATION,
  CREDENTIALS_APPLICATION,
} from "@sharadox/sharadox-web-library/content/product-application";
import { EVENT_REMINDER } from "@sharadox/sharadox-account-web-application/server/product-communication";
import { TEST_ACCOUNTS } from "@sharadox/sharadox-account-web-application/server/test-account";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { readAccountApplicationEntry } from "@sharadox/account-web-library/application-entry-read";

let testServer: TestServer;
beforeAll(async () => {
  testServer = await createTestServer();
  testServer.server.application = { ...testServer.server.application, identifier: ACCOUNT_APPLICATION.identifier };
});
afterAll(async () => testServer.close());

test("Sharadox Calendar and Sharadox Credentials, sub-Applications of the Sharadox Account's", () => {
  expect(
    PRODUCT_APPLICATIONS.map(({ identifier, parentIdentifier, rolePrefix, roles }) => ({
      identifier,
      parentIdentifier,
      rolePrefix,
      roles: roles.map((role) => role.identifier),
    })),
  ).toEqual([
    {
      identifier: "sharadox-calendar-web-application",
      parentIdentifier: ACCOUNT_APPLICATION.identifier,
      rolePrefix: "calendar",
      roles: ["calendar-index"],
    },
    {
      identifier: "sharadox-credentials-web-application",
      parentIdentifier: ACCOUNT_APPLICATION.identifier,
      rolePrefix: "credentials",
      roles: ["credentials-index"],
    },
  ]);
  // The same declaration as each product site's own (set-up is exact): its Action in every way, and account-key
  // (create, read) so the product's own tokens reach the key routes (account-web-library 0.36).
  for (const [index, name] of (["calendar", "credentials"] as const).entries()) {
    const product = PRODUCT_APPLICATIONS[index]!;
    expect(product.actions.map(({ identifier }) => identifier)).toEqual([name, "account-key"]);
    expect(Object.keys(product.actions[1]!.ways).sort()).toEqual(["create", "read"]);
    expect(product.roles[0]!.actions).toEqual({
      [name]: ["create", "read", "write", "delete"],
      "account-key": ["create", "read"],
    });
  }
  expect(PRODUCT_APPLICATIONS.every(({ languages }) => languages?.join() === "pt")).toBe(true);
});

/** The test accounts as each product's preview accounts: let in while it is closed, with no Role of their own. */
const PREVIEW_ACCOUNTS = TEST_ACCOUNTS.map(({ name, identifier, email }) => ({ name, identifier, email, roles: [] }));

test("the shared declarations of sharadox-web-library, Calendar's with its event reminder, the test accounts let in", () => {
  expect(PRODUCT_APPLICATIONS).toEqual([
    { ...CALENDAR_APPLICATION, communications: [EVENT_REMINDER], previewAccounts: PREVIEW_ACCOUNTS },
    { ...CREDENTIALS_APPLICATION, previewAccounts: PREVIEW_ACCOUNTS },
  ]);
  // Both closed on every branch (owner's decision, 2026-12-27).
  expect(PRODUCT_APPLICATIONS.map(({ closed }) => closed)).toEqual([true, true]);
});

test("closed: the owner and the test accounts get in, an account made later doesn't", async () => {
  const closedServer = await createTestServer();
  closedServer.server.application = { ...closedServer.server.application, identifier: ACCOUNT_APPLICATION.identifier };
  try {
    const prepared = await prepareAccountSystem(closedServer.server, {
      owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
      rules: preparedRules(),
      previewAccounts: TEST_ACCOUNTS,
      subApplications: PRODUCT_APPLICATIONS,
    });
    const { database } = closedServer.server;
    const later = await createTestAccount(database, "later-account");
    const accounts = await database.selectFrom("account").select("id").execute();
    expect(accounts).toHaveLength(TEST_ACCOUNTS.length + 2);
    for (const { identifier } of PRODUCT_APPLICATIONS) {
      const { id: applicationId } = await database
        .selectFrom("application")
        .select("id")
        .where("identifier", "=", identifier)
        .executeTakeFirstOrThrow();
      for (const { id: accountId } of accounts)
        expect(await readAccountApplicationEntry(database, { accountId, applicationId })).toBe(
          accountId === later.accountId ? "closed" : "open",
        );
    }
    expect(prepared!.ownerAccountId).toBeTruthy();
  } finally {
    await closedServer.close();
  }
});

test("set up with the account system: their Index and Ban Roles, the Index Role given to every account", async () => {
  const prepared = await prepareAccountSystem(testServer.server, {
    owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
    rules: preparedRules(),
    previewAccounts: TEST_ACCOUNTS,
    subApplications: PRODUCT_APPLICATIONS,
  });
  expect(prepared).toBeTruthy();
  const { database } = testServer.server;
  const roles = await database
    .selectFrom("role")
    .innerJoin("application", "application.id", "role.application_id")
    .select(["role.identifier as role", "application.identifier as application"])
    .where(
      "application.identifier",
      "in",
      PRODUCT_APPLICATIONS.map(({ identifier }) => identifier),
    )
    .orderBy("role.identifier")
    .execute();
  expect(roles.map(({ role }) => role)).toEqual([
    "calendar-ban",
    "calendar-entry",
    "calendar-index",
    "credentials-ban",
    "credentials-entry",
    "credentials-index",
  ]);
  const given = await database
    .selectFrom("account_role")
    .innerJoin("role", "role.id", "account_role.role_id")
    .select(["account_role.account_id", "role.identifier"])
    .where("role.identifier", "in", ["calendar-index", "credentials-index"])
    .execute();
  const accounts = await database.selectFrom("account").select("id").execute();
  expect(accounts.length).toBe(TEST_ACCOUNTS.length + 1);
  for (const { id } of accounts)
    expect(
      given
        .filter((row) => row.account_id === id)
        .map((row) => row.identifier)
        .sort(),
    ).toEqual(["calendar-index", "credentials-index"]);
});
