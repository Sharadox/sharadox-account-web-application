import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { createAccess } from "@sharadox/account-web-library/access-create";
import { setAvatar } from "@sharadox/account-web-library/avatar-set";
import { createApplication } from "@sharadox/account-web-library/application";
import { addApplicationAddress } from "@sharadox/account-web-library/application-address";
import { createApplicationSecret } from "@sharadox/account-web-library/application-secret";
import { defineAction } from "@sharadox/account-web-library/action";
import { addAccountRole, createRole, setRoleAction } from "@sharadox/account-web-library/role";
import { addPunishmentRole, createPunishment } from "@sharadox/account-web-library/punishment";
import { defineRule } from "@sharadox/account-web-library/rule";
import { issuePunishment } from "@sharadox/account-web-library/punishment-issue";
import { requestPunishmentReview } from "@sharadox/account-web-library/punishment-review";
import { decidePunishmentReview } from "@sharadox/account-web-library/punishment-review-decide";
import { serverApplicationId } from "@sharadox/account-web-library/account-application";
import {
  createApplicationCommunication,
  markApplicationCommunicationRead,
} from "@sharadox/account-web-library/communication";
import { disableCommunication } from "@sharadox/account-web-library/communication-disabled";
import {
  confirmAuthenticatorApplication,
  startAuthenticatorApplication,
} from "@sharadox/account-web-library/authenticator-application-set-up";
import { decodeBase32 } from "@sharadox/account-web-library/base-32";
import { totpCode } from "@sharadox/account-web-library/totp";
import { prepareAccountSystem } from "@sharadox/account-web-library/account-prepare";
import { setUpSubApplication } from "@sharadox/account-web-library/sub-application-set-up";
import { CALENDAR_APPLICATION } from "@sharadox/sharadox-web-library/content/product-application";

const state = vi.hoisted(() => ({ server: undefined as unknown, tags: [] as string[][], lives: [] as string[] }));
vi.mock("next/cache", () => ({
  cacheTag: (...tags: string[]) => void state.tags.push(tags),
  cacheLife: (life: string) => void state.lives.push(life),
}));
vi.mock("@sharadox/sharadox-account-web-application/server/account-server", () => ({
  accountServer: async () => state.server,
}));
const data = await import("@sharadox/sharadox-account-web-application/server/account-data");

let testServer: TestServer;
beforeAll(async () => {
  testServer = await createTestServer();
  state.server = testServer.server;
});
afterAll(async () => testServer.close());

test("before the site's Application exists: no Rules, no Actions to limit an Access to", async () => {
  expect(await data.cachedRules()).toEqual({ items: [], nextCursor: null });
  expect(state.tags.at(-1)).toEqual(["rules"]);
  expect(await data.cachedGrantableActions()).toEqual([]);
  await prepareAccountSystem(testServer.server, {
    owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
    rules: [{ identifier: "spam", punishments: [{ identifier: "ban", seconds: 86_400 }] }],
  });
  expect(await data.cachedRules()).toEqual({
    items: [{ id: expect.any(String), identifier: "spam", punishments: [{ identifier: "ban", seconds: 86_400 }] }],
    nextCursor: null,
  });
  // Every way of every Action of the site's Application.
  const grantable = await data.cachedGrantableActions();
  const application = testServer.server.application.identifier;
  expect(grantable).toContainEqual({ applicationIdentifier: application, actionIdentifier: "account", way: "read" });
  expect(grantable).toContainEqual({ applicationIdentifier: application, actionIdentifier: "account", way: "delete" });
  expect(grantable).not.toContainEqual({
    applicationIdentifier: application,
    actionIdentifier: "account",
    way: "write",
  });
  // A product set up as a sub-Application of the site's: its Actions too, after the site's own, so a key can be made
  // for it. Its deploy step knows none of this site's tags: the list lives minutes, not days.
  await setUpSubApplication(testServer.server, { ...CALENDAR_APPLICATION, parentIdentifier: application });
  const withProduct = await data.cachedGrantableActions();
  expect(state.lives.at(-1)).toBe("minutes");
  expect(withProduct.slice(0, grantable.length)).toEqual(grantable);
  expect(withProduct.slice(grantable.length)).toContainEqual({
    applicationIdentifier: CALENDAR_APPLICATION.identifier,
    actionIdentifier: "calendar",
    way: "read",
  });
});

test("an account's data in the screens' shapes, each read tagged with the account", async () => {
  const { database } = testServer.server;
  const now = Date.now();
  const ana = await createTestAccount(database, "ana");
  const rui = await createTestAccount(database, "rui");
  expect(await data.cachedProfile(ana.accountId)).toEqual({
    accountId: ana.accountId,
    name: expect.any(String),
    identifier: "ana",
    avatarUrl: null,
  });
  expect(state.tags.at(-1)).toEqual([`account:${ana.accountId}`, "account"]);
  expect(await data.cachedProfile("00000000-0000-7000-8000-000000000000")).toBeNull();
  await setAvatar(testServer.server, {
    accountId: ana.accountId,
    contentType: "image/svg+xml",
    bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'),
  });
  expect((await data.cachedProfile(ana.accountId))!.avatarUrl).toMatch(/^\/avatar\/[0-9a-f-]+\.svg$/);

  // Security: Emails, an Authenticator Application, Accesses.
  const setup = await startAuthenticatorApplication(testServer.server, {
    accountId: ana.accountId,
    issuer: "Test",
    now,
  });
  await confirmAuthenticatorApplication(testServer.server, {
    accountId: ana.accountId,
    ticket: setup.ticket,
    code: totpCode(decodeBase32(setup.secret), now),
    now,
  });
  const emails = await data.cachedEmails(ana.accountId);
  expect(emails).toEqual({
    items: [expect.objectContaining({ address: expect.stringContaining("@"), createdAt: expect.any(String) })],
    nextCursor: null,
  });
  expect((await data.cachedAuthenticatorApplications(ana.accountId)).items).toEqual([
    { authenticationMethodId: expect.any(String), required: false, createdAt: expect.any(String) },
  ]);
  const siteApplicationId = await serverApplicationId(testServer.server);
  const { accessId } = await createAccess(database, {
    type: "human",
    accountId: ana.accountId,
    applicationId: siteApplicationId,
    expiresAt: new Date(now + 60_000),
  });
  await createAccess(database, { type: "application", accountId: ana.accountId, applicationId: siteApplicationId });
  const { items: accesses } = await data.cachedAccesses(ana.accountId, accessId);
  expect(accesses.find(({ current }) => current)).toMatchObject({ expiresAt: expect.any(String), type: "human" });
  expect(accesses.find(({ current }) => !current)).toMatchObject({ expiresAt: null, type: "application" });
  expect(state.lives.at(-1)).toBe("minutes");

  // Communications: the bell of the site's Application, and the switches per type and per Email.
  const site = { accountId: ana.accountId, applicationId: siteApplicationId };
  const first = await createApplicationCommunication(database, { ...site, identifier: "contact-added" });
  await createApplicationCommunication(database, { ...site, identifier: "contact-added" });
  if (first.created)
    await markApplicationCommunicationRead(database, {
      accountId: ana.accountId,
      applicationCommunicationId: first.applicationCommunicationId,
    });
  const { items: communications } = await data.cachedCommunications(ana.accountId);
  expect(await data.cachedUnreadCommunications(ana.accountId)).toBe(1);
  expect(communications.map(({ readAt }) => readAt === null).sort()).toEqual([false, true]);
  expect(communications[0]!.createdAt).toEqual(expect.any(String));
  const [email] = emails.items;
  await disableCommunication(database, {
    accountId: ana.accountId,
    identifier: "inactivity-warning",
    type: "contact",
    contactId: email!.contactId,
  });
  const { items: settings } = await data.cachedCommunicationSettings(ana.accountId);
  expect(settings.find(({ identifier }) => identifier === "inactivity-warning")).toMatchObject({
    required: false,
    contacts: [{ contactId: email!.contactId, enabled: false }],
  });
  expect(settings.find(({ identifier }) => identifier === "authentication-code")).toMatchObject({ required: true });

  // The account's Application Accounts: the site's, where it signs in.
  expect((await data.cachedApplicationAccounts(ana.accountId)).items).toEqual([
    expect.objectContaining({ applicationId: siteApplicationId, hosting: true, createdAt: expect.any(String) }),
  ]);

  // The account's language: English until one is chosen, among the site's.
  expect(await data.cachedLanguage(ana.accountId)).toEqual({ language: "en", languages: ["en"] });
  expect(state.tags.at(-1)).toContain(`account:${ana.accountId}`);

  // An Application with everything in it; Punishments, a Punishment Review and the Ban.
  const created = await createApplication(database, { ownerAccountId: ana.accountId, identifier: "ana-shop" });
  const applicationId = created.created ? created.applicationId : "";
  const actor = { actorAccountId: ana.accountId, applicationId };
  await defineAction(database, { ...actor, identifier: "order", ways: { read: { requiresAuthentication: false } } });
  await createRole(database, { ...actor, identifier: "staff" });
  await setRoleAction(database, {
    ...actor,
    roleIdentifier: "staff",
    actionIdentifier: "order",
    way: "read",
    effect: "permission",
  });
  await addAccountRole(database, { ...actor, roleIdentifier: "staff", accountId: rui.accountId });
  await createPunishment(database, { ...actor, identifier: "mute" });
  await addPunishmentRole(database, { ...actor, punishmentIdentifier: "mute", roleIdentifier: "staff" });
  await addApplicationAddress(database, { ...actor, address: "https://shop.example.com/back" });
  await createApplicationSecret(database, actor);
  const rule = await defineRule(database, {
    ...actor,
    identifier: "spam",
    punishments: [{ identifier: "mute", seconds: null }],
  });
  const notice = await defineRule(database, {
    ...actor,
    identifier: "noise",
    punishments: [{ identifier: "mute", seconds: 86_400 }],
  });
  const page = <Item>(...items: Item[]) => ({ items, nextCursor: null });
  const applications = await data.cachedApplications(ana.accountId);
  expect(applications).toEqual(
    page(
      expect.objectContaining({
        identifier: "ana-shop",
        hasSecret: true,
        returnAddresses: page("https://shop.example.com/back"),
        languages: ["en"],
        issuedPunishments: page(),
        punishments: page({ id: expect.any(String), identifier: "mute", roleIdentifiers: ["staff"] }),
        actions: page(
          expect.objectContaining({ identifier: "order", ways: [{ way: "read", requiresAuthentication: false }] }),
        ),
        roles: page(
          // Every account has the Index Role: its members are never listed.
          expect.objectContaining({ identifier: "ana-shop-index", index: true, members: page() }),
          expect.objectContaining({
            identifier: "staff",
            actions: [{ actionIdentifier: "order", way: "read", effect: "permission" }],
            members: page(expect.objectContaining({ accountId: rui.accountId, identifier: "rui" })),
          }),
        ),
      }),
    ),
  );
  expect(await data.cachedApplications(rui.accountId)).toEqual(page());
  // Each part of an Application a page at a time; nothing of one the account doesn't own.
  expect((await data.cachedActions(ana.accountId, applicationId)).items).toHaveLength(1);
  expect((await data.cachedApplicationRules(ana.accountId, applicationId)).items).toHaveLength(2);
  expect((await data.cachedApplicationPunishments(ana.accountId, applicationId)).items).toHaveLength(1);
  expect((await data.cachedReturnAddresses(ana.accountId, applicationId)).items).toHaveLength(1);
  expect((await data.cachedApplicationRoles(ana.accountId, applicationId)).items).toHaveLength(2);
  expect((await data.cachedRoleMembers(ana.accountId, applicationId, "staff")).items).toHaveLength(1);
  // Every account has the Index Role, named after its Application: its accounts are never listed.
  expect(await data.cachedRoleMembers(ana.accountId, applicationId, "Ana-Shop-Index")).toEqual(page());
  for (const read of [
    data.cachedActions,
    data.cachedApplicationRules,
    data.cachedApplicationPunishments,
    data.cachedReturnAddresses,
    data.cachedApplicationRoles,
    data.cachedIssuedPunishments,
  ])
    expect(await read(rui.accountId, applicationId)).toEqual(page());
  expect(await data.cachedRoleMembers(rui.accountId, applicationId, "staff")).toEqual(page());
  const muted = await issuePunishment(testServer.server, {
    actorAccountId: ana.accountId,
    ruleId: rule.defined ? rule.ruleId : "",
    accountId: rui.accountId,
  });
  await issuePunishment(testServer.server, {
    actorAccountId: ana.accountId,
    ruleId: notice.defined ? notice.ruleId : "",
    accountId: rui.accountId,
  });
  expect(await data.cachedPunishments(ana.accountId)).toEqual([]);
  const issued = (await data.cachedIssuedPunishments(ana.accountId, applicationId)).items;
  expect(issued.map(({ ruleIdentifier }) => ruleIdentifier).sort()).toEqual(["noise", "spam"]);
  expect(issued[0]).toMatchObject({ identifier: "rui", createdAt: expect.any(String) });
  // Rui's Punishments in every Application.
  const held = await data.cachedPunishments(rui.accountId);
  expect(held.map(({ endsAt }) => endsAt === null).sort()).toEqual([false, true]);
  expect(held[0]).toMatchObject({ applicationIdentifier: "ana-shop", punishmentIdentifier: "mute" });
  const issuedPunishmentId = muted.issued ? muted.punishments[0]!.issuedPunishmentId : "";
  const asked = await requestPunishmentReview(database, {
    keyring: testServer.server.keyring,
    accountId: rui.accountId,
    issuedPunishmentId,
    statement: "Not spam.",
  });
  await requestPunishmentReview(database, {
    keyring: testServer.server.keyring,
    accountId: rui.accountId,
    issuedPunishmentId,
    statement: "Really not.",
  });
  if (asked.requested)
    await decidePunishmentReview(testServer.server, {
      actorAccountId: ana.accountId,
      punishmentReviewId: asked.punishmentReviewId,
      outcome: "upheld",
    });
  const { items: reviews } = await data.cachedPunishmentReviews(ana.accountId);
  expect(reviews.map(({ decision }) => decision?.outcome ?? "none").sort()).toEqual(["none", "upheld"]);
  expect(await data.cachedRoles(rui.accountId)).toEqual({
    items: [{ applicationIdentifier: "ana-shop", roleIdentifier: "staff" }],
    nextCursor: null,
  });
  // A Ban in the site's Application is one more Punishment, its end like any other's.
  const siteRule = await database
    .selectFrom("rule")
    .innerJoin("application", "application.id", "rule.application_id")
    .select(["rule.id", "application.owner_account_id"])
    .where("application.id", "=", siteApplicationId)
    .executeTakeFirstOrThrow();
  await issuePunishment(testServer.server, {
    actorAccountId: siteRule.owner_account_id,
    ruleId: siteRule.id,
    accountId: rui.accountId,
  });
  const banned = await data.cachedPunishments(rui.accountId);
  expect(banned).toHaveLength(3);
  expect(
    banned.find(({ applicationIdentifier }) => applicationIdentifier === testServer.server.application.identifier),
  ).toMatchObject({
    punishmentIdentifier: "ban",
    endsAt: expect.any(String),
  });
});
