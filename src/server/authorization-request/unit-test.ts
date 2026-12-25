import { expect, test } from "vitest";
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
