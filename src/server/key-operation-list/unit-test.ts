import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { prepareAccountSystem } from "@sharadox/account-web-library/account-prepare";
import { createAccess } from "@sharadox/account-web-library/access-create";
import { readAccess } from "@sharadox/account-web-library/access-read";
import type { Access } from "@sharadox/account-web-library/access-read/type";
import { createTestPasskey } from "@sharadox/account-web-library/test-passkey";
import { TEST_ACCOUNT_KEY, TEST_ACCOUNT_SETUP } from "@sharadox/account-web-library/test-account-key";
import { preparedRules } from "@sharadox/sharadox-web-library/content/account-rule";
import { runAccountOperation } from "@sharadox/sharadox-account-web-application/server/account-operation";
import { KEY_OPERATIONS } from "@sharadox/sharadox-account-web-application/server/key-operation-list";

let testServer: TestServer;
let recent: Access;
let stale: Access;
let clock = Date.now();

beforeAll(async () => {
  testServer = await createTestServer();
  const prepared = (await prepareAccountSystem(testServer.server, {
    owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
    rules: preparedRules(),
  }))!;
  const accessOf = async (authenticatedAt: Date | null) => {
    const { token } = await createAccess(testServer.server.database, {
      type: "human",
      accountId: prepared.ownerAccountId,
      applicationId: prepared.applicationId,
      authenticatedAt,
      now: clock,
    });
    return (await readAccess(testServer.server.database, {
      token,
      applicationIdentifier: testServer.server.application.identifier,
      now: clock,
    }))!;
  };
  recent = await accessOf(new Date(clock));
  stale = await accessOf(null);
});
afterAll(async () => testServer.close());

type Result = Record<string, unknown> & { status: string };
const call = async (name: string, input: unknown, access: Access | null = recent) =>
  (
    await runAccountOperation(KEY_OPERATIONS, name, input, {
      server: testServer.server,
      access,
      clientAddress: "203.0.113.9",
      language: "en",
      later: () => {},
      now: (clock += 1_000),
    })
  ).result as Result;

test("a passkey added, the account's keys set up and opened by it, then the passkey deleted", async () => {
  const passkey = createTestPasskey();
  const started = await call("passkey-registration-start", {});
  expect(started).toMatchObject({ status: "done", options: { challenge: expect.any(String) } });
  const challenge = (started.options as { challenge: string }).challenge;
  const added = await call("passkey-registration-complete", {
    response: passkey.register(challenge, { prf: { enabled: true } }),
    required: false,
  });
  expect(added).toEqual({
    status: "done",
    authenticationMethodId: expect.any(String),
    passkeyId: expect.any(String),
    prf: true,
  });
  const { authenticationMethodId, passkeyId } = added as unknown as {
    authenticationMethodId: string;
    passkeyId: string;
  };
  // The same answer twice: its challenge is spent.
  expect(
    await call("passkey-registration-complete", { response: passkey.register(challenge), required: false }),
  ).toMatchObject({ status: "refused" });

  expect(await call("account-key-read", {})).toEqual({ status: "done", key: null });
  expect(await call("account-key-create", TEST_ACCOUNT_SETUP)).toEqual({
    status: "done",
    accountKeyId: expect.any(String),
    generation: 1,
  });
  expect(await call("account-key-create", TEST_ACCOUNT_SETUP)).toEqual({ status: "refused", reason: "exists" });
  // Run acting as the caller (the library runs them in the caller's transaction): the rows record who made them.
  const { database } = testServer.server;
  for (const table of ["passkey", "account_key"] as const)
    expect((await database.selectFrom(table).select("created_by").executeTakeFirstOrThrow()).created_by).toEqual(
      expect.any(String),
    );
  expect(
    await call("account-key-passkey-wrap-add", {
      passkeyId,
      salt: TEST_ACCOUNT_KEY.salt,
      wrappedKey: TEST_ACCOUNT_KEY.wrappedKey,
    }),
  ).toEqual({ status: "done" });
  expect(await call("account-key-recovery-set", { wrappedKey: TEST_ACCOUNT_KEY.recoveryWrappedKey })).toEqual({
    status: "done",
  });
  expect(await call("account-key-read", {})).toMatchObject({
    key: { generation: 1, passkeyWraps: [{ passkeyId, salt: TEST_ACCOUNT_KEY.salt }] },
  });

  const unlock = await call("passkey-unlock-start", { passkeyId });
  expect(unlock).toMatchObject({ status: "done", options: { challenge: expect.any(String) } });
  const response = passkey.authenticate((unlock.options as { challenge: string }).challenge);
  expect(await call("passkey-unlock-verify", { response })).toEqual({ status: "done", passkeyId });
  expect(await call("passkey-unlock-verify", { response })).toEqual({ status: "refused", reason: "passkey" });

  expect(await call("passkey-delete", { authenticationMethodId })).toEqual({ status: "done" });
  expect(await call("passkey-delete", { authenticationMethodId })).toEqual({ status: "refused", reason: "none" });
  expect(await call("passkey-unlock-start", {})).toEqual({ status: "refused", reason: "passkey" });
});

test("adding or deleting a passkey asks for a recent Authentication; nothing without an Access; input checked", async () => {
  expect(await call("passkey-registration-start", {}, stale)).toEqual({ status: "refused", reason: "authentication" });
  expect(await call("passkey-delete", { authenticationMethodId: crypto.randomUUID() }, stale)).toEqual({
    status: "refused",
    reason: "authentication",
  });
  expect(await call("account-key-read", {}, null)).toEqual({ status: "refused", reason: "access" });
  expect(await call("account-key-create", { encryptionPublicKey: 1 })).toEqual({ status: "refused", reason: "input" });
  expect(await call("account-key-recovery-set", { wrappedKey: "not-a-wrap" })).toMatchObject({ status: "refused" });
  expect(
    await call("account-key-passkey-wrap-add", { passkeyId: crypto.randomUUID(), salt: "x", wrappedKey: "y" }),
  ).toMatchObject({ status: "refused" });
});

test("without a relying party, no passkey can be added", async () => {
  const { relyingParty } = testServer.server;
  delete testServer.server.relyingParty;
  try {
    expect(await call("passkey-registration-start", {})).toEqual({ status: "refused", reason: "passkey" });
    expect(await call("passkey-registration-complete", { response: {}, required: false })).toEqual({
      status: "refused",
      reason: "passkey",
    });
  } finally {
    testServer.server.relyingParty = relyingParty;
  }
});

test("each is named object then verb, served for agents at the key route of its path", () => {
  expect(KEY_OPERATIONS.map(({ name, path }) => [name, path])).toEqual([
    ["passkey-registration-start", "passkey/registration/start"],
    ["passkey-registration-complete", "passkey/registration/complete"],
    ["passkey-delete", "passkey/delete"],
    ["account-key-read", "account/key/read"],
    ["account-key-create", "account/key/create"],
    ["account-key-recovery-set", "account/key/recovery/set"],
    ["account-key-passkey-wrap-add", "account/key/wrap/add"],
    ["passkey-unlock-start", "account/key/passkey/authentication/start"],
    ["passkey-unlock-verify", "account/key/passkey/authentication/verify"],
  ]);
});
