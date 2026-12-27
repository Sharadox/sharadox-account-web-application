import { answerKeyRoute } from "@sharadox/account-web-library/key-route-answer";
import type { AccountServer } from "@sharadox/account-web-library/account-server/type";
import { clientAddress } from "@sharadox/web-library/request/client-address";
import { accessCookieNames } from "@sharadox/sharadox-account-web-application/server/access-cookie";
import { accountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import { companyOrigins } from "@sharadox/sharadox-account-web-application/server/company-origin";

/**
 * Where the key routes are mounted, after `/api/`: one catch-all route each (`src/app/api/<prefix>/[...path]/route.ts`),
 * together serving every path of account-web-library's `KEY_ROUTE_PATHS`.
 */
export const KEY_ROUTE_PREFIXES = ["passkey", "access", "account/key", "account/public-key"] as const;

/**
 * Answers one of the account's key routes (account-web-library's `answerKeyRoute`): passkeys, Sign In With a Passkey
 * for programs, the account's end-to-end keys and their wraps, public keys and an Access's own keys, for this site's
 * pages, the domain's products (Sharadox Calendar, Sharadox Credentials) and agents alike. With the browser's
 * cookies (this environment's own, `accessCookieNames`) only from the company's exact origins on this branch
 * (`companyOrigins`: never another branch's, so production never trusts a preview); with a Bearer token from anywhere.
 * Never cached.
 *
 * @example
 * export const POST = async (request: Request, { params }: RouteContext<"/api/passkey/[...path]">) =>
 *   answerSiteKeyRoute(request, ["passkey", ...(await params).path]);
 */
export async function answerSiteKeyRoute(
  request: Request,
  path: readonly string[],
  server?: AccountServer,
): Promise<Response> {
  const site = server ?? (await accountServer());
  return answerKeyRoute(request, {
    server: site,
    path,
    origins: companyOrigins(),
    cookieNames: accessCookieNames(),
    clientAddress: clientAddress(request.headers),
    applicationIdentifier: site.application.identifier,
  });
}
