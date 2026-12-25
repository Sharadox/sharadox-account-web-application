import { expect, test } from "vitest";
import { LOCALES } from "@sharadox/sharadox-web-library/content/locale";
import { accountSitePages } from "@sharadox/sharadox-account-web-application/content/account-page";
import sitemap from "@sharadox/sharadox-account-web-application/app/sitemap";

// Every page in the sitemap is in the site's list of pages, which its metadata and its share card read.
test("every page in the sitemap has its own share card, in its language", () => {
  const entries = sitemap();
  expect(entries.length).toBeGreaterThan(0);
  for (const { url } of entries) {
    const [, locale, ...rest] = new URL(url).pathname.split("/");
    expect(LOCALES.isLocale(locale!), url).toBe(true);
    const path = rest.map((segment) => `/${segment}`).join("");
    const pages = accountSitePages(locale as (typeof LOCALES.locales)[number]).map((page) => page.path);
    expect(pages, url).toContain(path);
  }
});
