import { z } from "zod";
import { ACCOUNT_ACTIONS } from "@sharadox/account-web-library/account-application";
import { SITE } from "@sharadox/sharadox-web-library/content/site";
import { ACCOUNT_OPERATIONS } from "@sharadox/sharadox-account-web-application/server/account-operation-list";
import { ACCOUNT_QUOTAS } from "@sharadox/sharadox-account-web-application/server/account-quota";

const RESULT = {
  description:
    'The result: `{ "status": "done", … }`, or `{ "status": "refused", "reason": "…", "retryAfterSeconds"? }` with a matching status (400 input, 401 access, 403 authorization, prohibition, authentication or owner, 404 operation, 409 quota, 429 rate-limit with Retry-After, 422 anything else).',
  content: { "application/json": { schema: { type: "object", required: ["status"] } } },
};

const DESCRIPTION = [
  `Everything a person can do with their ${SITE.name} account, as API calls for agents and programs.`,
  "Authenticate with an Access as `Authorization: Bearer <token>`: create one in Account Settings (Accesses) or with access/create, choosing its type (`human` for a person, `artificial-intelligence` for an artificial intelligence agent, `application` for a program's code; required, no default), with or without specific Authorizations and expiration, or sign in through these calls (authentication/start, authentication-code/request, authentication/prove, authentication/complete), which makes a `human` Access. Every Access has exactly one type; it only identifies the Access, access/list shows it and access/type/set switches it.",
  "Every Authentication step (and some row creations) asks for its own solved proof of work (`solution`), each used once: get a challenge from `challenge/issue`, then find a nonce so that SHA-256(`<salt>:<nonce>`) starts with `difficulty` zero bits; send `{ challenge, nonce }`.",
  `Each account holds at most ${Object.entries(ACCOUNT_QUOTAS)
    .map(([kind, maximum]) => `${maximum} ${kind}`)
    .join(", ")}; row creation is rate limited per account and per address.`,
  "Sign In with Sharadox (OAuth 2.0 authorization code with PKCE S256): send the person to `/<en|pt>/authorization?client_id=<Application identifier>&redirect_uri=<registered return address>&code_challenge=<S256>&state=<yours>`; they come back with `code` (or `error=access_denied`), which `/api/oauth/token` exchanges for an Access.",
  "Every list answers a page at a time: at most 100 items (`limit` from 1 to 100, 100 when left out) and `nextCursor`; send it back as `cursor` for the next page, until `nextCursor` is null. A cursor is opaque and belongs to its list (another list's is refused as `input`); each list keeps its order (newest first, or by identifier).",
  "Each operation is called at `/api/account/<object path>/<verb>` and does one way (create, read, write or delete) of one Action, given as `x-action` and `x-way`, so an Access can be limited to exactly the ways it needs.",
  "What an account may do comes from its Roles in the site's Application: each Role permits or prohibits ways of Actions, and a Prohibition beats any Permission (refused with `prohibition`). Punishments give Roles while issued: a Ban gives the `ban` Role, which prohibits everything but reading the account's Punishments (punishment/list), asking for a Punishment Review, downloading the account's data, reading and changing its Communication settings, signing out, deleting the account and reading what it may do (authorization/list). authorization/list answers every way at once, so a program can disable what it may not do, as the site's screens do.",
  `The operations that need an Authentication completed in the last 10 minutes (${ACCOUNT_OPERATIONS.filter(
    ({ access }) =>
      typeof access === "object" &&
      ACCOUNT_ACTIONS.some(
        ({ identifier, ways }) => identifier === access.action && ways[access.way]?.requiresAuthentication,
      ),
  )
    .map(({ path }) => path)
    .join(", ")}): action-authentication/start, then prove and complete.`,
].join("\n\n");

/**
 * The account API's OpenAPI 3.1 document (`/openapi.json`), made from the operations themselves, so it never
 * drifts: one `POST /api/account/<path>` per operation with its input schema, plus Sign In with Sharadox's
 * token and introspection endpoints.
 *
 * @example
 * return Response.json(openApiDocument("https://sharadox.com"));
 */
export function openApiDocument(url: string): object {
  const paths: Record<string, object> = {};
  for (const operation of ACCOUNT_OPERATIONS) {
    const content =
      operation.name === "avatar-set"
        ? {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["file"],
                properties: { file: { type: "string", format: "binary" } },
              },
            },
          }
        : { "application/json": { schema: z.toJSONSchema(operation.input, { unrepresentable: "any" }) } };
    paths[`/api/account/${operation.path}`] = {
      post: {
        operationId: operation.name,
        ...(typeof operation.access === "object"
          ? { "x-action": operation.access.action, "x-way": operation.access.way }
          : {}),
        summary: operation.summary,
        security: operation.access === "none" ? [] : [{ access: [] }],
        requestBody: { required: true, content },
        responses: { "200": RESULT, default: RESULT },
      },
    };
  }
  const form = (properties: Record<string, object>) => ({
    required: true,
    content: { "application/x-www-form-urlencoded": { schema: { type: "object", properties } } },
  });
  paths["/api/oauth/token"] = {
    post: {
      operationId: "oauth-token",
      summary:
        "Sign In with Sharadox: exchanges an authorization code (PKCE S256 always; the Application's secret by Basic or form when it has one) for an Access bound to the Application.",
      security: [],
      requestBody: form({
        grant_type: { const: "authorization_code" },
        code: { type: "string" },
        code_verifier: { type: "string" },
        client_id: { type: "string" },
        client_secret: { type: "string" },
      }),
      responses: { "200": { description: "OAuth 2.0 token response (RFC 6749)." } },
    },
  };
  paths["/api/oauth/introspection"] = {
    post: {
      operationId: "oauth-introspection",
      summary: "Whether an Access token is active, for the Application it was given to (RFC 7662).",
      security: [],
      requestBody: form({
        token: { type: "string" },
        client_id: { type: "string" },
        client_secret: { type: "string" },
      }),
      responses: { "200": { description: "RFC 7662 introspection response (active, sub, exp, client_id)." } },
    },
  };
  return {
    openapi: "3.1.0",
    info: { title: `${SITE.name} Account`, version: "1.0.0", description: DESCRIPTION },
    servers: [{ url }],
    components: { securitySchemes: { access: { type: "http", scheme: "bearer" } } },
    paths,
  };
}
