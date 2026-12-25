import { robots } from "@sharadox/metadata-web-library/robots";
import { siteAddress } from "@sharadox/sharadox-account-web-application/server/site-address";

/** The account site is open to search engines and AI crawlers (someone's own Account Settings say noindex themselves). */
export default function robotRules() {
  return robots({ url: siteAddress({ product: "account" }), indexable: true });
}
