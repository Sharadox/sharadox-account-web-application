import { cache } from "react";
import { connection } from "next/server";
import { isCursor } from "@sharadox/account-web-library/page";
import type { Page } from "@sharadox/account-web-library/page/type";
import { isUuid } from "@sharadox/account-web-library/uuid-check";
import { listWayAnswers } from "@sharadox/account-web-library/way-answer-list";
import type { WayAnswer } from "@sharadox/account-web-library/way-answer-list/type";
import type { Way } from "@sharadox/account-web-library/way/type";
import {
  cachedAccesses,
  cachedApplications,
  cachedEmails,
  cachedAuthenticatorApplications,
  cachedUnreadCommunications,
  cachedActions,
  cachedApplicationRoles,
  cachedRoleMembers,
  cachedApplicationPunishments,
  cachedApplicationRules,
  cachedIssuedPunishments,
  cachedReturnAddresses,
  cachedRoles,
  cachedPunishments,
  cachedGrantableActions,
  cachedCommunications,
  cachedLanguage,
  cachedCommunicationSettings,
  cachedApplicationAccounts,
  cachedPunishmentReviews,
  cachedProfile,
  readEncryptionScreenState,
  readPasskeyPage,
} from "@sharadox/sharadox-account-web-application/server/account-data";
import type { EncryptionScreenState } from "@sharadox/account-web-library/encryption-panel/type";
import { readSignedIn } from "@sharadox/sharadox-account-web-application/server/signed-in";

// The data of the account in use, each piece a Promise for one screen's card (read inside that card's Suspense, so
// the page draws every card at once). Signed out (the account's layout sends the visitor to sign in), each is empty.
// So is a card whose way the account's Roles don't let it do (a Prohibition, or no Permission): the screen shows a
// notice there instead (`AccountSection`'s `read`), and the server sends nothing it may not read, first page or next.

/** One way of one of the site's Actions. */
type ActionWay = readonly [action: string, way: Way];

/** What `may` answers for every way of the site's Application, for the account in use: read once per request. */
const readWayAnswers = cache(async (): Promise<WayAnswer[]> => {
  const signedIn = await readSignedIn();
  if (!signedIn) return [];
  return listWayAnswers(signedIn.server.database, {
    access: signedIn.current.access,
    applicationIdentifier: signedIn.server.application.identifier,
  });
});

/**
 * Whether the account in use may do a way of one of the site's Actions, as `may` answers: a Prohibition or no
 * Permission refuses it; one that only asks for a recent Authentication, or that the Application doesn't have, doesn't.
 */
export async function mayDo(action: string, way: Way): Promise<boolean> {
  const answer = (await readWayAnswers()).find(
    (candidate) => candidate.actionIdentifier === action && candidate.way === way,
  );
  return !answer || answer.allowed || answer.reason === "authentication";
}

async function current<T>(
  [action, way]: ActionWay,
  read: (accountId: string, accessId: string) => Promise<T>,
  empty: T,
): Promise<T> {
  const signedIn = await readSignedIn();
  if (!signedIn || !(await mayDo(action, way))) return empty;
  return read(signedIn.current.access.accountId, signedIn.current.access.id);
}

const profile = (action: string, way: Way = "read") => current([action, way], cachedProfile, null);

/** For `AvatarCard`. */
export const avatarData = async () => {
  const found = await profile("avatar");
  return { name: found?.name ?? "", avatarUrl: found?.avatarUrl ?? null };
};
/** For `NameCard`. */
export const nameData = async () => (await profile("account"))?.name ?? "";
/** For `IdentifierCard`. */
export const identifierData = async () => (await profile("account"))?.identifier ?? "";
/** For `AccountDeleteCard`: the Identifier to type, to confirm (whoever may delete the account gets it). */
export const deleteIdentifierData = async () => (await profile("account", "delete"))?.identifier ?? "";
/** For `LanguageCard`: English and English alone, signed out. */
export const languageData = () =>
  current(["account-language", "read"], cachedLanguage, { language: "en", languages: ["en"] });
/** A list with nothing in it: signed out, not allowed, or asked with a cursor or an Application id that isn't one. */
const NO_PAGE: Page<never> = { items: [], nextCursor: null };

/**
 * A page of one of the account's lists: the first without a cursor, else the page after the one that answered it
 * (a server action's cursor comes from the browser: one that isn't a cursor is an empty page).
 */
async function page<Item>(
  cursor: string | null,
  way: ActionWay,
  read: (accountId: string, accessId: string, cursor: string | null) => Promise<Page<Item>>,
): Promise<Page<Item>> {
  if (cursor !== null && !isCursor(cursor)) return NO_PAGE;
  return current(way, (accountId, accessId) => read(accountId, accessId, cursor), NO_PAGE);
}

/** A next page of one of an owned Application's lists (the parts of `ApplicationList`). */
interface ApplicationPageInput {
  applicationId: string;
  cursor: string;
}
const applicationPage =
  <Item>(way: ActionWay, read: (accountId: string, applicationId: string, cursor: string) => Promise<Page<Item>>) =>
  ({ applicationId, cursor }: ApplicationPageInput): Promise<Page<Item>> =>
    isUuid(applicationId)
      ? page(cursor, way, (accountId) => read(accountId, applicationId, cursor))
      : Promise.resolve(NO_PAGE);

const APPLICATION: ActionWay = ["application", "read"];

/** For `RoleList`: the Roles given to the account by hand. */
export const roleData = (cursor: string | null = null) =>
  page(cursor, ["account-role", "read"], (accountId, _accessId, at) => cachedRoles(accountId, at));
/** For `EmailList`. */
export const emailData = (cursor: string | null = null) =>
  page(cursor, ["authentication-method", "read"], (accountId, _accessId, at) => cachedEmails(accountId, at));
/** For `AuthenticatorApplicationList`. */
export const authenticatorApplicationData = (cursor: string | null = null) =>
  page(cursor, ["authentication-method", "read"], (accountId, _accessId, at) =>
    cachedAuthenticatorApplications(accountId, at),
  );
/** For `PasskeyPanel`. */
export const passkeyData = (cursor: string | null = null) =>
  page(cursor, ["authentication-method", "read"], (accountId, _accessId, at) => readPasskeyPage(accountId, at));
/** Nothing to show: signed out, or not allowed to read the keys. */
const NO_ENCRYPTION: EncryptionScreenState = {
  accountId: "",
  setUp: false,
  generation: null,
  recoveryPhraseMadeAt: null,
  passkeys: [],
};
/** For `EncryptionPanel`: the account's keys' state. */
export const encryptionStateData = () =>
  current(["account-key", "read"], (accountId) => readEncryptionScreenState(accountId), NO_ENCRYPTION);
/** For `AccessPanel`. */
export const accessData = (cursor: string | null = null) => page(cursor, ["access", "read"], cachedAccesses);
/** For `CommunicationInbox` and the bell: the bell's Communications. */
export const communicationData = (cursor: string | null = null) =>
  page(cursor, ["communication", "read"], (accountId, _accessId, at) => cachedCommunications(accountId, at));
/** For `CommunicationBell`: how many of the bell's Communications are unread, on every page (0 signed out). */
export const unreadCommunicationData = () => current(["communication", "read"], cachedUnreadCommunications, 0);
/** For `CommunicationList`: the switches, in the site's Application and per Email, of the Communications the account can get. */
export const communicationSettingData = (cursor: string | null = null) =>
  page(cursor, ["communication-setting", "read"], (accountId, _accessId, at) =>
    cachedCommunicationSettings(accountId, at),
  );
/** For `ApplicationAccountList`. */
export const applicationAccountData = (cursor: string | null = null) =>
  page(cursor, ["application-account", "read"], (accountId, _accessId, at) => cachedApplicationAccounts(accountId, at));
/** For `ApplicationList`. */
export const applicationData = (cursor: string | null = null) =>
  page(cursor, APPLICATION, (accountId, _accessId, at) => cachedApplications(accountId, at));
/** For `ApplicationActionList`'s next pages. */
export const actionPageData = applicationPage(APPLICATION, cachedActions);
/** For `ApplicationRoleList`'s next pages. */
export const applicationRolePageData = applicationPage(APPLICATION, cachedApplicationRoles);
/** For `RoleMemberList`'s next pages: a Role's accounts. */
export const roleMemberPageData = ({ roleIdentifier, ...input }: ApplicationPageInput & { roleIdentifier: string }) =>
  roleIdentifier.length > 100
    ? Promise.resolve(NO_PAGE)
    : applicationPage(APPLICATION, (accountId, applicationId, cursor) =>
        cachedRoleMembers(accountId, applicationId, roleIdentifier, cursor),
      )(input);
/** For `ApplicationPunishmentList`'s next pages. */
export const applicationPunishmentPageData = applicationPage(APPLICATION, cachedApplicationPunishments);
/** For `ApplicationRuleList`'s next pages. */
export const applicationRulePageData = applicationPage(APPLICATION, cachedApplicationRules);
/** For `ApplicationIssuedPunishmentList`'s next pages. */
export const issuedPunishmentPageData = applicationPage(["issued-punishment", "read"], cachedIssuedPunishments);
/** For `ApplicationAddressList`'s next pages. */
export const returnAddressPageData = applicationPage(APPLICATION, cachedReturnAddresses);
/** For `PunishmentReviewList`. */
export const punishmentReviewData = (cursor: string | null = null) =>
  page(cursor, ["punishment-review", "read"], (accountId, _accessId, at) => cachedPunishmentReviews(accountId, at));
/** For `AccountPunishmentList`: the account's Punishments in force, in every Application, each with its end. */
export const punishmentData = () => current(["account-punishment", "read"], cachedPunishments, []);
/** For `AccessCreatePanel` (every way of the site's Actions): read at request time (never at build, when there is no database to read). */
export const grantableActionData = async () => {
  await connection();
  return cachedGrantableActions();
};
/**
 * For `WayRefusalProvider`: what the account in use may do, way by way, so the screens disable the rest up front;
 * null when it may not read that (`authorization`, `read`), or signed out. The server still refuses each operation.
 */
export const wayAnswerData = async (): Promise<WayAnswer[] | null> => {
  if (!(await readSignedIn()) || !(await mayDo("authorization", "read"))) return null;
  return readWayAnswers();
};
