import { cacheLife } from "next/cache";
import { pageShareImage } from "@sharadox/metadata-web-library/route";
import type { ShareCardPage } from "@sharadox/metadata-web-library/share-card/type";
import { renderShareImage } from "@sharadox/sharadox-web-library/component/share-image";
import { LOCALES } from "@sharadox/sharadox-web-library/content/locale";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import { accountSitePages } from "@sharadox/sharadox-account-web-application/content/account-page";

/**
 * A page's card as PNG bytes, cached: drawing it reads the fonts and the brand's files, which would otherwise keep
 * Cache Components from prerendering the image; cached, every card is drawn once, at build time.
 */
async function drawCard(options: ShareCardPage & { locale: Locale; width: number; height: number }) {
  "use cache";
  cacheLife("max");
  // The Sharadox logotype (the account isn't a product) and the account site's address on every card.
  return new Uint8Array(
    await (await renderShareImage({ ...options, product: "account", site: "account.sharadox.com" })).arrayBuffer(),
  );
}

/**
 * Everything a page segment's `opengraph-image.tsx` exports for the page's own share card (metadata-web-library's
 * `pageShareImage`): the brand's card with the page's title in each language, from the site's list of pages,
 * prerendered at build time. Next.js names it in the page's `og:image` and `twitter:image`. `alt` for a page without
 * a title (the home page).
 *
 * @example
 * const card = pageShareCard("/rules");
 * export const { size, contentType, alt, generateStaticParams } = card;
 * export default card.image;
 */
export function pageShareCard(path: string, alt?: string) {
  return pageShareImage({
    locales: LOCALES,
    pages: accountSitePages,
    render: async (options) => new Response(await drawCard(options), { headers: { "content-type": "image/png" } }),
    path,
    alt,
  });
}
