import { headers } from "next/headers";
import { after } from "next/server";
import { readAccess } from "@sharadox/account-web-library/access-read";
import { isUnwantedBot } from "@sharadox/form-web-library/bot-identify";
import { deleteAccess } from "@sharadox/account-web-library/access-delete";
import { clientAddress } from "@sharadox/web-library/request/client-address";
import { supportedLanguage } from "@sharadox/account-web-library/account-language";
import {
  chooseAccess,
  forgetAccessToken,
  forgetEveryAccessToken,
  keepAccessToken,
} from "@sharadox/sharadox-account-web-application/server/access-cookie";
import { runAccountOperation } from "@sharadox/sharadox-account-web-application/server/account-operation";
import { ACCOUNT_OPERATIONS } from "@sharadox/sharadox-account-web-application/server/account-operation-list";
import { KEY_OPERATIONS } from "@sharadox/sharadox-account-web-application/server/key-operation-list";
import type { OperationResult } from "@sharadox/sharadox-account-web-application/server/account-operation/type";
import { accountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import {
  EVERY_ACCOUNT_TAG,
  RULES_TAG,
  accountTag,
} from "@sharadox/sharadox-account-web-application/server/account-tag";
import { readSignedIn } from "@sharadox/sharadox-account-web-application/server/signed-in";
import { expireTag } from "@sharadox/sharadox-account-web-application/server/tag-expire";

/** What the screens run: the account operations and the key operations (passkeys, the end-to-end keys). */
const BROWSER_OPERATIONS = [...ACCOUNT_OPERATIONS, ...KEY_OPERATIONS];

/** Operations whose success signs an account in on this browser. */
const SIGNING_IN = new Set(["authentication-complete", "account-create"]);
/** Operations whose success ends the account in use on this browser. */
const SIGNING_OUT = new Set(["sign-out", "access-delete-all", "account-delete"]);
/** Operations a bot must not run from a page: sending a code, or making a row (Vercel BotID; verified bots pass). */
const PEOPLE_ONLY = new Set([
  "authentication-code-request",
  ...BROWSER_OPERATIONS.filter((operation) => operation.creates).map((operation) => operation.name),
]);

/**
 * Runs an account operation or a key operation (`KEY_OPERATIONS`) from the browser (a server action): refused to what Vercel BotID calls a bot when it
 * sends a code or makes a row (the page's path is in `src/instrumentation-client.ts`); as the account in use (its Access from the cookie),
 * from the visitor's address, in the page's language, with Emails sent after the answer. Then what the browser
 * keeps: signing in keeps the new Access in the cookie (its token never goes back to the page) and makes its account
 * the one in use (past the most accounts, the oldest is signed out); signing out or deleting the account forgets its
 * token; anything changed is read again (`expireTag`: from a server action or a session route alike).
 *
 * @example
 * return runFromBrowser("account-name-set", { name }, locale);
 */
export async function runFromBrowser(name: string, input: unknown, locale: string): Promise<OperationResult> {
  // What BotID calls a bot is told only that no person was confirmed (a person flagged by mistake tries again), never
  // that sending is paused: that is the sending cap's `unavailable`.
  if (PEOPLE_ONLY.has(name) && (await isUnwantedBot())) return { status: "refused", reason: "unconfirmed" };
  const signedIn = await readSignedIn();
  const server = signedIn?.server ?? (await accountServer());
  const language = await supportedLanguage(server, locale);
  const { result, changes } = await runAccountOperation(BROWSER_OPERATIONS, name, input, {
    server,
    access: signedIn?.current.access ?? null,
    clientAddress: clientAddress(await headers()),
    language,
    later: (task) => after(task),
    now: Date.now(),
  });
  if (result.status !== "done") return result;
  if (SIGNING_IN.has(name) && typeof result.token === "string") {
    const { token, ...shown } = result;
    for (const dropped of await keepAccessToken(token, String(result.accessId))) {
      const access = await readAccess(server.database, {
        token: dropped,
        applicationIdentifier: server.application.identifier,
      });
      if (access) await deleteAccess(server.database, { accountId: access.accountId, accessId: access.id });
    }
    expireTag(accountTag(String(result.accountId)));
    return shown as OperationResult;
  }
  if (signedIn && SIGNING_OUT.has(name)) await forgetAccessToken(signedIn.current.token);
  if (signedIn && changes) expireTag(accountTag(signedIn.current.access.accountId));
  if (changes === "everyone") {
    expireTag(EVERY_ACCOUNT_TAG);
    expireTag(RULES_TAG);
  }
  return result;
}

/**
 * Makes another of the browser's accounts the one in use (only one the cookie holds), by its account id.
 *
 * @example
 * await switchFromBrowser(accountId);
 */
export async function switchFromBrowser(accountId: string): Promise<OperationResult> {
  const signedIn = await readSignedIn();
  const account = signedIn?.accounts.find(({ access }) => access.accountId === accountId);
  if (!account) return { status: "refused", reason: "access" };
  await chooseAccess(account.access.id);
  expireTag(accountTag(accountId));
  return { status: "done" };
}

/**
 * Signs one of the browser's accounts out (by its account id: its Access deleted, its token forgotten), or every one
 * of them without an id (Sign Out of All Accounts).
 *
 * @example
 * await signOutFromBrowser(accountId);
 * await signOutFromBrowser();
 */
export async function signOutFromBrowser(accountId?: string): Promise<OperationResult> {
  const signedIn = await readSignedIn();
  const leaving = (signedIn?.accounts ?? []).filter(({ access }) => !accountId || access.accountId === accountId);
  for (const { access, token } of leaving) {
    await deleteAccess(signedIn!.server.database, { accountId: access.accountId, accessId: access.id });
    await forgetAccessToken(token);
    expireTag(accountTag(access.accountId));
  }
  if (!accountId) await forgetEveryAccessToken();
  return { status: "done" };
}
