import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { createAccess } from "@sharadox/account-web-library/access-create";
import { readAccess } from "@sharadox/account-web-library/access-read";
import { prepareAccountSystem } from "@sharadox/account-web-library/account-prepare";
import { issuePunishment } from "@sharadox/account-web-library/punishment-issue";
import { liftPunishment } from "@sharadox/account-web-library/punishment-lift";
import { mayReadAccount } from "@sharadox/sharadox-account-web-application/server/account-read-check";

let testServer: TestServer;
afterAll(async () => testServer.close());
beforeAll(async () => {
  testServer = await createTestServer();
});

test("an account may read itself unless one of its Roles prohibits it, as the Ban Role does", async () => {
  const { server } = testServer;
  const site = (await prepareAccountSystem(server, {
    owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
    rules: [{ identifier: "spam", punishments: [{ identifier: "ban", seconds: null }] }],
  }))!;
  const zoe = await createTestAccount(server.database, "zoe", { applicationIdentifier: server.application.identifier });
  const { token } = await createAccess(server.database, {
    type: "application",
    accountId: zoe.accountId,
    applicationId: site.applicationId,
  });
  const access = async () =>
    (await readAccess(server.database, { token, applicationIdentifier: server.application.identifier }))!;
  expect(await mayReadAccount(server, await access())).toEqual({ allowed: true });
  const rule = await server.database.selectFrom("rule").select("id").executeTakeFirstOrThrow();
  const issued = await issuePunishment(server, {
    actorAccountId: site.ownerAccountId,
    ruleId: rule.id,
    accountId: zoe.accountId,
  });
  expect(await mayReadAccount(server, await access())).toEqual({ allowed: false, reason: "prohibition" });
  await liftPunishment(server, {
    actorAccountId: site.ownerAccountId,
    issuedPunishmentId: issued.issued ? issued.punishments[0]!.issuedPunishmentId : "",
  });
  expect(await mayReadAccount(server, await access())).toEqual({ allowed: true });
});
