import { afterEach, expect, test } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { createAccess } from "@sharadox/account-web-library/access-create";
import { createApplication } from "@sharadox/account-web-library/application";
import { defineAction } from "@sharadox/account-web-library/action";
import { createRole } from "@sharadox/account-web-library/role";
import { createPunishment } from "@sharadox/account-web-library/punishment";
import { defineRule } from "@sharadox/account-web-library/rule";
import {
  ACCOUNT_QUOTAS,
  accountRowCount,
  withinQuota,
} from "@sharadox/sharadox-account-web-application/server/account-quota";

let testServer: TestServer | undefined;
afterEach(async () => testServer?.close());

test("small maxima for every kind of row an account creates", () => {
  expect(ACCOUNT_QUOTAS).toEqual({
    accesses: 50,
    applications: 5,
    actions: 100,
    rules: 50,
    emails: 5,
    authenticatorApplications: 5,
  });
});

test("counts each kind of row an account holds, and says whether one more fits", async () => {
  testServer = await createTestServer();
  const { database } = testServer.server;
  const { accountId } = await createTestAccount(database, "ana");
  const other = await createTestAccount(database, "rui");
  const count = (kind: keyof typeof ACCOUNT_QUOTAS) => accountRowCount(database, { accountId, kind });
  expect(await count("emails")).toBe(1);
  expect(await count("authenticatorApplications")).toBe(0);
  expect(await count("accesses")).toBe(0);
  const application = await createApplication(database, { ownerAccountId: accountId, identifier: "shop" });
  if (!application.created) throw new Error("no application");
  const { applicationId } = application;
  await createAccess(database, { type: "application", accountId, applicationId });
  await createAccess(database, { type: "application", accountId: other.accountId, applicationId });
  expect(await count("accesses")).toBe(1);
  const actor = { actorAccountId: accountId, applicationId };
  await defineAction(database, { ...actor, identifier: "order", ways: { read: { requiresAuthentication: false } } });
  await createRole(database, { ...actor, identifier: "staff" });
  await createPunishment(database, { ...actor, identifier: "mute" });
  await defineRule(database, { ...actor, identifier: "spam", punishments: [] });
  expect(await count("applications")).toBe(1);
  expect(await count("actions")).toBe(1);
  expect(await count("rules")).toBe(1);
  expect(await withinQuota(database, { accountId, kind: "applications" })).toBe(true);
  for (const identifier of ["a", "b", "c", "d"])
    await createApplication(database, { ownerAccountId: accountId, identifier });
  expect(await withinQuota(database, { accountId, kind: "applications" })).toBe(false);
});
