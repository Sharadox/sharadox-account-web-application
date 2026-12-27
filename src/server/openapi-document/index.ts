import { z } from "zod";
import { ACCOUNT_ACTIONS } from "@sharadox/account-web-library/account-application";
import { SITE } from "@sharadox/sharadox-web-library/content/site";
import { ACCOUNT_OPERATIONS } from "@sharadox/sharadox-account-web-application/server/account-operation-list";
import { ACCOUNT_QUOTAS } from "@sharadox/sharadox-account-web-application/server/account-quota";
import { KEY_OPERATIONS } from "@sharadox/sharadox-account-web-application/server/key-operation-list";
import { KEY_ROUTE_PATHS } from "@sharadox/account-web-library/key-route-answer";
import { COMMUNICATION_SEND_OPENAPI } from "@sharadox/account-web-library/communication-send-answer";
import type { Way } from "@sharadox/account-web-library/way/type";

/** A key route the key operations don't describe: what it does, and the way it checks (null: none, or the Access alone). */
interface KeyRoute {
  summary: string;
  way: { action: string; way: Way } | null;
  /** Called without an Access (Sign In With a Passkey for programs). */
  open?: true;
}

/** The key routes beyond the screens' own (`KEY_OPERATIONS`), by their path after `/api/`. */
const OTHER_KEY_ROUTES: Record<string, KeyRoute> = {
  "passkey/authentication/start": {
    summary:
      "Sign In With a Passkey, for programs: with a solved proof of work (`solution`), the ticket, the method's `reference` and the `options` of the passkey ceremony.",
    way: null,
    open: true,
  },
  "passkey/authentication/complete": {
    summary:
      "Sign In With a Passkey, for programs: the ceremony's `response` with the ticket, the reference and solutions; answers the new Access's token, or the next step when Required methods remain.",
    way: null,
    open: true,
  },
  "account/key/wrap/delete": {
    summary: "Stops a passkey from opening the account's data (its wrap of the account key goes).",
    way: { action: "account-key", way: "delete" },
  },
  "account/public-key/read": {
    summary:
      "An account's public keys by its `identifier` (to share a folder with it), or, without one, the caller's own; rate limited per caller.",
    way: { action: "account-key", way: "read" },
  },
  "access/key/set": {
    summary:
      "An artificial-intelligence Access's own public keys (an agent's, of this site or a product such as Sharadox Calendar), so folders can be shared with it; setting them again replaces them. Answers `{ set: true, accessId }`.",
    way: { action: "account-key", way: "create" },
  },
  "access/self/read": {
    summary:
      "The caller's own Access, as its token says: `{ accessId, accountId, applicationIdentifier, type, createdAt, expiresAt }` (never a secret), for an agent that needs its own Access id.",
    way: null,
  },
  "account/key/device-share/create": {
    summary: "Keeps this device's share of the account key (encrypted on the server), for Keep This Device Unlocked.",
    way: null,
  },
  "account/key/device-share/read": {
    summary: "This device's share of the account key, kept by device-share/create.",
    way: null,
  },
};

/** Paths `answerAccountKey` serves (what the products call): they need only the Access, no Action. */
const ACCESS_ONLY = new Set([
  "account/key/read",
  "account/key/passkey/authentication/start",
  "account/key/passkey/authentication/verify",
]);

const KEY_RESULT = {
  description:
    'The result: `{ "status": "done", "result": … }`, or `{ "status": "refused", "reason": "…", "retryAfterSeconds"? }` with a matching status (400 input, 401 access, 403 not allowed, `closed` (a product not open yet, to an account it refuses) or another origin, 404 no route, 405 method, 429 rate-limit with Retry-After, 422 anything else).',
  content: { "application/json": { schema: { type: "object", required: ["status"] } } },
};

/** The key routes (account-web-library's `answerKeyRoute`), each at `/api/<path>`: a GET for reads, else a POST. */
function keyRoutePaths(): Record<string, object> {
  const paths: Record<string, object> = {};
  for (const path of KEY_ROUTE_PATHS) {
    const known = KEY_OPERATIONS.find((operation) => operation.path === path);
    const other = OTHER_KEY_ROUTES[path];
    // Every key operation does one way of one Action (a unit test of the list checks it).
    const way = ACCESS_ONLY.has(path) ? null : known ? (known.access as KeyRoute["way"]) : other!.way;
    const read = path.endsWith("/read");
    paths[`/api/${path}`] = {
      [read ? "get" : "post"]: {
        operationId: path.replaceAll("/", "-"),
        ...(way ? { "x-action": way.action, "x-way": way.way } : {}),
        summary: known?.summary ?? other!.summary,
        security: other?.open ? [] : [{ access: [] }],
        ...(read
          ? {}
          : {
              requestBody: {
                required: true,
                content: {
                  "application/json": {
                    schema: known ? z.toJSONSchema(known.input, { unrepresentable: "any" }) : { type: "object" },
                  },
                },
              },
            }),
        responses: { "200": KEY_RESULT, default: KEY_RESULT },
      },
    };
  }
  return paths;
}

const RESULT = {
  description:
    'The result: `{ "status": "done", … }`, or `{ "status": "refused", "reason": "…", "retryAfterSeconds"? }` with a matching status (400 input, 401 access, 403 authorization, prohibition, authentication, owner or closed, 404 operation, 409 quota, 429 rate-limit with Retry-After, 422 anything else).',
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
  'Passkeys and the end-to-end keys are the key routes, at `/api/<path>` (not under /api/account/ alone): /api/passkey/registration/start and /complete, /api/passkey/delete, Sign In With a Passkey (/api/passkey/authentication/start, /complete), /api/account/key/… (read, create, wrap/add, wrap/delete, recovery/set, device-share, passkey/authentication) and /api/account/public-key/read, /api/access/key/set, /api/access/self/read (your own Access id). A product\'s own Access (of Sharadox Calendar or Sharadox Credentials) may call /api/access/key/set, /api/access/self/read, /api/account/public-key/read and /api/account/key/read, never a route that changes the account\'s keys, wraps or passkeys. Their answer is `{ "status": "done", "result": … }`. The keys are made and opened by the client; the server keeps them sealed and can never open them.',
  "Sharadox Calendar and Sharadox Credentials are not open yet: only their owner and the accounts given their entry Role (`calendar-entry`, `credentials-entry`) get in. Any other account is refused with `closed` (403) on every call of theirs, a key route included, and access/create refuses to make it a key for them (`closed`, 403).",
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
 * token and introspection endpoints, and the products' `POST /api/communication/send`.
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
  Object.assign(paths, keyRoutePaths());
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
  Object.assign(paths, COMMUNICATION_SEND_OPENAPI);
  return {
    openapi: "3.1.0",
    info: { title: `${SITE.name} Account`, version: "1.0.0", description: DESCRIPTION },
    servers: [{ url }],
    components: {
      securitySchemes: {
        access: { type: "http", scheme: "bearer" },
        // A product's own Access (client_credentials), for its Communications (/api/communication/send).
        applicationAccess: { type: "http", scheme: "bearer" },
      },
    },
    paths,
  };
}
