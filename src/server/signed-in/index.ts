import { cache } from "react";
import { readAccess } from "@sharadox/account-web-library/access-read";
import { readAccessTokens, readChosenAccess } from "@sharadox/sharadox-account-web-application/server/access-cookie";
import { accountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import type { BrowserAccount, SignedIn } from "@sharadox/sharadox-account-web-application/server/signed-in/type";

/**
 * Who is signed in on this browser: the accounts whose Access is still in force (a deleted or expired one is simply
 * left out), and the one in use (the one chosen last, else the newest). Undefined when nobody is. Read once per
 * request, however many parts of the page ask; it reads cookies, so only ever inside a `Suspense`.
 *
 * @example
 * const signedIn = await readSignedIn();
 * if (!signedIn) redirect(`/${locale}/authentication`);
 */
export const readSignedIn = cache(async function readSignedIn(): Promise<SignedIn | undefined> {
  const tokens = await readAccessTokens();
  if (tokens.length === 0) return undefined;
  const server = await accountServer();
  const now = Date.now();
  const read = await Promise.all(
    tokens.map(async (token) => ({
      token,
      access: await readAccess(server.database, {
        token,
        applicationIdentifier: server.application.identifier,
        now,
      }),
    })),
  );
  const accounts = read.filter((account): account is BrowserAccount => account.access !== undefined);
  if (accounts.length === 0) return undefined;
  const chosen = await readChosenAccess();
  const current = accounts.find(({ access }) => access.id === chosen) ?? accounts.at(-1)!;
  return { server, accounts, current };
});
