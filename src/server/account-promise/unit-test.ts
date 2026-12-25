import { expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({ signedIn: undefined as unknown, gone: "" }));
vi.mock("@sharadox/sharadox-account-web-application/server/signed-in", () => ({
  readSignedIn: async () => state.signedIn,
}));
vi.mock("@sharadox/sharadox-account-web-application/server/account-data", () => ({
  cachedProfile: async (accountId: string) =>
    accountId === state.gone ? null : { accountId, name: accountId, identifier: accountId, avatarUrl: null },
  cachedRoles: async () => ({
    items: [{ applicationIdentifier: "shop", roleIdentifier: "staff" }],
    nextCursor: "more",
  }),
  cachedUnreadCommunications: async () => 1,
}));
const { isSignedIn, menuAccounts, unreadCommunications } =
  await import("@sharadox/sharadox-account-web-application/server/account-promise");

const browser = (...ids: string[]) => ({
  accounts: ids.map((id) => ({ access: { accountId: id } })),
  current: { access: { accountId: ids.at(-1) } },
});

test("signed out: nobody, no menu, nothing unread", async () => {
  state.signedIn = undefined;
  expect(await isSignedIn()).toBe(false);
  expect(await menuAccounts()).toBeNull();
  expect(await unreadCommunications()).toBe(0);
});

test("signed in: the account in use with its Roles, the others, and the unread count", async () => {
  state.signedIn = browser("ana", "rui");
  expect(await isSignedIn()).toBe(true);
  expect(await menuAccounts()).toEqual({
    current: expect.objectContaining({
      accountId: "rui",
      roles: [{ applicationIdentifier: "shop", roleIdentifier: "staff" }],
    }),
    others: [expect.objectContaining({ accountId: "ana" })],
  });
  expect(await unreadCommunications()).toBe(1);
  state.gone = "rui";
  expect(await menuAccounts()).toBeNull();
});
