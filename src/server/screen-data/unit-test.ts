import { expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({
  signedIn: undefined as unknown,
  answers: [] as { actionIdentifier: string; way: string; allowed: boolean; reason?: string }[],
}));
vi.mock("@sharadox/account-web-library/way-answer-list", () => ({
  listWayAnswers: async () => state.answers,
}));
vi.mock("react", async (original) => ({ ...(await original<object>()), cache: (work: unknown) => work }));
vi.mock("@sharadox/sharadox-account-web-application/server/signed-in", () => ({
  readSignedIn: async () => state.signedIn,
}));
vi.mock("next/server", () => ({ connection: async () => {} }));
/** A page naming what was asked of it: the reader, its arguments. */
const page = (name: string) => vi.fn(async (...input: unknown[]) => ({ items: [name, ...input], nextCursor: null }));
vi.mock("@sharadox/sharadox-account-web-application/server/account-data", () => ({
  cachedGrantableActions: async () => ["action"],
  cachedProfile: async (accountId: string) => ({
    accountId,
    name: "Ana",
    identifier: "ana",
    avatarUrl: "/avatar/a.png",
  }),
  cachedRoles: page("roles"),
  cachedEmails: page("emails"),
  cachedAuthenticatorApplications: page("authenticator applications"),
  cachedAccesses: page("accesses"),
  cachedCommunications: page("communications"),
  cachedUnreadCommunications: async () => 3,
  // Communication settings are filtered by identifier, so the page names what was asked of it in identifiers.
  cachedCommunicationSettings: vi.fn(async (...input: unknown[]) => ({
    items: ["settings", ...input].map((identifier) => ({ identifier })),
    nextCursor: null,
  })),
  cachedApplicationAccounts: page("application accounts"),
  cachedLanguage: async () => ({ language: "pt", languages: ["en", "pt"] }),
  cachedApplications: page("applications"),
  cachedActions: page("actions"),
  cachedApplicationRoles: page("application roles"),
  cachedRoleMembers: page("members"),
  cachedApplicationPunishments: page("punishments"),
  cachedApplicationRules: page("rules"),
  cachedIssuedPunishments: page("issued"),
  cachedReturnAddresses: page("addresses"),
  cachedPunishmentReviews: page("reviews"),
  cachedPunishments: async () => ["punishment"],
}));
const data = await import("@sharadox/sharadox-account-web-application/server/screen-data");

const CURSOR = Buffer.from('["b"]').toString("base64url");
const APPLICATION = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
const SIGNED_IN = {
  current: { access: { accountId: "a", id: "access" } },
  server: { database: "database", application: { identifier: "sharadox-web-application" } },
};
const answer = (actionIdentifier: string, allowed: boolean, way = "read") =>
  allowed ? { actionIdentifier, way, allowed } : { actionIdentifier, way, allowed, reason: "prohibition" };

test("signed in: the account in use's data for each card, a first page of each list", async () => {
  state.signedIn = SIGNED_IN;
  state.answers = [];
  expect(await data.avatarData()).toEqual({ name: "Ana", avatarUrl: "/avatar/a.png" });
  expect(await data.nameData()).toBe("Ana");
  expect(await data.identifierData()).toBe("ana");
  expect(await data.deleteIdentifierData()).toBe("ana");
  expect(await data.languageData()).toEqual({ language: "pt", languages: ["en", "pt"] });
  const first = (name: string, ...input: unknown[]) => ({ items: [name, "a", ...input, null], nextCursor: null });
  expect(await data.roleData()).toEqual(first("roles"));
  expect(await data.emailData()).toEqual(first("emails"));
  expect(await data.authenticatorApplicationData()).toEqual(first("authenticator applications"));
  expect(await data.accessData()).toEqual(first("accesses", "access"));
  expect(await data.communicationData()).toEqual(first("communications"));
  expect(await data.unreadCommunicationData()).toBe(3);
  const settings = (...input: unknown[]) => ({
    items: ["settings", "a", ...input].map((identifier) => ({ identifier })),
    nextCursor: null,
  });
  expect(await data.communicationSettingData()).toEqual(settings(null));
  expect(await data.applicationAccountData()).toEqual(first("application accounts"));
  expect(await data.applicationData()).toEqual(first("applications"));
  expect(await data.punishmentReviewData()).toEqual(first("reviews"));
  expect(await data.punishmentData()).toEqual(["punishment"]);
  expect(await data.grantableActionData()).toEqual(["action"]);
});

test("the next pages, by the cursor the page before answered; an Application's by its id", async () => {
  state.signedIn = SIGNED_IN;
  state.answers = [];
  const next = (name: string, ...input: unknown[]) => ({ items: [name, "a", ...input, CURSOR], nextCursor: null });
  expect(await data.roleData(CURSOR)).toEqual(next("roles"));
  expect(await data.emailData(CURSOR)).toEqual(next("emails"));
  expect(await data.authenticatorApplicationData(CURSOR)).toEqual(next("authenticator applications"));
  expect(await data.accessData(CURSOR)).toEqual(next("accesses", "access"));
  expect(await data.communicationData(CURSOR)).toEqual(next("communications"));
  expect((await data.communicationSettingData(CURSOR)).items.map(({ identifier }) => identifier)).toEqual(
    next("settings").items,
  );
  expect(await data.applicationAccountData(CURSOR)).toEqual(next("application accounts"));
  expect(await data.applicationData(CURSOR)).toEqual(next("applications"));
  expect(await data.punishmentReviewData(CURSOR)).toEqual(next("reviews"));
  const part = { applicationId: APPLICATION, cursor: CURSOR };
  expect(await data.actionPageData(part)).toEqual(next("actions", APPLICATION));
  expect(await data.applicationRolePageData(part)).toEqual(next("application roles", APPLICATION));
  expect(await data.roleMemberPageData({ ...part, roleIdentifier: "staff" })).toEqual(
    next("members", APPLICATION, "staff"),
  );
  expect(await data.applicationPunishmentPageData(part)).toEqual(next("punishments", APPLICATION));
  expect(await data.applicationRulePageData(part)).toEqual(next("rules", APPLICATION));
  expect(await data.issuedPunishmentPageData(part)).toEqual(next("issued", APPLICATION));
  expect(await data.returnAddressPageData(part)).toEqual(next("addresses", APPLICATION));
});

test("a cursor or an Application id that isn't one, or signed out: an empty page", async () => {
  state.signedIn = SIGNED_IN;
  state.answers = [];
  const empty = { items: [], nextCursor: null };
  expect(await data.roleData("not a cursor!")).toEqual(empty);
  expect(await data.actionPageData({ applicationId: "nope", cursor: CURSOR })).toEqual(empty);
  expect(
    await data.roleMemberPageData({ applicationId: APPLICATION, roleIdentifier: "x".repeat(101), cursor: CURSOR }),
  ).toEqual(empty);
  state.signedIn = undefined;
  expect(await data.avatarData()).toEqual({ name: "", avatarUrl: null });
  expect(await data.nameData()).toBe("");
  expect(await data.identifierData()).toBe("");
  expect(await data.languageData()).toEqual({ language: "en", languages: ["en"] });
  expect(await data.emailData()).toEqual(empty);
  expect(await data.applicationData(CURSOR)).toEqual(empty);
  expect(await data.actionPageData({ applicationId: APPLICATION, cursor: CURSOR })).toEqual(empty);
  expect(await data.unreadCommunicationData()).toBe(0);
  expect(await data.punishmentData()).toEqual([]);
  expect(await data.deleteIdentifierData()).toBe("");
  // Signed out there are no answers: nothing to refuse here (the operations refuse a missing Access themselves).
  expect(await data.mayDo("avatar", "read")).toBe(true);
});

test("what one of the account's Roles prohibits reading comes empty, first page and next (the screen shows a notice)", async () => {
  state.signedIn = SIGNED_IN;
  const READS = [
    "account",
    "avatar",
    "account-language",
    "account-role",
    "authentication-method",
    "access",
    "communication",
    "communication-setting",
    "application-account",
    "application",
    "issued-punishment",
    "punishment-review",
    "account-punishment",
  ];
  state.answers = [...READS.map((action) => answer(action, false)), answer("account", true, "delete")];
  const empty = { items: [], nextCursor: null };
  expect(await data.avatarData()).toEqual({ name: "", avatarUrl: null });
  expect(await data.nameData()).toBe("");
  expect(await data.identifierData()).toBe("");
  expect(await data.languageData()).toEqual({ language: "en", languages: ["en"] });
  for (const read of [
    data.roleData,
    data.emailData,
    data.authenticatorApplicationData,
    data.accessData,
    data.communicationData,
    data.communicationSettingData,
    data.applicationAccountData,
    data.applicationData,
    data.punishmentReviewData,
  ]) {
    expect(await read()).toEqual(empty);
    expect(await read(CURSOR)).toEqual(empty);
  }
  const part = { applicationId: APPLICATION, cursor: CURSOR };
  for (const read of [
    data.actionPageData,
    data.applicationRolePageData,
    data.applicationPunishmentPageData,
    data.applicationRulePageData,
    data.issuedPunishmentPageData,
    data.returnAddressPageData,
  ])
    expect(await read(part)).toEqual(empty);
  expect(await data.roleMemberPageData({ ...part, roleIdentifier: "staff" })).toEqual(empty);
  expect(await data.unreadCommunicationData()).toBe(0);
  expect(await data.punishmentData()).toEqual([]);
  // Deleting the account is permitted: its Identifier, to confirm, still comes.
  expect(await data.deleteIdentifierData()).toBe("ana");
  // A way that only asks for a recent Authentication is no refusal here.
  state.answers = [{ actionIdentifier: "account", way: "read", allowed: false, reason: "authentication" }];
  expect(await data.nameData()).toBe("Ana");
});

test("what the account may do, for the screens to disable the rest: only when it may read it (authorization, read)", async () => {
  state.signedIn = SIGNED_IN;
  state.answers = [answer("authorization", true), answer("avatar", false)];
  expect(await data.wayAnswerData()).toEqual(state.answers);
  state.answers = [answer("authorization", false), answer("avatar", false)];
  expect(await data.wayAnswerData()).toBeNull();
  state.signedIn = undefined;
  expect(await data.wayAnswerData()).toBeNull();
});

test("Communications: every setting the account has, as the account system gives them", async () => {
  state.signedIn = SIGNED_IN;
  state.answers = [];
  const accountData = await import("@sharadox/sharadox-account-web-application/server/account-data");
  const settings = ["sign-in-new", "inactivity-warning"].map((identifier) => ({
    identifier,
    required: false,
    application: true,
    contacts: null,
  }));
  vi.mocked(accountData.cachedCommunicationSettings).mockResolvedValueOnce({ items: settings, nextCursor: null });
  expect((await data.communicationSettingData()).items.map(({ identifier }) => identifier)).toEqual([
    "sign-in-new",
    "inactivity-warning",
  ]);
});
