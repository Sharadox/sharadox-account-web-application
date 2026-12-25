import { localizedSitemap } from "@sharadox/metadata-web-library/sitemap";
import { ACCOUNT_PAGE } from "@sharadox/sharadox-account-web-application/content/account-page";
import { LOCALES } from "@sharadox/sharadox-web-library/content/locale";
import { siteAddress } from "@sharadox/sharadox-account-web-application/server/site-address";

/** The account site's public page, the Rules (someone's own account is nobody else's search result). */
export default function sitemap() {
  return localizedSitemap({
    url: siteAddress({ product: "account" }),
    locales: LOCALES,
    paths: [ACCOUNT_PAGE.rules.path],
    priority: 0.2,
    otherPriority: 0.2,
    changeFrequency: "yearly",
  });
}
