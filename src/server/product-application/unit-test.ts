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

test("the shared declarations of sharadox-web-library, Calendar's with its event reminder", () => {
  expect(PRODUCT_APPLICATIONS).toEqual([
    { ...CALENDAR_APPLICATION, communications: [EVENT_REMINDER] },
    CREDENTIALS_APPLICATION,
  ]);
});

test("set up with the account system: their Index and Ban Roles, the Index Role given to every account", async () => {
  const previewAccount = { name: "Test Account", identifier: "test-normal", email: "test@example.com" };
  const prepared = await prepareAccountSystem(testServer.server, {
    owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
    rules: preparedRules(),
    previewAccounts: [previewAccount],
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
    "calendar-index",
    "credentials-ban",
    "credentials-index",
  ]);
  const given = await database
    .selectFrom("account_role")
    .innerJoin("role", "role.id", "account_role.role_id")
    .select(["account_role.account_id", "role.identifier"])
    .where("role.identifier", "in", ["calendar-index", "credentials-index"])
    .execute();
  const accounts = await database.selectFrom("account").select("id").execute();
  expect(accounts.length).toBe(2);
  for (const { id } of accounts)
    expect(
      given
        .filter((row) => row.account_id === id)
        .map((row) => row.identifier)
        .sort(),
    ).toEqual(["calendar-index", "credentials-index"]);
});
