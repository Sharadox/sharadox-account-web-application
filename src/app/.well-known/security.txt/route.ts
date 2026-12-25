import { securityTextRoute } from "@sharadox/metadata-web-library/route";
import { SITE } from "@sharadox/sharadox-web-library/content/site";
import { siteAddress } from "@sharadox/sharadox-account-web-application/server/site-address";

/** How to report a security problem in the account site (RFC 9116): to Sharadox. */
export const { GET } = securityTextRoute({
  contact: `mailto:${SITE.email}`,
  url: siteAddress({ product: "account" }),
  preferredLanguages: ["en", "pt"],
});
