import { issueAuthorizationCode } from "@sharadox/account-web-library/authorization-code";
import { identifierIs } from "@sharadox/account-web-library/identifier-match";
import type { AccountServer } from "@sharadox/account-web-library/account-server/type";
import type { Access } from "@sharadox/account-web-library/access-read/type";
import { asActor } from "@sharadox/account-web-library/actor";
import { isRegisteredReturnAddress } from "@sharadox/account-web-library/application-address";
import { deploymentEnvironment } from "@sharadox/account-web-library/deployment-environment";
import type { DeploymentEnvironment } from "@sharadox/account-web-library/deployment-environment/type";

/** A Sign In with Sharadox request, from the Application's link (OAuth 2.0 authorization request, PKCE). */
export interface AuthorizationRequest {
  applicationIdentifier: string;
  returnAddress: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  state: string | null;
}

type Search = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * The request in the authorization page's address (`client_id`, `redirect_uri`, `code_challenge`,
 * `code_challenge_method`, `state`), or null when a part is missing (`response_type` is `code` when given).
 *
 * @example
 * const request = parseAuthorizationRequest(await searchParams);
 */
export function parseAuthorizationRequest(search: Search): AuthorizationRequest | null {
  const applicationIdentifier = one(search.client_id);
  const returnAddress = one(search.redirect_uri);
  const codeChallenge = one(search.code_challenge);
  const responseType = one(search.response_type);
  if (!applicationIdentifier || !returnAddress || !codeChallenge || (responseType && responseType !== "code"))
    return null;
  return {
    applicationIdentifier,
    returnAddress,
    codeChallenge,
    codeChallengeMethod: one(search.code_challenge_method) ?? "S256",
    state: one(search.state) ?? null,
  };
}

/** The deployment this site runs as (`VERCEL_ENV`): production never accepts a branch pattern's address. */
const siteEnvironment = () => deploymentEnvironment(process.env.VERCEL_ENV);

/**
 * Whether the request names an Application and one of its registered return addresses (else the page is not
 * found: nothing is ever sent to an address the Application didn't register): an exact address on every deployment,
 * an address a branch pattern (`https://*.development.<host>/<path>`) stands for only off production. The
 * environment is this site's own deployment's unless given.
 *
 * @example
 * if (!(await isKnownRequest(server, request))) notFound();
 */
export async function isKnownRequest(
  server: AccountServer,
  request: AuthorizationRequest,
  environment: DeploymentEnvironment = siteEnvironment(),
): Promise<boolean> {
  const application = await server.database
    .selectFrom("application")
    .select("id")
    .where(identifierIs("identifier", request.applicationIdentifier))
    .executeTakeFirst();
  if (!application) return false;
  return isRegisteredReturnAddress(server.database, {
    applicationId: application.id,
    returnAddress: request.returnAddress,
    environment,
  });
}

/** The return address with the answer in its query (`code` or `error`, and the Application's `state`). */
function withAnswer(request: AuthorizationRequest, answer: Record<string, string>): string {
  const address = new URL(request.returnAddress);
  for (const [name, value] of Object.entries(answer)) address.searchParams.set(name, value);
  if (request.state !== null) address.searchParams.set("state", request.state);
  return address.toString();
}

/**
 * Continue: a single-use code for the account of the Access (made acting as its Application Account in the site's
 * Application), and the address to send the browser back to with it; or why not. A branch pattern's address gets a
 * code only off production (the environment is this site's own deployment's unless given).
 *
 * @example
 * const answer = await authorize(server, { access, request });
 */
export async function authorize(
  server: AccountServer,
  {
    access,
    request,
    environment = siteEnvironment(),
    now = Date.now(),
  }: { access: Access; request: AuthorizationRequest; environment?: DeploymentEnvironment; now?: number },
): Promise<{ status: "leave"; address: string } | { reason: string }> {
  const { accountId, applicationId } = access;
  const issued = await asActor(server.database, { accountId, applicationId }, (database) =>
    issueAuthorizationCode(database, {
      accountId,
      applicationIdentifier: request.applicationIdentifier,
      returnAddress: request.returnAddress,
      codeChallenge: request.codeChallenge,
      codeChallengeMethod: request.codeChallengeMethod,
      environment,
      now,
    }),
  );
  if (!issued.issued) return { reason: issued.reason };
  return { status: "leave", address: withAnswer(request, { code: issued.code }) };
}

/**
 * Cancel: back to the Application, which learns the person said no.
 *
 * @example
 * return { status: "leave", address: refusalAddress(request) };
 */
export function refusalAddress(request: AuthorizationRequest): string {
  return withAnswer(request, { error: "access_denied" });
}
