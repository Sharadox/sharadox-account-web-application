import { expect, test, vi } from "vitest";

const signedIn = vi.hoisted(() => ({ value: false }));
vi.mock("@sharadox/sharadox-account-web-application/action/account", () => ({
  deleteCommunicationAction: async () => null,
  loadCommunicationsAction: async () => ({ communications: [], unread: 0 }),
  markReadAction: async () => null,
  signOutAction: async () => {},
  switchAccountAction: async () => {},
}));
vi.mock("@sharadox/sharadox-account-web-application/server/account-promise", () => ({
  isSignedIn: async () => signedIn.value,
  menuAccounts: async () => null,
  unreadCommunications: async () => 0,
}));
const { WhenSignedIn, pageAccount } = await import("@sharadox/sharadox-account-web-application/component/account-slot");

test("the frame's account: Account Settings, the button signed out, the bell and the menu signed in", () => {
  const account = pageAccount("pt");
  expect(account.href).toBe("/pt");
  // Signing in from any page comes back to it.
  expect(account.signedOut).toMatchObject({ props: { href: "/pt/authentication", locale: "pt", returnHere: true } });
  const pieces = (account.signedIn as { props: { children: { props: Record<string, unknown> }[] } }).props.children;
  const bell = (pieces[0]!.props.children as { props: { children: { props: Record<string, unknown> } } }).props
    .children;
  expect(bell.props).toMatchObject({ inboxHref: "/pt/communications#inbox" });
  expect(pieces[1]!.props).toMatchObject({
    settingsHref: "/pt",
    // Add Account signs another account in while one already is.
    addAccountHref: "/pt/authentication?add#choose-account",
  });
});

test("the bell only while someone is signed in", async () => {
  expect(await WhenSignedIn({ children: "bell" })).toBeNull();
  signedIn.value = true;
  expect(await WhenSignedIn({ children: "bell" })).toBe("bell");
});
