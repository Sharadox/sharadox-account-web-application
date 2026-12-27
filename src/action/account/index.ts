"use server";

import type { AccessType } from "@sharadox/account-web-library/access-type/type";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Challenge, Solution } from "@sharadox/protection-web-library/proof-of-work/type";
import type { AccessCreateRequest } from "@sharadox/account-web-library/access-create-panel/type";
import { accountAuthenticationPath } from "@sharadox/account-web-library/account-area";
import type {
  AuthenticationAvailabilityAnswer,
  AuthenticationCodeAnswer,
  AuthenticationCompleteAnswer,
  AuthenticationCreateAnswer,
  AuthenticationIdentification,
  AuthenticationPasskeyAnswer,
  AuthenticationProofAnswer,
  AuthenticationRefusal,
  AuthenticationStartAnswer,
} from "@sharadox/account-web-library/authentication-screen/type";
import type { AuthenticationView } from "@sharadox/account-web-library/authentication-choice/type";
import { authenticationScreenView } from "@sharadox/account-web-library/authentication-screen-view";
import type { BellPage } from "@sharadox/account-web-library/communication-bell/type";
import type { ApplicationCommunicationView } from "@sharadox/account-web-library/communication-inbox/type";
import type { CommunicationSwitch, CommunicationView } from "@sharadox/account-web-library/communication-list/type";
import type { RulePunishment } from "@sharadox/account-web-library/rule/type";
import type { ScreenAnswer, ScreenRefusal } from "@sharadox/account-web-library/screen-action/type";
import type { AccountOperationName } from "@sharadox/sharadox-account-web-application/server/account-operation-list";
import type { KeyOperationName } from "@sharadox/sharadox-account-web-application/server/key-operation-list";
import type { AccountKey } from "@sharadox/account-web-library/account-key-read/type";
import type { ListedPasskey, PasskeyPanelProperties } from "@sharadox/account-web-library/passkey-panel/type";
import type { EncryptionPanelProperties } from "@sharadox/account-web-library/encryption-panel/type";
import type { OperationResult } from "@sharadox/sharadox-account-web-application/server/account-operation/type";
import {
  runFromBrowser,
  signOutFromBrowser,
  switchFromBrowser,
} from "@sharadox/sharadox-account-web-application/server/browser-operation";
import { readSignedIn } from "@sharadox/sharadox-account-web-application/server/signed-in";
import { accountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import { cachedCommunications, cachedRules } from "@sharadox/sharadox-account-web-application/server/account-data";
import {
  accessData,
  actionPageData,
  applicationAccountData,
  applicationData,
  applicationPunishmentPageData,
  applicationRolePageData,
  applicationRulePageData,
  authenticatorApplicationData,
  communicationData,
  communicationSettingData,
  emailData,
  issuedPunishmentPageData,
  passkeyData,
  punishmentReviewData,
  returnAddressPageData,
  roleData,
  roleMemberPageData,
  unreadCommunicationData,
} from "@sharadox/sharadox-account-web-application/server/screen-data";
import { isCursor, readEveryPage } from "@sharadox/account-web-library/page";
import type { Page } from "@sharadox/account-web-library/page/type";
import type { AccountRole } from "@sharadox/account-web-library/role/type";
import type { ListedEmail } from "@sharadox/account-web-library/email-list/type";
import type { ListedAuthenticatorApplication } from "@sharadox/account-web-library/authenticator-application-list/type";
import type { ListedAccessView } from "@sharadox/account-web-library/access-panel/type";
import type { ListedApplicationAccount } from "@sharadox/account-web-library/application-account-list/type";
import type { ApplicationDetail } from "@sharadox/account-web-library/application-list/type";
import type { PunishmentReviewView } from "@sharadox/account-web-library/punishment-review-list/type";
import type { PublicRule } from "@sharadox/account-web-library/rule-list/type";
import { mayReadAccount } from "@sharadox/sharadox-account-web-application/server/account-read-check";
import type { ActionWays } from "@sharadox/account-web-library/action/type";
import type { Effect } from "@sharadox/account-web-library/role/type";
import type { Way } from "@sharadox/account-web-library/way/type";
import {
  type AuthorizationRequest,
  authorize,
  isKnownRequest,
  refusalAddress,
} from "@sharadox/sharadox-account-web-application/server/authorization-request";
import type { AuthorizationScreenAnswer } from "@sharadox/account-web-library/authorization-screen/type";
import { disableCommunicationFromLink } from "@sharadox/account-web-library/communication-disable-link";

// Every action the account's screens take, as server actions. Each takes the page's locale first (the page binds it:
// `changeNameAction.bind(null, locale)`), runs as the account in use on this browser, and answers in the screens'
// shapes: most `ScreenAnswer` (null once done, else `{ reason, retryAfterSeconds? }`), with ISO dates. An action
// that needs an Authentication in the last 10 minutes sends the visitor to prove it's them, then back.

type Done = Extract<OperationResult, { status: "done" }>;

type Refused = Extract<OperationResult, { status: "refused" }>;

const refusal = ({ reason, retryAfterSeconds }: Refused): ScreenRefusal =>
  retryAfterSeconds === undefined ? { reason } : { reason, retryAfterSeconds };
const refusedAuthentication = (result: Refused): AuthenticationRefusal => ({
  status: "refused",
  ...refusal(result),
});
/** The ceremony's options, in the shapes the passkey screens take. */
type RegistrationOptions = Extract<
  Awaited<ReturnType<PasskeyPanelProperties["startPasskeyRegistration"]>>,
  { options: unknown }
>["options"];
type RequestOptions = Extract<
  Awaited<ReturnType<EncryptionPanelProperties["startPasskeyUnlock"]>>,
  { options: unknown }
>["options"];
const iso = (value: unknown) => new Date(value as Date).toISOString();

/** The page the action was taken on (same site only), to come back to after proving it's you. */
async function currentPath(locale: string): Promise<string> {
  const referer = (await headers()).get("referer");
  if (referer) {
    const address = new URL(referer);
    return `${address.pathname}${address.search}`;
  }
  return `/${locale}`;
}

/** Runs an operation; asked to prove it's you first, goes to do so (then back to this page). */
async function run(
  locale: string,
  name: AccountOperationName | KeyOperationName,
  input: unknown = {},
): Promise<OperationResult> {
  const result = await runFromBrowser(name, input, locale);
  if (result.status === "refused" && result.reason === "authentication") {
    const back = await currentPath(locale);
    redirect(`${accountAuthenticationPath(locale, back)}&confirm`);
  }
  return result;
}

/** Runs an operation and answers `ScreenAnswer`. */
async function answer(
  locale: string,
  name: AccountOperationName | KeyOperationName,
  input: unknown = {},
): Promise<ScreenAnswer> {
  const result = await run(locale, name, input);
  return result.status === "done" ? null : refusal(result);
}

const screenView = (result: Done) => authenticationScreenView(result.view as AuthenticationView);

// Authentication (`AuthenticationScreen`).

/** A proof-of-work challenge (solved in the background before a code is sent). */
export async function challengeAction(locale: string): Promise<Challenge> {
  return ((await run(locale, "challenge-issue")) as Done).challenge as Challenge;
}

/** Starts signing in with an Identifier or an Email. */
export async function startAuthenticationAction(
  locale: string,
  request: { identification: AuthenticationIdentification; solution: Solution },
): Promise<AuthenticationStartAnswer> {
  const result = await run(locale, "authentication-start", request);
  return result.status === "done" ? { status: "started", view: screenView(result) } : refusedAuthentication(result);
}

/** Starts proving it's you, as the account in use, before an Action that needs a recent Authentication. */
export async function startActionAuthenticationAction(
  locale: string,
  request: { solution: Solution },
): Promise<AuthenticationStartAnswer> {
  const result = await run(locale, "action-authentication-start", request);
  return result.status === "done" ? { status: "started", view: screenView(result) } : refusedAuthentication(result);
}

/** Sends a code to one of the Authentication's Emails. */
export async function requestCodeAction(
  locale: string,
  request: { ticket: string; reference: string; solution: Solution },
): Promise<AuthenticationCodeAnswer> {
  const result = await run(locale, "authentication-code-request", request);
  if (result.status !== "done") return refusedAuthentication(result);
  return { status: "sent", view: screenView(result), expiresAt: iso(result.expiresAt), resendAt: iso(result.resendAt) };
}

/**
 * Proves one of the Authentication's methods: an Email's or Authenticator Application's `code`, or a passkey's
 * `response` (proven by a passkey, with its account's id, for the page's end-to-end encryption).
 */
export async function proveAction(
  locale: string,
  proof: { ticket: string; reference: string; code?: string; response?: unknown; solution: Solution },
): Promise<AuthenticationProofAnswer> {
  const result = await run(locale, "authentication-prove", proof);
  if (result.status !== "done") return refusedAuthentication(result);
  const view = screenView(result);
  return typeof result.accountId === "string"
    ? { status: "proven", view, accountId: result.accountId }
    : { status: "proven", view };
}

/** The options of one passkey method of the Authentication, for the browser's passkey ceremony. */
export async function startPasskeyAction(
  locale: string,
  request: { ticket: string; reference: string; solution: Solution },
): Promise<AuthenticationPasskeyAnswer> {
  const result = await run(locale, "authentication-passkey-start", request);
  return result.status === "done"
    ? { status: "started", options: result.options as RequestOptions }
    : refusedAuthentication(result);
}

/** Completes the Authentication: signed in (the Access kept in the cookie), or the account in use authenticated. */
export async function completeAction(
  locale: string,
  input: { ticket: string; solution: Solution; deleteAfterThirtyDays: boolean },
): Promise<AuthenticationCompleteAnswer> {
  const result = await run(locale, "authentication-complete", input);
  if (result.status !== "done") return refusedAuthentication(result);
  return { status: result.outcome as "signed-in" | "authenticated" };
}

/** Whether an Identifier can be taken by the account being created. */
export async function authenticationIdentifierAvailabilityAction(
  locale: string,
  asked: { ticket: string; value: string; solution: Solution },
): Promise<AuthenticationAvailabilityAnswer> {
  const result = await run(locale, "authentication-identifier-availability-read", asked);
  if (result.status !== "done") return { available: false, reason: result.reason };
  return result.availability as AuthenticationAvailabilityAnswer;
}

/** Creates the account of a proven Email and signs it in. */
export async function createAccountAction(
  locale: string,
  input: { ticket: string; name: string; identifier: string; solution: Solution; deleteAfterThirtyDays: boolean },
): Promise<AuthenticationCreateAnswer> {
  const result = await run(locale, "account-create", input);
  return result.status === "done" ? { status: "created" } : refusedAuthentication(result);
}

// Profile.

/** A new Avatar, from the form's `avatar` file: its bytes, its declared type and its name, all checked on the server. */
export async function changeAvatarAction(locale: string, form: FormData): Promise<ScreenAnswer> {
  const file = form.get("avatar");
  if (!(file instanceof File)) return { reason: "empty" };
  return answer(locale, "avatar-set", {
    contentType: file.type,
    fileName: file.name,
    bytes: new Uint8Array(await file.arrayBuffer()),
  });
}

export async function removeAvatarAction(locale: string): Promise<ScreenAnswer> {
  return answer(locale, "avatar-delete");
}

export async function changeNameAction(locale: string, name: string): Promise<ScreenAnswer> {
  return answer(locale, "account-name-set", { name });
}

export async function changeLanguageAction(locale: string, language: string): Promise<ScreenAnswer> {
  return answer(locale, "account-language-set", { language });
}

export async function identifierAvailabilityAction(
  locale: string,
  value: string,
): Promise<AuthenticationAvailabilityAnswer> {
  const result = await run(locale, "identifier-availability-read", { value });
  if (result.status !== "done") return { available: false, reason: result.reason };
  return result.availability as AuthenticationAvailabilityAnswer;
}

export async function changeIdentifierAction(locale: string, value: string): Promise<ScreenAnswer> {
  return answer(locale, "identifier-set", { value });
}

// Authentication Methods.

export async function requestEmailAction(
  locale: string,
  input: { address: string; solution: Solution },
): Promise<{ status: "sent"; contactId: string; expiresAt: string; resendAt: string } | ScreenRefusal> {
  const result = await run(locale, "contact-add-request", input);
  if (result.status !== "done") return refusal(result);
  return {
    status: "sent",
    contactId: String(result.contactId),
    expiresAt: iso(result.expiresAt),
    resendAt: iso(result.resendAt),
  };
}

export async function confirmEmailAction(
  locale: string,
  input: { contactId: string; code: string; required: boolean },
): Promise<ScreenAnswer> {
  return answer(locale, "contact-add-confirm", input);
}

export async function removeEmailAction(locale: string, contactId: string): Promise<ScreenAnswer> {
  return answer(locale, "contact-remove", { contactId });
}

export async function setRequiredAction(
  locale: string,
  input: { authenticationMethodId: string; required: boolean },
): Promise<ScreenAnswer> {
  return answer(locale, "authentication-method-require", input);
}

export async function startAuthenticatorApplicationAction(
  locale: string,
): Promise<{ ticket: string; uri: string; secret: string } | ScreenRefusal> {
  const result = await run(locale, "authenticator-application-add-start");
  return result.status === "done" ? (result.setup as { ticket: string; uri: string; secret: string }) : refusal(result);
}

export async function confirmAuthenticatorApplicationAction(
  locale: string,
  input: { ticket: string; code: string; required: boolean },
): Promise<ScreenAnswer> {
  return answer(locale, "authenticator-application-add-confirm", input);
}

export async function removeAuthenticatorApplicationAction(
  locale: string,
  authenticationMethodId: string,
): Promise<ScreenAnswer> {
  return answer(locale, "authenticator-application-delete", { authenticationMethodId });
}

// Passkeys (`PasskeyPanel`).

/** Starts adding a passkey: the ceremony's options (asks for a recent Authentication first). */
export async function startPasskeyRegistrationAction(
  locale: string,
): Promise<{ options: RegistrationOptions } | ScreenRefusal> {
  const result = await run(locale, "passkey-registration-start");
  return result.status === "done" ? { options: result.options as RegistrationOptions } : refusal(result);
}

/** Adds the passkey the device made. */
export async function completePasskeyRegistrationAction(
  locale: string,
  input: { response: unknown; required: boolean },
): Promise<ScreenAnswer> {
  return answer(locale, "passkey-registration-complete", input);
}

/** Deletes a passkey (asks for a recent Authentication first). */
export async function deletePasskeyAction(locale: string, authenticationMethodId: string): Promise<ScreenAnswer> {
  return answer(locale, "passkey-delete", { authenticationMethodId });
}

/** The next page of the account's passkeys. */
export async function readPasskeyPageAction(cursor: string): Promise<Page<ListedPasskey>> {
  return passkeyData(cursor);
}

// End-to-end encryption (`EncryptionPanel`): the server keeps the keys sealed; the browser opens them.

/** The account's keys as the server keeps them (sealed), for the browser to open; refused `not-set-up` without. */
export async function readAccountKeyAction(locale: string): Promise<AccountKey | ScreenRefusal> {
  const result = await run(locale, "account-key-read");
  if (result.status !== "done") return refusal(result);
  return (result.key as AccountKey | null) ?? { reason: "not-set-up" };
}

/** Sets the account's end-to-end encryption up. */
export async function createAccountKeyAction(
  locale: string,
  input: {
    encryptionPublicKey: string;
    signingPublicKey: string;
    privateKeyCiphertext: string;
    recoveryWrappedKey: string;
  },
): Promise<ScreenAnswer> {
  return answer(locale, "account-key-create", input);
}

/** A new recovery phrase's wrap of the account key (the old phrase stops working). */
export async function setAccountKeyRecoveryAction(locale: string, wrappedKey: string): Promise<ScreenAnswer> {
  return answer(locale, "account-key-recovery-set", { wrappedKey });
}

/** Lets a passkey open the account's data. */
export async function addAccountKeyPasskeyWrapAction(
  locale: string,
  input: { passkeyId: string; salt: string; wrappedKey: string },
): Promise<ScreenAnswer> {
  return answer(locale, "account-key-passkey-wrap-add", input);
}

/** Starts opening the account's data with a passkey (only `passkeyId`, when given, may answer). */
export async function startPasskeyUnlockAction(
  locale: string,
  input: { passkeyId?: string },
): Promise<{ options: RequestOptions } | ScreenRefusal> {
  const result = await run(locale, "passkey-unlock-start", input);
  return result.status === "done" ? { options: result.options as RequestOptions } : refusal(result);
}

/** Checks the passkey's answer: which passkey it was. */
export async function verifyPasskeyUnlockAction(
  locale: string,
  response: unknown,
): Promise<{ passkeyId: string } | ScreenRefusal> {
  const result = await run(locale, "passkey-unlock-verify", { response });
  return result.status === "done" ? { passkeyId: String(result.passkeyId) } : refusal(result);
}

// Access.

export async function deleteAccessAction(locale: string, accessId: string): Promise<ScreenAnswer> {
  return answer(locale, "access-delete", { accessId });
}

export async function setAccessTypeAction(locale: string, accessId: string, type: AccessType): Promise<ScreenAnswer> {
  return answer(locale, "access-type-set", { accessId, type });
}

export async function deleteAllAccessesAction(locale: string): Promise<ScreenAnswer> {
  return answer(locale, "access-delete-all");
}

export async function createAccessAction(
  locale: string,
  request: AccessCreateRequest,
): Promise<{ status: "created"; token: string } | ScreenRefusal> {
  const result = await run(locale, "access-create", request);
  return result.status === "done" ? { status: "created", token: String(result.token) } : refusal(result);
}

// Communications: the bell of the site's Application, and the switches.

/** Marks these Communications as read, or every unread one without ids (on every page of the bell). */
export async function markReadAction(locale: string, ids?: string[]): Promise<ScreenAnswer> {
  let unread = ids;
  if (!unread) {
    const signedIn = await readSignedIn();
    if (!signedIn) return { reason: "access" };
    const { accountId } = signedIn.current.access;
    const communications = await readEveryPage(({ cursor }) => cachedCommunications(accountId, cursor ?? null));
    unread = communications.filter(({ readAt }) => readAt === null).map(({ id }) => id);
  }
  for (const communicationId of unread) {
    const refused = await answer(locale, "communication-read", { communicationId });
    if (refused) return refused;
  }
  return null;
}

export async function deleteCommunicationAction(locale: string, communicationId: string): Promise<ScreenAnswer> {
  return answer(locale, "communication-delete", { communicationId });
}

/** The bell, opened: its latest 100 Communications (the inbox pages the rest) and how many are unread in all. */
export async function loadCommunicationsAction(): Promise<BellPage> {
  const [{ items: communications }, unread] = await Promise.all([communicationData(), unreadCommunicationData()]);
  return { communications, unread };
}

// The next page of each list, as the screens scroll to its end: `cursor` is the page before's `nextCursor` (one that
// isn't a cursor answers an empty page), as the account in use.

/** The next page of `RoleList`. */
export async function readRolePageAction(cursor: string): Promise<Page<AccountRole>> {
  return roleData(cursor);
}

/** The next page of `EmailList`. */
export async function readEmailPageAction(cursor: string): Promise<Page<ListedEmail>> {
  return emailData(cursor);
}

/** The next page of `AuthenticatorApplicationList`. */
export async function readAuthenticatorApplicationPageAction(
  cursor: string,
): Promise<Page<ListedAuthenticatorApplication>> {
  return authenticatorApplicationData(cursor);
}

/** The next page of `AccessPanel`. */
export async function readAccessPageAction(cursor: string): Promise<Page<ListedAccessView>> {
  return accessData(cursor);
}

/** The next page of `CommunicationInbox`. */
export async function readCommunicationPageAction(cursor: string): Promise<Page<ApplicationCommunicationView>> {
  return communicationData(cursor);
}

/** The next page of `CommunicationList`. */
export async function readCommunicationSettingPageAction(cursor: string): Promise<Page<CommunicationView>> {
  return communicationSettingData(cursor);
}

/** The next page of `ApplicationAccountList`. */
export async function readApplicationAccountPageAction(cursor: string): Promise<Page<ListedApplicationAccount>> {
  return applicationAccountData(cursor);
}

/** The next page of `ApplicationList`. */
export async function readApplicationPageAction(cursor: string): Promise<Page<ApplicationDetail>> {
  return applicationData(cursor);
}

/** The next page of `PunishmentReviewList`. */
export async function readPunishmentReviewPageAction(cursor: string): Promise<Page<PunishmentReviewView>> {
  return punishmentReviewData(cursor);
}

/** The next page of an owned Application's Actions. */
export async function readActionPageAction(input: { applicationId: string; cursor: string }) {
  return actionPageData(input);
}

/** The next page of an owned Application's Roles. */
export async function readApplicationRolePageAction(input: { applicationId: string; cursor: string }) {
  return applicationRolePageData(input);
}

/** The next page of the accounts given one of an owned Application's Roles. */
export async function readRoleMemberPageAction(input: {
  applicationId: string;
  roleIdentifier: string;
  cursor: string;
}) {
  return roleMemberPageData(input);
}

/** The next page of an owned Application's Punishments. */
export async function readApplicationPunishmentPageAction(input: { applicationId: string; cursor: string }) {
  return applicationPunishmentPageData(input);
}

/** The next page of an owned Application's Rules. */
export async function readApplicationRulePageAction(input: { applicationId: string; cursor: string }) {
  return applicationRulePageData(input);
}

/** The next page of the Punishments an owned Application issued. */
export async function readIssuedPunishmentPageAction(input: { applicationId: string; cursor: string }) {
  return issuedPunishmentPageData(input);
}

/** The next page of an owned Application's return addresses. */
export async function readReturnAddressPageAction(input: { applicationId: string; cursor: string }) {
  return returnAddressPageData(input);
}

/** The next page of the site's public Rules (`RuleList`; the same for everyone). */
export async function readRulePageAction(cursor: string): Promise<Page<PublicRule>> {
  return isCursor(cursor) ? cachedRules(cursor) : { items: [], nextCursor: null };
}

/** Turns a Communication on or off, in the site's Application or for one of the account's Emails. */
export async function setCommunicationAction(locale: string, change: CommunicationSwitch): Promise<ScreenAnswer> {
  const { enabled, ...target } = change;
  return answer(locale, enabled ? "communication-enable" : "communication-disable", target);
}

// Application Accounts.

export async function deleteApplicationAccountAction(locale: string, applicationId: string): Promise<ScreenAnswer> {
  return answer(locale, "application-account-delete", { applicationId });
}

// Applications.

export async function createApplicationAction(locale: string, identifier: string): Promise<ScreenAnswer> {
  return answer(locale, "application-create", { identifier });
}

export async function deleteApplicationAction(locale: string, applicationId: string): Promise<ScreenAnswer> {
  return answer(locale, "application-delete", { applicationId });
}

export async function defineActionAction(
  locale: string,
  input: { applicationId: string; identifier: string; ways: ActionWays },
): Promise<ScreenAnswer> {
  return answer(locale, "action-define", input);
}

export async function deleteActionAction(
  locale: string,
  input: { applicationId: string; identifier: string },
): Promise<ScreenAnswer> {
  return answer(locale, "action-delete", input);
}

export async function createRoleAction(
  locale: string,
  input: { applicationId: string; identifier: string },
): Promise<ScreenAnswer> {
  return answer(locale, "role-create", input);
}

export async function deleteRoleAction(
  locale: string,
  input: { applicationId: string; identifier: string },
): Promise<ScreenAnswer> {
  return answer(locale, "role-delete", input);
}

/** Makes a Role permit or prohibit one way of an Action. */
export async function setRoleActionAction(
  locale: string,
  input: { applicationId: string; roleIdentifier: string; actionIdentifier: string; way: Way; effect: Effect },
): Promise<ScreenAnswer> {
  return answer(locale, "role-action-set", input);
}

/** Makes a Role neither permit nor prohibit one way of an Action. */
export async function deleteRoleActionAction(
  locale: string,
  input: { applicationId: string; roleIdentifier: string; actionIdentifier: string; way: Way },
): Promise<ScreenAnswer> {
  return answer(locale, "role-action-delete", input);
}

/** Gives a Role by hand to the account of an Identifier. */
export async function addAccountRoleAction(
  locale: string,
  input: { applicationId: string; roleIdentifier: string; identifier: string },
): Promise<ScreenAnswer> {
  return answer(locale, "role-member-add", input);
}

export async function removeAccountRoleAction(
  locale: string,
  input: { applicationId: string; roleIdentifier: string; accountId: string },
): Promise<ScreenAnswer> {
  return answer(locale, "role-member-remove", input);
}

export async function createPunishmentAction(
  locale: string,
  input: { applicationId: string; identifier: string },
): Promise<ScreenAnswer> {
  return answer(locale, "punishment-create", input);
}

export async function deletePunishmentAction(
  locale: string,
  input: { applicationId: string; identifier: string },
): Promise<ScreenAnswer> {
  return answer(locale, "punishment-delete", input);
}

/** Makes a Punishment give a Role while issued. */
export async function addPunishmentRoleAction(
  locale: string,
  input: { applicationId: string; punishmentIdentifier: string; roleIdentifier: string },
): Promise<ScreenAnswer> {
  return answer(locale, "punishment-role-add", input);
}

export async function removePunishmentRoleAction(
  locale: string,
  input: { applicationId: string; punishmentIdentifier: string; roleIdentifier: string },
): Promise<ScreenAnswer> {
  return answer(locale, "punishment-role-remove", input);
}

export async function defineRuleAction(
  locale: string,
  input: { applicationId: string; identifier: string; punishments: RulePunishment[] },
): Promise<ScreenAnswer> {
  return answer(locale, "rule-define", input);
}

export async function deleteRuleAction(
  locale: string,
  input: { applicationId: string; identifier: string },
): Promise<ScreenAnswer> {
  return answer(locale, "rule-delete", input);
}

export async function addReturnAddressAction(
  locale: string,
  input: { applicationId: string; address: string },
): Promise<ScreenAnswer> {
  return answer(locale, "application-address-add", input);
}

export async function removeReturnAddressAction(
  locale: string,
  input: { applicationId: string; address: string },
): Promise<ScreenAnswer> {
  return answer(locale, "application-address-delete", input);
}

export async function createSecretAction(
  locale: string,
  applicationId: string,
): Promise<{ status: "created"; secret: string } | ScreenRefusal> {
  const result = await run(locale, "application-secret-create", { applicationId });
  return result.status === "done" ? { status: "created", secret: String(result.secret) } : refusal(result);
}

export async function removeSecretAction(locale: string, applicationId: string): Promise<ScreenAnswer> {
  return answer(locale, "application-secret-delete", { applicationId });
}

export async function setLanguagesAction(
  locale: string,
  input: { applicationId: string; languages: string[] },
): Promise<ScreenAnswer> {
  return answer(locale, "application-language-set", input);
}

/** Issues the Punishments of one of the Application's Rules (by identifier) to the account of an Identifier. */
export async function issuePunishmentAction(
  locale: string,
  input: { applicationId: string; ruleIdentifier: string; identifier: string },
): Promise<ScreenAnswer> {
  return answer(locale, "punishment-issue", input);
}

/** Lifts a Punishment the Application issued (the Application's id comes with it from the screen; the owner is checked). */
export async function liftPunishmentAction(
  locale: string,
  { issuedPunishmentId }: { applicationId: string; issuedPunishmentId: string },
): Promise<ScreenAnswer> {
  return answer(locale, "punishment-lift", { issuedPunishmentId });
}

export async function decidePunishmentReviewAction(
  locale: string,
  input: { punishmentReviewId: string; outcome: "upheld" | "lifted" },
): Promise<ScreenAnswer> {
  return answer(locale, "punishment-review-decide", input);
}

// Data, the Punishments screen, and the browser's accounts.

export async function deleteAccountAction(locale: string): Promise<ScreenAnswer> {
  return answer(locale, "account-delete");
}

export async function requestPunishmentReviewAction(
  locale: string,
  request: { issuedPunishmentId: string; statement: string },
): Promise<ScreenAnswer> {
  return answer(locale, "punishment-review-request", request);
}

/** Turns off, for its one Email, the Communication an email's link names (`/<locale>/communication/disable`), without a Sign In. */
export async function disableCommunicationFromLinkAction(ticket: string): Promise<ScreenAnswer> {
  const result = await disableCommunicationFromLink(await accountServer(), { ticket });
  return result.disabled ? null : { reason: result.reason };
}

/** Makes another of the browser's accounts the one in use (the form's `account`: its account id). */
export async function switchAccountAction(form: FormData): Promise<void> {
  await switchFromBrowser(String(form.get("account") ?? ""));
}

/** Signs the form's `account` out of this browser, or every account when it is empty. */
export async function signOutAction(form: FormData): Promise<void> {
  const account = String(form.get("account") ?? "");
  await signOutFromBrowser(account || undefined);
}

// Sign In with Sharadox (`AuthorizationScreen`).

/**
 * Continue: the account in use signs in to the Application (never while one of its Roles prohibits reading its own
 * account, as the Ban Role does); back to it with a code.
 */
export async function proceedAuthorizationAction(
  _locale: string,
  request: AuthorizationRequest,
): Promise<AuthorizationScreenAnswer> {
  const signedIn = await readSignedIn();
  if (!signedIn) return { reason: "access" };
  if (!(await isKnownRequest(signedIn.server, request))) return { reason: "application" };
  const reading = await mayReadAccount(signedIn.server, signedIn.current.access);
  if (!reading.allowed && reading.reason === "prohibition") return { reason: "prohibition" };
  return authorize(signedIn.server, { access: signedIn.current.access, request });
}

/** Cancel: back to the Application, which learns the person said no. */
export async function cancelAuthorizationAction(
  _locale: string,
  request: AuthorizationRequest,
): Promise<AuthorizationScreenAnswer> {
  if (!(await isKnownRequest(await accountServer(), request))) return { reason: "application" };
  return { status: "leave", address: refusalAddress(request) };
}
