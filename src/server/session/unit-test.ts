import { beforeEach, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({
  accounts: null as unknown,
  unread: 0,
  calls: [] as unknown[][],
  result: { status: "done" } as { status: string; reason?: string },
}));
vi.mock("@sharadox/sharadox-account-web-application/server/account-promise", () => ({
  menuAccounts: async () => state.accounts,
  unreadCommunications: async () => state.unread,
}));
vi.mock("@sharadox/sharadox-account-web-application/server/browser-operation", () => ({
  switchFromBrowser: async (...parameters: unknown[]) => (state.calls.push(["switch", ...parameters]), state.result),
  signOutFromBrowser: async (...parameters: unknown[]) => (state.calls.push(["sign-out", ...parameters]), state.result),
}));
vi.mock("@sharadox/sharadox-account-web-application/action/account", () => ({
  loadCommunicationsAction: async () => ({ communications: [], unread: 3 }),
  markReadAction: async (...parameters: unknown[]) => (state.calls.push(["read", ...parameters]), null),
  deleteCommunicationAction: async (...parameters: unknown[]) => (state.calls.push(["delete", ...parameters]), null),
}));
const session = await import("@sharadox/sharadox-account-web-application/server/session");

const ana = { accountId: "a", name: "Ana", identifier: "ana", avatarUrl: "/avatar/a.png", roles: [] };
const bea = { accountId: "b", name: "Bea", identifier: "bea", avatarUrl: null };
beforeEach(() => {
  state.calls = [];
  state.result = { status: "done" };
});

test("who is signed in, for another site: Avatars by their whole address on this site, and the bell's count", async () => {
  state.accounts = { current: ana, others: [bea] };
  state.unread = 2;
  expect(await session.readSession("https://development.account.sharadox.com")).toEqual({
    accounts: {
      current: { ...ana, avatarUrl: "https://development.account.sharadox.com/avatar/a.png" },
      others: [bea],
    },
    unread: 2,
  });
  state.accounts = null;
  state.unread = 0;
  expect(await session.readSession("https://account.sharadox.com")).toEqual({ accounts: null, unread: 0 });
});

test("switching and signing out as the account site's own menu does; a refusal says why", async () => {
  expect(await session.switchSession({ account: "b" })).toBeNull();
  expect(await session.signOutSession({ account: "a" })).toBeNull();
  expect(await session.signOutSession({ account: "" })).toBeNull();
  expect(state.calls).toEqual([
    ["switch", "b"],
    ["sign-out", "a"],
    ["sign-out", undefined],
  ]);
  state.result = { status: "refused", reason: "access" };
  expect(await session.switchSession({ account: "z" })).toEqual({ reason: "access" });
});

test("the bell: its latest, marking read and deleting, as the account site's own bell does", async () => {
  expect(await session.listSessionCommunications()).toEqual({ communications: [], unread: 3 });
  expect(await session.readSessionCommunications({ ids: ["1", "2"] })).toBeNull();
  expect(await session.readSessionCommunications({})).toBeNull();
  expect(await session.deleteSessionCommunication({ id: "1" })).toBeNull();
  expect(state.calls).toEqual([
    ["read", "en", ["1", "2"]],
    ["read", "en", undefined],
    ["delete", "en", "1"],
  ]);
});

test("a body that isn't what the change takes is refused as input, and nothing runs", async () => {
  for (const body of [undefined, null, "a", { account: 1 }])
    expect(await session.switchSession(body)).toEqual({ reason: "input" });
  expect(await session.signOutSession({})).toEqual({ reason: "input" });
  expect(await session.readSessionCommunications({ ids: [1] })).toEqual({ reason: "input" });
  expect(await session.readSessionCommunications({ ids: "1" })).toEqual({ reason: "input" });
  expect(await session.deleteSessionCommunication({ id: null })).toEqual({ reason: "input" });
  expect(state.calls).toEqual([]);
});
