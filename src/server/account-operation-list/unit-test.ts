import { afterAll, beforeAll, expect, test } from "vitest";
import { z } from "zod";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { createTestSolution } from "@sharadox/account-web-library/test-solution";
import { createAccess } from "@sharadox/account-web-library/access-create";
import { readAccess } from "@sharadox/account-web-library/access-read";
import type { Access } from "@sharadox/account-web-library/access-read/type";
import { ACCOUNT_ACTIONS, serverApplicationId } from "@sharadox/account-web-library/account-application";
import type { CommunicationView } from "@sharadox/account-web-library/communication-list/type";
import { decodeBase32 } from "@sharadox/account-web-library/base-32";
import { totpCode } from "@sharadox/account-web-library/totp";
import { preparedRules } from "@sharadox/sharadox-web-library/content/account-rule";
import { ACCOUNT_APPLICATION } from "@sharadox/sharadox-web-library/content/account";
import { prepareAccountSystem } from "@sharadox/account-web-library/account-prepare";
import { runAccountOperation } from "@sharadox/sharadox-account-web-application/server/account-operation";
import { ACCOUNT_OPERATIONS } from "@sharadox/sharadox-account-web-application/server/account-operation-list";
import { registerTestPasskey } from "@sharadox/account-web-library/test-passkey";
import { createAccountKey } from "@sharadox/account-web-library/account-key-create";
import { TEST_ACCOUNT_SETUP } from "@sharadox/account-web-library/test-account-key";
import { may } from "@sharadox/account-web-library/authorization-check";
import { setUpSubApplication } from "@sharadox/account-web-library/sub-application-set-up";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { createTestApplication } from "@sharadox/account-web-library/test-application";
import { CALENDAR_APPLICATION } from "@sharadox/sharadox-web-library/content/product-application";
import { statusOf } from "@sharadox/sharadox-account-web-application/server/api-operation";

let testServer: TestServer;
const later: (() => Promise<void>)[] = [];
let clock = Date.now();

beforeAll(async () => {
  testServer = await createTestServer();
  testServer.server.application = { ...testServer.server.application, languages: ACCOUNT_APPLICATION.languages };
  await prepareAccountSystem(testServer.server, {
    owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
    rules: preparedRules(),
  });
});
afterAll(async () => testServer.close());

type Result = Record<string, unknown> & { status: string };
let language = "en";
const call = async (name: string, input: unknown, access: Access | null = null, clientAddress = "203.0.113.1") => {
  const { result } = await runAccountOperation(ACCOUNT_OPERATIONS, name, input, {
    server: testServer.server,
    access,
    clientAddress,
    language,
    later: (task) => void later.push(task),
    now: (clock += 1_000),
  });
  while (later.length) await later.shift()!();
  return result as Result;
};
const solution = () => createTestSolution(testServer.server, clock);
type View = { ticket: string; step: string; methods: { reference: string; type: string }[] };
const read = async (token: string) =>
  (await readAccess(testServer.server.database, {
    token,
    applicationIdentifier: testServer.server.application.identifier,
    now: clock,
  }))!;

/** Signs a new Email up through the operations, as the sign-in page does; its Access. */
async function signUp(address: string, identifier: string): Promise<{ access: Access; token: string }> {
  expect(await call("authentication-start", { identification: { type: "email", address } })).toEqual({
    status: "refused",
    reason: "input",
  });
  const started = await call("authentication-start", {
    identification: { type: "email", address },
    solution: await solution(),
  });
  let view = started.view as View;
  const sent = await call("authentication-code-request", {
    ticket: view.ticket,
    reference: view.methods[0]!.reference,
    solution: await solution(),
  });
  expect(sent).toMatchObject({ status: "done", outcome: "sent" });
  view = sent.view as View;
  const code = testServer.codes.filter((delivery) => delivery.address === address).at(-1)!.code;
  const proven = await call("authentication-prove", {
    ticket: view.ticket,
    reference: view.methods[0]!.reference,
    code,
    solution: await solution(),
  });
  view = proven.view as View;
  expect(view.step).toBe("create-account");
  expect(await call("authentication-complete", { ticket: view.ticket, solution: await solution() })).toEqual({
    status: "refused",
    reason: "create-account",
  });
  expect(
    await call("authentication-identifier-availability-read", {
      ticket: view.ticket,
      value: identifier,
      solution: await solution(),
    }),
  ).toEqual({ status: "done", availability: { available: true } });
  const created = await call("account-create", {
    ticket: view.ticket,
    name: "Ana Silva",
    identifier,
    solution: await solution(),
  });
  expect(created).toMatchObject({ status: "done", outcome: "created", expiresAt: null });
  const token = created.token as string;
  return { access: await read(token), token };
}

test("Sign In With a Passkey: no Identifier, the device's passkey names the account, then signed in", async () => {
  const { access } = await signUp("pia@example.com", "pia");
  const { passkey, authenticationMethodId } = await registerTestPasskey(testServer.server, access.accountId);
  const started = await call("authentication-start", {
    identification: { type: "passkey" },
    solution: await solution(),
  });
  expect(started).toMatchObject({ status: "done", outcome: "started" });
  const view = started.view as View & { passkeyOptions: { challenge: string } };
  const proven = await call("authentication-prove", {
    ticket: view.ticket,
    reference: view.methods[0]!.reference,
    response: passkey.authenticate(view.passkeyOptions.challenge),
    solution: await solution(),
  });
  expect(proven).toMatchObject({ status: "done", outcome: "proven", accountId: access.accountId });
  const next = proven.view as View;
  expect(await call("authentication-complete", { ticket: next.ticket, solution: await solution() })).toMatchObject({
    status: "done",
    outcome: "signed-in",
    accountId: access.accountId,
  });
  // Neither a code nor a passkey's answer: nothing to prove with.
  expect(
    await call("authentication-prove", {
      ticket: view.ticket,
      reference: view.methods[0]!.reference,
      solution: await solution(),
    }),
  ).toEqual({ status: "refused", reason: "input" });

  // An identified account's passkey (Required, so it is asked for with the Email): its own options, for it alone.
  expect(await call("authentication-method-require", { authenticationMethodId, required: true }, access)).toMatchObject(
    {
      status: "done",
    },
  );
  const byIdentifier = await call("authentication-start", {
    identification: { type: "identifier", value: "pia" },
    solution: await solution(),
  });
  const methods = (byIdentifier.view as View).methods;
  const method = methods.find(({ type }) => type === "passkey")!;
  expect(method).toBeTruthy();
  const options = await call("authentication-passkey-start", {
    ticket: (byIdentifier.view as View).ticket,
    reference: method.reference,
    solution: await solution(),
  });
  expect(options).toMatchObject({ status: "done", outcome: "started", options: { challenge: expect.any(String) } });
  expect(
    await call("authentication-passkey-start", {
      ticket: (byIdentifier.view as View).ticket,
      reference: "not-one-of-its-methods",
      solution: await solution(),
    }),
  ).toEqual({ status: "refused", reason: "method" });

  // The passkeys among the Authentication Methods, and the Encryption area's state.
  expect(await call("passkey-list", {}, access)).toEqual({
    status: "done",
    passkeys: [
      expect.objectContaining({ authenticationMethodId, prf: true, required: true, createdAt: expect.any(String) }),
    ],
    nextCursor: null,
  });
  expect(await call("encryption-state-read", {}, access)).toEqual({
    status: "done",
    state: {
      accountId: access.accountId,
      setUp: false,
      generation: null,
      recoveryPhraseMadeAt: null,
      passkeys: [
        expect.objectContaining({ authenticationMethodId, prf: true, opensData: false, createdAt: expect.any(String) }),
      ],
    },
  });
  await createAccountKey(testServer.server.database, { accountId: access.accountId, ...TEST_ACCOUNT_SETUP });
  expect(await call("encryption-state-read", {}, access)).toMatchObject({
    state: { setUp: true, generation: 1, recoveryPhraseMadeAt: expect.any(String) },
  });
  expect(await call("passkey-list", {}, null)).toEqual({ status: "refused", reason: "access" });
});

test("Create Account keeps the language of the page it was made on", async () => {
  language = "pt";
  const { access } = await signUp("lia@example.com", "lia");
  language = "en";
  expect(await call("account-language-read", {}, access)).toMatchObject({ chosen: "pt", language: "pt" });
});

test("every account operation, as a person or an agent with an Access does it", async () => {
  const { access } = await signUp("ana@example.com", "ana");
  expect((await call("challenge-issue", {})).challenge).toMatchObject({ difficulty: 1 });

  // The account.
  expect(await call("account-read", {}, access)).toMatchObject({ account: { name: "Ana Silva", identifier: "ana" } });
  expect(await call("account-name-set", { name: "Ana" }, access)).toEqual({ status: "done", name: "Ana" });
  // Every write acts as the caller's Application Account in the site's Application: the row records it.
  const { database } = testServer.server;
  const acting = await database
    .selectFrom("application_account")
    .select("id")
    .where("account_id", "=", access.accountId)
    .where("application_id", "=", access.applicationId)
    .executeTakeFirstOrThrow();
  expect(
    await database
      .selectFrom("account")
      .select(["last_updated_by"])
      .where("id", "=", access.accountId)
      .executeTakeFirstOrThrow(),
  ).toEqual({ last_updated_by: acting.id });
  // The account's one language: English, set at Create Account from the page's, changed among the site's.
  expect(await call("account-language-read", {}, access)).toEqual({
    status: "done",
    chosen: "en",
    language: "en",
    languages: ["en", "pt"],
  });
  expect(await call("account-language-set", { language: "pt" }, access)).toEqual({ status: "done" });
  expect(await call("account-language-read", {}, access)).toMatchObject({ chosen: "pt", language: "pt" });
  expect(await call("account-language-set", { language: "fr" }, access)).toEqual({
    status: "refused",
    reason: "language-unsupported",
  });
  expect(await call("identifier-availability-read", { value: "Owner" }, access)).toEqual({
    status: "done",
    availability: { available: false, reason: "taken" },
  });
  expect(await call("identifier-set", { value: "ana-silva" }, access)).toMatchObject({ status: "done" });
  const svg = new TextEncoder().encode(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1"/></svg>',
  );
  expect(
    await call("avatar-set", { contentType: "image/svg+xml", fileName: "a.png", bytes: svg }, access),
  ).toMatchObject({ status: "refused" });
  expect(
    await call("avatar-set", { contentType: "image/svg+xml", fileName: "a.svg", bytes: svg }, access),
  ).toMatchObject({ status: "done" });
  expect(await call("avatar-set", { contentType: "image/svg+xml", bytes: svg }, access)).toMatchObject({
    status: "done",
    fileId: expect.any(String),
  });
  expect(await call("avatar-read", {}, access)).toMatchObject({ avatar: { contentType: "image/svg+xml" } });
  expect(await call("avatar-delete", {}, access)).toEqual({ status: "done" });
  expect(await call("avatar-read", {}, access)).toEqual({ status: "done", avatar: null });
  expect(await call("account-export", {}, access)).toMatchObject({ export: { identifier: "ana-silva" } });

  // Authentication Methods.
  const methods = (await call("authentication-method-list", {}, access)).methods as { id: string }[];
  expect(methods).toHaveLength(1);
  expect(
    await call("authentication-method-require", { authenticationMethodId: methods[0]!.id, required: true }, access),
  ).toEqual({ status: "done" });
  const requested = await call(
    "contact-add-request",
    { address: "ana@work.example.com", solution: await solution() },
    access,
  );
  expect(requested).toMatchObject({ status: "done", outcome: "sent" });
  const code = testServer.codes.filter((delivery) => delivery.address === "ana@work.example.com").at(-1)!.code;
  expect(await call("contact-add-confirm", { contactId: requested.contactId, code }, access)).toMatchObject({
    status: "done",
  });
  expect(testServer.communications.at(-1)).toMatchObject({
    address: "ana@example.com",
    content: { type: "contact-added" },
  });
  expect(await call("contact-add-confirm", { contactId: requested.contactId, code: "000000" }, access)).toMatchObject({
    status: "refused",
  });
  expect(await call("contact-remove", { contactId: requested.contactId }, access)).toEqual({ status: "done" });
  const setup = (await call("authenticator-application-add-start", {}, access)).setup as {
    ticket: string;
    secret: string;
  };
  const totp = totpCode(decodeBase32(setup.secret), clock + 1_000);
  const added = await call(
    "authenticator-application-add-confirm",
    { ticket: setup.ticket, code: totp, required: true },
    access,
  );
  expect(added).toMatchObject({ status: "done", authenticationMethodId: expect.any(String) });
  expect(
    await call("authenticator-application-delete", { authenticationMethodId: added.authenticationMethodId }, access),
  ).toEqual({ status: "done" });
  expect(
    await call("authenticator-application-delete", { authenticationMethodId: added.authenticationMethodId }, access),
  ).toEqual({ status: "refused", reason: "none" });

  // Accesses: one for an artificial intelligence agent, limited to reading the account. Its type is required (any of
  // the three, no default).
  for (const type of [undefined, "robot"])
    expect(
      await call("access-create", { ...(type ? { type } : {}), applicationIdentifier: "example" }, access),
    ).toMatchObject({ status: "refused", reason: "input" });
  const agent = await call(
    "access-create",
    {
      type: "artificial-intelligence",
      expiresAt: new Date(clock + 86_400_000).toISOString(),
      applicationIdentifier: "example",
      authorizations: [
        { actionIdentifier: "account", way: "read" },
        { actionIdentifier: "Account", way: "read" },
      ],
      solution: await solution(),
    },
    access,
  );
  expect(agent).toMatchObject({ status: "done", token: expect.any(String) });
  const agentAccess = await read(agent.token as string);
  expect(agentAccess.authorizations).toHaveLength(1);
  expect(agentAccess.type).toBe("artificial-intelligence");
  // Its type switched by whoever may write it; a word that is no type, or an Access of no one's here, is refused.
  expect(await call("access-type-set", { accessId: agentAccess.id, type: "application" }, access)).toEqual({
    status: "done",
  });
  expect((await read(agent.token as string)).type).toBe("application");
  expect(await call("access-type-set", { accessId: agentAccess.id, type: "robot" }, access)).toMatchObject({
    status: "refused",
    reason: "input",
  });
  expect(
    await call("access-type-set", { accessId: "00000000-0000-7000-8000-000000000000", type: "human" }, access),
  ).toEqual({ status: "refused", reason: "access" });
  expect(await call("access-type-set", { accessId: agentAccess.id, type: "artificial-intelligence" }, access)).toEqual({
    status: "done",
  });
  // Switching a type asks for a recent Authentication (the last 10 minutes): later, it is refused until one.
  const before = clock;
  clock += 11 * 60_000;
  expect(await call("access-type-set", { accessId: agentAccess.id, type: "application" }, access)).toMatchObject({
    status: "refused",
    reason: "authentication",
  });
  clock = before;
  expect(await call("account-read", {}, agentAccess)).toMatchObject({ status: "done" });
  expect(await call("account-name-set", { name: "Agent" }, agentAccess)).toEqual({
    status: "refused",
    reason: "authorization",
  });
  expect(
    await call(
      "access-create",
      {
        type: "application",
        applicationIdentifier: "example",
        authorizations: [{ actionIdentifier: "nothing", way: "read" }],
        solution: await solution(),
      },
      access,
    ),
  ).toEqual({ status: "refused", reason: "action" });
  // A way the Action isn't done in is no Authorization either.
  expect(
    await call(
      "access-create",
      {
        type: "application",
        applicationIdentifier: "example",
        authorizations: [{ actionIdentifier: "account", way: "write" }],
      },
      access,
    ),
  ).toEqual({ status: "refused", reason: "action" });
  expect(await call("access-create", { type: "application", applicationIdentifier: "nowhere" }, access)).toEqual({
    status: "refused",
    reason: "application",
  });
  expect(
    await call(
      "access-create",
      {
        type: "application",
        applicationIdentifier: "example",
        expiresAt: new Date(0).toISOString(),
        solution: await solution(),
      },
      access,
    ),
  ).toEqual({ status: "refused", reason: "expires-invalid" });
  expect(
    await call(
      "access-create",
      { type: "application", applicationIdentifier: "EXAMPLE", expiresAt: null, solution: await solution() },
      access,
    ),
  ).toMatchObject({
    status: "done",
    expiresAt: null,
  });
  const accesses = (await call("access-list", {}, access)).accesses as { id: string; current: boolean; type: string }[];
  expect(accesses.filter(({ current }) => current).map(({ id }) => id)).toEqual([access.id]);
  // Each with its type: the two keys made here, and the Access making the call.
  expect(accesses.filter(({ id }) => id !== access.id).map(({ type }) => type)).toEqual([
    "application",
    "artificial-intelligence",
  ]);
  expect(accesses.find(({ current }) => current)!.type).toBe("human");
  expect(await call("access-delete", { accessId: agentAccess.id }, access)).toEqual({ status: "done" });
  expect(
    await readAccess(testServer.server.database, {
      token: agent.token as string,
      applicationIdentifier: "example",
      now: clock,
    }),
  ).toBeUndefined();

  // Communications: the bell of the site's Application (the Email added above is in it), and the switches.
  const inbox = (await call("communication-list", {}, access)).communications as { id: string; identifier: string }[];
  expect(inbox.map(({ identifier }) => identifier)).toEqual(["contact-added"]);
  expect(await call("communication-read", { communicationId: inbox[0]!.id }, access)).toEqual({ status: "done" });
  expect(await call("communication-delete", { communicationId: inbox[0]!.id }, access)).toEqual({
    status: "done",
  });
  expect(await call("communication-list", {}, access)).toEqual({
    status: "done",
    communications: [],
    nextCursor: null,
  });
  const contactId = (methods[0] as unknown as { contactId: string }).contactId;
  const off = { identifier: "inactivity-warning", type: "contact", contactId };
  expect(await call("communication-disable", off, access)).toEqual({ status: "done" });
  expect(await call("communication-disable", { identifier: "contact-added", type: "application" }, access)).toEqual({
    status: "done",
  });
  const settings = (await call("communication-setting-list", {}, access)).communications as CommunicationView[];
  expect(settings.find(({ identifier }) => identifier === "inactivity-warning")).toMatchObject({
    required: false,
    contacts: [{ contactId, address: "ana@example.com", enabled: false }],
  });
  expect(settings.find(({ identifier }) => identifier === "contact-added")).toMatchObject({ application: false });
  expect(settings.find(({ identifier }) => identifier === "authentication-code")).toMatchObject({
    required: true,
    application: null,
  });
  expect(await call("communication-enable", off, access)).toEqual({ status: "done" });
  expect(await call("communication-enable", { identifier: "contact-added", type: "application" }, access)).toEqual({
    status: "done",
  });
  expect(
    await call("communication-disable", { identifier: "authentication-code", type: "contact", contactId }, access),
  ).toEqual({ status: "refused", reason: "required" });
  expect(await call("communication-disable", { identifier: "inactivity-warning", type: "contact" }, access)).toEqual({
    status: "refused",
    reason: "input",
  });

  // An Application of Ana's.
  const application = await call("application-create", { identifier: "ana-shop", solution: await solution() }, access);
  const applicationId = application.applicationId as string;
  const actor = { applicationId };
  expect((await call("application-list", {}, access)).applications).toEqual([
    expect.objectContaining({ identifier: "ana-shop" }),
  ]);
  expect(await call("application-address-add", { ...actor, address: "https://shop.example.com/back" }, access)).toEqual(
    { status: "done" },
  );
  expect(await call("application-secret-create", actor, access)).toMatchObject({
    status: "done",
    secret: expect.any(String),
  });
  expect(await call("application-secret-delete", actor, access)).toEqual({ status: "done" });
  const free = { requiresAuthentication: false };
  expect(
    await call("action-define", { ...actor, identifier: "order", ways: { create: free, read: free } }, access),
  ).toMatchObject({ status: "done" });
  expect(
    await call(
      "action-define",
      { ...actor, identifier: "refund", ways: { create: { requiresAuthentication: true } } },
      access,
    ),
  ).toMatchObject({ status: "done" });
  expect(await call("action-define", { ...actor, identifier: "nothing", ways: {} }, access)).toEqual({
    status: "refused",
    reason: "way-invalid",
  });
  expect(await call("role-create", { ...actor, identifier: "staff" }, access)).toMatchObject({ status: "done" });
  expect(await call("role-create", { ...actor, identifier: "index" }, access)).toEqual({
    status: "refused",
    reason: "index",
  });
  const link = { ...actor, roleIdentifier: "staff", actionIdentifier: "order" };
  expect(await call("role-action-set", { ...link, way: "read", effect: "permission" }, access)).toEqual({
    status: "done",
  });
  expect(await call("role-action-set", { ...link, way: "create", effect: "prohibition" }, access)).toEqual({
    status: "done",
  });
  expect(await call("role-action-set", { ...link, way: "write", effect: "permission" }, access)).toEqual({
    status: "refused",
    reason: "none",
  });
  expect(await call("role-action-set", { ...link, way: "read", effect: "maybe" }, access)).toEqual({
    status: "refused",
    reason: "input",
  });
  expect(await call("role-member-add", { ...actor, roleIdentifier: "staff", identifier: "Ana-Silva" }, access)).toEqual(
    { status: "done" },
  );
  expect(await call("role-member-add", { ...actor, roleIdentifier: "staff", identifier: "nobody" }, access)).toEqual({
    status: "refused",
    reason: "identifier",
  });
  // Ana's Application Accounts: the site's (it goes only with Delete Account) and her shop's, since she is in it.
  expect((await call("application-account-list", {}, access)).applicationAccounts).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ identifier: "ana-shop", owned: true, hosting: false, createdAt: expect.any(String) }),
      expect.objectContaining({ identifier: testServer.server.application.identifier, owned: false, hosting: true }),
    ]),
  );
  // The languages her shop speaks: English always, and what she declares.
  expect(await call("application-language-list", actor, access)).toEqual({ status: "done", languages: ["en"] });
  expect(await call("application-language-set", { ...actor, languages: ["pt"] }, access)).toEqual({
    status: "done",
    languages: ["en", "pt"],
  });
  expect(await call("application-language-set", { ...actor, languages: ["not a language"] }, access)).toEqual({
    status: "refused",
    reason: "language-invalid",
  });
  expect(await call("account-role-list", {}, access)).toEqual({
    status: "done",
    roles: [{ applicationIdentifier: "ana-shop", roleIdentifier: "staff" }],
    nextCursor: null,
  });
  // Every list a page at a time: a limit of 1 and the cursor to the next, a limit past 100 or a foreign cursor refused.
  const firstAction = await call("action-list", { ...actor, limit: 1 }, access);
  expect(firstAction).toMatchObject({ status: "done", actions: [expect.anything()], nextCursor: expect.any(String) });
  const secondAction = await call("action-list", { ...actor, limit: 1, cursor: firstAction.nextCursor }, access);
  expect(secondAction).toMatchObject({ status: "done", actions: [expect.anything()] });
  expect(secondAction.actions).not.toEqual(firstAction.actions);
  expect(await call("action-list", { ...actor, limit: 101 }, access)).toEqual({ status: "refused", reason: "input" });
  expect(await call("action-list", { ...actor, cursor: "not a cursor" }, access)).toEqual({
    status: "refused",
    reason: "input",
  });
  expect(await call("action-list", { ...actor, cursor: Buffer.from('["x"]').toString("base64url") }, access)).toEqual({
    status: "refused",
    reason: "input",
  });
  expect(await call("role-member-list", { ...actor, roleIdentifier: "staff" }, access)).toEqual({
    status: "done",
    members: [{ accountId: access.accountId, name: "Ana", identifier: "ana-silva" }],
    nextCursor: null,
  });
  // Every account has the Index Role, named after its Application: its accounts are never listed.
  expect(await call("role-member-list", { ...actor, roleIdentifier: "Ana-Shop-Index" }, access)).toEqual({
    status: "done",
    members: [],
    nextCursor: null,
  });
  expect(await call("application-role-list", actor, access)).toMatchObject({
    status: "done",
    roles: expect.arrayContaining([expect.objectContaining({ identifier: "staff" })]),
    nextCursor: null,
  });
  expect(
    await call("role-member-remove", { ...actor, roleIdentifier: "staff", identifier: "ana-silva" }, access),
  ).toEqual({ status: "done" });
  expect(await call("role-member-remove", { ...actor, roleIdentifier: "staff", identifier: "!" }, access)).toEqual({
    status: "refused",
    reason: "identifier",
  });
  // Taking a Role the account no longer has changes nothing.
  expect(
    await call("role-member-remove", { ...actor, roleIdentifier: "staff", accountId: access.accountId }, access),
  ).toEqual({ status: "done" });
  expect(await call("role-action-delete", { ...link, way: "create" }, access)).toEqual({ status: "done" });

  // Punishments: each gives Roles while issued; a Rule carries some, each for a time or permanently.
  expect(await call("punishment-create", { ...actor, identifier: "mute" }, access)).toMatchObject({ status: "done" });
  expect(
    await call("punishment-role-add", { ...actor, punishmentIdentifier: "mute", roleIdentifier: "staff" }, access),
  ).toEqual({ status: "done" });
  expect(
    await call("punishment-role-add", { ...actor, punishmentIdentifier: "mute", roleIdentifier: "nothing" }, access),
  ).toEqual({ status: "refused", reason: "none" });
  expect(
    await call(
      "rule-define",
      { ...actor, identifier: "spam", punishments: [{ identifier: "mute", seconds: 86_400 }] },
      access,
    ),
  ).toMatchObject({ status: "done" });
  expect(await call("rule-define", { ...actor, identifier: "rude", punishments: [] }, access)).toMatchObject({
    status: "done",
  });
  // A Rule that carries no Punishment gives none (and tells no one).
  expect(await call("punishment-issue", { ...actor, ruleIdentifier: "rude", identifier: "ana-silva" }, access)).toEqual(
    { status: "refused", reason: "punishment" },
  );
  expect(
    await call("rule-define", { ...actor, identifier: "x", punishments: [{ identifier: "fine", seconds: 1 }] }, access),
  ).toEqual({ status: "refused", reason: "punishment-invalid" });
  const rude = { ...actor, ruleIdentifier: "rude", punishmentIdentifier: "mute" };
  expect(await call("rule-punishment-set", { ...rude, seconds: null }, access)).toEqual({ status: "done" });
  expect(await call("rule-punishment-set", { ...rude, seconds: 0 }, access)).toEqual({
    status: "refused",
    reason: "input",
  });
  expect(await call("application-address-list", actor, access)).toEqual({
    status: "done",
    addresses: ["https://shop.example.com/back"],
    nextCursor: null,
  });
  expect(await call("application-punishment-list", actor, access)).toMatchObject({
    punishments: [{ identifier: "mute", roleIdentifiers: ["staff"] }],
    nextCursor: null,
  });
  const detail = await call("application-read", actor, access);
  // The first page of each list, and the languages whole.
  expect(detail).toMatchObject({
    addresses: { items: ["https://shop.example.com/back"], nextCursor: null },
    rules: {
      items: [
        { identifier: "rude", punishments: [{ identifier: "mute", seconds: null }] },
        { identifier: "spam", punishments: [{ identifier: "mute", seconds: 86_400 }] },
      ],
      nextCursor: null,
    },
    punishments: { items: [{ identifier: "mute", roleIdentifiers: ["staff"] }], nextCursor: null },
    roles: {
      items: expect.arrayContaining([
        expect.objectContaining({
          identifier: "staff",
          actions: [{ actionIdentifier: "order", way: "read", effect: "permission" }],
        }),
      ]),
      nextCursor: null,
    },
    actions: {
      items: expect.arrayContaining([
        expect.objectContaining({ identifier: "refund", ways: [{ way: "create", requiresAuthentication: true }] }),
      ]),
      nextCursor: null,
    },
    languages: expect.any(Array),
  });
  expect(await call("rule-punishment-delete", rude, access)).toEqual({ status: "done" });
  expect(await call("rule-punishment-delete", rude, access)).toEqual({ status: "refused", reason: "none" });
  expect(await call("rule-delete", { ...actor, identifier: "rude" }, access)).toEqual({ status: "done" });
  expect(
    await call("punishment-role-remove", { ...actor, punishmentIdentifier: "mute", roleIdentifier: "staff" }, access),
  ).toEqual({ status: "done" });
  expect(await call("punishment-delete", { ...actor, identifier: "mute" }, access)).toEqual({ status: "done" });
  expect(await call("role-delete", { ...actor, identifier: "staff" }, access)).toEqual({ status: "done" });
  expect(await call("role-delete", { ...actor, identifier: "index" }, access)).toEqual({
    status: "refused",
    reason: "none",
  });
  expect(await call("role-delete", { ...actor, identifier: "ana-shop-index" }, access)).toEqual({
    status: "refused",
    reason: "index",
  });
  expect(await call("action-delete", { ...actor, identifier: "order" }, access)).toEqual({ status: "done" });
  expect(
    await call("application-address-delete", { ...actor, address: "https://shop.example.com/back" }, access),
  ).toEqual({ status: "done" });
  const siteApplicationId = await serverApplicationId(testServer.server);
  expect(await call("application-language-list", { applicationId: siteApplicationId }, access)).toEqual({
    status: "refused",
    reason: "owner",
  });
  expect(
    await call("application-language-set", { applicationId: siteApplicationId, languages: ["pt"] }, access),
  ).toEqual({ status: "refused", reason: "application-owner" });
  expect(await call("issued-punishment-list", { applicationId: siteApplicationId }, access)).toEqual({
    status: "refused",
    reason: "owner",
  });
  for (const name of [
    "application-address-list",
    "action-list",
    "application-role-list",
    "application-punishment-list",
  ])
    expect(await call(name, { applicationId: siteApplicationId }, access), name).toEqual({
      status: "refused",
      reason: "owner",
    });
  expect(await call("role-member-list", { applicationId: siteApplicationId, roleIdentifier: "index" }, access)).toEqual(
    { status: "refused", reason: "owner" },
  );
  expect(await call("application-account-delete", actor, access)).toEqual({ status: "done" });
  expect(await call("application-account-delete", actor, access)).toEqual({
    status: "refused",
    reason: "application-account",
  });
  expect(await call("application-account-delete", { applicationId: siteApplicationId }, access)).toEqual({
    status: "refused",
    reason: "hosting-application",
  });
  expect(await call("application-delete", actor, access)).toEqual({ status: "done" });
  expect(await call("application-read", actor, access)).toEqual({ status: "refused", reason: "owner" });

  // Punishments from the site's owner, a Ban, and a Punishment Review.
  const owner = await signIn("owner@example.com");
  const rules = (await call("application-list", {}, owner)).applications as { id: string }[];
  const ownerRules = (
    (await call("application-read", { applicationId: rules[0]!.id }, owner)).rules as {
      items: { id: string; identifier: string }[];
    }
  ).items;
  const spam = ownerRules.find(({ identifier }) => identifier === "spam")!;
  const site = { applicationId: rules[0]!.id };
  expect(await call("role-create", { ...site, identifier: "no-name" }, owner)).toMatchObject({ status: "done" });
  expect(
    await call(
      "role-action-set",
      { ...site, roleIdentifier: "no-name", actionIdentifier: "account-name", way: "write", effect: "prohibition" },
      owner,
    ),
  ).toEqual({ status: "done" });
  expect(await call("role-member-add", { ...site, roleIdentifier: "no-name", identifier: "ana-silva" }, owner)).toEqual(
    {
      status: "done",
    },
  );
  expect(await call("account-name-set", { name: "Ana" }, access)).toEqual({ status: "refused", reason: "prohibition" });
  expect(await call("account-read", {}, access)).toMatchObject({ status: "done" });
  expect(
    await call("role-member-remove", { ...site, roleIdentifier: "no-name", accountId: access.accountId }, owner),
  ).toEqual({ status: "done" });
  expect(await call("account-name-set", { name: "Ana" }, access)).toMatchObject({ status: "done" });
  expect(await call("role-delete", { ...site, identifier: "no-name" }, owner)).toEqual({ status: "done" });
  expect(await call("punishment-issue", { ruleId: spam.id, identifier: "nobody" }, owner)).toEqual({
    status: "refused",
    reason: "identifier",
  });
  expect(await call("punishment-issue", { ruleId: spam.id, identifier: "ana-silva" }, owner)).toMatchObject({
    status: "done",
  });
  expect(
    await call(
      "punishment-issue",
      { applicationId: rules[0]!.id, ruleIdentifier: "Harassment", identifier: "ana-silva" },
      owner,
    ),
  ).toMatchObject({ status: "done" });
  expect(
    await call(
      "punishment-issue",
      { applicationId: rules[0]!.id, ruleIdentifier: "nothing", identifier: "ana-silva" },
      owner,
    ),
  ).toEqual({ status: "refused", reason: "none" });
  // Ana is told, by Email (and in the bell) after the answer.
  expect(testServer.communications.at(-1)).toMatchObject({
    address: "ana@example.com",
    content: { type: "punishment-issued", rule: "harassment" },
  });
  // The public Rules of any Application, by its identifier.
  expect(
    (await call("rule-list", { applicationIdentifier: testServer.server.application.identifier }, owner)).rules,
  ).toEqual(expect.arrayContaining([expect.objectContaining({ identifier: "spam" })]));
  expect(await call("rule-list", { applicationIdentifier: "nowhere" }, owner)).toEqual({
    status: "refused",
    reason: "application",
  });
  // The Ban Role prohibits reading the account (the site shows a notice there, and disables what it can't do).
  expect(await call("account-read", {}, access)).toEqual({ status: "refused", reason: "prohibition" });
  expect(await call("account-name-set", { name: "Banned" }, access)).toEqual({
    status: "refused",
    reason: "prohibition",
  });
  // Still: downloading its data, reading and changing its Communication settings.
  expect(await call("account-export", {}, access)).toMatchObject({ status: "done" });
  expect(await call("communication-setting-list", {}, access)).toMatchObject({ status: "done" });
  for (const name of ["communication-disable", "communication-enable"])
    expect(await call(name, { identifier: "contact-added", type: "application" }, access)).toEqual({
      status: "done",
    });
  // What it may do, way by way, so a program disables the rest as the site's screens do (a Ban exception).
  const ways = (await call("authorization-list", {}, access)) as {
    status: string;
    answers: { actionIdentifier: string; way: string; allowed: boolean; reason?: string }[];
  };
  expect(ways.status).toBe("done");
  const allowed = ways.answers
    .filter((answer) => answer.allowed)
    .map(({ actionIdentifier, way }) => `${actionIdentifier}:${way}`);
  expect(allowed.sort()).toEqual(
    [
      "account-export:read",
      "account:delete",
      "account-punishment:read",
      "authorization:read",
      "communication-setting:read",
      "communication-setting:write",
      "punishment-review:create",
      "sign-in:delete",
    ].sort(),
  );
  expect(ways.answers.find(({ actionIdentifier, way }) => actionIdentifier === "account" && way === "read")).toEqual({
    actionIdentifier: "account",
    way: "read",
    allowed: false,
    reason: "prohibition",
  });
  const held = await call("account-punishment-list", {}, access);
  expect(held).not.toHaveProperty("ban");
  expect(held).toMatchObject({
    punishments: [
      expect.objectContaining({ punishmentIdentifier: "ban", roleIdentifiers: ["ban"] }),
      expect.objectContaining({ punishmentIdentifier: "ban" }),
    ],
  });
  const issuedPunishmentId = (held.punishments as { issuedPunishmentId: string }[])[0]!.issuedPunishmentId;
  expect(
    await call(
      "punishment-review-request",
      { issuedPunishmentId, statement: "It wasn't spam.", solution: await solution() },
      access,
    ),
  ).toMatchObject({ status: "done" });
  const reviews = (await call("punishment-review-list", {}, owner)).reviews as { id: string }[];
  expect(reviews).toHaveLength(1);
  expect(
    await call("punishment-review-decide", { punishmentReviewId: reviews[0]!.id, outcome: "upheld" }, owner),
  ).toEqual({ status: "done" });
  expect(testServer.communications.at(-1)).toMatchObject({
    address: "ana@example.com",
    content: { type: "punishment-review-decided", outcome: "upheld" },
  });
  // The owner lists the site's Punishments, and lifts one.
  const issued = (await call("issued-punishment-list", { applicationId: rules[0]!.id }, owner)).punishments as {
    issuedPunishmentId: string;
    ruleIdentifier: string;
    createdAt: string;
  }[];
  expect(issued.map(({ ruleIdentifier }) => ruleIdentifier).sort()).toEqual(["harassment", "spam"]);
  expect(typeof issued[0]!.createdAt).toBe("string");
  expect(await call("punishment-lift", { issuedPunishmentId: issued[0]!.issuedPunishmentId }, owner)).toEqual({
    status: "done",
  });
  expect(testServer.communications.at(-1)).toMatchObject({
    address: "ana@example.com",
    content: { type: "punishment-lifted", application: "example" },
  });
  expect(await call("punishment-lift", { issuedPunishmentId: issued[0]!.issuedPunishmentId }, owner)).toEqual({
    status: "refused",
    reason: "none",
  });
  // Lifting deletes the issued Punishment: one Ban left, then none, and Ana reads her account again.
  expect(await call("punishment-lift", { issuedPunishmentId: issued[1]!.issuedPunishmentId }, owner)).toEqual({
    status: "done",
  });
  expect(await call("account-read", {}, access)).toMatchObject({ status: "done" });

  // Proving it's you before an Action, signing out, and deleting the account.
  expect(await call("action-authentication-start", {}, access)).toEqual({ status: "refused", reason: "input" });
  expect(await call("action-authentication-start", { solution: await solution() }, access)).toMatchObject({
    status: "done",
    view: { step: "methods" },
  });
  expect(await call("sign-out", {}, owner)).toEqual({ status: "done" });
  expect(await call("access-list", {}, owner)).toMatchObject({ accesses: [] });
  const own = {
    type: "application" as const,
    accountId: owner.accountId,
    applicationId: owner.applicationId,
    now: clock,
  };
  await createAccess(database, own);
  const second = await read((await createAccess(database, own)).token);
  expect(await call("access-delete-all", {}, second)).toEqual({ status: "done" });
  const third = await read((await createAccess(database, own)).token);
  expect(await call("access-list", {}, third)).toMatchObject({ accesses: [{ current: true }] });
  expect(await call("account-delete", {}, access)).toEqual({ status: "done" });
});

/** Signs an existing account in by its Email. */
async function signIn(address: string): Promise<Access> {
  let view = (
    await call("authentication-start", { identification: { type: "email", address }, solution: await solution() })
  ).view as View;
  view = (
    await call("authentication-code-request", {
      ticket: view.ticket,
      reference: view.methods[0]!.reference,
      solution: await solution(),
    })
  ).view as View;
  const code = testServer.codes.filter((delivery) => delivery.address === address).at(-1)!.code;
  view = (
    await call("authentication-prove", {
      ticket: view.ticket,
      reference: view.methods[0]!.reference,
      code,
      solution: await solution(),
    })
  ).view as View;
  const completed = await call("authentication-complete", {
    ticket: view.ticket,
    solution: await solution(),
    deleteAfterThirtyDays: true,
  });
  expect(completed).toMatchObject({ status: "done", outcome: "signed-in" });
  // The box was checked: this Access goes 30 days after it was made.
  expect(new Date(completed.expiresAt as string).getTime() - clock).toBeGreaterThan(29 * 86_400_000);
  expect(new Date(completed.expiresAt as string).getTime() - clock).toBeLessThanOrEqual(30 * 86_400_000);
  return read(completed.token as string);
}

/** The Action and the way each operation is done in (those without one are open to anyone, or to any Access). */
const OPERATION_ACTIONS: Record<string, string> = {
  "account-read": "account:read",
  "account-name-set": "account-name:write",
  "account-language-read": "account-language:read",
  "account-language-set": "account-language:write",
  "identifier-availability-read": "identifier-availability:read",
  "identifier-set": "identifier:write",
  "avatar-set": "avatar:write",
  "avatar-delete": "avatar:delete",
  "avatar-read": "avatar:read",
  "account-export": "account-export:read",
  "account-delete": "account:delete",
  "application-account-list": "application-account:read",
  "application-account-delete": "application-account:delete",
  "authentication-method-list": "authentication-method:read",
  "authentication-method-require": "authentication-method-requirement:write",
  "contact-add-request": "contact:create",
  "contact-add-confirm": "contact:create",
  "contact-remove": "contact:delete",
  "authenticator-application-add-start": "authenticator-application:create",
  "authenticator-application-add-confirm": "authenticator-application:create",
  "authenticator-application-delete": "authenticator-application:delete",
  "access-list": "access:read",
  "access-create": "access:create",
  "access-delete": "access:delete",
  "access-type-set": "access-type:write",
  "access-delete-all": "access:delete",
  "sign-out": "sign-in:delete",
  "communication-list": "communication:read",
  "communication-read": "communication:write",
  "communication-delete": "communication:delete",
  "communication-setting-list": "communication-setting:read",
  "communication-disable": "communication-setting:write",
  "communication-enable": "communication-setting:write",
  "account-punishment-list": "account-punishment:read",
  "punishment-review-request": "punishment-review:create",
  "account-role-list": "account-role:read",
  "authorization-list": "authorization:read",
  "application-list": "application:read",
  "application-create": "application:create",
  "application-delete": "application:delete",
  "application-read": "application:read",
  "application-address-list": "application:read",
  "action-list": "application:read",
  "application-role-list": "application:read",
  "role-member-list": "application:read",
  "application-punishment-list": "application:read",
  "application-language-list": "application-language:read",
  "application-language-set": "application-language:write",
  "application-address-add": "application-address:create",
  "application-address-delete": "application-address:delete",
  "application-secret-create": "application-secret:create",
  "application-secret-delete": "application-secret:delete",
  "action-define": "action:write",
  "action-delete": "action:delete",
  "role-create": "role:create",
  "role-delete": "role:delete",
  "role-action-set": "role-action:write",
  "role-action-delete": "role-action:delete",
  "role-member-add": "role-assignment:create",
  "role-member-remove": "role-assignment:delete",
  "punishment-create": "punishment:create",
  "punishment-delete": "punishment:delete",
  "punishment-role-add": "punishment-role:create",
  "punishment-role-remove": "punishment-role:delete",
  "rule-define": "rule:write",
  "rule-delete": "rule:delete",
  "rule-list": "rule:read",
  "rule-punishment-set": "rule-punishment:write",
  "rule-punishment-delete": "rule-punishment:delete",
  "punishment-issue": "issued-punishment:create",
  "issued-punishment-list": "issued-punishment:read",
  "punishment-lift": "issued-punishment:delete",
  "punishment-review-list": "punishment-review:read",
  "punishment-review-decide": "punishment-review-decision:create",
  "passkey-list": "authentication-method:read",
  "encryption-state-read": "account-key:read",
};

/**
 * The ways the library's key routes serve for agents (`/api/passkey/…`, `/api/account/key/…`: account-web-library's
 * `answerKeyRoute`), which the screens run as the key operations (src/server/key-operation-list).
 */
const KEY_ROUTE_WAYS = [
  "account-key:create",
  "account-key:write",
  "account-key:delete",
  "passkey:create",
  "passkey:delete",
];

test("every operation with an Action does it in one way, and every way of every Action has an operation", () => {
  const ways = ACCOUNT_ACTIONS.flatMap(({ identifier, ways: given }) =>
    Object.keys(given).map((way) => `${identifier}:${way}`),
  );
  const used = new Set<string>();
  for (const operation of ACCOUNT_OPERATIONS) {
    if (typeof operation.access !== "object") {
      expect(OPERATION_ACTIONS[operation.name], operation.name).toBeUndefined();
      continue;
    }
    const done = `${operation.access.action}:${operation.access.way}`;
    expect({ operation: operation.name, action: done }).toEqual({
      operation: operation.name,
      action: OPERATION_ACTIONS[operation.name],
    });
    expect(ways).toContain(done);
    used.add(done);
  }
  expect(ways.filter((way) => !used.has(way) && !KEY_ROUTE_WAYS.includes(way))).toEqual([]);
});

const VERBS = new Set([
  "add",
  "set",
  "get",
  "read",
  "write",
  "create",
  "delete",
  "list",
  "lift",
  "issue",
  "request",
  "confirm",
  "start",
  "complete",
  "remove",
  "define",
  "grant",
  "revoke",
  "decide",
  "enable",
  "disable",
  "export",
  "prove",
  "require",
  "delete-all",
  "sign-out",
]);

test("every operation is named object then verb, and called at /api/account/<object path>/<verb>, once", () => {
  const paths = ACCOUNT_OPERATIONS.map(({ path }) => path);
  expect(new Set(paths).size).toBe(paths.length);
  for (const { name, path } of ACCOUNT_OPERATIONS) {
    const segments = path.split("/");
    expect(VERBS.has(segments.at(-1)!), `${name}: ${path}`).toBe(true);
    // The name is the path's words in order (the account's own operations with a leading "account-").
    expect(name.replace(/^account-/, ""), name).toBe(segments.join("-"));
  }
});

test("the checks before anything runs: the operation, its input, the Access, the proof of work, the limits and the quota", async () => {
  const { access } = await signUp("rui@example.com", "rui");
  expect(await call("nothing", {})).toEqual({ status: "refused", reason: "operation" });
  expect(await call("account-name-set", { name: 1 }, access)).toEqual({ status: "refused", reason: "input" });
  expect(await call("account-read", undefined)).toEqual({ status: "refused", reason: "access" });
  expect(await call("action-authentication-start", { solution: await solution() })).toEqual({
    status: "refused",
    reason: "access",
  });
  // Signed in, rows are held back by the rate limits and the quota (a proof of work is for those who aren't).
  expect(await call("application-create", { identifier: "rui-one" }, access)).toMatchObject({ status: "done" });
  for (const identifier of ["rui-two", "rui-three", "rui-four", "rui-five"])
    expect(await call("application-create", { identifier }, access)).toMatchObject({
      status: "done",
    });
  expect(await call("application-create", { identifier: "rui-six" }, access)).toEqual({
    status: "refused",
    reason: "quota",
  });
  // One address creating rows from many accounts is held back too.
  let last: Result = { status: "done" };
  for (let index = 0; index < 70 && last.status === "done"; index++)
    last = await call(
      "access-create",
      { type: "application", applicationIdentifier: "example" },
      access,
      "198.51.100.7",
    );
  expect(last).toMatchObject({ status: "refused", reason: "rate-limit", retryAfterSeconds: expect.any(Number) });
});

test("Roles and Punishments have no quota, only the rate limits", async () => {
  const { access } = await signUp("noa@example.com", "noa");
  expect(await call("application-create", { identifier: "noa-shop" }, access)).toMatchObject({ status: "done" });
  const applicationId = (
    await testServer.server.database
      .selectFrom("application")
      .select("id")
      .where("identifier", "=", "noa-shop")
      .executeTakeFirstOrThrow()
  ).id;
  // More than the 20 there were, the Index Role besides.
  for (let index = 0; index < 21; index++)
    expect(await call("role-create", { applicationId, identifier: `role-${index}` }, access)).toMatchObject({
      status: "done",
    });
  for (const name of ["role-create", "punishment-create"])
    expect(ACCOUNT_OPERATIONS.find((operation) => operation.name === name)?.creates).toEqual({ proof: false });
});

test("the proof of work is required where a row needs it", async () => {
  const { runAccountOperation: run } =
    await import("@sharadox/sharadox-account-web-application/server/account-operation");
  const { result } = await run(
    [
      {
        name: "thing-create",
        path: "thing/create",
        summary: "",
        access: "none",
        input: (await import("zod")).z.object({}),
        creates: { proof: true },
        run: async () => ({ status: "done" }),
      },
    ],
    "thing-create",
    {},
    {
      server: testServer.server,
      access: null,
      clientAddress: "192.0.2.1",
      language: "en",
      later: () => {},
      now: clock,
    },
  );
  expect(result).toEqual({ status: "refused", reason: "proof" });
  const forged = await run(
    [
      {
        name: "thing-create",
        path: "thing/create",
        summary: "",
        access: "none",
        input: (await import("zod")).z.object({ solution: (await import("zod")).z.unknown() }),
        creates: { proof: true },
        run: async () => ({ status: "done" }),
      },
    ],
    "thing-create",
    { solution: { challenge: { id: "x", salt: "y", difficulty: 1, expiresAt: 0, signature: "z" }, nonce: "1" } },
    {
      server: testServer.server,
      access: null,
      clientAddress: "192.0.2.1",
      language: "en",
      later: () => {},
      now: clock,
    },
  );
  expect(forged.result).toEqual({ status: "refused", reason: "proof" });
  const solved = await run(
    [
      {
        name: "thing-create",
        path: "thing/create",
        summary: "",
        access: "none",
        input: (await import("zod")).z.object({ solution: (await import("zod")).z.unknown() }),
        creates: { proof: true },
        run: async () => ({ status: "done" }),
      },
    ],
    "thing-create",
    { solution: await solution() },
    {
      server: testServer.server,
      access: null,
      clientAddress: "192.0.2.1",
      language: "en",
      later: () => {},
      now: clock,
    },
  );
  expect(solved.result).toEqual({ status: "done" });
});

test("an operation's error other than a list's cursor is no refusal: it goes on up", async () => {
  const failing = {
    name: "failure-read",
    path: "failure/read",
    summary: "Fails.",
    access: "none" as const,
    input: z.object({}),
    run: async () => {
      throw new Error("broken");
    },
  };
  await expect(
    runAccountOperation(
      [failing],
      "failure-read",
      {},
      {
        server: testServer.server,
        access: null,
        clientAddress: "203.0.113.1",
        language: "en",
        later: () => {},
        now: Date.now(),
      },
    ),
  ).rejects.toThrow("broken");
});

test("Create Access makes a key for a sub-Application of the site's, never for a foreign Application", async () => {
  const { database } = testServer.server;
  const site = testServer.server.application.identifier;
  // Sharadox Calendar, a sub-Application of the site's own (open here: closed is the next test's); and another
  // owner's Application, no part of the site.
  await setUpSubApplication(testServer.server, { ...CALENDAR_APPLICATION, parentIdentifier: site, closed: false });
  const stranger = await createTestAccount(database, "stranger");
  await createTestApplication(database, stranger.accountId, "foreign-application");
  const { access } = await signUp("agent-owner@example.com", "agent-owner");
  expect(
    await call(
      "access-create",
      { type: "artificial-intelligence", applicationIdentifier: "foreign-application" },
      access,
    ),
  ).toEqual({ status: "refused", reason: "application" });
  const agent = await call(
    "access-create",
    {
      type: "artificial-intelligence",
      applicationIdentifier: CALENDAR_APPLICATION.identifier,
      authorizations: [{ actionIdentifier: "calendar", way: "read" }],
    },
    access,
  );
  expect(agent).toMatchObject({ status: "done", token: expect.any(String) });
  const agentAccess = (await readAccess(database, {
    token: agent.token as string,
    applicationIdentifier: CALENDAR_APPLICATION.identifier,
    now: clock,
  }))!;
  expect(agentAccess.type).toBe("artificial-intelligence");
  expect(
    await may(database, {
      access: agentAccess,
      applicationIdentifier: CALENDAR_APPLICATION.identifier,
      actionIdentifier: "calendar",
      way: "read",
      now: clock,
    }),
  ).toEqual({ allowed: true });
  // Its specific Authorizations hold: reading only.
  expect(
    await may(database, {
      access: agentAccess,
      applicationIdentifier: CALENDAR_APPLICATION.identifier,
      actionIdentifier: "calendar",
      way: "write",
      now: clock,
    }),
  ).toEqual({ allowed: false, reason: "authorization" });
});

test("Create Access refuses a closed product with closed (403) for an account not let in: no key exists", async () => {
  const { database } = testServer.server;
  const site = testServer.server.application.identifier;
  const previewAccount = { name: "Preview", identifier: "preview-closed", email: "preview-closed@example.com" };
  await setUpSubApplication(testServer.server, {
    ...CALENDAR_APPLICATION,
    parentIdentifier: site,
    previewAccounts: [{ ...previewAccount, roles: [] }],
  });
  expect(CALENDAR_APPLICATION.closed).toBe(true);
  const ask = (access: Access) =>
    call(
      "access-create",
      { type: "artificial-intelligence", applicationIdentifier: CALENDAR_APPLICATION.identifier },
      access,
    );
  const accessesOf = async (accountId: string) =>
    await database
      .selectFrom("access")
      .innerJoin("application", "application.id", "access.application_id")
      .select("access.id")
      .where("access.account_id", "=", accountId)
      .where("application.identifier", "=", CALENDAR_APPLICATION.identifier)
      .execute();
  // An account made later (sign-up) is never let in by itself.
  const { access } = await signUp("closed-later@example.com", "closed-later");
  const refused = await ask(access);
  expect(refused).toEqual({ status: "refused", reason: "closed" });
  expect(statusOf(refused as Parameters<typeof statusOf>[0])).toBe(403);
  expect(await accessesOf(access.accountId)).toEqual([]);
  // The owner and a preview account (a test account) hold the entry Role: their keys are made.
  for (const address of ["owner@example.com", previewAccount.email]) {
    const letIn = await signIn(address);
    expect(await ask(letIn)).toMatchObject({ status: "done", token: expect.any(String) });
    expect(await accessesOf(letIn.accountId)).toHaveLength(1);
  }
});
