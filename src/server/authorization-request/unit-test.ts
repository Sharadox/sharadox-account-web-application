import { afterEach, expect, test, vi } from "vitest";
import { prepareAccountSystem } from "@sharadox/account-web-library/account-prepare";
import { createAccess } from "@sharadox/account-web-library/access-create";
import { readAccess } from "@sharadox/account-web-library/access-read";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { createApplication } from "@sharadox/account-web-library/application";
import { addApplicationAddress } from "@sharadox/account-web-library/application-address";
import { codeChallenge } from "@sharadox/account-web-library/code-challenge";
import {
  authorize,
  isKnownRequest,
  parseAuthorizationRequest,
  refusalAddress,
} from "@sharadox/sharadox-account-web-application/server/authorization-request";

test("the request in the address, or null", () => {
  expect(
    parseAuthorizationRequest({
      client_id: "shop",
      redirect_uri: "https://shop.example.com/back",
      code_challenge: "c",
    }),
  ).toEqual({
    applicationIdentifier: "shop",
    returnAddress: "https://shop.example.com/back",
    codeChallenge: "c",
    codeChallengeMethod: "S256",
    state: null,
  });
  expect(
    parseAuthorizationRequest({
      client_id: ["shop"],
      redirect_uri: "https://a",
      code_challenge: "c",
      code_challenge_method: "plain",
      state: "s",
      response_type: "code",
    }),
  ).toMatchObject({ codeChallengeMethod: "plain", state: "s" });
  expect(parseAuthorizationRequest({ client_id: "shop" })).toBeNull();
  expect(
    parseAuthorizationRequest({
      client_id: "shop",
      redirect_uri: "https://a",
      code_challenge: "c",
      response_type: "token",
    }),
  ).toBeNull();
});

test("only a registered address; Continue gives a code (made acting as the account), Cancel says no", async () => {
  const { server, close } = await createTestServer();
  const site = (await prepareAccountSystem(server, {
    owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
    rules: [],
  }))!;
  const { accountId } = await createTestAccount(server.database, "ana", {
    applicationIdentifier: server.application.identifier,
  });
  const { token } = await createAccess(server.database, {
    type: "application",
    accountId,
    applicationId: site.applicationId,
  });
  const access = (await readAccess(server.database, { token, applicationIdentifier: server.application.identifier }))!;
  const created = await createApplication(server.database, { ownerAccountId: accountId, identifier: "shop" });
  const applicationId = created.created ? created.applicationId : "";
  await addApplicationAddress(server.database, {
    actorAccountId: accountId,
    applicationId,
    address: "https://shop.example.com/back",
  });
  const request = {
    applicationIdentifier: "shop",
    returnAddress: "https://shop.example.com/back",
    codeChallenge: await codeChallenge("a-verifier-long-enough-to-be-a-real-one-0123456789"),
    codeChallengeMethod: "S256",
    state: "xyz",
  };
  expect(await isKnownRequest(server, request)).toBe(true);
  expect(await isKnownRequest(server, { ...request, returnAddress: "https://elsewhere.example" })).toBe(false);
  expect(await isKnownRequest(server, { ...request, applicationIdentifier: "nothing" })).toBe(false);
  const answer = await authorize(server, { access, request });
  expect(answer).toMatchObject({ status: "leave" });
  const address = new URL((answer as { address: string }).address);
  expect(address.searchParams.get("code")).toBeTruthy();
  expect(address.searchParams.get("state")).toBe("xyz");
  const acting = await server.database
    .selectFrom("application_account")
    .select("id")
    .where("account_id", "=", accountId)
    .where("application_id", "=", site.applicationId)
    .executeTakeFirstOrThrow();
  expect(await server.database.selectFrom("authorization_code").select("created_by").execute()).toEqual([
    { created_by: acting.id },
  ]);
  expect(await authorize(server, { access, request: { ...request, codeChallengeMethod: "plain" } })).toMatchObject({
    reason: expect.any(String),
  });
  expect(refusalAddress({ ...request, state: null })).toBe("https://shop.example.com/back?error=access_denied");
  await close();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

/** An Application `shop` with an exact address and a branch pattern, and a signed-in Access on the site. */
async function preparePatternApplication() {
  const { server, close } = await createTestServer();
  const site = (await prepareAccountSystem(server, {
    owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
    rules: [],
  }))!;
  const { accountId } = await createTestAccount(server.database, "ana", {
    applicationIdentifier: server.application.identifier,
  });
  const { token } = await createAccess(server.database, {
    type: "application",
    accountId,
    applicationId: site.applicationId,
  });
  const access = (await readAccess(server.database, { token, applicationIdentifier: server.application.identifier }))!;
  const created = await createApplication(server.database, { ownerAccountId: accountId, identifier: "shop" });
  const applicationId = created.created ? created.applicationId : "";
  for (const address of [
    "https://development.application.example.com/api/sign-in/complete",
    "https://*.development.application.example.com/api/sign-in/complete",
  ])
    expect(
      await addApplicationAddress(server.database, { actorAccountId: accountId, applicationId, address }),
    ).toMatchObject({
      added: true,
    });
  const request = {
    applicationIdentifier: "shop",
    returnAddress: "https://development.application.example.com/api/sign-in/complete",
    codeChallenge: await codeChallenge("a-verifier-long-enough-to-be-a-real-one-0123456789"),
    codeChallengeMethod: "S256",
    state: null,
  };
  return { server, close, access, request };
}

const FEATURE_ADDRESS = "https://micael-pires-sign-in.development.application.example.com/api/sign-in/complete";

test("an exact return address is known and given a code on every deployment", async () => {
  const { server, close, access, request } = await preparePatternApplication();
  for (const environment of ["production", "preview", "development"] as const) {
    expect(await isKnownRequest(server, request, environment)).toBe(true);
    expect(await authorize(server, { access, request, environment })).toMatchObject({ status: "leave" });
  }
  await close();
});

test("a branch pattern's address is known off production only, and production gives it no code", async () => {
  const { server, close, access, request } = await preparePatternApplication();
  const feature = { ...request, returnAddress: FEATURE_ADDRESS };
  for (const environment of ["preview", "development"] as const) {
    expect(await isKnownRequest(server, feature, environment)).toBe(true);
    const answer = await authorize(server, { access, request: feature, environment });
    expect(answer).toMatchObject({ status: "leave" });
    expect(new URL((answer as { address: string }).address).origin).toBe(new URL(FEATURE_ADDRESS).origin);
  }
  expect(await isKnownRequest(server, feature, "production")).toBe(false);
  expect(await authorize(server, { access, request: feature, environment: "production" })).toMatchObject({
    reason: expect.any(String),
  });
  await close();
});

test("another host, another domain and index are never a branch pattern's address", async () => {
  const { server, close, request } = await preparePatternApplication();
  for (const returnAddress of [
    "https://feature.development.account.example.com/api/sign-in/complete",
    "https://feature.development.application.example.org/api/sign-in/complete",
    "https://feature.development.application.example.com.evil.com/api/sign-in/complete",
    "https://index.development.application.example.com/api/sign-in/complete",
    "https://feature.development.application.example.com/api/sign-in/other",
  ])
    for (const environment of ["production", "preview", "development"] as const)
      expect(await isKnownRequest(server, { ...request, returnAddress }, environment)).toBe(false);
  await close();
});

test("the environment is the site's own deployment's when not given (production refuses patterns)", async () => {
  const { server, close, access, request } = await preparePatternApplication();
  const feature = { ...request, returnAddress: FEATURE_ADDRESS };
  vi.stubEnv("VERCEL_ENV", "production");
  expect(await isKnownRequest(server, feature)).toBe(false);
  expect(await authorize(server, { access, request: feature })).toMatchObject({ reason: expect.any(String) });
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(await isKnownRequest(server, feature)).toBe(true);
  expect(await authorize(server, { access, request: feature })).toMatchObject({ status: "leave" });
  await close();
});
