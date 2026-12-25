import type { SignedInAccounts } from "@sharadox/account-web-library/account-menu/type";
import {
  cachedRoles,
  cachedUnreadCommunications,
  cachedProfile,
} from "@sharadox/sharadox-account-web-application/server/account-data";
import { readSignedIn } from "@sharadox/sharadox-account-web-application/server/signed-in";

// What the bar's account pieces read, each a Promise the piece reads inside its own Suspense (the page never waits
// for it): who is signed in, the browser's accounts for the Avatar's menu, the unread Communications.

/**
 * Whether anyone is signed in on this browser.
 *
 * @example
 * <AccountButton locale={locale} href={href} signedIn={isSignedIn()} />
 */
export async function isSignedIn(): Promise<boolean> {
  return (await readSignedIn()) !== undefined;
}

/**
 * The browser's accounts for the Avatar's menu: the one in use (with its Roles given by hand) and the others;
 * null when nobody is signed in.
 *
 * @example
 * <AccountMenu accounts={menuAccounts()} … />
 */
export async function menuAccounts(): Promise<SignedInAccounts | null> {
  const signedIn = await readSignedIn();
  if (!signedIn) return null;
  const profiles = await Promise.all(signedIn.accounts.map(({ access }) => cachedProfile(access.accountId)));
  const currentId = signedIn.current.access.accountId;
  const present = profiles.filter((profile) => profile !== null);
  const current = present.find(({ accountId }) => accountId === currentId);
  if (!current) return null;
  return {
    // The menu names the first 100 Roles; Account Settings pages them all.
    current: { ...current, roles: (await cachedRoles(currentId)).items },
    others: present.filter(({ accountId }) => accountId !== currentId),
  };
}

/**
 * How many of the account's Communications in the site's Application (its bell) are unread, on every page (0 signed
 * out).
 *
 * @example
 * <CommunicationBell unread={unreadCommunications()} … />
 */
export async function unreadCommunications(): Promise<number> {
  const signedIn = await readSignedIn();
  if (!signedIn) return 0;
  return cachedUnreadCommunications(signedIn.current.access.accountId);
}
