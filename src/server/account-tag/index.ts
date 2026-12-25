/**
 * The cache tag of everything kept about one account: every change to the account clears it (`updateTag`), so the
 * next read is fresh.
 *
 * @example
 * cacheTag(accountTag(accountId));
 */
export const accountTag = (accountId: string) => `account:${accountId}`;

/** Everything kept about any account: cleared by what changes other accounts too (Punishments, Roles). */
export const EVERY_ACCOUNT_TAG = "account";

/** The public Rules. */
export const RULES_TAG = "rules";
