import { z } from "zod";
import { createAccess } from "@sharadox/account-web-library/access-create";
import { findGrantableApplication } from "@sharadox/account-web-library/grantable-application";
import { deleteAccess, deleteAllAccesses } from "@sharadox/account-web-library/access-delete";
import { listAccesses } from "@sharadox/account-web-library/access-list";
import { ACCESS_TYPES } from "@sharadox/account-web-library/access-type";
import type { AccessType } from "@sharadox/account-web-library/access-type/type";
import { setAccessType } from "@sharadox/account-web-library/access-type-set";
import { deleteAccount } from "@sharadox/account-web-library/account-delete";
import { exportAccount } from "@sharadox/account-web-library/account-export";
import { setAccountName } from "@sharadox/account-web-library/account-name-set";
import {
  readAccountLanguage,
  serverLanguages,
  setAccountLanguage,
} from "@sharadox/account-web-library/account-language";
import { readAccount } from "@sharadox/account-web-library/account-read";
import { defineAction, deleteAction, listActions } from "@sharadox/account-web-library/action";
import { createApplication, deleteApplication, listOwnedApplications } from "@sharadox/account-web-library/application";
import {
  addApplicationAddress,
  listApplicationAddresses,
  removeApplicationAddress,
} from "@sharadox/account-web-library/application-address";
import { ownedApplication } from "@sharadox/account-web-library/application-ownership";
import { createApplicationSecret, removeApplicationSecret } from "@sharadox/account-web-library/application-secret";
import {
  authenticationIdentifierAvailability,
  createAccountFromAuthentication,
} from "@sharadox/account-web-library/authentication-account-create";
import { requestAuthenticationCode } from "@sharadox/account-web-library/authentication-code-request";
import { completeAuthentication } from "@sharadox/account-web-library/authentication-complete";
import { listAuthenticationMethods } from "@sharadox/account-web-library/authentication-method";
import { setAuthenticationMethodRequired } from "@sharadox/account-web-library/authentication-method-require";
import { proveAuthenticationMethod } from "@sharadox/account-web-library/authentication-prove";
import { startActionAuthentication, startAuthentication } from "@sharadox/account-web-library/authentication-start";
import { startAuthenticationPasskey } from "@sharadox/account-web-library/authentication-passkey-start";
import { readEncryptionState } from "@sharadox/account-web-library/encryption-state-read";
import { listPasskeys } from "@sharadox/account-web-library/passkey-list";
import { isIndexRoleIdentifier } from "@sharadox/sharadox-account-web-application/server/index-role-check";
import { removeAuthenticatorApplication } from "@sharadox/account-web-library/authenticator-application-delete";
import {
  confirmAuthenticatorApplication,
  startAuthenticatorApplication,
} from "@sharadox/account-web-library/authenticator-application-set-up";
import {
  addAccountRole,
  findActionWayId,
  createRole,
  deleteRole,
  deleteRoleAction,
  listAccountRoles,
  listApplicationRoles,
  listRoleMembers,
  removeAccountRole,
  setRoleAction,
} from "@sharadox/account-web-library/role";
import {
  addPunishmentRole,
  createPunishment,
  deletePunishment,
  listPunishments,
  removePunishmentRole,
} from "@sharadox/account-web-library/punishment";
import { WAYS } from "@sharadox/account-web-library/way";
import { PAGE_SIZE, isCursor } from "@sharadox/account-web-library/page";
import type { Page } from "@sharadox/account-web-library/page/type";
import type { Way } from "@sharadox/account-web-library/way/type";
import { removeAvatar, setAvatar } from "@sharadox/account-web-library/avatar-set";
import { readAvatar } from "@sharadox/account-web-library/avatar-read";
import { listWayAnswers } from "@sharadox/account-web-library/way-answer-list";
import { issueChallenge } from "@sharadox/account-web-library/challenge-issue";
import {
  deleteApplicationCommunication,
  listApplicationCommunications,
  markApplicationCommunicationRead,
} from "@sharadox/account-web-library/communication";
import {
  disableCommunication,
  enableCommunication,
  listCommunicationSettings,
} from "@sharadox/account-web-library/communication-disabled";
import { confirmContactAdd, requestContactAdd } from "@sharadox/account-web-library/contact-add";
import { removeContact } from "@sharadox/account-web-library/contact-remove";
import { setAccountIdentifier } from "@sharadox/account-web-library/identifier-set";
import { identifierAvailability } from "@sharadox/account-web-library/identifier-availability";
import { checkIdentifier } from "@sharadox/account-web-library/identifier";
import { identifierValueIndex } from "@sharadox/account-web-library/identifier-value-field";
import { issuePunishment } from "@sharadox/account-web-library/punishment-issue";
import { activeIssuedPunishments, listIssuedPunishments } from "@sharadox/account-web-library/punishment-list";
import { liftPunishment } from "@sharadox/account-web-library/punishment-lift";
import { serverApplicationId } from "@sharadox/account-web-library/account-application";
import { deleteApplicationAccount, listApplicationAccounts } from "@sharadox/account-web-library/application-account";
import {
  setOwnedApplicationLanguages,
  listApplicationLanguages,
  readApplicationLanguages,
} from "@sharadox/account-web-library/application-language";
import { listPunishmentReviews, requestPunishmentReview } from "@sharadox/account-web-library/punishment-review";
import { decidePunishmentReview } from "@sharadox/account-web-library/punishment-review-decide";
import { identifierIs } from "@sharadox/account-web-library/identifier-match";
import {
  defineRule,
  deleteRule,
  deleteRulePunishment,
  listRules,
  setRulePunishment,
} from "@sharadox/account-web-library/rule";
import type { AccountServer } from "@sharadox/account-web-library/account-server/type";
import { SITE } from "@sharadox/sharadox-web-library/content/site";
import type {
  AccountOperation,
  OperationResult,
  RunContext,
  SomeAccountOperation,
} from "@sharadox/sharadox-account-web-application/server/account-operation/type";
import {
  done,
  fromFlag,
  fromStatus,
  refused,
} from "@sharadox/sharadox-account-web-application/server/operation-result";

// Everything from a caller is checked first, with sizes capped.
const text = (maximum: number) => z.string().max(maximum);
const id = z.uuid();
const identifier = text(100);
const ticket = text(8_000);
const code = text(16);
const SOLUTION = z.object({
  challenge: z.object({
    id: text(64),
    salt: text(200),
    difficulty: z.number().int().min(0).max(64),
    expiresAt: z.number(),
    signature: text(200),
  }),
  nonce: text(200),
});
const NOTHING = z.object({});
/** A passkey's answer to the browser's ceremony (WebAuthn's JSON): its shape is checked by the account library. */
const PASSKEY_RESPONSE = z.record(z.string(), z.unknown());
/**
 * Which page of a list: after `cursor` (the previous answer's `nextCursor`; none: the first page), `limit` items (1 to
 * 100, 100 when left out). Every list answers a page and its `nextCursor` (null after the last page).
 */
const PAGE = z.object({
  cursor: text(2_000).refine(isCursor, { error: "not a cursor of this list" }).nullable().optional(),
  limit: z.number().int().min(1).max(PAGE_SIZE).optional(),
});
/** An Access type: `human`, `artificial-intelligence` or `application`. */
const ACCESS_TYPE = z.enum(ACCESS_TYPES as [AccessType, ...AccessType[]]);
const WAY = z.enum(WAYS);
/** A duration in seconds (whole, at least one), or null: permanent. */
const SECONDS = z.number().int().positive().nullable();
const ACTION_WAYS = z
  .object(Object.fromEntries(WAYS.map((way) => [way, z.object({ requiresAuthentication: z.boolean() }).optional()])))
  .strict() as z.ZodType<Partial<Record<Way, { requiresAuthentication: boolean }>>>;
const APPLICATION = z.object({ applicationId: id });
const APPLICATION_PAGE = APPLICATION.extend(PAGE.shape);
const COMMUNICATION_SWITCH = z.discriminatedUnion("type", [
  z.object({ identifier, type: z.literal("application") }),
  z.object({ identifier, type: z.literal("contact"), contactId: id }),
]);

/** A Communication switch of the caller: in the site's own Application, or for one of its Contacts. */
const communicationTarget = async (
  server: AccountServer,
  accountId: string,
  input: z.infer<typeof COMMUNICATION_SWITCH>,
) =>
  input.type === "application"
    ? { accountId, identifier: input.identifier, type: input.type, applicationId: await serverApplicationId(server) }
    : { accountId, identifier: input.identifier, type: input.type, contactId: input.contactId };

/**
 * Types an operation's input from its schema.
 *
 * @example
 * operation({ name: "account-read", path: "read", summary: "…", access: "any", input: NOTHING, run: async () => done() });
 */
export const operation = <Input>(definition: AccountOperation<Input>): AccountOperation<Input> => definition;

/** Runs `deliver` after the answer, and answers without it. */
const deliverLater = <Result extends { status: string } & Record<string, unknown>>(
  context: RunContext,
  result: Result,
): OperationResult => {
  if ("deliver" in result && typeof result.deliver === "function") context.later(result.deliver as () => Promise<void>);
  return fromStatus(result);
};

/** The account of an Identifier (any case), or undefined. */
async function accountOfIdentifier(server: AccountServer, value: string): Promise<string | undefined> {
  const check = checkIdentifier(value);
  if (!check.valid) return undefined;
  const row = await server.database
    .selectFrom("identifier")
    .innerJoin("account_identifier", "account_identifier.identifier_id", "identifier.id")
    .select("account_identifier.account_id")
    // Identifiers are encrypted on the server: found by their lowercase blind index.
    .where("identifier.value_index", "=", await identifierValueIndex(server.keyring, check.key))
    .executeTakeFirst();
  return row?.account_id;
}

/** The id of an Application by its identifier (any case), or undefined. */
async function applicationIdOf(server: AccountServer, applicationIdentifier: string): Promise<string | undefined> {
  const row = await server.database
    .selectFrom("application")
    .select("id")
    .where(identifierIs("identifier", applicationIdentifier))
    .executeTakeFirst();
  return row?.id;
}

/**
 * One Application's ways of Actions by identifier (any case), each once, for an Access with specific Authorizations;
 * undefined when one isn't an Action of it done in that way.
 */
async function actionWays(
  server: AccountServer,
  applicationId: string,
  wanted: { actionIdentifier: string; way: Way }[],
) {
  const found = new Map<string, { actionId: string; way: Way }>();
  for (const { actionIdentifier, way } of wanted) {
    const action = await server.database
      .selectFrom("action")
      .select("id")
      .where("application_id", "=", applicationId)
      .where(identifierIs("identifier", actionIdentifier))
      .executeTakeFirst();
    if (!action || !(await findActionWayId(server.database, { applicationId, actionIdentifier, way })))
      return undefined;
    found.set(`${action.id}:${way}`, { actionId: action.id, way });
  }
  return [...found.values()];
}

/** Whether the caller owns the Application (the library checks again; this answers lists early). */
const owns = async ({ server, accountId }: RunContext, applicationId: string) =>
  !!(await ownedApplication(server.database, { accountId, applicationId }));

/** Dates as ISO strings, in an object's own fields. */
const isoDates = <Row extends object>(row: Row) =>
  Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, value instanceof Date ? value.toISOString() : value]),
  );

/** A list with nothing in it. */
const NO_PAGE: Page<never> = { items: [], nextCursor: null };

/** A page as an answer: its items under the list's name (dates as ISO strings), and the next page's cursor. */
const pageAnswer = <Item>(name: string, { items, nextCursor }: Page<Item>) =>
  done({
    [name]: items.map((item) => (typeof item === "object" && item !== null ? isoDates(item) : item)),
    nextCursor,
  });

/** The id of the Rule of an Application by its identifier (any case), or undefined. */
async function ruleIdOf(server: AccountServer, applicationId: string, ruleIdentifier: string) {
  const row = await server.database
    .selectFrom("rule")
    .select("id")
    .where("application_id", "=", applicationId)
    .where(identifierIs("identifier", ruleIdentifier))
    .executeTakeFirst();
  return row?.id;
}

/** Runs a library result's `deliver` after the answer (it tells the account), and answers its data by its flag. */
const flagAndDeliver = (context: RunContext, result: object, flag: string): OperationResult => {
  const { deliver, ...data } = result as Record<string, unknown>;
  if (typeof deliver === "function") context.later(deliver as () => Promise<void>);
  return fromFlag(data, flag);
};

/**
 * Everything a person can do with their account, each also an API call for an agent holding an Access
 * (`POST /api/account/<name>`, Bearer token), with the same checks: see `runAccountOperation`. The browser's own
 * moves (keeping an Access in a cookie, switching accounts, signing out of every account) are server actions around
 * these.
 */
export const ACCOUNT_OPERATIONS = [
  // Authentication: signing in, creating an account, and proving it's you before an Action.
  operation({
    name: "challenge-issue",
    path: "challenge/issue",
    summary: "A proof-of-work challenge, to solve before sending a code or creating a row.",
    access: "none",
    input: NOTHING,
    run: async ({ server, now }) => done({ challenge: issueChallenge(server, { now }) }),
  }),
  operation({
    name: "authentication-start",
    path: "authentication/start",
    summary:
      'Starts signing in (or creating an account) with an Identifier or an Email, or with a passkey (`{ type: "passkey" }`: no Identifier, the device\'s passkey names the account; the view carries `passkeyOptions` for the ceremony); never says whether an account exists.',
    access: "none",
    input: z.object({
      identification: z.discriminatedUnion("type", [
        z.object({ type: z.literal("identifier"), value: text(64) }),
        z.object({ type: z.literal("email"), address: text(320) }),
        z.object({ type: z.literal("passkey") }),
      ]),
      solution: SOLUTION,
    }),
    run: async ({ server, clientAddress, now }, input) =>
      fromStatus(await startAuthentication(server, { ...input, clientAddress, now })),
  }),
  operation({
    name: "action-authentication-start",
    path: "action-authentication/start",
    summary: "Starts proving it's you, signed in, before an Action that needs a recent Authentication.",
    access: "any",
    input: z.object({ solution: SOLUTION }),
    run: async ({ server, access, now }, { solution }) =>
      fromStatus(await startActionAuthentication(server, { access: access!, solution, now })),
  }),
  operation({
    name: "authentication-code-request",
    path: "authentication-code/request",
    summary: "Sends an Authentication Code to one of the Authentication's Emails (with a solved proof of work).",
    access: "none",
    input: z.object({ ticket, reference: text(64), solution: SOLUTION }),
    run: async (context, input) =>
      deliverLater(
        context,
        await requestAuthenticationCode(context.server, {
          ...input,
          language: context.language,
          clientAddress: context.clientAddress,
          now: context.now,
        }),
      ),
  }),
  operation({
    name: "authentication-passkey-start",
    path: "authentication-passkey/start",
    summary:
      "The options of one passkey method of the Authentication, for the browser's (or a program's) passkey ceremony; its answer then goes to authentication/prove as `response`.",
    access: "none",
    input: z.object({ ticket, reference: text(64), solution: SOLUTION }),
    run: async ({ server, clientAddress, now }, input) =>
      fromStatus(await startAuthenticationPasskey(server, { ...input, clientAddress, now })),
  }),
  operation({
    name: "authentication-prove",
    path: "authentication/prove",
    summary:
      "Proves one of the Authentication's methods: an Email's or Authenticator Application's `code`, or a passkey's `response`.",
    access: "none",
    input: z
      .object({
        ticket,
        reference: text(64),
        code: code.optional(),
        response: PASSKEY_RESPONSE.optional(),
        solution: SOLUTION,
      })
      .refine((proof) => (proof.code === undefined) !== (proof.response === undefined)),
    run: async ({ server, clientAddress, now }, input) =>
      fromStatus(await proveAuthenticationMethod(server, { ...input, clientAddress, now })),
  }),
  operation({
    name: "authentication-complete",
    path: "authentication/complete",
    summary: "Completes the Authentication: signed in (a new Access and its token), or the Access authenticated.",
    access: "none",
    input: z.object({ ticket, solution: SOLUTION, deleteAfterThirtyDays: z.boolean().optional() }),
    changes: "account",
    run: async ({ server, now }, input) => fromStatus(await completeAuthentication(server, { ...input, now })),
  }),
  operation({
    name: "authentication-identifier-availability-read",
    path: "authentication/identifier-availability/read",
    summary: "Whether an Identifier can be taken by the account being created.",
    access: "none",
    input: z.object({ ticket, value: text(64), solution: SOLUTION }),
    run: async ({ server, now }, input) =>
      done({
        availability: await authenticationIdentifierAvailability(server, {
          ...input,
          now,
        }),
      }),
  }),
  operation({
    name: "account-create",
    path: "create",
    summary: "Creates the account of a proven Email, with a Name and an Identifier, and signs it in.",
    access: "none",
    input: z.object({
      ticket,
      name: text(200),
      identifier: text(64),
      solution: SOLUTION,
      deleteAfterThirtyDays: z.boolean().optional(),
    }),
    creates: { proof: false },
    run: async ({ server, language, now }, input) =>
      fromStatus(await createAccountFromAuthentication(server, { ...input, language, now })),
  }),

  // The account.
  operation({
    name: "account-read",
    path: "read",
    summary: "The account's Name, Identifier and creation date.",
    access: { action: "account", way: "read" },
    input: NOTHING,
    run: async ({ server, accountId }) =>
      done({ account: await readAccount(server.database, { keyring: server.keyring, accountId }) }),
  }),
  operation({
    name: "account-name-set",
    path: "name/set",
    summary: "Changes the account's Name.",
    access: { action: "account-name", way: "write" },
    input: z.object({ name: text(200) }),
    changes: "account",
    run: async ({ server, accountId }, { name }) =>
      fromFlag(await setAccountName(server.database, { keyring: server.keyring, accountId, name }), "changed"),
  }),
  operation({
    name: "account-language-read",
    path: "language/read",
    summary: "The account's language (the one it chose, the one it is written to in) and the ones it may choose.",
    access: { action: "account-language", way: "read" },
    input: NOTHING,
    run: async ({ server, accountId }) =>
      done({ ...(await readAccountLanguage(server, { accountId })), languages: await serverLanguages(server) }),
  }),
  operation({
    name: "account-language-set",
    path: "language/set",
    summary:
      "Chooses the account's language for everything sent to it (Emails and Communications), among the site's (en, pt).",
    access: { action: "account-language", way: "write" },
    input: z.object({ language: text(35) }),
    changes: "account",
    run: async ({ server, accountId }, { language }) =>
      fromFlag(await setAccountLanguage(server, { accountId, language }), "changed"),
  }),
  operation({
    name: "identifier-availability-read",
    path: "identifier-availability/read",
    summary: "Whether the account can take an Identifier.",
    access: { action: "identifier-availability", way: "read" },
    input: z.object({ value: text(64) }),
    run: async ({ server, accountId, now }, { value }) =>
      done({
        availability: await identifierAvailability(server.database, {
          keyring: server.keyring,
          value,
          accountId,
          now,
        }),
      }),
  }),
  operation({
    name: "identifier-set",
    path: "identifier/set",
    summary: "Changes the account's Identifier (not during a Ban); the old one is freed at once.",
    access: { action: "identifier", way: "write" },
    input: z.object({ value: text(64) }),
    changes: "account",
    run: async ({ server, accountId, now }, { value }) =>
      fromFlag(
        await setAccountIdentifier(server.database, { keyring: server.keyring, accountId, value, now }),
        "changed",
      ),
  }),
  operation({
    name: "avatar-set",
    path: "avatar/set",
    summary:
      "Sets the account's Avatar: any image (PNG, JPEG, GIF, WebP, AVIF, SVG without scripts), up to 5 MiB and 4096 pixels a side, checked (type from the content matching the declared type and the file name, decoded in full, no other format inside) and stored as uploaded.",
    access: { action: "avatar", way: "write" },
    input: z.object({ contentType: text(100), fileName: text(255).optional(), bytes: z.instanceof(Uint8Array) }),
    changes: "account",
    run: async ({ server, accountId, now }, { contentType, fileName, bytes }) => {
      const result = await setAvatar(server, { accountId, bytes, contentType, ...(fileName ? { fileName } : {}), now });
      return fromFlag(result, "changed");
    },
  }),
  operation({
    name: "avatar-delete",
    path: "avatar/delete",
    summary: "Removes the account's Avatar.",
    access: { action: "avatar", way: "delete" },
    input: NOTHING,
    changes: "account",
    run: async ({ server, accountId }) => {
      await removeAvatar(server, { accountId });
      return done();
    },
  }),
  operation({
    name: "avatar-read",
    path: "avatar/read",
    summary: "The account's Avatar file (its address is /avatar/<fileId>.<extension>), or null.",
    access: { action: "avatar", way: "read" },
    input: NOTHING,
    run: async ({ server, accountId }) => done({ avatar: (await readAvatar(server, { accountId })) ?? null }),
  }),
  operation({
    name: "account-export",
    path: "export",
    summary: "Everything the account holds, as JSON (GDPR articles 15 and 20).",
    access: { action: "account-export", way: "read" },
    input: NOTHING,
    run: async ({ server, accountId, now }) =>
      done({
        export: await exportAccount(server.database, { keyring: server.keyring, accountId, now }),
      }),
  }),
  operation({
    name: "account-delete",
    path: "delete",
    summary: "Deletes the account and everything in it, the Applications it owns included.",
    access: { action: "account", way: "delete" },
    input: NOTHING,
    changes: "everyone",
    run: async ({ server, accountId }) => fromFlag(await deleteAccount(server, { accountId }), "deleted"),
  }),
  operation({
    name: "application-account-list",
    path: "application-account/list",
    summary:
      "The account's Application Accounts: each Application it uses, since when, whether it is this site's own (hosting: it goes only with the account) and whether the account owns it.",
    access: { action: "application-account", way: "read" },
    input: PAGE,
    run: async ({ server, accountId }, page) =>
      pageAnswer("applicationAccounts", await listApplicationAccounts(server, { accountId, ...page })),
  }),
  operation({
    name: "application-account-delete",
    path: "application-account/delete",
    summary:
      "Deletes the account's Application Account in one Application: everything it has there (its files first, memberships, Accesses, Communications and switches), never its Punishments, and never the site's own (that goes only with the account).",
    access: { action: "application-account", way: "delete" },
    input: APPLICATION,
    changes: "everyone",
    run: async ({ server, accountId }, { applicationId }) =>
      fromFlag(await deleteApplicationAccount(server, { accountId, applicationId }), "deleted"),
  }),

  // Authentication Methods.
  operation({
    name: "authentication-method-list",
    path: "authentication-method/list",
    summary:
      "The account's Authentication Methods (Emails and Authenticator Applications, or only one `type`), oldest first, and which are Required.",
    access: { action: "authentication-method", way: "read" },
    input: PAGE.extend({ type: z.enum(["email", "authenticator-application"]).optional() }),
    run: async ({ server, accountId }, input) =>
      pageAnswer(
        "methods",
        await listAuthenticationMethods(server.database, { keyring: server.keyring, accountId, ...input }),
      ),
  }),
  operation({
    name: "authentication-method-require",
    path: "authentication-method/require",
    summary: "Makes an Authentication Method Required or not.",
    access: { action: "authentication-method-requirement", way: "write" },
    input: z.object({ authenticationMethodId: id, required: z.boolean() }),
    changes: "account",
    run: async ({ server, accountId }, input) =>
      fromFlag(await setAuthenticationMethodRequired(server.database, { accountId, ...input }), "changed"),
  }),
  operation({
    name: "contact-add-request",
    path: "contact/add/request",
    summary: "Sends a code to a new Email for the account (with a solved proof of work).",
    access: { action: "contact", way: "create" },
    input: z.object({ address: text(320), solution: SOLUTION }),
    creates: { proof: false, quota: "emails" },
    run: async (context, { address, solution }) =>
      deliverLater(
        context,
        await requestContactAdd(context.server, {
          accountId: context.accountId,
          address,
          solution,
          clientAddress: context.clientAddress,
          now: context.now,
        }),
      ),
  }),
  operation({
    name: "contact-add-confirm",
    path: "contact/add/confirm",
    summary: "Adds the new Email with its code (the account's other Emails are told).",
    access: { action: "contact", way: "create" },
    input: z.object({ contactId: id, code, required: z.boolean().optional() }),
    creates: { proof: false, quota: "emails" },
    changes: "account",
    run: async (context, input) => {
      const result = await confirmContactAdd(context.server, {
        accountId: context.accountId,
        contactId: input.contactId,
        code: input.code,
        required: input.required ?? false,
        clientAddress: context.clientAddress,
        now: context.now,
      });
      if (result.added) context.later(result.deliver);
      // The answer carries data only, never the delivery itself.
      const data = Object.fromEntries(Object.entries(result).filter(([, value]) => typeof value !== "function"));
      return fromFlag(data, "added");
    },
  }),
  operation({
    name: "contact-remove",
    path: "contact/remove",
    summary: "Removes an Email from the account (never the last one).",
    access: { action: "contact", way: "delete" },
    input: z.object({ contactId: id }),
    changes: "account",
    run: async ({ server, accountId }, { contactId }) =>
      fromFlag(await removeContact(server.database, { accountId, contactId }), "removed"),
  }),
  operation({
    name: "authenticator-application-add-start",
    path: "authenticator-application/add/start",
    summary: "Starts adding an Authenticator Application: its secret, as a QR code address and as text.",
    access: { action: "authenticator-application", way: "create" },
    input: NOTHING,
    creates: { proof: false, quota: "authenticatorApplications" },
    run: async ({ server, accountId, now }) =>
      done({
        setup: await startAuthenticatorApplication(server, {
          accountId,
          issuer: SITE.name,
          now,
        }),
      }),
  }),
  operation({
    name: "authenticator-application-add-confirm",
    path: "authenticator-application/add/confirm",
    summary: "Adds the Authenticator Application with one of its codes.",
    access: { action: "authenticator-application", way: "create" },
    input: z.object({ ticket, code, required: z.boolean().default(false) }),
    creates: { proof: false, quota: "authenticatorApplications" },
    changes: "account",
    run: async ({ server, accountId, now }, input) =>
      fromFlag(
        await confirmAuthenticatorApplication(server, {
          accountId,
          ticket: input.ticket,
          code: input.code,
          required: input.required,
          now,
        }),
        "added",
      ),
  }),
  operation({
    name: "authenticator-application-delete",
    path: "authenticator-application/delete",
    summary: "Removes an Authenticator Application.",
    access: { action: "authenticator-application", way: "delete" },
    input: z.object({ authenticationMethodId: id }),
    changes: "account",
    run: async ({ server, accountId }, { authenticationMethodId }) =>
      fromFlag(await removeAuthenticatorApplication(server.database, { accountId, authenticationMethodId }), "removed"),
  }),

  operation({
    name: "passkey-list",
    path: "passkey/list",
    summary:
      "The account's passkeys, newest first, each with whether it is Required and whether its device gives PRF (so it can open the account's encrypted data). Adding and deleting a passkey are /api/passkey/registration/start, /complete and /api/passkey/delete.",
    access: { action: "authentication-method", way: "read" },
    input: PAGE,
    run: async ({ server, accountId }, page) =>
      pageAnswer("passkeys", await listPasskeys(server.database, { accountId, ...page })),
  }),

  // End-to-end encryption: what the Encryption area shows (the keys themselves are /api/account/key/…).
  operation({
    name: "encryption-state-read",
    path: "encryption-state/read",
    summary:
      "Whether the account's end-to-end encryption is set up: its keys' generation, when the recovery phrase was made, and each passkey with whether it opens the data. The keys themselves (sealed, never readable by Sharadox) are /api/account/key/read.",
    access: { action: "account-key", way: "read" },
    input: NOTHING,
    run: async ({ server, accountId }) => {
      const { recoveryPhraseMadeAt, passkeys, ...state } = await readEncryptionState(server.database, { accountId });
      return done({
        state: {
          ...state,
          recoveryPhraseMadeAt: recoveryPhraseMadeAt?.toISOString() ?? null,
          passkeys: passkeys.map(isoDates),
        },
      });
    },
  }),

  // Accesses.
  operation({
    name: "access-list",
    path: "access/list",
    summary:
      "The account's Accesses, newest first, each with its `type` (`human`, `artificial-intelligence` or `application`: a Sign In makes `human`, access/create the one asked for, access/type/set switches it), its creation date, and which one is making this call.",
    access: { action: "access", way: "read" },
    input: PAGE,
    run: async ({ server, accountId, access, now }, page) =>
      pageAnswer(
        "accesses",
        await listAccesses(server.database, { accountId, currentAccessId: access!.id, now, ...page }),
      ),
  }),
  operation({
    name: "access-create",
    path: "access/create",
    summary:
      "Creates an Access valid in one Application, of the required `type` (no default): `human` (a person), `artificial-intelligence` (a key for an artificial intelligence agent) or `application` (a key for a program's code, acting as the account). The type only identifies it; Roles and its specific Authorizations decide what it may do. Without expiration or until a date, with or without specific Authorizations (ways of that Application's Actions). Its token is shown once. A product not open yet (closed) refuses with `closed` (403) for an account it doesn't let in.",
    access: { action: "access", way: "create" },
    input: z.object({
      type: ACCESS_TYPE,
      applicationIdentifier: identifier,
      expiresAt: z.iso.datetime({ offset: true }).nullable().optional(),
      authorizations: z
        .array(z.object({ actionIdentifier: identifier, way: WAY }))
        .max(100)
        .optional(),
    }),
    // Already signed in: held back by the rate limits and the quota, without a proof of work.
    creates: { proof: false, quota: "accesses" },
    changes: "account",
    run: async ({ server, accountId, now }, input) => {
      const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
      if (expiresAt && expiresAt.getTime() <= now) return refused("expires-invalid");
      // The site's own Application or one of its sub-Applications (a product), never another; a closed one only for
      // the accounts it lets in (`closed`, 403), so no key exists for an account it refuses.
      const grantable = await findGrantableApplication(server.database, {
        applicationId: await serverApplicationId(server),
        applicationIdentifier: input.applicationIdentifier,
        accountId,
        now,
      });
      if (!grantable.found) return refused(grantable.reason);
      const { applicationId } = grantable;
      const authorizations = await actionWays(server, applicationId, input.authorizations ?? []);
      if (!authorizations) return refused("action");
      const created = await createAccess(server.database, {
        type: input.type,
        accountId,
        applicationId,
        expiresAt,
        authorizations,
        now,
      });
      return done({ accessId: created.accessId, token: created.token, expiresAt });
    },
  }),
  operation({
    name: "access-type-set",
    path: "access/type/set",
    summary:
      "Switches the type of one of the account's Accesses, a sign-in's included: `human`, `artificial-intelligence` or `application`. The type only identifies the Access; what it may do stays the same. Needs a recent Authentication (`action-authentication-start`).",
    access: { action: "access-type", way: "write" },
    input: z.object({ accessId: id, type: ACCESS_TYPE }),
    changes: "account",
    run: async ({ server, accountId }, { accessId, type }) =>
      fromFlag(await setAccessType(server.database, { accountId, accessId, type }), "set"),
  }),
  operation({
    name: "access-delete",
    path: "access/delete",
    summary: "Deletes an Access: that place is signed out, or that key stops, at once.",
    access: { action: "access", way: "delete" },
    input: z.object({ accessId: id }),
    changes: "account",
    run: async ({ server, accountId }, { accessId }) =>
      fromFlag(await deleteAccess(server.database, { accountId, accessId }), "deleted"),
  }),
  operation({
    name: "access-delete-all",
    path: "access/delete-all",
    summary: "Deletes every Access of the account, this one included: signed out everywhere, every key stopped.",
    access: { action: "access", way: "delete" },
    input: NOTHING,
    changes: "account",
    run: async ({ server, accountId }) => {
      await deleteAllAccesses(server.database, { accountId });
      return done();
    },
  }),
  operation({
    name: "sign-out",
    path: "sign-out",
    summary: "Signs out: deletes the Access making this call.",
    access: { action: "sign-in", way: "delete" },
    input: NOTHING,
    changes: "account",
    run: async ({ server, accountId, access }) => {
      await deleteAccess(server.database, { accountId, accessId: access!.id });
      return done();
    },
  }),

  // Communications: the bell of the site's Application, and which ones the account gets, in it and at each Email.
  operation({
    name: "communication-list",
    path: "communication/list",
    summary: "The account's Communications in the site's Application (its bell), newest first.",
    access: { action: "communication", way: "read" },
    input: PAGE,
    run: async ({ server, accountId }, page) => {
      const applicationId = await serverApplicationId(server);
      return pageAnswer(
        "communications",
        await listApplicationCommunications(server.database, { accountId, applicationId, ...page }),
      );
    },
  }),
  operation({
    name: "communication-read",
    path: "communication/read",
    summary: "Marks a Communication of the bell read.",
    access: { action: "communication", way: "write" },
    input: z.object({ communicationId: id }),
    changes: "account",
    run: async ({ server, accountId, now }, { communicationId }) =>
      fromFlag(
        await markApplicationCommunicationRead(server.database, {
          accountId,
          applicationCommunicationId: communicationId,
          now,
        }),
        "read",
      ),
  }),
  operation({
    name: "communication-delete",
    path: "communication/delete",
    summary: "Deletes a Communication of the bell (really deleted).",
    access: { action: "communication", way: "delete" },
    input: z.object({ communicationId: id }),
    changes: "account",
    run: async ({ server, accountId }, { communicationId }) =>
      fromFlag(
        await deleteApplicationCommunication(server.database, {
          accountId,
          applicationCommunicationId: communicationId,
        }),
        "deleted",
      ),
  }),
  operation({
    name: "communication-setting-list",
    path: "communication-setting/list",
    summary:
      "Every Communication, whether it is required (Authentication Codes can't be turned off), and whether it is on in the site's Application (null: never sent there) and for each Email (null: never sent to Emails).",
    access: { action: "communication-setting", way: "read" },
    input: PAGE,
    run: async ({ server, accountId }, page) =>
      pageAnswer(
        "communications",
        await listCommunicationSettings(server.database, {
          keyring: server.keyring,
          accountId,
          applicationId: await serverApplicationId(server),
          ...page,
        }),
      ),
  }),
  operation({
    name: "communication-disable",
    path: "communication/disable",
    summary:
      "Turns a Communication off in the site's Application (`type: application`) or for one Email (`type: contact`, `contactId`).",
    access: { action: "communication-setting", way: "write" },
    input: COMMUNICATION_SWITCH,
    changes: "account",
    run: async ({ server, accountId }, input) =>
      fromFlag(
        await disableCommunication(server.database, await communicationTarget(server, accountId, input)),
        "disabled",
      ),
  }),
  operation({
    name: "communication-enable",
    path: "communication/enable",
    summary:
      "Turns a Communication back on in the site's Application (`type: application`) or for one Email (`type: contact`, `contactId`).",
    access: { action: "communication-setting", way: "write" },
    input: COMMUNICATION_SWITCH,
    changes: "account",
    run: async ({ server, accountId }, input) =>
      fromFlag(
        await enableCommunication(server.database, await communicationTarget(server, accountId, input)),
        "enabled",
      ),
  }),

  // Punishments of the account itself.
  operation({
    name: "account-punishment-list",
    path: "punishment/list",
    summary: "The account's Punishments in force, in every Application (with the Roles each gives and when each ends).",
    access: { action: "account-punishment", way: "read" },
    input: NOTHING,
    run: async ({ server, accountId, now }) =>
      done({
        punishments: (await activeIssuedPunishments(server.database, { accountId, now })).map(isoDates),
      }),
  }),
  operation({
    name: "punishment-review-request",
    path: "punishment-review/request",
    summary: "Asks for a Punishment Review (at most two per Punishment).",
    access: { action: "punishment-review", way: "create" },
    input: z.object({ issuedPunishmentId: id, statement: text(2_000) }),
    creates: { proof: false },
    changes: "everyone",
    run: async ({ server, accountId, now }, input) =>
      fromFlag(
        await requestPunishmentReview(server.database, {
          keyring: server.keyring,
          accountId,
          issuedPunishmentId: input.issuedPunishmentId,
          statement: input.statement,
          now,
        }),
        "requested",
      ),
  }),
  operation({
    name: "authorization-list",
    path: "authorization/list",
    summary:
      "What the calling Access may do in the site's Application, way by way: every way of every Action, allowed or refused with the reason (prohibition: one of the account's Roles prohibits it; authorization: none permits it, or the Access is limited to other ways; authentication: it needs a recent Authentication first). A program disables what it may not do, as the site's screens do; every operation is still checked. A Ban leaves it.",
    access: { action: "authorization", way: "read" },
    input: NOTHING,
    run: async ({ server, access, now }) =>
      done({
        answers: await listWayAnswers(server.database, {
          access: access!,
          applicationIdentifier: server.application.identifier,
          now,
        }),
      }),
  }),
  operation({
    name: "account-role-list",
    path: "role/list",
    summary: "The Roles given to the account by hand in every Application (never the Index ones).",
    access: { action: "account-role", way: "read" },
    input: PAGE,
    run: async ({ server, accountId }, page) =>
      pageAnswer("roles", await listAccountRoles(server.database, { accountId, includeIndex: false, ...page })),
  }),

  // Applications the account owns: their Actions, Roles, Punishments, Rules, issued Punishments and Punishment Reviews.
  operation({
    name: "application-list",
    path: "application/list",
    summary: "The Applications the account owns, by identifier.",
    access: { action: "application", way: "read" },
    input: PAGE,
    run: async ({ server, accountId }, page) =>
      pageAnswer("applications", await listOwnedApplications(server.database, { accountId, ...page })),
  }),
  operation({
    name: "application-create",
    path: "application/create",
    summary: "Creates an Application (to use Sign In with Sharadox), with its Index Role.",
    access: { action: "application", way: "create" },
    input: z.object({ identifier }),
    creates: { proof: false, quota: "applications" },
    changes: "account",
    run: async ({ server, accountId, now }, input) =>
      fromFlag(
        await createApplication(server.database, {
          ownerAccountId: accountId,
          identifier: input.identifier,
          now,
        }),
        "created",
      ),
  }),
  operation({
    name: "application-delete",
    path: "application/delete",
    summary: "Deletes an Application and everything it defines, its files first.",
    access: { action: "application", way: "delete" },
    input: APPLICATION,
    changes: "everyone",
    run: async ({ server, accountId }, { applicationId }) =>
      fromFlag(await deleteApplication(server, { actorAccountId: accountId, applicationId }), "deleted"),
  }),
  operation({
    name: "application-read",
    path: "application/read",
    summary:
      "An owned Application's languages, and the first page of each of its lists (`{ items, nextCursor }`): return addresses, Actions with their ways, Roles with their links to ways, Punishments with the Roles they give, Rules with the Punishments they carry. The next pages: application/address/list, action/list, application/role/list, application/punishment/list, rule/list.",
    access: { action: "application", way: "read" },
    input: APPLICATION,
    run: async (context, { applicationId }) => {
      if (!(await owns(context, applicationId))) return refused("owner");
      const { database } = context.server;
      const [addresses, actions, roles, punishments, rules, languages] = await Promise.all([
        listApplicationAddresses(database, { applicationId }),
        listActions(database, { applicationId }),
        listApplicationRoles(database, { applicationId }),
        listPunishments(database, { applicationId }),
        listRules(database, { applicationId }),
        listApplicationLanguages(database, { applicationId }),
      ]);
      return done({ addresses, actions, roles, punishments, rules, languages });
    },
  }),
  operation({
    name: "application-address-list",
    path: "application/address/list",
    summary: "An owned Application's return addresses, a page at a time, in order.",
    access: { action: "application", way: "read" },
    input: APPLICATION_PAGE,
    run: async (context, { applicationId, ...page }) =>
      (await owns(context, applicationId))
        ? pageAnswer("addresses", await listApplicationAddresses(context.server.database, { applicationId, ...page }))
        : refused("owner"),
  }),
  operation({
    name: "action-list",
    path: "action/list",
    summary: "An owned Application's Actions with their ways, a page at a time, by identifier.",
    access: { action: "application", way: "read" },
    input: APPLICATION_PAGE,
    run: async (context, { applicationId, ...page }) =>
      (await owns(context, applicationId))
        ? pageAnswer("actions", await listActions(context.server.database, { applicationId, ...page }))
        : refused("owner"),
  }),
  operation({
    name: "application-role-list",
    path: "application/role/list",
    summary:
      "An owned Application's Roles, a page at a time, by identifier: each with its links to ways (Permission or Prohibition) and how many accounts were given it by hand.",
    access: { action: "application", way: "read" },
    input: APPLICATION_PAGE,
    run: async (context, { applicationId, ...page }) =>
      (await owns(context, applicationId))
        ? pageAnswer("roles", await listApplicationRoles(context.server.database, { applicationId, ...page }))
        : refused("owner"),
  }),
  operation({
    name: "role-member-list",
    path: "role/member/list",
    summary:
      "The accounts given one of an owned Application's Roles by hand (`accountId`, `name`, `identifier`), a page at a time, in the order they were given it.",
    access: { action: "application", way: "read" },
    input: APPLICATION_PAGE.extend({ roleIdentifier: identifier }),
    run: async ({ server, accountId }, input) => {
      const members = await listRoleMembers(server.database, {
        keyring: server.keyring,
        actorAccountId: accountId,
        ...input,
      });
      if (!members) return refused("owner");
      // Every account has the Index Role: its accounts are never listed.
      const index = await isIndexRoleIdentifier(server.database, input.applicationId, input.roleIdentifier);
      return pageAnswer("members", index ? NO_PAGE : members);
    },
  }),
  operation({
    name: "application-punishment-list",
    path: "application/punishment/list",
    summary: "An owned Application's Punishments with the Roles each gives, a page at a time, by identifier.",
    access: { action: "application", way: "read" },
    input: APPLICATION_PAGE,
    run: async (context, { applicationId, ...page }) =>
      (await owns(context, applicationId))
        ? pageAnswer("punishments", await listPunishments(context.server.database, { applicationId, ...page }))
        : refused("owner"),
  }),
  operation({
    name: "application-language-list",
    path: "application/language/list",
    summary: "The languages an owned Application speaks (BCP 47, English first, always).",
    access: { action: "application-language", way: "read" },
    input: APPLICATION,
    run: async ({ server, accountId }, { applicationId }) => {
      const languages = await readApplicationLanguages(server.database, { actorAccountId: accountId, applicationId });
      return languages ? done({ languages }) : refused("owner");
    },
  }),
  operation({
    name: "application-language-set",
    path: "application/language/set",
    summary: "Declares the languages an owned Application speaks besides English (BCP 47), replacing the ones before.",
    access: { action: "application-language", way: "write" },
    input: z.object({ applicationId: id, languages: z.array(text(35)).max(50) }),
    changes: "everyone",
    run: async ({ server, accountId }, { applicationId, languages }) =>
      fromFlag(
        await setOwnedApplicationLanguages(server.database, { actorAccountId: accountId, applicationId, languages }),
        "set",
      ),
  }),
  operation({
    name: "application-address-add",
    path: "application/address/add",
    summary: "Adds a return address for Sign In with Sharadox.",
    access: { action: "application-address", way: "create" },
    input: z.object({ applicationId: id, address: text(2_000) }),
    creates: { proof: false },
    changes: "account",
    run: async ({ server, accountId }, input) =>
      fromFlag(await addApplicationAddress(server.database, { actorAccountId: accountId, ...input }), "added"),
  }),
  operation({
    name: "application-address-delete",
    path: "application/address/delete",
    summary: "Removes a return address.",
    access: { action: "application-address", way: "delete" },
    input: z.object({ applicationId: id, address: text(2_000) }),
    changes: "account",
    run: async ({ server, accountId }, input) =>
      fromFlag(await removeApplicationAddress(server.database, { actorAccountId: accountId, ...input }), "removed"),
  }),
  operation({
    name: "application-secret-create",
    path: "application/secret/create",
    summary: "Makes the Application's secret (replacing any), shown this once.",
    access: { action: "application-secret", way: "create" },
    input: APPLICATION,
    changes: "account",
    run: async ({ server, accountId }, { applicationId }) =>
      fromFlag(await createApplicationSecret(server.database, { actorAccountId: accountId, applicationId }), "created"),
  }),
  operation({
    name: "application-secret-delete",
    path: "application/secret/delete",
    summary: "Removes the Application's secret.",
    access: { action: "application-secret", way: "delete" },
    input: APPLICATION,
    changes: "account",
    run: async ({ server, accountId }, { applicationId }) =>
      fromFlag(await removeApplicationSecret(server.database, { actorAccountId: accountId, applicationId }), "removed"),
  }),
  operation({
    name: "action-define",
    path: "action/define",
    summary:
      "Defines an Action of the Application with exactly these ways (create, read, write, delete; at least one), each needing a recent Authentication or not.",
    access: { action: "action", way: "write" },
    input: z.object({ applicationId: id, identifier, ways: ACTION_WAYS }),
    creates: { proof: false, quota: "actions" },
    changes: "everyone",
    run: async ({ server, accountId }, input) =>
      fromFlag(
        await defineAction(server.database, {
          actorAccountId: accountId,
          applicationId: input.applicationId,
          identifier: input.identifier,
          ways: input.ways,
        }),
        "defined",
      ),
  }),
  operation({
    name: "action-delete",
    path: "action/delete",
    summary: "Deletes an Action of the Application.",
    access: { action: "action", way: "delete" },
    input: z.object({ applicationId: id, identifier }),
    changes: "everyone",
    run: async ({ server, accountId }, input) =>
      fromFlag(await deleteAction(server.database, { actorAccountId: accountId, ...input }), "deleted"),
  }),
  operation({
    name: "role-create",
    path: "role/create",
    summary: "Creates a Role in the Application.",
    access: { action: "role", way: "create" },
    input: z.object({ applicationId: id, identifier }),
    creates: { proof: false },
    changes: "account",
    run: async ({ server, accountId }, input) =>
      fromFlag(await createRole(server.database, { actorAccountId: accountId, ...input }), "created"),
  }),
  operation({
    name: "role-delete",
    path: "role/delete",
    summary: "Deletes a Role (never the Index one), and every link and assignment it has.",
    access: { action: "role", way: "delete" },
    input: z.object({ applicationId: id, identifier }),
    changes: "everyone",
    run: async ({ server, accountId }, input) =>
      fromFlag(await deleteRole(server.database, { actorAccountId: accountId, ...input }), "deleted"),
  }),
  operation({
    name: "role-action-set",
    path: "role/action/set",
    summary:
      "Makes a Role permit or prohibit one way of an Action (a Prohibition beats any Permission another Role gives).",
    access: { action: "role-action", way: "write" },
    input: z.object({
      applicationId: id,
      roleIdentifier: identifier,
      actionIdentifier: identifier,
      way: WAY,
      effect: z.enum(["permission", "prohibition"]),
    }),
    changes: "everyone",
    run: async ({ server, accountId }, input) =>
      fromFlag(await setRoleAction(server.database, { actorAccountId: accountId, ...input }), "set"),
  }),
  operation({
    name: "role-action-delete",
    path: "role/action/delete",
    summary: "Makes a Role neither permit nor prohibit one way of an Action.",
    access: { action: "role-action", way: "delete" },
    input: z.object({ applicationId: id, roleIdentifier: identifier, actionIdentifier: identifier, way: WAY }),
    changes: "everyone",
    run: async ({ server, accountId }, input) =>
      fromFlag(await deleteRoleAction(server.database, { actorAccountId: accountId, ...input }), "deleted"),
  }),
  operation({
    name: "role-member-add",
    path: "role/member/add",
    summary: "Gives a Role by hand to the account of an Identifier.",
    access: { action: "role-assignment", way: "create" },
    input: z.object({ applicationId: id, roleIdentifier: identifier, identifier: text(64) }),
    changes: "everyone",
    run: async ({ server, accountId: actorAccountId }, { identifier, ...input }) => {
      const accountId = await accountOfIdentifier(server, identifier);
      if (!accountId) return refused("identifier");
      return fromFlag(await addAccountRole(server.database, { actorAccountId, accountId, ...input }), "added");
    },
  }),
  operation({
    name: "role-member-remove",
    path: "role/member/remove",
    summary: "Takes a Role given by hand from an account (by its id, or its Identifier).",
    access: { action: "role-assignment", way: "delete" },
    input: z.union([
      z.object({ applicationId: id, roleIdentifier: identifier, accountId: id }),
      z.object({ applicationId: id, roleIdentifier: identifier, identifier: text(64) }),
    ]),
    changes: "everyone",
    run: async ({ server, accountId: actorAccountId }, input) => {
      const accountId = "accountId" in input ? input.accountId : await accountOfIdentifier(server, input.identifier);
      if (!accountId) return refused("identifier");
      const { applicationId, roleIdentifier } = input;
      return fromFlag(
        await removeAccountRole(server.database, { actorAccountId, accountId, applicationId, roleIdentifier }),
        "removed",
      );
    },
  }),
  operation({
    name: "punishment-create",
    path: "punishment/create",
    summary: "Creates a Punishment of the Application (it gives the Roles linked to it while issued).",
    access: { action: "punishment", way: "create" },
    input: z.object({ applicationId: id, identifier }),
    creates: { proof: false },
    changes: "account",
    run: async ({ server, accountId }, input) =>
      fromFlag(await createPunishment(server.database, { actorAccountId: accountId, ...input }), "created"),
  }),
  operation({
    name: "punishment-delete",
    path: "punishment/delete",
    summary: "Deletes a Punishment of the Application, and every time it was issued.",
    access: { action: "punishment", way: "delete" },
    input: z.object({ applicationId: id, identifier }),
    changes: "everyone",
    run: async ({ server, accountId }, input) =>
      fromFlag(await deletePunishment(server.database, { actorAccountId: accountId, ...input }), "deleted"),
  }),
  operation({
    name: "punishment-role-add",
    path: "punishment/role/add",
    summary: "Makes a Punishment give a Role while issued.",
    access: { action: "punishment-role", way: "create" },
    input: z.object({ applicationId: id, punishmentIdentifier: identifier, roleIdentifier: identifier }),
    changes: "everyone",
    run: async ({ server, accountId }, input) =>
      fromFlag(await addPunishmentRole(server.database, { actorAccountId: accountId, ...input }), "added"),
  }),
  operation({
    name: "punishment-role-remove",
    path: "punishment/role/remove",
    summary: "Makes a Punishment stop giving a Role.",
    access: { action: "punishment-role", way: "delete" },
    input: z.object({ applicationId: id, punishmentIdentifier: identifier, roleIdentifier: identifier }),
    changes: "everyone",
    run: async ({ server, accountId }, input) =>
      fromFlag(await removePunishmentRole(server.database, { actorAccountId: accountId, ...input }), "removed"),
  }),
  operation({
    name: "rule-define",
    path: "rule/define",
    summary:
      "Defines a public Rule of the Application and exactly the Punishments it carries (each of the Application's, once, for some seconds or permanently with null seconds), or none.",
    access: { action: "rule", way: "write" },
    input: z.object({
      applicationId: id,
      identifier,
      punishments: z.array(z.object({ identifier, seconds: SECONDS })).max(50),
    }),
    creates: { proof: false, quota: "rules" },
    changes: "everyone",
    run: async ({ server, accountId }, input) =>
      fromFlag(
        await defineRule(server.database, {
          actorAccountId: accountId,
          applicationId: input.applicationId,
          identifier: input.identifier,
          punishments: input.punishments,
        }),
        "defined",
      ),
  }),
  operation({
    name: "rule-delete",
    path: "rule/delete",
    summary: "Deletes a Rule, and every Punishment given for breaking it.",
    access: { action: "rule", way: "delete" },
    input: z.object({ applicationId: id, identifier }),
    changes: "everyone",
    run: async ({ server, accountId }, input) =>
      fromFlag(await deleteRule(server.database, { actorAccountId: accountId, ...input }), "deleted"),
  }),
  operation({
    name: "rule-punishment-set",
    path: "rule/punishment/set",
    summary: "Makes a Rule carry a Punishment, for some seconds or permanently (null), or changes how long.",
    access: { action: "rule-punishment", way: "write" },
    input: z.object({
      applicationId: id,
      ruleIdentifier: identifier,
      punishmentIdentifier: identifier,
      seconds: SECONDS,
    }),
    changes: "everyone",
    run: async ({ server, accountId }, input) =>
      fromFlag(await setRulePunishment(server.database, { actorAccountId: accountId, ...input }), "set"),
  }),
  operation({
    name: "rule-punishment-delete",
    path: "rule/punishment/delete",
    summary: "Makes a Rule stop carrying a Punishment.",
    access: { action: "rule-punishment", way: "delete" },
    input: z.object({ applicationId: id, ruleIdentifier: identifier, punishmentIdentifier: identifier }),
    changes: "everyone",
    run: async ({ server, accountId }, input) =>
      fromFlag(await deleteRulePunishment(server.database, { actorAccountId: accountId, ...input }), "deleted"),
  }),
  operation({
    name: "rule-list",
    path: "rule/list",
    summary:
      "The public Rules of any Application, by its identifier, a page at a time, and the Punishments each carries.",
    access: { action: "rule", way: "read" },
    input: PAGE.extend({ applicationIdentifier: identifier }),
    run: async ({ server }, { applicationIdentifier, ...page }) => {
      const applicationId = await applicationIdOf(server, applicationIdentifier);
      if (!applicationId) return refused("application");
      return pageAnswer("rules", await listRules(server.database, { applicationId, ...page }));
    },
  }),
  operation({
    name: "punishment-issue",
    path: "punishment/issue",
    summary:
      "Gives the account of an Identifier every Punishment one of the Application's Rules carries: the Rule by its id, or by the Application's id and the Rule's identifier. The account is told.",
    access: { action: "issued-punishment", way: "create" },
    input: z.union([
      z.object({ ruleId: id, identifier: text(64) }),
      z.object({ applicationId: id, ruleIdentifier: identifier, identifier: text(64) }),
    ]),
    changes: "everyone",
    run: async (context, input) => {
      const { server, accountId: actorAccountId, now } = context;
      const ruleId =
        "ruleId" in input ? input.ruleId : await ruleIdOf(server, input.applicationId, input.ruleIdentifier);
      if (!ruleId) return refused("none");
      const accountId = await accountOfIdentifier(server, input.identifier);
      if (!accountId) return refused("identifier");
      return flagAndDeliver(
        context,
        await issuePunishment(server, { actorAccountId, ruleId, accountId, now }),
        "issued",
      );
    },
  }),
  operation({
    name: "issued-punishment-list",
    path: "issued-punishment/list",
    summary:
      "The Punishments an owned Application issued, ended ones too, a page at a time, newest first, with the Identifier and Emails each holds.",
    access: { action: "issued-punishment", way: "read" },
    input: APPLICATION_PAGE,
    run: async ({ server, accountId }, input) => {
      const punishments = await listIssuedPunishments(server.database, {
        keyring: server.keyring,
        actorAccountId: accountId,
        ...input,
      });
      return punishments ? pageAnswer("punishments", punishments) : refused("owner");
    },
  }),
  operation({
    name: "punishment-lift",
    path: "punishment/lift",
    summary:
      "Lifts a Punishment an owned Application issued: deleted for good, so the Roles it gave go. The account is told.",
    access: { action: "issued-punishment", way: "delete" },
    input: z.object({ issuedPunishmentId: id }),
    changes: "everyone",
    run: async (context, { issuedPunishmentId }) =>
      flagAndDeliver(
        context,
        await liftPunishment(context.server, {
          actorAccountId: context.accountId,
          issuedPunishmentId,
          now: context.now,
        }),
        "lifted",
      ),
  }),
  operation({
    name: "punishment-review-list",
    path: "punishment-review/list",
    summary:
      "The Punishment Reviews asked of the Applications the account owns, a page at a time: those still to decide first, newest first.",
    access: { action: "punishment-review", way: "read" },
    input: PAGE,
    run: async ({ server, accountId }, page) =>
      pageAnswer(
        "reviews",
        await listPunishmentReviews(server.database, { keyring: server.keyring, actorAccountId: accountId, ...page }),
      ),
  }),
  operation({
    name: "punishment-review-decide",
    path: "punishment-review/decide",
    summary: "Decides a Punishment Review: upheld, or lifted (the Punishment is deleted). The account is told.",
    access: { action: "punishment-review-decision", way: "create" },
    input: z.object({ punishmentReviewId: id, outcome: z.enum(["upheld", "lifted"]) }),
    changes: "everyone",
    run: async (context, input) =>
      flagAndDeliver(
        context,
        await decidePunishmentReview(context.server, { actorAccountId: context.accountId, ...input, now: context.now }),
        "decided",
      ),
  }),
] as const satisfies readonly SomeAccountOperation[];

/** The name of one of the account operations. */
export type AccountOperationName = (typeof ACCOUNT_OPERATIONS)[number]["name"];
