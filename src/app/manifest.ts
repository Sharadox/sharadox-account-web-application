import { translate } from "@sharadox/internationalization-web-library/translate";
import { webManifest } from "@sharadox/metadata-web-library/manifest";
import { LOCALES } from "@sharadox/sharadox-web-library/content/locale";
import { ACCOUNT } from "@sharadox/sharadox-web-library/content/account";
import { BRAND_ICON } from "@sharadox/sharadox-account-web-application/content/static-file";

/**
 * The account site, installable, online only. Every icon is the brand's own generated file, as sharadox.com's
 * (sharadox-brand-web-library icon/rounded/black/brand/add/background/square/black/background): `/icon.svg` (src/app,
 * a copy of its index.svg), and the 192 and 512 PNGs served from /source/ (the 512 one also maskable: the mark is the
 * middle half, inside the safe zone).
 */
export default function manifest() {
  return webManifest({
    name: translate(ACCOUNT.name, LOCALES.defaultLocale),
    shortName: translate(ACCOUNT.account, LOCALES.defaultLocale),
    description: translate(ACCOUNT.description, LOCALES.defaultLocale),
    backgroundColor: "#000000",
    themeColor: "#000000",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: `${BRAND_ICON}/192x192.png`, sizes: "192x192", type: "image/png" },
      { src: `${BRAND_ICON}/512x512.png`, sizes: "512x512", type: "image/png" },
      { src: `${BRAND_ICON}/512x512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  });
}
