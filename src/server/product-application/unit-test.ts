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
import { MICAEL_PIRES_APPLICATION } from "@sharadox/micael-pires-web-library/application-declaration";
import { EVENT_REMINDER } from "@sharadox/sharadox-account-web-application/server/product-communication";
import { TEST_ACCOUNTS } from "@sharadox/sharadox-account-web-application/server/test-account";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { readAccountApplicationEntry } from "@sharadox/account-web-library/application-entry-read";
import { createAccess } from "@sharadox/account-web-library/access-create";
import { readAccess } from "@sharadox/account-web-library/access-read";
import { mayEach } from "@sharadox/account-web-library/authorization-check";
import { isRegisteredReturnAddress } from "@sharadox/account-web-library/application-address";
import { issuePunishment } from "@sharadox/account-web-library/punishment-issue";

let testServer: TestServer;
beforeAll(async () => {
  testServer = await createTestServer();
  testServer.server.application = { ...testServer.server.application, identifier: ACCOUNT_APPLICATION.identifier };
});
afterAll(async () => testServer.close());

test("Sharadox Calendar, Sharadox Credentials and the Micael Pires Application, sub-Applications of the Sharadox Account's", () => {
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
    {
      identifier: "micael-pires-application-web-application",
      parentIdentifier: ACCOUNT_APPLICATION.identifier,
      rolePrefix: "micael-pires-application",
      roles: ["micael-pires-application-index"],
    },
  ]);
  // The same declaration as each product site's own (set-up is exact): its Action in every way, and account-key
  // (create, read) so the product's own tokens reach the key routes (account-web-library 0.36).
  for (const [index, name] of (["calendar", "credentials"] as const).entries()) {
    const product = PRODUCT_APPLICATIONS[index]!;
    expect(product.actions.map(({ identifier }) => identifier)).toEqual([
      name,
      "account-key",
      "folder",
      "item",
      "folder-member",
    ]);
    expect(Object.keys(product.actions[1]!.ways).sort()).toEqual(["create", "read"]);
    expect(product.roles[0]!.actions).toEqual({
      [name]: ["create", "read", "write", "delete"],
      "account-key": ["create", "read"],
      folder: ["create", "read", "write", "delete"],
      item: ["create", "read", "write", "delete"],
      "folder-member": ["create", "read", "write", "delete"],
    });
  }
  expect(PRODUCT_APPLICATIONS.every(({ languages }) => languages?.join() === "pt")).toBe(true);
});

/** The test accounts as each product's preview accounts: let in while it is closed, with no Role of their own. */
const PREVIEW_ACCOUNTS = TEST_ACCOUNTS.map(({ name, identifier, email }) => ({ name, identifier, email, roles: [] }));

test("the shared declarations (sharadox-web-library's, micael-pires-web-library's), the test accounts let in", () => {
  expect(PRODUCT_APPLICATIONS).toEqual([
    { ...CALENDAR_APPLICATION, communications: [EVENT_REMINDER], previewAccounts: PREVIEW_ACCOUNTS },
    { ...CREDENTIALS_APPLICATION, previewAccounts: PREVIEW_ACCOUNTS },
    { ...MICAEL_PIRES_APPLICATION, previewAccounts: PREVIEW_ACCOUNTS },
  ]);
  // All closed on every branch (owner's decision, 2026-12-27).
  expect(PRODUCT_APPLICATIONS.map(({ closed }) => closed)).toEqual([true, true, true]);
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
    "micael-pires-application-ban",
    "micael-pires-application-entry",
    "micael-pires-application-index",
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

test("a banned account still reads (and so exports) its folders, items and sharing, and is refused every other way", async () => {
  const banServer = await createTestServer();
  banServer.server.application = { ...banServer.server.application, identifier: ACCOUNT_APPLICATION.identifier };
  try {
    const prepared = (await prepareAccountSystem(banServer.server, {
      owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
      rules: preparedRules(),
      subApplications: PRODUCT_APPLICATIONS,
    }))!;
    const { server } = banServer;
    const { database } = server;
    const ways = ["folder", "item", "folder-member"].flatMap((actionIdentifier) =>
      (["read", "create", "write", "delete"] as const).map((way) => ({ actionIdentifier, way })),
    );
    const banned = await createTestAccount(database, "banned", {
      applicationIdentifier: ACCOUNT_APPLICATION.identifier,
    });
    const normal = await createTestAccount(database, "normal", {
      applicationIdentifier: ACCOUNT_APPLICATION.identifier,
    });
    // Let in while closed, as the owner would.
    for (const { rolePrefix } of PRODUCT_APPLICATIONS)
      for (const { accountId } of [banned, normal]) {
        const { id: roleId } = await database
          .selectFrom("role")
          .select("id")
          .where("identifier", "=", `${rolePrefix}-entry`)
          .executeTakeFirstOrThrow();
        await database.insertInto("account_role").values({ account_id: accountId, role_id: roleId }).execute();
      }
    // A permanent Ban (Illegal Content), as test-permanent-ban's.
    const rule = await database
      .selectFrom("rule")
      .select("id")
      .where("identifier", "=", "illegal-content")
      .executeTakeFirstOrThrow();
    await issuePunishment(server, {
      actorAccountId: prepared.ownerAccountId,
      ruleId: rule.id,
      accountId: banned.accountId,
    });
    for (const [account, isBanned] of [
      [banned, true],
      [normal, false],
    ] as const) {
      const { token } = await createAccess(database, {
        type: "human",
        accountId: account.accountId,
        applicationId: prepared.applicationId,
        authenticatedAt: new Date(),
      });
      const access = (await readAccess(database, { token, applicationIdentifier: ACCOUNT_APPLICATION.identifier }))!;
      for (const { identifier: applicationIdentifier } of PRODUCT_APPLICATIONS)
        expect(await mayEach(database, { access, applicationIdentifier, ways })).toEqual(
          ways.map(({ way }) =>
            !isBanned || way === "read" ? { allowed: true } : { allowed: false, reason: "prohibition" },
          ),
        );
    }
  } finally {
    await banServer.close();
  }
});

test("the seed sets up the Micael Pires Application with its three return addresses, the branch pattern off production only", async () => {
  const seedServer = await createTestServer();
  seedServer.server.application = { ...seedServer.server.application, identifier: ACCOUNT_APPLICATION.identifier };
  try {
    await prepareAccountSystem(seedServer.server, {
      owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
      rules: preparedRules(),
      previewAccounts: TEST_ACCOUNTS,
      subApplications: PRODUCT_APPLICATIONS,
    });
    const { database } = seedServer.server;
    const { id: applicationId } = await database
      .selectFrom("application")
      .select("id")
      .where("identifier", "=", "micael-pires-application-web-application")
      .executeTakeFirstOrThrow();
    const addresses = await database
      .selectFrom("application_address")
      .select("address")
      .where("application_id", "=", applicationId)
      .execute();
    expect(addresses.map(({ address }) => address).sort()).toEqual([
      "https://*.development.application.micaelpires.com/api/sign-in/complete",
      "https://application.micaelpires.com/api/sign-in/complete",
      "https://development.application.micaelpires.com/api/sign-in/complete",
    ]);
    const feature = "https://micael-pires-sign-in.development.application.micaelpires.com/api/sign-in/complete";
    expect(
      await isRegisteredReturnAddress(database, { applicationId, returnAddress: feature, environment: "preview" }),
    ).toBe(true);
    expect(
      await isRegisteredReturnAddress(database, { applicationId, returnAddress: feature, environment: "production" }),
    ).toBe(false);
  } finally {
    await seedServer.close();
  }
});
