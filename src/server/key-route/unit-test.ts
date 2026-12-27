// @vitest-environment node
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { prepareAccountSystem } from "@sharadox/account-web-library/account-prepare";
import { createAccess } from "@sharadox/account-web-library/access-create";
import { KEY_ROUTE_PATHS } from "@sharadox/account-web-library/key-route-answer";
import { preparedRules } from "@sharadox/sharadox-web-library/content/account-rule";
import { setUpSubApplication } from "@sharadox/account-web-library/sub-application-set-up";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { CALENDAR_APPLICATION } from "@sharadox/sharadox-web-library/content/product-application";
import { KEY_ROUTE_PREFIXES, answerSiteKeyRoute } from "@sharadox/sharadox-account-web-application/server/key-route";

// The site's own server, when a route gives none.
const shared = vi.hoisted(() => ({ server: undefined as unknown }));
vi.mock("@sharadox/sharadox-account-web-application/server/account-server", () => ({
  accountServer: async () => shared.server,
}));

let testServer: TestServer;
let token: string;
beforeAll(async () => {
  testServer = await createTestServer();
  shared.server = testServer.server;
  const prepared = await prepareAccountSystem(testServer.server, {
    owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
    rules: preparedRules(),
  });
  ({ token } = await createAccess(testServer.server.database, {
    type: "human",
    accountId: prepared!.ownerAccountId,
    applicationId: prepared!.applicationId,
  }));
});
afterAll(async () => testServer.close());
afterEach(() => vi.unstubAllEnvs());

const READ = "https://development.account.sharadox.com/api/account/key/read";
const ask = (origin: string | null, cookie = `__Secure-development-access=${token}`) =>
  answerSiteKeyRoute(
    new Request(READ, { headers: { cookie, ...(origin ? { origin } : {}) } }),
    ["account", "key", "read"],
    testServer.server,
  );

test("a product on the same branch reads the account's keys with the browser's cookies, CORS for it alone", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "development");
  const answer = await ask("https://development.calendar.sharadox.com");
  expect(answer.status).toBe(200);
  expect(answer.headers.get("access-control-allow-origin")).toBe("https://development.calendar.sharadox.com");
  expect(answer.headers.get("access-control-allow-credentials")).toBe("true");
  expect(await answer.json()).toMatchObject({ status: "done", result: { key: null } });
  const credentials = await ask("https://development.credentials.sharadox.com");
  expect(credentials.status).toBe(200);
  // A route gives no server: the site's own.
  const own = await answerSiteKeyRoute(
    new Request(READ, {
      headers: { cookie: `__Secure-development-access=${token}`, origin: "https://development.account.sharadox.com" },
    }),
    ["account", "key", "read"],
  );
  expect(own.status).toBe(200);
});

test("a foreign origin, another branch's product or production's is refused, with no CORS", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "development");
  for (const origin of [
    "https://evil.example",
    "https://calendar.sharadox.com",
    "https://other.development.calendar.sharadox.com",
  ]) {
    // A change with the cookie is refused outright; a read answers without CORS, so the browser shows that page nothing.
    const change = await answerSiteKeyRoute(
      new Request("https://development.account.sharadox.com/api/account/key/device-share/create", {
        method: "POST",
        headers: { cookie: `__Secure-development-access=${token}`, origin, "content-type": "text/plain" },
        body: JSON.stringify({ share: "a-share" }),
      }),
      ["account", "key", "device-share", "create"],
      testServer.server,
    );
    expect(change.status).toBe(403);
    expect(change.headers.get("access-control-allow-origin")).toBeNull();
    expect((await ask(origin)).headers.get("access-control-allow-origin")).toBeNull();
  }
  // Production never trusts a preview's product.
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "index");
  const preview = await ask("https://development.calendar.sharadox.com", `__Secure-access=${token}`);
  expect(preview.headers.get("access-control-allow-origin")).toBeNull();
  const production = await ask("https://calendar.sharadox.com", `__Secure-access=${token}`);
  expect(production.headers.get("access-control-allow-origin")).toBe("https://calendar.sharadox.com");
});

test("a passkey route of the site refuses a change from a foreign origin with the cookie", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "development");
  const start = (origin: string) =>
    answerSiteKeyRoute(
      new Request("https://development.account.sharadox.com/api/passkey/registration/start", {
        method: "POST",
        headers: { cookie: `__Secure-development-access=${token}`, origin, "content-type": "text/plain" },
        body: "{}",
      }),
      ["passkey", "registration", "start"],
      testServer.server,
    );
  expect((await start("https://evil.example")).status).toBe(403);
  // From the site itself the route is reached (the passkey Action then asks for a recent Authentication).
  expect(await (await start("https://development.account.sharadox.com")).json()).toEqual({
    status: "refused",
    reason: "authentication",
  });
});

test("the cookies are this environment's own: production's cookie means nothing on a preview", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "development");
  expect((await ask("https://development.calendar.sharadox.com", `__Secure-access=${token}`)).status).toBe(401);
});

test("Sharadox Calendar is closed: a key of an account not let in gets 403 closed on a product key route", async () => {
  const { database } = testServer.server;
  await setUpSubApplication(testServer.server, {
    ...CALENDAR_APPLICATION,
    parentIdentifier: testServer.server.application.identifier,
  });
  const calendar = await database
    .selectFrom("application")
    .select("id")
    .where("identifier", "=", CALENDAR_APPLICATION.identifier)
    .executeTakeFirstOrThrow();
  const owner = await database
    .selectFrom("application")
    .select("owner_account_id")
    .where("id", "=", calendar.id)
    .executeTakeFirstOrThrow();
  // A key of the product's (made before it was closed, or by hand): the account was never let in.
  const later = await createTestAccount(database, "later-account");
  const keyOf = async (accountId: string) =>
    (await createAccess(database, { type: "artificial-intelligence", accountId, applicationId: calendar.id })).token;
  const read = (bearer: string) =>
    answerSiteKeyRoute(
      new Request("https://development.account.sharadox.com/api/account/public-key/read", {
        headers: { authorization: `Bearer ${bearer}` },
      }),
      ["account", "public-key", "read"],
      testServer.server,
    );
  const refused = await read(await keyOf(later.accountId));
  expect(refused.status).toBe(403);
  expect(await refused.json()).toEqual({ status: "refused", reason: "closed" });
  // The owner holds the entry Role: let in.
  expect((await read(await keyOf(owner.owner_account_id))).status).toBe(200);
});

test("every key route is mounted under one of the site's catch-all routes", () => {
  for (const path of KEY_ROUTE_PATHS)
    expect(KEY_ROUTE_PREFIXES.some((prefix) => path.startsWith(`${prefix}/`))).toBe(true);
  for (const prefix of KEY_ROUTE_PREFIXES)
    expect(readdirSync(join("src/app/api", prefix, "[...path]"))).toContain("route.ts");
});
