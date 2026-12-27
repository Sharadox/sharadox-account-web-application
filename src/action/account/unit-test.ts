import { accessTypeOf } from "@sharadox/account-web-library/access-type";
import { identifierValueIndex } from "@sharadox/account-web-library/identifier-value-field";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import { ACCOUNT_APPLICATION } from "@sharadox/sharadox-web-library/content/account";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { createTestSolution } from "@sharadox/account-web-library/test-solution";
import { createAccess } from "@sharadox/account-web-library/access-create";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { encodeCursor } from "@sharadox/account-web-library/page";
import {
  countUnreadApplicationCommunications,
  createApplicationCommunication,
} from "@sharadox/account-web-library/communication";
import { decodeBase32 } from "@sharadox/account-web-library/base-32";
import { totpCode } from "@sharadox/account-web-library/totp";
import { serverApplicationId } from "@sharadox/account-web-library/account-application";
import { sealCommunicationDisable } from "@sharadox/account-web-library/communication-disable-link";
import { codeChallenge } from "@sharadox/account-web-library/code-challenge";
import { prepareAccountSystem } from "@sharadox/account-web-library/account-prepare";
import { issuePunishment } from "@sharadox/account-web-library/punishment-issue";
import { createTestPasskey } from "@sharadox/account-web-library/test-passkey";
import { TEST_ACCOUNT_KEY, TEST_ACCOUNT_SETUP } from "@sharadox/account-web-library/test-account-key";

const state = vi.hoisted(() => ({
  server: undefined as unknown,
  tokens: [] as string[],
  chosen: undefined as string | undefined,
  referer: null as string | null,
  tasks: [] as (() => Promise<void>)[],
}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T>(work: T) => work }));
vi.mock("next/cache", () => ({ updateTag: () => {}, cacheTag: () => {}, cacheLife: () => {} }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(state.referer ? { referer: state.referer } : {}),
}));
vi.mock("next/server", () => ({ after: (task: () => Promise<void>) => void state.tasks.push(task) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));
vi.mock("@sharadox/sharadox-account-web-application/server/account-server", () => ({
  accountServer: async () => state.server,
}));
vi.mock("@sharadox/sharadox-account-web-application/server/access-cookie", () => ({
  readAccessTokens: async () => state.tokens,
  readChosenAccess: async () => state.chosen,
  chooseAccess: async (accessId: string) => void (state.chosen = accessId),
  keepAccessToken: async (token: string, accessId: string) => {
    state.tokens = [...state.tokens, token];
    state.chosen = accessId;
    return [];
  },
  forgetAccessToken: async (token: string) => void (state.tokens = state.tokens.filter((kept) => kept !== token)),
  forgetEveryAccessToken: async () => void (state.tokens = []),
}));
const actions = await import("@sharadox/sharadox-account-web-application/action/account");
const { communicationData, encryptionStateData, passkeyData } =
  await import("@sharadox/sharadox-account-web-application/server/screen-data");

let testServer: TestServer;
const flush = async () => {
  while (state.tasks.length) await state.tasks.shift()!();
};
const lastCode = (address: string) => testServer.codes.filter((delivery) => delivery.address === address).at(-1)!.code;
const en = "en";
const solve = () => createTestSolution(testServer.server);

let site: { ownerAccountId: string; applicationId: string };
beforeAll(async () => {
  testServer = await createTestServer();
  testServer.server.application = { ...testServer.server.application, languages: ACCOUNT_APPLICATION.languages };
  state.server = testServer.server;
  site = (await prepareAccountSystem(testServer.server, {
    owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
    rules: [{ identifier: "spam", punishments: [{ identifier: "ban", seconds: null }] }],
  }))!;
});
afterAll(async () => testServer.close());
beforeEach(() => void (state.referer = null));

/** Signs an Email up or in through the Authentication screen's actions. */
async function authenticate(address: string, identifier?: string) {
  const started = await actions.startAuthenticationAction(en, {
    identification: { type: "email", address },
    solution: await solve(),
  });
  if (started.status !== "started") throw new Error("not started");
  const reference = started.view.methods[0]!.reference;
  const sent = await actions.requestCodeAction(en, {
    ticket: started.view.ticket,
    reference,
    solution: await createTestSolution(testServer.server),
  });
  if (sent.status !== "sent") throw new Error("not sent");
  expect(sent.expiresAt).toMatch(/Z$/);
  await flush();
  const proven = await actions.proveAction(en, {
    ticket: sent.view.ticket,
    reference,
    code: lastCode(address),
    solution: await solve(),
  });
  if (proven.status !== "proven") throw new Error("not proven");
  if (proven.view.step === "create-account") {
    expect(
      await actions.authenticationIdentifierAvailabilityAction(en, {
        ticket: proven.view.ticket,
        value: identifier!,
        solution: await solve(),
      }),
    ).toEqual({ available: true });
    return actions.createAccountAction(en, {
      ticket: proven.view.ticket,
      name: "Ana",
      identifier: identifier!,
      solution: await solve(),
      deleteAfterThirtyDays: false,
    });
  }
  return actions.completeAction(en, {
    ticket: proven.view.ticket,
    solution: await solve(),
    deleteAfterThirtyDays: false,
  });
}

test("the Authentication screen's actions: sign up, refusals in its shapes", async () => {
  expect(await actions.challengeAction(en)).toMatchObject({ salt: expect.any(String) });
  expect(
    await actions.startAuthenticationAction(en, {
      identification: { type: "identifier", value: "!" },
      solution: await solve(),
    }),
  ).toMatchObject({ status: "refused" });
  expect(
    await actions.requestCodeAction(en, {
      ticket: "x",
      reference: "y",
      solution: await createTestSolution(testServer.server),
    }),
  ).toMatchObject({ status: "refused" });
  expect(
    await actions.proveAction(en, { ticket: "x", reference: "y", code: "000000", solution: await solve() }),
  ).toMatchObject({ status: "refused" });
  expect(
    await actions.completeAction(en, { ticket: "x", solution: await solve(), deleteAfterThirtyDays: false }),
  ).toMatchObject({ status: "refused" });
  expect(
    await actions.createAccountAction(en, {
      ticket: "x",
      name: "A",
      identifier: "a",
      solution: await solve(),
      deleteAfterThirtyDays: false,
    }),
  ).toMatchObject({ status: "refused" });
  expect(
    await actions.authenticationIdentifierAvailabilityAction(en, {
      ticket: "",
      value: "a".repeat(200),
      solution: await solve(),
    }),
  ).toMatchObject({ available: false, reason: "input" });
  expect(await authenticate("ana@example.com", "ana")).toEqual({ status: "created" });
  expect(state.tokens).toHaveLength(1);
  // A second code at once is held back, with how long to wait.
  const started = await actions.startAuthenticationAction(en, {
    identification: { type: "email", address: "ana@example.com" },
    solution: await solve(),
  });
  if (started.status !== "started") throw new Error("not started");
  const request = async () =>
    actions.requestCodeAction(en, {
      ticket: started.view.ticket,
      reference: started.view.methods[0]!.reference,
      solution: await createTestSolution(testServer.server),
    });
  await request();
  expect(await request()).toMatchObject({ status: "refused", retryAfterSeconds: expect.any(Number) });
  const anaTokens = state.tokens.slice();
  expect(await authenticate("owner@example.com")).toEqual({ status: "signed-in" });
  state.tokens = anaTokens;
  state.chosen = undefined;
});

test("Profile, Authentication Methods and Access", async () => {
  expect(await actions.changeNameAction(en, "Ana Silva")).toBeNull();
  expect(await actions.changeNameAction(en, "")).toMatchObject({ reason: expect.any(String) });
  expect(await actions.changeLanguageAction(en, "en")).toBeNull();
  expect(await actions.changeLanguageAction(en, "fr")).toEqual({ reason: "language-unsupported" });
  const form = new FormData();
  form.set(
    "avatar",
    new File(['<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'], "a.svg", { type: "image/svg+xml" }),
  );
  expect(await actions.changeAvatarAction(en, form)).toBeNull();
  expect(await actions.changeAvatarAction(en, new FormData())).toEqual({ reason: "empty" });
  expect(await actions.removeAvatarAction(en)).toBeNull();
  expect(await actions.identifierAvailabilityAction(en, "ana-silva")).toEqual({ available: true });
  expect(await actions.identifierAvailabilityAction(en, "a".repeat(100))).toMatchObject({
    available: false,
    reason: "input",
  });
  expect(await actions.changeIdentifierAction(en, "ana-silva")).toBeNull();

  const sent = await actions.requestEmailAction(en, {
    address: "ana2@example.com",
    solution: await createTestSolution(testServer.server),
  });
  if (!("status" in sent)) throw new Error("not sent");
  await flush();
  expect(
    await actions.confirmEmailAction(en, {
      contactId: sent.contactId,
      code: lastCode("ana2@example.com"),
      required: false,
    }),
  ).toBeNull();
  expect(
    await actions.requestEmailAction(en, {
      address: "ana2@example.com",
      solution: await createTestSolution(testServer.server),
    }),
  ).toMatchObject({ reason: expect.any(String) });
  const { database } = testServer.server;
  const anaId = (
    await database
      .selectFrom("account_identifier")
      .innerJoin("identifier", "identifier.id", "account_identifier.identifier_id")
      .select("account_identifier.account_id")
      .where("identifier.value_index", "=", await identifierValueIndex(testServer.server.keyring, "ana-silva"))
      .executeTakeFirstOrThrow()
  ).account_id;
  const method = await database
    .selectFrom("authentication_method")
    .select("id")
    .where("account_id", "=", anaId)
    .limit(1)
    .executeTakeFirstOrThrow();
  expect(await actions.setRequiredAction(en, { authenticationMethodId: method.id, required: false })).toBeNull();
  expect(await actions.removeEmailAction(en, sent.contactId)).toBeNull();
  const setup = await actions.startAuthenticatorApplicationAction(en);
  if (!("ticket" in setup)) throw new Error("no setup");
  const code = totpCode(decodeBase32(setup.secret), Date.now());
  expect(
    await actions.confirmAuthenticatorApplicationAction(en, { ticket: setup.ticket, code, required: false }),
  ).toBeNull();
  const added = await database
    .selectFrom("authentication_method")
    .select("id")
    .where("account_id", "=", anaId)
    .orderBy("id", "desc")
    .executeTakeFirstOrThrow();
  expect(await actions.removeAuthenticatorApplicationAction(en, added.id)).toBeNull();

  const created = await actions.createAccessAction(en, {
    type: "artificial-intelligence",
    applicationIdentifier: "example",
    authorizations: [{ actionIdentifier: "account", way: "read" }],
    expiresAt: null,
  });
  expect(created).toMatchObject({ status: "created", token: expect.any(String) });
  expect(
    await actions.createAccessAction(en, {
      type: "application",
      applicationIdentifier: "example",
      authorizations: [],
      expiresAt: "2000-01-01T00:00:00Z",
    }),
  ).toMatchObject({
    reason: "expires-invalid",
  });
  // Made with its type (any of the three); a forged request without one, or with another word, is refused.
  const newest = () =>
    database
      .selectFrom("access")
      .select(["id", accessTypeOf("access.id").as("type")])
      .orderBy("access.id", "desc")
      .limit(1)
      .executeTakeFirstOrThrow();
  expect((await newest()).type).toBe("artificial-intelligence");
  expect(
    await actions.createAccessAction(en, {
      type: "human",
      applicationIdentifier: "example",
      authorizations: [],
      expiresAt: null,
    }),
  ).toMatchObject({ status: "created" });
  expect((await newest()).type).toBe("human");
  for (const type of ["robot", undefined])
    expect(
      await actions.createAccessAction(en, {
        type: type as "application",
        applicationIdentifier: "example",
        authorizations: [],
        expiresAt: null,
      }),
    ).toMatchObject({ reason: "input" });
  // Its type switched, then back; a forged type is refused.
  const human = await newest();
  expect(await actions.setAccessTypeAction(en, human.id, "application")).toBeNull();
  expect((await newest()).type).toBe("application");
  expect(await actions.setAccessTypeAction(en, human.id, "robot" as "human")).toMatchObject({ reason: "input" });
  expect(await actions.deleteAccessAction(en, human.id)).toBeNull();
  const other = await database
    .selectFrom("access")
    .select("id")
    .orderBy("id", "desc")
    .limit(1)
    .executeTakeFirstOrThrow();
  expect(await actions.deleteAccessAction(en, other.id)).toBeNull();
});

test("an Action that needs a recent Authentication sends the visitor to prove it's them, then back", async () => {
  const { database } = testServer.server;
  const rui = await createTestAccount(database, "rui", {
    applicationIdentifier: testServer.server.application.identifier,
  });
  const applicationId = await serverApplicationId(testServer.server);
  state.tokens = [
    ...state.tokens,
    (await createAccess(database, { type: "application", accountId: rui.accountId, applicationId })).token,
  ];
  state.chosen = undefined;
  state.referer = "https://account.sharadox.com/en/data?x=1";
  await expect(actions.deleteAccountAction(en)).rejects.toThrow(
    "redirect /en/authentication?return=%2Fen%2Fdata%3Fx%3D1&confirm",
  );
  state.referer = null;
  await expect(actions.startAuthenticatorApplicationAction(en)).rejects.toThrow(
    "redirect /en/authentication?return=%2Fen&confirm",
  );
  // There, the Authentication of the Action starts in the browser, with a solved proof of work.
  const solution = await solve();
  expect(await actions.startActionAuthenticationAction(en, { solution })).toMatchObject({
    status: "started",
    view: { step: "methods" },
  });
  // Each solution works once.
  expect(await actions.startActionAuthenticationAction(en, { solution })).toMatchObject({
    status: "refused",
    reason: "proof",
  });
  const form = new FormData();
  form.set("account", rui.accountId);
  await actions.signOutAction(form);
  expect(state.tokens).toHaveLength(1);
});

test("Communications, Application Accounts, Applications and Punishment Reviews", async () => {
  const { database } = testServer.server;
  const accountId = (await database.selectFrom("access").select("account_id").executeTakeFirstOrThrow()).account_id;
  const siteApplicationId = await serverApplicationId(testServer.server);
  // More than a page: the bell shows the latest 100, its badge counts every unread one, Mark All as Read reads all.
  for (let index = 0; index < 101; index++)
    await createApplicationCommunication(database, {
      accountId,
      applicationId: siteApplicationId,
      identifier: "contact-added",
    });
  const page = await actions.loadCommunicationsAction();
  expect(page.communications).toHaveLength(100);
  expect(page.unread).toBeGreaterThanOrEqual(101);
  const first = await communicationData();
  const second = await actions.readCommunicationPageAction(first.nextCursor!);
  expect(second.items.length).toBeGreaterThanOrEqual(1);
  expect(second.items.map(({ id }) => id)).not.toContain(first.items[0]!.id);
  expect(await actions.readCommunicationPageAction("not a cursor!")).toEqual({ items: [], nextCursor: null });
  // Every list's next page, as the account in use: a cursor that isn't one is an empty page.
  const none = { items: [], nextCursor: null };
  for (const read of [
    actions.readRolePageAction,
    actions.readEmailPageAction,
    actions.readAuthenticatorApplicationPageAction,
    actions.readAccessPageAction,
    actions.readCommunicationSettingPageAction,
    actions.readApplicationAccountPageAction,
    actions.readApplicationPageAction,
    actions.readPunishmentReviewPageAction,
    actions.readRulePageAction,
  ])
    expect(await read("not a cursor!")).toEqual(none);
  const part = { applicationId: siteApplicationId, cursor: "not a cursor!" };
  for (const read of [
    actions.readActionPageAction,
    actions.readApplicationRolePageAction,
    actions.readApplicationPunishmentPageAction,
    actions.readApplicationRulePageAction,
    actions.readIssuedPunishmentPageAction,
    actions.readReturnAddressPageAction,
  ])
    expect(await read(part)).toEqual(none);
  expect(await actions.readRoleMemberPageAction({ ...part, roleIdentifier: "staff" })).toEqual(none);
  // The public Rules after the last one: nothing more.
  expect(await actions.readRulePageAction(encodeCursor(["~", "ffffffff-ffff-7fff-bfff-ffffffffffff"]))).toEqual(none);
  expect(await actions.markReadAction(en, [page.communications[0]!.id])).toBeNull();
  expect(await actions.markReadAction(en, ["00000000-0000-7000-8000-000000000000"])).toMatchObject({ reason: "none" });
  expect(await actions.markReadAction(en)).toBeNull();
  expect(await countUnreadApplicationCommunications(database, { accountId, applicationId: siteApplicationId })).toBe(0);
  expect(await actions.deleteCommunicationAction(en, page.communications[1]!.id)).toBeNull();
  const contactId = (
    await database
      .selectFrom("account_contact")
      .select("contact_id")
      .where("account_id", "=", accountId)
      .executeTakeFirstOrThrow()
  ).contact_id;
  const warning = { identifier: "inactivity-warning", type: "contact", contactId } as const;
  expect(await actions.setCommunicationAction(en, { ...warning, enabled: false })).toBeNull();
  expect(await actions.setCommunicationAction(en, { ...warning, enabled: true })).toBeNull();
  const added = { identifier: "contact-added", type: "application" } as const;
  expect(await actions.setCommunicationAction(en, { ...added, enabled: false })).toBeNull();
  expect(await actions.setCommunicationAction(en, { ...added, enabled: true })).toBeNull();
  // An inactivity warning's link turns it off for its Email without a Sign In; a link that no longer works says so.
  const ticket = sealCommunicationDisable(testServer.server, {
    accountId,
    identifier: "inactivity-warning",
    contactId,
  });
  expect(await actions.disableCommunicationFromLinkAction(ticket)).toBeNull();
  expect(await actions.disableCommunicationFromLinkAction("expired")).toEqual({ reason: "ticket" });
  expect(await actions.setCommunicationAction(en, { ...warning, enabled: true })).toBeNull();

  expect(await actions.createApplicationAction(en, "ana-shop")).toBeNull();
  const applicationId = (
    await database.selectFrom("application").select("id").where("identifier", "=", "ana-shop").executeTakeFirstOrThrow()
  ).id;
  const app = { applicationId };
  expect(
    await actions.defineActionAction(en, {
      ...app,
      identifier: "order",
      ways: { read: { requiresAuthentication: false } },
    }),
  ).toBeNull();
  expect(await actions.createRoleAction(en, { ...app, identifier: "staff" })).toBeNull();
  const role = { ...app, roleIdentifier: "staff" };
  const link = { ...role, actionIdentifier: "order", way: "read" as const };
  expect(await actions.setRoleActionAction(en, { ...link, effect: "prohibition" })).toBeNull();
  expect(await actions.setRoleActionAction(en, { ...link, effect: "permission" })).toBeNull();
  const zoe = await createTestAccount(database, "zoe", {
    applicationIdentifier: testServer.server.application.identifier,
  });
  expect(await actions.addAccountRoleAction(en, { ...role, identifier: "zoe" })).toBeNull();
  expect(await actions.removeAccountRoleAction(en, { ...role, accountId: zoe.accountId })).toBeNull();
  expect(await actions.deleteRoleActionAction(en, link)).toBeNull();
  // A Punishment of the shop gives the staff Role while issued.
  expect(await actions.createPunishmentAction(en, { ...app, identifier: "mute" })).toBeNull();
  const muting = { ...app, punishmentIdentifier: "mute", roleIdentifier: "staff" };
  expect(await actions.addPunishmentRoleAction(en, muting)).toBeNull();
  expect(await actions.removePunishmentRoleAction(en, muting)).toBeNull();
  expect(await actions.addPunishmentRoleAction(en, muting)).toBeNull();
  expect(await actions.createPunishmentAction(en, { ...app, identifier: "gone" })).toBeNull();
  expect(await actions.deletePunishmentAction(en, { ...app, identifier: "gone" })).toBeNull();
  expect(await actions.deleteActionAction(en, { ...app, identifier: "order" })).toBeNull();
  expect(await actions.addReturnAddressAction(en, { ...app, address: "https://shop.example.com/back" })).toBeNull();
  expect(await actions.removeReturnAddressAction(en, { ...app, address: "https://shop.example.com/back" })).toBeNull();
  expect(await actions.createSecretAction(en, applicationId)).toMatchObject({
    status: "created",
    secret: expect.any(String),
  });
  expect(await actions.createSecretAction(en, "00000000-0000-7000-8000-000000000000")).toMatchObject({
    reason: expect.any(String),
  });
  expect(await actions.removeSecretAction(en, applicationId)).toBeNull();
  expect(
    await actions.defineRuleAction(en, {
      ...app,
      identifier: "spam",
      punishments: [{ identifier: "mute", seconds: null }],
    }),
  ).toBeNull();

  // Sign In with Sharadox: Continue and Cancel, only for a registered address, never under a Ban.
  expect(await actions.addReturnAddressAction(en, { ...app, address: "https://shop.example.com/back" })).toBeNull();
  const request = {
    applicationIdentifier: "ana-shop",
    returnAddress: "https://shop.example.com/back",
    codeChallenge: codeChallenge("a-verifier-long-enough-to-be-a-real-one-0123456789"),
    codeChallengeMethod: "S256",
    state: null,
  };
  // Zoe breaks the Rule, asks for a Review; Ana decides it.
  const ruleId = (
    await database.selectFrom("rule").select("id").where("application_id", "=", applicationId).executeTakeFirstOrThrow()
  ).id;
  expect(await actions.setLanguagesAction(en, { ...app, languages: ["pt"] })).toBeNull();
  expect(await actions.setLanguagesAction(en, { ...app, languages: ["not a language"] })).toEqual({
    reason: "language-invalid",
  });
  expect(await actions.issuePunishmentAction(en, { ...app, ruleIdentifier: "spam", identifier: "zoe" })).toBeNull();
  await flush();
  const punishment = await database
    .selectFrom("issued_punishment")
    .select("id")
    .where("rule_id", "=", ruleId)
    .executeTakeFirstOrThrow();
  // The site's own Rule broken too: a Ban in the site's Application (its Role prohibits nearly everything there).
  const siteRule = await database
    .selectFrom("rule")
    .select("id")
    .where("application_id", "=", siteApplicationId)
    .executeTakeFirstOrThrow();
  const banned = await issuePunishment(testServer.server, {
    actorAccountId: site.ownerAccountId,
    ruleId: siteRule.id,
    accountId: zoe.accountId,
  });
  const ana = state.tokens.slice();
  state.tokens = [
    (await createAccess(database, { type: "application", accountId: zoe.accountId, applicationId: siteApplicationId }))
      .token,
  ];
  state.chosen = undefined;
  expect(
    await actions.requestPunishmentReviewAction(en, {
      issuedPunishmentId: punishment.id,
      statement: "Not spam.",
    }),
  ).toBeNull();
  expect(await actions.proceedAuthorizationAction(en, request)).toEqual({ reason: "prohibition" });
  expect(await actions.startAuthenticatorApplicationAction(en)).toEqual({ reason: "prohibition" });
  await actions.switchAccountAction(new FormData());
  await actions.switchAccountAction(new FormData());
  const switchForm = new FormData();
  switchForm.set("account", "00000000-0000-7000-8000-000000000000");
  await actions.switchAccountAction(switchForm);
  state.tokens = ana;
  // The site's owner lifts the Ban: deleted, so its Role goes.
  await database
    .deleteFrom("issued_punishment")
    .where("id", "=", banned.issued ? banned.punishments[0]!.issuedPunishmentId : "")
    .execute();
  const reviewId = (await database.selectFrom("punishment_review").select("id").executeTakeFirstOrThrow()).id;
  expect(
    await actions.decidePunishmentReviewAction(en, { punishmentReviewId: reviewId, outcome: "lifted" }),
  ).toBeNull();
  await flush();
  // Issued again, then lifted straight away.
  expect(await actions.issuePunishmentAction(en, { ...app, ruleIdentifier: "spam", identifier: "zoe" })).toBeNull();
  await flush();
  const again = await database
    .selectFrom("issued_punishment")
    .select("id")
    .where("rule_id", "=", ruleId)
    .executeTakeFirstOrThrow();
  expect(await actions.liftPunishmentAction(en, { ...app, issuedPunishmentId: again.id })).toBeNull();
  expect(await actions.liftPunishmentAction(en, { ...app, issuedPunishmentId: again.id })).toEqual({
    reason: "none",
  });
  expect(await actions.deleteRuleAction(en, { ...app, identifier: "spam" })).toBeNull();
  expect(await actions.deleteRoleAction(en, { ...app, identifier: "staff" })).toBeNull();
  const unknown = { ...request, returnAddress: "https://elsewhere.example" };
  expect(await actions.proceedAuthorizationAction(en, request)).toMatchObject({ status: "leave" });
  expect(await actions.proceedAuthorizationAction(en, unknown)).toEqual({ reason: "application" });
  expect(await actions.cancelAuthorizationAction(en, request)).toEqual({
    status: "leave",
    address: "https://shop.example.com/back?error=access_denied",
  });
  expect(await actions.cancelAuthorizationAction(en, unknown)).toEqual({ reason: "application" });
  const anaAgain = state.tokens.slice();
  state.tokens = [];
  expect(await actions.proceedAuthorizationAction(en, request)).toEqual({ reason: "access" });
  state.tokens = anaAgain;
  // Ana's Application Account in her shop (she signed in to it with Continue): deleted; the site's stays.
  expect(await actions.deleteApplicationAccountAction(en, applicationId)).toBeNull();
  expect(await actions.deleteApplicationAccountAction(en, siteApplicationId)).toEqual({
    reason: "hosting-application",
  });
  expect(await actions.deleteApplicationAction(en, applicationId)).toBeNull();
  expect(await actions.deleteAllAccessesAction(en)).toBeNull();
  expect(state.tokens).toEqual([]);
  expect(await actions.markReadAction(en)).toEqual({ reason: "access" });
  expect(await actions.loadCommunicationsAction()).toEqual({ communications: [], unread: 0 });
  await actions.signOutAction(new FormData());
});

test("passkeys and the end-to-end keys from the screens, then Sign In With a Passkey", async () => {
  state.tokens = [];
  expect(await authenticate("pk@example.com", "pk")).toEqual({ status: "created" });
  expect(await passkeyData()).toEqual({ items: [], nextCursor: null });
  const passkey = createTestPasskey();
  const started = await actions.startPasskeyRegistrationAction(en);
  if (!("options" in started)) throw new Error("not started");
  expect(
    await actions.completePasskeyRegistrationAction(en, {
      response: passkey.register(started.options.challenge, { prf: { enabled: true } }),
      required: false,
    }),
  ).toBeNull();
  const [listed] = (await passkeyData()).items;
  expect(listed).toMatchObject({ prf: true, required: false, createdAt: expect.stringMatching(/Z$/) });
  const { authenticationMethodId, passkeyId } = listed!;
  expect(await actions.readPasskeyPageAction("not-a-cursor")).toEqual({ items: [], nextCursor: null });

  // The Encryption area: set up, a passkey that opens the data, a new recovery phrase, then unlocked by the passkey.
  expect(await encryptionStateData()).toMatchObject({ setUp: false, generation: null, passkeys: [{ passkeyId }] });
  expect(await actions.readAccountKeyAction(en)).toEqual({ reason: "not-set-up" });
  expect(await actions.createAccountKeyAction(en, TEST_ACCOUNT_SETUP)).toBeNull();
  expect(await actions.createAccountKeyAction(en, TEST_ACCOUNT_SETUP)).toEqual({ reason: "exists" });
  expect(
    await actions.addAccountKeyPasskeyWrapAction(en, {
      passkeyId,
      salt: TEST_ACCOUNT_KEY.salt,
      wrappedKey: TEST_ACCOUNT_KEY.wrappedKey,
    }),
  ).toBeNull();
  expect(await actions.setAccountKeyRecoveryAction(en, TEST_ACCOUNT_KEY.recoveryWrappedKey)).toBeNull();
  expect(await actions.readAccountKeyAction(en)).toMatchObject({ generation: 1, passkeyWraps: [{ passkeyId }] });
  expect(await encryptionStateData()).toMatchObject({
    setUp: true,
    generation: 1,
    recoveryPhraseMadeAt: expect.stringMatching(/Z$/),
    passkeys: [{ passkeyId, opensData: true, createdAt: expect.stringMatching(/Z$/) }],
  });
  const unlock = await actions.startPasskeyUnlockAction(en, { passkeyId });
  if (!("options" in unlock)) throw new Error("not started");
  const answer = passkey.authenticate(unlock.options.challenge);
  expect(await actions.verifyPasskeyUnlockAction(en, answer)).toEqual({ passkeyId });
  expect(await actions.verifyPasskeyUnlockAction(en, answer)).toEqual({ reason: "passkey" });

  // Sign In With a Passkey: no Identifier; the proof names the account (for the page's end-to-end encryption).
  const accountId = (await encryptionStateData()).accountId;
  await actions.signOutAction(new FormData());
  const passkeyStart = await actions.startAuthenticationAction(en, {
    identification: { type: "passkey" },
    solution: await solve(),
  });
  if (passkeyStart.status !== "started") throw new Error("not started");
  const proven = await actions.proveAction(en, {
    ticket: passkeyStart.view.ticket,
    reference: passkeyStart.view.methods[0]!.reference,
    response: passkey.authenticate(passkeyStart.view.passkeyOptions!.challenge),
    solution: await solve(),
  });
  expect(proven).toMatchObject({ status: "proven", accountId });
  // A known account's passkey among its methods: its own options.
  const byIdentifier = await actions.startAuthenticationAction(en, {
    identification: { type: "identifier", value: "pk" },
    solution: await solve(),
  });
  if (byIdentifier.status !== "started") throw new Error("not started");
  const method = byIdentifier.view.methods.find(({ type }) => type === "passkey")!;
  expect(
    await actions.startPasskeyAction(en, {
      ticket: byIdentifier.view.ticket,
      reference: method.reference,
      solution: await solve(),
    }),
  ).toMatchObject({ status: "started", options: { challenge: expect.any(String) } });
  expect(await actions.startPasskeyAction(en, { ticket: "x", reference: "y", solution: await solve() })).toMatchObject({
    status: "refused",
  });
  if (proven.status !== "proven") throw new Error("not proven");
  expect(
    await actions.completeAction(en, {
      ticket: proven.view.ticket,
      solution: await solve(),
      deleteAfterThirtyDays: false,
    }),
  ).toEqual({ status: "signed-in" });

  // Deleting a passkey asks for a recent Authentication (the sign-in just now is one).
  expect(await actions.deletePasskeyAction(en, authenticationMethodId)).toBeNull();
  expect(await passkeyData()).toEqual({ items: [], nextCursor: null });
  expect(await actions.startPasskeyUnlockAction(en, {})).toEqual({ reason: "passkey" });
  expect(await actions.startPasskeyRegistrationAction(en)).toHaveProperty("options");
  // Signed out, nothing.
  await actions.signOutAction(new FormData());
  expect(await actions.readAccountKeyAction(en)).toEqual({ reason: "access" });
  expect(await actions.startPasskeyRegistrationAction(en)).toEqual({ reason: "access" });
  expect(await encryptionStateData()).toEqual({
    accountId: "",
    setUp: false,
    generation: null,
    recoveryPhraseMadeAt: null,
    passkeys: [],
  });
});
