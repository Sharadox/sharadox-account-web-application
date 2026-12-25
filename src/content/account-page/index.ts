import { translate } from "@sharadox/internationalization-web-library/translate";
import type { ShareCardPage } from "@sharadox/metadata-web-library/share-card/type";
import { ACCOUNT, ACCOUNT_PATH } from "@sharadox/sharadox-web-library/content/account";
import { ACCOUNT_RULE_PAGE } from "@sharadox/sharadox-web-library/content/account-rule";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";

/**
 * Every page of the account site (`account.sharadox.com`), once: Account Settings at its root (the account's pages
 * share its metadata, their layout's) and the Rules, with their titles and descriptions in each language. The pages'
 * metadata and their share cards (`accountSitePages`) both read them here.
 */
export const ACCOUNT_PAGE = {
  home: { path: ACCOUNT_PATH.home, title: ACCOUNT.account, description: ACCOUNT.description },
  rules: { path: ACCOUNT_PATH.rules, title: ACCOUNT_RULE_PAGE.title, description: ACCOUNT_RULE_PAGE.text },
} as const;

/**
 * Every page of the account site in a language, for each page segment's `opengraph-image` (metadata-web-library's
 * `pageShareImage`): Account Settings ("Account") and the Rules, each with its title and description.
 *
 * @example
 * accountSitePages("pt").map((page) => page.title); // ["Conta", "As Regras"]
 */
export function accountSitePages(locale: Locale): ShareCardPage[] {
  return Object.values(ACCOUNT_PAGE).map((page) => ({
    path: page.path,
    title: translate(page.title, locale),
    description: translate(page.description, locale),
  }));
}
