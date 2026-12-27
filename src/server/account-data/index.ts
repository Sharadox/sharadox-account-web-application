import { cacheLife, cacheTag } from "next/cache";
import { listAccesses } from "@sharadox/account-web-library/access-list";
import type { ListedAccessView } from "@sharadox/account-web-library/access-panel/type";
import type { ActionReference } from "@sharadox/account-web-library/access-create-panel/type";
import { readAccount } from "@sharadox/account-web-library/account-read";
import { listActions } from "@sharadox/account-web-library/action";
import { listOwnedApplications } from "@sharadox/account-web-library/application";
import { listApplicationAddresses } from "@sharadox/account-web-library/application-address";
import type {
  ApplicationDetail,
  ApplicationIssuedPunishmentView,
  RoleMemberView,
  RoleView,
} from "@sharadox/account-web-library/application-list/type";
import { ownedApplication } from "@sharadox/account-web-library/application-ownership";
import type { AccountServer } from "@sharadox/account-web-library/account-server/type";
import { listAuthenticationMethods } from "@sharadox/account-web-library/authentication-method";
import { readEncryptionState } from "@sharadox/account-web-library/encryption-state-read";
import type { EncryptionScreenState } from "@sharadox/account-web-library/encryption-panel/type";
import { listPasskeys } from "@sharadox/account-web-library/passkey-list";
import type { ListedPasskey } from "@sharadox/account-web-library/passkey-panel/type";
import type { ListedAuthenticatorApplication } from "@sharadox/account-web-library/authenticator-application-list/type";
import { listAccountRoles, listApplicationRoles, listRoleMembers } from "@sharadox/account-web-library/role";
import type { AccountRole } from "@sharadox/account-web-library/role/type";
import { readEveryPage } from "@sharadox/account-web-library/page";
import { isIndexRoleIdentifier } from "@sharadox/sharadox-account-web-application/server/index-role-check";
import type { Page } from "@sharadox/account-web-library/page/type";
import { listPunishments } from "@sharadox/account-web-library/punishment";
import { readAvatar } from "@sharadox/account-web-library/avatar-read";
import type { AccountPunishmentView } from "@sharadox/account-web-library/account-punishment-list/type";
import type { CommunicationView } from "@sharadox/account-web-library/communication-list/type";
import { listCommunicationSettings } from "@sharadox/account-web-library/communication-disabled";
import {
  countUnreadApplicationCommunications,
  listApplicationCommunications,
} from "@sharadox/account-web-library/communication";
import type { ApplicationCommunicationView } from "@sharadox/account-web-library/communication-inbox/type";
import { serverApplicationId } from "@sharadox/account-web-library/account-application";
import { listApplicationAccounts } from "@sharadox/account-web-library/application-account";
import type { ListedApplicationAccount } from "@sharadox/account-web-library/application-account-list/type";
import { listApplicationLanguages } from "@sharadox/account-web-library/application-language";
import { accountLanguage, serverLanguages } from "@sharadox/account-web-library/account-language";
import type { LanguageView } from "@sharadox/account-web-library/language-card/type";
import type { ListedEmail } from "@sharadox/account-web-library/email-list/type";
import { identifierIs } from "@sharadox/account-web-library/identifier-match";
import { activeIssuedPunishments, listIssuedPunishments } from "@sharadox/account-web-library/punishment-list";
import { listPunishmentReviews } from "@sharadox/account-web-library/punishment-review";
import type { PunishmentReviewView } from "@sharadox/account-web-library/punishment-review-list/type";
import { listRules } from "@sharadox/account-web-library/rule";
import type { PublicRule } from "@sharadox/account-web-library/rule-list/type";
import { accountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import {
  EVERY_ACCOUNT_TAG,
  RULES_TAG,
  accountTag,
} from "@sharadox/sharadox-account-web-application/server/account-tag";
import { avatarAddress } from "@sharadox/sharadox-account-web-application/server/avatar-response";

/**
 * Data read once is kept on the server and read again only when it changed: each read is tagged with its account
 * (and with every account's tag), and every change clears it (`updateTag`). What only the account's own actions
 * change is kept for days; what time changes too (a Ban ending, an Access expiring) is read again after minutes.
 * Everything comes in the shape the account's screens take (dates as ISO strings), every list a page at a time (100;
 * `cursor`: the page after the one that answered it, none for the first): each page is kept under its own cursor.
 */
const keep = (accountId: string, life: "days" | "minutes" = "days") => {
  cacheTag(accountTag(accountId), EVERY_ACCOUNT_TAG);
  cacheLife(life);
};
const iso = (date: Date | null) => (date ? date.toISOString() : null);
/** A list with nothing in it, or that the account may not see. */
const NO_PAGE: Page<never> = { items: [], nextCursor: null };
/** A page with each item in the screens' shape. */
const mapPage = <Item, Shown>({ items, nextCursor }: Page<Item>, show: (item: Item) => Shown): Page<Shown> => ({
  items: items.map(show),
  nextCursor,
});

/** The account's Name, Identifier and Avatar address (null without one); null when the account is gone. */
export async function cachedProfile(accountId: string) {
  "use cache";
  keep(accountId);
  const server = await accountServer();
  const [account, avatar] = await Promise.all([
    readAccount(server.database, { keyring: server.keyring, accountId }),
    readAvatar(server, { accountId }),
  ]);
  if (!account) return null;
  return {
    accountId,
    name: account.name,
    identifier: account.identifier,
    avatarUrl: avatar ? avatarAddress(avatar) : null,
  };
}

/** A page of the Roles given to the account by hand (never the Index ones). */
export async function cachedRoles(accountId: string, cursor: string | null = null): Promise<Page<AccountRole>> {
  "use cache";
  keep(accountId);
  return listAccountRoles((await accountServer()).database, { accountId, includeIndex: false, cursor });
}

/** The account's Punishments in force in every Application (its Punishments page), each with its end. */
export async function cachedPunishments(accountId: string): Promise<AccountPunishmentView[]> {
  "use cache";
  keep(accountId, "minutes");
  const punishments = await activeIssuedPunishments((await accountServer()).database, { accountId });
  return punishments.map(
    ({ issuedPunishmentId, applicationIdentifier, punishmentIdentifier, ruleIdentifier, endsAt, reviewCount }) => ({
      issuedPunishmentId,
      applicationIdentifier,
      punishmentIdentifier,
      ruleIdentifier,
      endsAt: iso(endsAt),
      reviewCount,
    }),
  );
}

/** A page of the account's Emails, oldest first. */
export async function cachedEmails(accountId: string, cursor: string | null = null): Promise<Page<ListedEmail>> {
  "use cache";
  keep(accountId);
  const { database, keyring } = await accountServer();
  const methods = await listAuthenticationMethods(database, {
    keyring,
    accountId,
    type: "email",
    cursor,
  });
  // Only Emails, asked of the database by type.
  return mapPage(methods as Page<Extract<(typeof methods.items)[number], { type: "email" }>>, (method) => ({
    authenticationMethodId: method.id,
    required: method.required,
    createdAt: method.createdAt.toISOString(),
    contactId: method.contactId,
    address: method.address,
  }));
}

/** A page of the account's Authenticator Applications, oldest first. */
export async function cachedAuthenticatorApplications(
  accountId: string,
  cursor: string | null = null,
): Promise<Page<ListedAuthenticatorApplication>> {
  "use cache";
  keep(accountId);
  const { database, keyring } = await accountServer();
  const methods = await listAuthenticationMethods(database, {
    keyring,
    accountId,
    type: "authenticator-application",
    cursor,
  });
  return mapPage(methods, (method) => ({
    authenticationMethodId: method.id,
    required: method.required,
    createdAt: method.createdAt.toISOString(),
  }));
}

/**
 * A page of the account's passkeys, newest first. Read each time, never cached: the account's key routes (its
 * products, agents) add and delete passkeys without this site's cache tags.
 */
export async function readPasskeyPage(accountId: string, cursor: string | null = null): Promise<Page<ListedPasskey>> {
  const passkeys = await listPasskeys((await accountServer()).database, { accountId, cursor });
  return mapPage(passkeys, ({ authenticationMethodId, passkeyId, required, prf, createdAt }) => ({
    authenticationMethodId,
    passkeyId,
    required,
    prf,
    createdAt: createdAt.toISOString(),
  }));
}

/**
 * The account's end-to-end encryption, for the Encryption area (dates as ISO strings). Read each time, never cached:
 * the domain's products set the keys up through the key routes, without this site's cache tags.
 */
export async function readEncryptionScreenState(accountId: string): Promise<EncryptionScreenState> {
  const state = await readEncryptionState((await accountServer()).database, { accountId });
  return {
    ...state,
    recoveryPhraseMadeAt: state.recoveryPhraseMadeAt?.toISOString() ?? null,
    passkeys: state.passkeys.map((passkey) => ({ ...passkey, createdAt: passkey.createdAt.toISOString() })),
  };
}

/** A page of the account's Accesses, newest first, the one in use marked. */
export async function cachedAccesses(
  accountId: string,
  currentAccessId: string,
  cursor: string | null = null,
): Promise<Page<ListedAccessView>> {
  "use cache";
  keep(accountId, "minutes");
  const accesses = await listAccesses((await accountServer()).database, { accountId, currentAccessId, cursor });
  return mapPage(accesses, (access) => ({
    ...access,
    createdAt: access.createdAt.toISOString(),
    expiresAt: iso(access.expiresAt),
  }));
}

/** The ways of Actions an Access can be limited to: the account system's own (the site's Application). */
export async function cachedGrantableActions(): Promise<ActionReference[]> {
  "use cache";
  cacheTag(EVERY_ACCOUNT_TAG);
  cacheLife("days");
  const server = await accountServer();
  const application = await server.database
    .selectFrom("application")
    .select("id")
    .where(identifierIs("identifier", server.application.identifier))
    .executeTakeFirst();
  if (!application) return [];
  // The site's own Actions: as many as the account system has, so all of them (a page at a time).
  const actions = await readEveryPage((page) =>
    listActions(server.database, { applicationId: application.id, ...page }),
  );
  return actions.flatMap(({ identifier, ways }) =>
    ways.map(({ way }) => ({
      applicationIdentifier: server.application.identifier,
      actionIdentifier: identifier,
      way,
    })),
  );
}

/** A page of the account's Communications in the site's Application (its bell), newest first. */
export async function cachedCommunications(
  accountId: string,
  cursor: string | null = null,
): Promise<Page<ApplicationCommunicationView>> {
  "use cache";
  keep(accountId);
  const server = await accountServer();
  const communications = await listApplicationCommunications(server.database, {
    accountId,
    applicationId: await serverApplicationId(server),
    cursor,
  });
  return mapPage(communications, (communication) => ({
    ...communication,
    createdAt: communication.createdAt.toISOString(),
    readAt: iso(communication.readAt),
  }));
}

/** How many of the account's Communications in the site's Application (its bell) are unread, on every page. */
export async function cachedUnreadCommunications(accountId: string): Promise<number> {
  "use cache";
  keep(accountId);
  const server = await accountServer();
  return countUnreadApplicationCommunications(server.database, {
    accountId,
    applicationId: await serverApplicationId(server),
  });
}

/**
 * A page of the Communications the system sends (`inactivity-warning` among them), each required or not, and on or
 * off in the site's Application and for each of the account's Emails.
 */
export async function cachedCommunicationSettings(
  accountId: string,
  cursor: string | null = null,
): Promise<Page<CommunicationView>> {
  "use cache";
  keep(accountId);
  const server = await accountServer();
  return listCommunicationSettings(server.database, {
    keyring: server.keyring,
    accountId,
    applicationId: await serverApplicationId(server),
    cursor,
  });
}

/**
 * A page of the account's Application Accounts: the Applications it uses, the site's own marked (it goes only with the
 * account).
 */
export async function cachedApplicationAccounts(
  accountId: string,
  cursor: string | null = null,
): Promise<Page<ListedApplicationAccount>> {
  "use cache";
  keep(accountId);
  const applicationAccounts = await listApplicationAccounts(await accountServer(), { accountId, cursor });
  return mapPage(applicationAccounts, (applicationAccount) => ({
    ...applicationAccount,
    createdAt: applicationAccount.createdAt.toISOString(),
  }));
}

/** The account's language (English unless it chose another the site speaks) and the site's languages. */
export async function cachedLanguage(accountId: string): Promise<LanguageView> {
  "use cache";
  keep(accountId);
  const server = await accountServer();
  const [language, languages] = await Promise.all([accountLanguage(server, { accountId }), serverLanguages(server)]);
  return { language, languages };
}

/**
 * A page of the accounts given one of an owned Application's Roles by hand, in the order they were given it (empty
 * when the account doesn't own it).
 */
export async function cachedRoleMembers(
  accountId: string,
  applicationId: string,
  roleIdentifier: string,
  cursor: string | null = null,
): Promise<Page<RoleMemberView>> {
  "use cache";
  keep(accountId);
  const { database, keyring } = await accountServer();
  const members = await listRoleMembers(database, {
    keyring,
    actorAccountId: accountId,
    applicationId,
    roleIdentifier,
    cursor,
  });
  // Every account has the Index Role: its accounts are never listed.
  return members && !(await isIndexRoleIdentifier(database, applicationId, roleIdentifier)) ? members : NO_PAGE;
}

/** A page of an owned Application's Roles, each with the first page of its accounts (empty when not owned). */
export async function cachedApplicationRoles(
  accountId: string,
  applicationId: string,
  cursor: string | null = null,
): Promise<Page<RoleView>> {
  "use cache";
  keep(accountId);
  const { database } = await accountServer();
  if (!(await ownedApplication(database, { accountId, applicationId }))) return NO_PAGE;
  const roles = await listApplicationRoles(database, { applicationId, cursor });
  return {
    items: await Promise.all(
      roles.items.map(async ({ id, identifier, index, actions }) => ({
        id,
        identifier,
        index,
        actions,
        // Every account has the Index Role: its accounts are never listed.
        members: index ? NO_PAGE : await cachedRoleMembers(accountId, applicationId, identifier),
      })),
    ),
    nextCursor: roles.nextCursor,
  };
}

/** A page of one of an owned Application's lists (empty when the account doesn't own it). */
async function ownedPage<Item>(
  accountId: string,
  applicationId: string,
  read: (database: AccountServer["database"]) => Promise<Page<Item>>,
): Promise<Page<Item>> {
  const { database } = await accountServer();
  return (await ownedApplication(database, { accountId, applicationId })) ? read(database) : NO_PAGE;
}

/** A page of an owned Application's Actions with their ways, by identifier. */
export async function cachedActions(accountId: string, applicationId: string, cursor: string | null = null) {
  "use cache";
  keep(accountId);
  return ownedPage(accountId, applicationId, (database) => listActions(database, { applicationId, cursor }));
}

/** A page of an owned Application's Punishments with the Roles each gives, by identifier. */
export async function cachedApplicationPunishments(
  accountId: string,
  applicationId: string,
  cursor: string | null = null,
) {
  "use cache";
  keep(accountId);
  return ownedPage(accountId, applicationId, (database) => listPunishments(database, { applicationId, cursor }));
}

/** A page of an owned Application's Rules with the Punishments each carries, by identifier. */
export async function cachedApplicationRules(accountId: string, applicationId: string, cursor: string | null = null) {
  "use cache";
  keep(accountId);
  return ownedPage(accountId, applicationId, (database) => listRules(database, { applicationId, cursor }));
}

/** A page of an owned Application's return addresses. */
export async function cachedReturnAddresses(accountId: string, applicationId: string, cursor: string | null = null) {
  "use cache";
  keep(accountId);
  return ownedPage(accountId, applicationId, (database) =>
    listApplicationAddresses(database, { applicationId, cursor }),
  );
}

/** A page of the Punishments an owned Application issued, newest first, ended ones too. */
export async function cachedIssuedPunishments(
  accountId: string,
  applicationId: string,
  cursor: string | null = null,
): Promise<Page<ApplicationIssuedPunishmentView>> {
  "use cache";
  keep(accountId);
  const { database, keyring } = await accountServer();
  const issued = await listIssuedPunishments(database, {
    keyring,
    actorAccountId: accountId,
    applicationId,
    cursor,
  });
  if (!issued) return NO_PAGE;
  return mapPage(issued, (punishment) => ({
    ...punishment,
    createdAt: punishment.createdAt.toISOString(),
    endsAt: iso(punishment.endsAt),
  }));
}

/** A page of the Applications the account owns, by identifier, each with the first page of every list in it. */
export async function cachedApplications(
  accountId: string,
  cursor: string | null = null,
): Promise<Page<ApplicationDetail>> {
  "use cache";
  keep(accountId);
  const { database } = await accountServer();
  const owned = await listOwnedApplications(database, { accountId, cursor });
  return {
    items: await Promise.all(
      owned.items.map(async (application) => {
        const applicationId = application.id;
        const [actions, roles, punishments, rules, returnAddresses, secret, languages, issuedPunishments] =
          await Promise.all([
            cachedActions(accountId, applicationId),
            cachedApplicationRoles(accountId, applicationId),
            cachedApplicationPunishments(accountId, applicationId),
            cachedApplicationRules(accountId, applicationId),
            cachedReturnAddresses(accountId, applicationId),
            database
              .selectFrom("application_secret")
              .select("id")
              .where("application_id", "=", applicationId)
              .executeTakeFirst(),
            listApplicationLanguages(database, { applicationId }),
            cachedIssuedPunishments(accountId, applicationId),
          ]);
        return {
          id: applicationId,
          identifier: application.identifier,
          createdAt: application.createdAt.toISOString(),
          actions,
          roles,
          punishments,
          rules,
          returnAddresses,
          hasSecret: secret !== undefined,
          languages,
          issuedPunishments,
        };
      }),
    ),
    nextCursor: owned.nextCursor,
  };
}

/** A page of the Punishment Reviews asked of the Applications the account owns, those still to decide first. */
export async function cachedPunishmentReviews(
  accountId: string,
  cursor: string | null = null,
): Promise<Page<PunishmentReviewView>> {
  "use cache";
  keep(accountId);
  const { database, keyring } = await accountServer();
  const reviews = await listPunishmentReviews(database, { keyring, actorAccountId: accountId, cursor });
  return mapPage(reviews, (review) => ({
    ...review,
    createdAt: review.createdAt.toISOString(),
    decision: review.decision && {
      outcome: review.decision.outcome,
      decidedAt: review.decision.decidedAt.toISOString(),
    },
  }));
}

/** A page of the site's public Rules (none until its Application exists). */
export async function cachedRules(cursor: string | null = null): Promise<Page<PublicRule>> {
  "use cache";
  cacheTag(RULES_TAG);
  cacheLife("days");
  const server = await accountServer();
  const application = await server.database
    .selectFrom("application")
    .select("id")
    .where(identifierIs("identifier", server.application.identifier))
    .executeTakeFirst();
  return application ? listRules(server.database, { applicationId: application.id, cursor }) : NO_PAGE;
}
