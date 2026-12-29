import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { identifierValueIndex } from "@sharadox/account-web-library/identifier-value-field";
import type { AccountServer } from "@sharadox/account-web-library/account-server/type";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { setAvatar } from "@sharadox/account-web-library/avatar-set";
import { createTestImage } from "@sharadox/account-web-library/test-image";
import { ACCOUNT_APPLICATION } from "@sharadox/sharadox-web-library/content/account";
import { createTestAccount } from "@sharadox/account-web-library/test-account";

const shared = vi.hoisted(() => ({
  testServer: undefined as unknown as TestServer,
  tags: [] as string[],
  forgotten: 0,
}));
vi.mock("next/cache", () => ({ revalidateTag: (tag: string) => void shared.tags.push(tag) }));
vi.mock("@sharadox/sharadox-account-web-application/server/access-cookie", () => ({
  forgetEveryAccessToken: async () => void (shared.forgotten += 1),
}));
vi.mock("@sharadox/sharadox-account-web-application/server/account-server", async (actual) => ({
  ...(await actual<object>()),
  accountServer: async () => shared.testServer.server,
}));
const { DEVELOPMENT_DATABASE_ENDPOINT, resetTestData, respondTestDataReset } =
  await import("@sharadox/sharadox-account-web-application/server/test-data-reset");
const { prepareAccountServer } = await import("@sharadox/sharadox-account-web-application/server/account-server");

beforeEach(async () => {
  shared.testServer = await createTestServer();
  // Sharadox's account site.
  shared.testServer.server.application = {
    ...shared.testServer.server.application,
    identifier: ACCOUNT_APPLICATION.identifier,
  };
});
afterEach(() => shared.testServer.close());

const development = `postgresql://user:password@${DEVELOPMENT_DATABASE_ENDPOINT}-pooler.c-2.us-east-1.aws.neon.tech/neondb`;
const production = "postgresql://user:password@ep-royal-night-bbdo6acc-pooler.c-2.us-east-1.aws.neon.tech/neondb";
const deployed = {
  VERCEL: "1",
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "development",
  DATABASE_URL: development,
  ACCOUNT_OWNER_EMAIL: "administration@sharadox.com",
};

/** The account of an Identifier, found by its blind index (Identifiers are encrypted on the server). */
async function accountIdOf(server: AccountServer, identifier: string): Promise<string> {
  const { account_id } = await server.database
    .selectFrom("account_identifier")
    .innerJoin("identifier", "identifier.id", "account_identifier.identifier_id")
    .select("account_identifier.account_id")
    .where("identifier.value_index", "=", await identifierValueIndex(server.keyring, identifier))
    .executeTakeFirstOrThrow();
  return account_id;
}

test("refused on production or another database: nothing is touched", async () => {
  await prepareAccountServer(shared.testServer.server, deployed);
  for (const environment of [
    { ...deployed, VERCEL_ENV: "production" },
    { ...deployed, DATABASE_URL: production },
  ])
    expect(await resetTestData(environment)).toEqual({ status: "refused", reason: "environment" });
  expect(await shared.testServer.server.database.selectFrom("account").select("id").execute()).toHaveLength(5);
});

test("everything made since goes, and the seed is back: the owner and the test accounts, their Bans and Review", async () => {
  const { server } = shared.testServer;
  await prepareAccountServer(server, deployed);
  const owner = { id: await accountIdOf(server, "Sharadox") };
  await setAvatar(server, { accountId: owner.id, bytes: await createTestImage("png"), contentType: "image/png" });
  await server.database
    .deleteFrom("account")
    .where("id", "=", await accountIdOf(server, "test-normal"))
    .execute();
  expect(await resetTestData(deployed)).toEqual({
    status: "done",
    accounts: ["Sharadox", "test-normal", "test-temporary-ban", "test-permanent-ban", "test-punishment-review"],
  });
  expect(server.fileStorage.objects.size).toBe(0);
  expect(await server.database.selectFrom("issued_punishment").select("id").execute()).toHaveLength(3);
  expect(await server.database.selectFrom("punishment_review").select("id").execute()).toHaveLength(1);
  expect(await server.database.selectFrom("account").where("id", "=", owner.id).select("id").execute()).toEqual([]);
});

test("after a reset the seed lets the owner and the test accounts into the closed products again, no one else", async () => {
  const { server } = shared.testServer;
  await prepareAccountServer(server, deployed);
  expect(await resetTestData(deployed)).toMatchObject({ status: "done" });
  const later = await createTestAccount(server.database, "later-account");
  const holders = await server.database
    .selectFrom("account_role")
    .innerJoin("role", "role.id", "account_role.role_id")
    .select(["role.identifier", "account_role.account_id"])
    .where("role.identifier", "in", ["calendar-entry", "credentials-entry", "micael-pires-application-entry"])
    .execute();
  const seeded = await Promise.all(
    ["Sharadox", "test-normal", "test-temporary-ban", "test-permanent-ban", "test-punishment-review"].map(
      (identifier) => accountIdOf(server, identifier),
    ),
  );
  for (const role of ["calendar-entry", "credentials-entry", "micael-pires-application-entry"])
    expect(
      holders
        .filter(({ identifier }) => identifier === role)
        .map(({ account_id }) => account_id)
        .sort(),
    ).toEqual([...seeded].sort());
  expect(holders.map(({ account_id }) => account_id)).not.toContain(later.accountId);
  expect(await server.database.selectFrom("application_closed").select("id").execute()).toHaveLength(3);
});

test("a file whose object won't go: refused, the rows kept", async () => {
  const { server } = shared.testServer;
  await prepareAccountServer(server, deployed);
  const owner = { id: await accountIdOf(server, "Sharadox") };
  await setAvatar(server, { accountId: owner.id, bytes: await createTestImage("png"), contentType: "image/png" });
  server.fileStorage.remove = async () => {};
  expect(await resetTestData(deployed)).toEqual({ status: "refused", reason: "file-storage" });
  expect(await server.database.selectFrom("account").select("id").execute()).toHaveLength(5);
});

test("the route's answer: 200 with the accounts back, every cached account read cleared, this browser signed out; else 403", async () => {
  await prepareAccountServer(shared.testServer.server, deployed);
  const refused = await respondTestDataReset({ ...deployed, VERCEL_ENV: "production" });
  expect(refused.status).toBe(403);
  expect(await refused.json()).toEqual({ status: "refused", reason: "environment" });
  expect(shared.tags).toEqual([]);
  expect(shared.forgotten).toBe(0);
  const done = await respondTestDataReset(deployed);
  expect(done.status).toBe(200);
  expect(done.headers.get("cache-control")).toBe("no-store");
  expect(await done.json()).toMatchObject({ status: "done", accounts: expect.arrayContaining(["Sharadox"]) });
  expect(shared.tags).toEqual(["account", "rules"]);
  expect(shared.forgotten).toBe(1);
});
