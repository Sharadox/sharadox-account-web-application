import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { createApplication } from "@sharadox/account-web-library/application";
import { createRole } from "@sharadox/account-web-library/role";
import { isIndexRoleIdentifier } from "@sharadox/sharadox-account-web-application/server/index-role-check";

let testServer: TestServer;
beforeAll(async () => {
  testServer = await createTestServer();
});
afterAll(async () => testServer.close());

test("an Application's Index Role is the one its server marks, named after the Application, in any case", async () => {
  const { database } = testServer.server;
  const ana = await createTestAccount(database, "ana");
  const application = await createApplication(database, { ownerAccountId: ana.accountId, identifier: "ana-shop" });
  if (!application.created) throw new Error("The Application wasn't made.");
  const { applicationId } = application;
  await createRole(database, { actorAccountId: ana.accountId, applicationId, identifier: "staff" });
  expect(await isIndexRoleIdentifier(database, applicationId, "ana-shop-index")).toBe(true);
  expect(await isIndexRoleIdentifier(database, applicationId, "Ana-Shop-Index")).toBe(true);
  expect(await isIndexRoleIdentifier(database, applicationId, "staff")).toBe(false);
  // The old name of every Index Role is now nobody's.
  expect(await isIndexRoleIdentifier(database, applicationId, "index")).toBe(false);
  // An Application without an Index Role (an unknown one) has none to match.
  expect(await isIndexRoleIdentifier(database, "00000000-0000-7000-8000-000000000000", "ana-shop-index")).toBe(false);
});
