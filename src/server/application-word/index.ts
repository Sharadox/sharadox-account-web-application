import type { IdentifierWords } from "@sharadox/account-web-library/identifier-words/type";
import { SHARADOX_PRODUCT_LABEL } from "@sharadox/sharadox-brand-web-library/sharadox-product-name";
import type { SharadoxProduct } from "@sharadox/sharadox-brand-web-library/sharadox-product-name/type";
import { ACCOUNT, ACCOUNT_APPLICATION } from "@sharadox/sharadox-web-library/content/account";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import { PRODUCT_APPLICATIONS } from "@sharadox/sharadox-account-web-application/server/product-application";

/**
 * The names of the Applications an Access may be for (`IdentifierWords`, by Application identifier): the site's own,
 * the Sharadox Account in the reader's language, and each product (a sub-Application) by its brand name ("Sharadox
 * Calendar", the same in every language, from the brand library), so Create Access and the Access list show names,
 * not identifiers.
 *
 * @example
 * const words = { ...accountWords(locale), ...applicationWords(locale) };
 * identifierWord(words, "sharadox-calendar-web-application"); // "Sharadox Calendar"
 */
export function applicationWords(locale: Locale): IdentifierWords {
  return {
    [ACCOUNT_APPLICATION.identifier]: ACCOUNT.name[locale],
    ...Object.fromEntries(
      PRODUCT_APPLICATIONS.map(({ identifier, rolePrefix }) => [
        identifier,
        SHARADOX_PRODUCT_LABEL[rolePrefix as SharadoxProduct],
      ]),
    ),
  };
}
