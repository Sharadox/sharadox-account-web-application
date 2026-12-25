import type { MenuAccount } from "@sharadox/account-web-library/account-menu/type";
import type { BellPage } from "@sharadox/account-web-library/communication-bell/type";
import type { RemoteAccountState } from "@sharadox/account-web-library/remote-account/type";
import type { ScreenAnswer } from "@sharadox/account-web-library/screen-action/type";
import {
  deleteCommunicationAction,
  loadCommunicationsAction,
  markReadAction,
} from "@sharadox/sharadox-account-web-application/action/account";
import { menuAccounts, unreadCommunications } from "@sharadox/sharadox-account-web-application/server/account-promise";
import {
  signOutFromBrowser,
  switchFromBrowser,
} from "@sharadox/sharadox-account-web-application/server/browser-operation";
import type { OperationResult } from "@sharadox/sharadox-account-web-application/server/account-operation/type";

// The browser's session as the company's other sites see and change it (account-web-library's `RemoteAccountBar`,
// through the `/api/session/…` routes and `answerSession`): exactly what this site's own bar reads and does, so both
// bars are one. The routes' language is English: their answers carry reasons, never words.

const LOCALE = "en";
const INPUT: ScreenAnswer = { reason: "input" };

/** A body's field, when the body is an object. */
const field = (body: unknown, name: string): unknown =>
  typeof body === "object" && body !== null ? (body as Record<string, unknown>)[name] : undefined;

const answered = (result: OperationResult): ScreenAnswer =>
  result.status === "done" ? null : { reason: String(result.reason) };

/**
 * Who is signed in on this browser and the bell's count, for another site's bar: Avatars by their whole address on
 * this site (`origin`), as the other site shows them.
 *
 * @example
 * await readSession("https://development.account.sharadox.com");
 */
export async function readSession(origin: string): Promise<RemoteAccountState> {
  const [accounts, unread] = await Promise.all([menuAccounts(), unreadCommunications()]);
  const whole = <Account extends MenuAccount>(account: Account): Account => ({
    ...account,
    avatarUrl: account.avatarUrl && new URL(account.avatarUrl, origin).href,
  });
  return {
    accounts: accounts && { current: whole(accounts.current), others: accounts.others.map(whole) },
    unread,
  };
}

/** Makes another of the browser's accounts the one in use: `{ account }`, its account id. */
export async function switchSession(body: unknown): Promise<ScreenAnswer> {
  const account = field(body, "account");
  return typeof account === "string" ? answered(await switchFromBrowser(account)) : INPUT;
}

/** Signs one of the browser's accounts out: `{ account }`, its account id, or every one of them when empty. */
export async function signOutSession(body: unknown): Promise<ScreenAnswer> {
  const account = field(body, "account");
  return typeof account === "string" ? answered(await signOutFromBrowser(account || undefined)) : INPUT;
}

/** The bell's latest Communications and the unread count. */
export async function listSessionCommunications(): Promise<BellPage> {
  return loadCommunicationsAction();
}

/** Marks Communications read: `{ ids }`, or every unread one without them. */
export async function readSessionCommunications(body: unknown): Promise<ScreenAnswer> {
  const ids = field(body, "ids");
  if (ids !== undefined && !(Array.isArray(ids) && ids.every((id) => typeof id === "string"))) return INPUT;
  return markReadAction(LOCALE, ids as string[] | undefined);
}

/** Deletes one Communication for good: `{ id }`. */
export async function deleteSessionCommunication(body: unknown): Promise<ScreenAnswer> {
  const id = field(body, "id");
  return typeof id === "string" ? deleteCommunicationAction(LOCALE, id) : INPUT;
}
