import { ACCOUNT_QUOTAS } from "@sharadox/sharadox-account-web-application/server/account-quota";

/**
 * The account's part of `/llms.txt`: how an agent uses a Sharadox Account (everything a person can do there
 * is an API call too).
 *
 * @example
 * textRoute(() => `${llmsText()}\n${ACCOUNT_AGENT_GUIDE}`);
 */
export const ACCOUNT_AGENT_GUIDE = [
  "## Accounts, for agents",
  "",
  "- Everything a person can do with their account on the account site (account.sharadox.com, /en) is an API call: `POST /api/account/<object path>/<verb>` (for example /api/account/read, /api/account/name/set, /api/account/avatar/delete) with `Authorization: Bearer <Access token>` and a JSON body. Every operation, its input and its answers: /openapi.json (OpenAPI 3.1).",
  "- An Access is valid in one Application and has exactly one type: `human` (a person; signing in makes one), `artificial-intelligence` (a key for an agent like you) or `application` (a key for a program's code). The type only identifies it; Roles and its specific Authorizations decide what it may do, and access/type/set switches it (any Access, a sign-in's included). The person creates one for you in Account Settings, Access (type Artificial Intelligence, the site's Application, specific ways of its Actions or all of them, with or without an expiration; access/create requires `type`, any of the three, with no default), or you sign in through the same API (challenge/issue, authentication/start, authentication-code/request, authentication/prove, authentication/complete; a Sign In's Access never expires unless `deleteAfterThirtyDays` is true).",
  "- Passkeys and the end-to-end keys are the key routes, at `/api/<path>`: add a passkey (/api/passkey/registration/start, /complete; after a recent Authentication), delete one (/api/passkey/delete), Sign In With a Passkey (/api/passkey/authentication/start, /complete: the Access token), and the account's keys (/api/account/key/read, /create, /wrap/add, /wrap/delete, /recovery/set, /api/account/public-key/read, /api/access/key/set for your own Access's keys). They answer `{ status: \"done\", result }`. The keys are made and opened by the client; Sharadox keeps them sealed and can never read them.",
  "- Every Authentication step asks for its own solved proof of work, each used once (`challenge/issue`, then SHA-256(`<salt>:<nonce>`) with `difficulty` leading zero bits, sent as `solution`).",
  `- Limits: row creation is rate limited per account and per address; each account holds at most ${Object.entries(
    ACCOUNT_QUOTAS,
  )
    .map(([kind, maximum]) => `${maximum} ${kind}`)
    .join(", ")}. A 429 answer says when to try again (Retry-After).`,
  "- Sign In with Sharadox for your own Application: /<en|pt>/authorization (OAuth 2.0 authorization code, PKCE S256), /api/oauth/token, /api/oauth/introspection (RFC 7662).",
  "- Every list (accesses, communications, Roles, Rules, Applications and their parts, …) answers a page at a time: at most 100 items (`limit` 1 to 100, default 100) and `nextCursor`; send it back as `cursor` for the next page until it is null. A cursor is opaque and only for its list.",
  "- Every operation does one way (create, read, write or delete) of one Action (its `x-action` and `x-way` in /openapi.json), so an Access can be limited to exactly the ways you need (`authorizations: [{ actionIdentifier, way }]`).",
  "- What an account may do comes from its Roles in each Application: each Role permits or prohibits ways of Actions, and a Prohibition beats any Permission (refused with `prohibition`, 403). Punishments give Roles while issued: a Ban gives the `ban` Role, which prohibits everything but reading the account's Punishments (punishment/list), asking for a Punishment Review, downloading the account's data, reading and changing its Communication settings, signing out, deleting the account and reading what it may do (authorization/list). authorization/list answers every way at once, so a program can disable what it may not do, as the site's screens do.",
  "- An owner manages its Application's Actions with their ways (action/define), Roles (role/create, role/delete, role/action/set with `effect` permission or prohibition, role/action/delete, role/member/add, role/member/remove, role/member/list), Punishments (punishment/create, punishment/delete, punishment/role/add, punishment/role/remove) and Rules with the Punishments they carry, each for some seconds or permanently (rule/define, rule/punishment/set, rule/punishment/delete), issues and lifts Punishments (punishment/issue, issued-punishment/list, punishment/lift). application/read answers an Application's languages and the first page of each of its lists; their next pages: application/address/list, action/list, application/role/list, application/punishment/list, rule/list.",
  "- Communications: the bell of this site (communication/list, communication/read, communication/delete), and which ones the account gets, here and at each Email (communication-setting/list, communication/disable and communication/enable with `type` application or contact and a `contactId`). Only Authentication Codes can't be turned off.",
  "- Communications from products: a Sharadox product (a sub-Application of this site's Application: Sharadox Calendar) tells an account something without ever holding its Email: `POST /api/communication/send` with its own Access (from /api/oauth/token with `grant_type=client_credentials`, its key and secret) as `Authorization: Bearer`, and `{ accountId, communication, values }` (Calendar's `event-reminder`: `startsAt` in UTC ending in Z, an IANA `timeZone`, `allDay`, and an https `address` on Calendar's own origin on the same branch; never what the event is). It reaches the bell and the Emails as the account's Communication settings allow, in the account's language; rate limited per product and per account (429 with Retry-After). Its schema: /openapi.json.",
  "- Application Accounts: the Applications the account uses (application-account/list); application-account/delete deletes everything it has in one of them, never this site's (that goes only with the account).",
  "- The public Rules and their Punishments: /en/rules, or rule/list for any Application by its identifier.",
  "",
].join("\n");
