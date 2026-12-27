import type { AccountAction } from "@sharadox/account-web-library/account-application/type";
import type { SubApplicationSetUp } from "@sharadox/account-web-library/sub-application-set-up/type";
import { ACCOUNT_APPLICATION } from "@sharadox/sharadox-web-library/content/account";

/** Every way, asking for nothing beyond signing in. */
const EVERY_WAY = {
  create: { requiresAuthentication: false },
  read: { requiresAuthentication: false },
  write: { requiresAuthentication: false },
  delete: { requiresAuthentication: false },
} as const;

/** Creating and reading the account's end-to-end keys, which the product's own tokens need (account-web-library 0.36). */
const ACCOUNT_KEY_WAYS = {
  create: { requiresAuthentication: false },
  read: { requiresAuthentication: false },
} as const;

/**
 * A product of the domain whose sign-in is the Sharadox Account's: its Action in every way, and account-key (create,
 * read). The product site declares exactly the same (set-up is exact, so two declarations must match).
 */
const product = (name: "calendar" | "credentials"): SubApplicationSetUp => {
  const actions: readonly AccountAction[] = [
    { identifier: name, ways: EVERY_WAY },
    { identifier: "account-key", ways: ACCOUNT_KEY_WAYS },
  ];
  return {
    identifier: `sharadox-${name}-web-application`,
    parentIdentifier: ACCOUNT_APPLICATION.identifier,
    rolePrefix: name,
    actions,
    roles: [
      {
        identifier: `${name}-index`,
        actions: { [name]: ["create", "read", "write", "delete"], "account-key": ["create", "read"] },
      },
    ],
    languages: ["pt"],
  };
};

/**
 * The domain's products in the account system, sub-Applications of the Sharadox Account's (which owns their sign-in):
 * Sharadox Calendar (`sharadox-calendar-web-application`, Action `calendar`, Roles `calendar-index` and
 * `calendar-ban`) and Sharadox Credentials (`sharadox-credentials-web-application`, Action `credentials`, Roles
 * `credentials-index` and `credentials-ban`), each Index Role permitting every way to every account, each Ban Role
 * given by the account's Ban. Part of the seed (`prepareAccountSystem`'s `subApplications`), so a test data reset brings
 * them back; the same declaration as each product's own deploy step, so running either again changes nothing.
 *
 * @example
 * await prepareAccountSystem(server, { owner, rules, previewAccounts, subApplications: PRODUCT_APPLICATIONS });
 */
export const PRODUCT_APPLICATIONS: readonly SubApplicationSetUp[] = [product("calendar"), product("credentials")];
