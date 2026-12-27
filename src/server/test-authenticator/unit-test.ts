import { afterEach, beforeEach, expect, test } from "vitest";
import { identifierValueIndex } from "@sharadox/account-web-library/identifier-value-field";
import { encodeBase32 } from "@sharadox/account-web-library/base-32";
import { listAuthenticationMethods } from "@sharadox/account-web-library/authentication-method";
import { verifyAuthenticatorApplication } from "@sharadox/account-web-library/authenticator-application-verify";
import { testAuthenticatorCode } from "@sharadox/account-web-library/test-authenticator-secret";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { ACCOUNT_APPLICATION } from "@sharadox/sharadox-web-library/content/account";
import { prepareAccountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import { DEVELOPMENT_DATABASE_ENDPOINT } from "@sharadox/sharadox-account-web-application/server/test-data-allowed";
import { prepareTestAuthenticatorApplications } from "@sharadox/sharadox-account-web-application/server/test-authenticator";

let testServer: TestServer;
beforeEach(async () => {
  testServer = await createTestServer();
  testServer.server.application = { ...testServer.server.application, identifier: ACCOUNT_APPLICATION.identifier };
});
afterEach(() => testServer.close());

const secrets = [
  `Sharadox:${encodeBase32(new TextEncoder().encode("12345678901234567890"))}`,
  `test-normal:${encodeBase32(new TextEncoder().encode("abcdefghijabcdefghij"))}`,
].join(",");
const deployed = {
  VERCEL: "1",
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "development",
  DATABASE_URL: `postgresql://user:password@${DEVELOPMENT_DATABASE_ENDPOINT}-pooler.c-2.us-east-1.aws.neon.tech/neondb`,
  ACCOUNT_OWNER_EMAIL: "administration@sharadox.com",
  TEST_AUTHENTICATOR_SECRETS: secrets,
};

/** The account of an Identifier, and its Authenticator Applications. */
async function authenticatorsOf(identifier: string) {
  const { account_id: accountId } = await testServer.server.database
    .selectFrom("identifier")
    .innerJoin("account_identifier", "account_identifier.identifier_id", "identifier.id")
    .select("account_identifier.account_id")
    .where("identifier.value_index", "=", await identifierValueIndex(testServer.server.keyring, identifier))
    .executeTakeFirstOrThrow();
  const { items } = await listAuthenticationMethods(testServer.server.database, {
    keyring: testServer.server.keyring,
    accountId,
  });
  return { accountId, methods: items.filter(({ type }) => type === "authenticator-application") };
}

test("the development seed gives the test accounts their Authenticator Application, whose codes an agent makes", async () => {
  await prepareAccountServer(testServer.server, deployed);
  for (const identifier of ["Sharadox", "test-normal"]) {
    const { accountId, methods } = await authenticatorsOf(identifier);
    expect(methods).toEqual([expect.objectContaining({ required: false })]);
    const now = Date.now();
    expect(
      await verifyAuthenticatorApplication(testServer.server, {
        accountId,
        authenticationMethodId: methods[0]!.id,
        code: testAuthenticatorCode(secrets, identifier, now),
        now,
      }),
    ).toEqual({ valid: true });
  }
  expect((await authenticatorsOf("test-temporary-ban")).methods).toEqual([]);
  await prepareAccountServer(testServer.server, deployed);
  expect((await authenticatorsOf("Sharadox")).methods).toHaveLength(1);
});

test.each([
  ["production", { VERCEL_ENV: "production" }],
  ["the index branch", { VERCEL_GIT_COMMIT_REF: "index" }],
  ["another database", { DATABASE_URL: "postgresql://user:password@ep-royal-night-bbdo6acc.aws.neon.tech/neondb" }],
  ["no secrets set", { TEST_AUTHENTICATOR_SECRETS: undefined }],
])("never on %s", async (_, change) => {
  await prepareAccountServer(testServer.server, deployed);
  await testServer.server.database.deleteFrom("authenticator_application").execute();
  expect(await prepareTestAuthenticatorApplications(testServer.server, { ...deployed, ...change })).toBeNull();
  expect(await testServer.server.database.selectFrom("authenticator_application").select("id").execute()).toEqual([]);
});
