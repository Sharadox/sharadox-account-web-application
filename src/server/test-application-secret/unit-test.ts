import { afterEach, beforeEach, expect, test } from "vitest";
import { handleApplicationTokenRequest } from "@sharadox/account-web-library/application-token-endpoint";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { ACCOUNT_APPLICATION } from "@sharadox/sharadox-web-library/content/account";
import { CALENDAR_APPLICATION } from "@sharadox/sharadox-web-library/content/product-application";
import { prepareAccountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import { DEVELOPMENT_DATABASE_ENDPOINT } from "@sharadox/sharadox-account-web-application/server/test-data-allowed";
import { prepareTestApplicationSecretSeed } from "@sharadox/sharadox-account-web-application/server/test-application-secret";

let testServer: TestServer;
beforeEach(async () => {
  testServer = await createTestServer();
  testServer.server.application = { ...testServer.server.application, identifier: ACCOUNT_APPLICATION.identifier };
});
afterEach(() => testServer.close());

const CALENDAR = CALENDAR_APPLICATION.identifier;
const SECRET = "calendar-secret-0123456789abcdefghijklmnop";
const deployed = {
  VERCEL: "1",
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "development",
  DATABASE_URL: `postgresql://user:password@${DEVELOPMENT_DATABASE_ENDPOINT}-pooler.c-2.us-east-1.aws.neon.tech/neondb`,
  ACCOUNT_OWNER_EMAIL: "administration@sharadox.com",
  TEST_APPLICATION_SECRETS: JSON.stringify([{ identifier: CALENDAR, secret: SECRET }]),
};

/** Sharadox Calendar's client_credentials request to this site's token route, with a secret. */
const clientCredentials = (secret: string) =>
  handleApplicationTokenRequest(
    testServer.server,
    new Request("https://development.account.sharadox.com/api/oauth/token", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        authorization: `Basic ${Buffer.from(`${CALENDAR}:${secret}`).toString("base64")}`,
      },
      body: "grant_type=client_credentials",
    }),
    { clientAddress: "203.0.113.7" },
  );

test("the development seed gives Sharadox Calendar its known secret, which client_credentials take, and only it", async () => {
  expect(CALENDAR).toBe("sharadox-calendar-web-application");
  await prepareAccountServer(testServer.server, deployed);
  const accepted = await clientCredentials(SECRET);
  expect(accepted.status).toBe(200);
  expect(await accepted.json()).toMatchObject({ token_type: "Bearer" });
  const refused = await clientCredentials(`${SECRET}-wrong`);
  expect(refused.status).toBe(401);
  // The seed again (every start, every reset) keeps it.
  await prepareAccountServer(testServer.server, deployed);
  expect((await clientCredentials(SECRET)).status).toBe(200);
});

test.each([
  ["production", { VERCEL_ENV: "production" }],
  ["the index branch", { VERCEL_GIT_COMMIT_REF: "index" }],
  ["another database", { DATABASE_URL: "postgresql://user:password@ep-royal-night-bbdo6acc.aws.neon.tech/neondb" }],
  ["no secrets set", { TEST_APPLICATION_SECRETS: undefined }],
])("never on %s", async (_, change) => {
  await prepareAccountServer(testServer.server, deployed);
  await testServer.server.database.deleteFrom("application_secret").execute();
  expect(await prepareTestApplicationSecretSeed(testServer.server, { ...deployed, ...change })).toBeNull();
  expect(await testServer.server.database.selectFrom("application_secret").select("id").execute()).toEqual([]);
});

test("a malformed variable stops the seed without its value", async () => {
  const malformed = `[{"identifier":"${CALENDAR}","secret":"${SECRET}"`;
  const message = await prepareTestApplicationSecretSeed(testServer.server, {
    ...deployed,
    TEST_APPLICATION_SECRETS: malformed,
  }).then(
    () => "",
    (error: Error) => error.message,
  );
  expect(message).toMatch(/^TEST_APPLICATION_SECRETS: /);
  expect(message).not.toContain(SECRET);
});
