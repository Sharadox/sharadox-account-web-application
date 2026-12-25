import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import { siteAddress, deploymentBranch } from "@sharadox/sharadox-account-web-application/server/site-address";

/**
 * The main site (sharadox.com) on this deployment's branch, without a language (production outside Vercel): for
 * a page that knows its language only in the browser (the 404).
 *
 * @example
 * <NotFoundPage mainSite={mainSiteAddress()} />
 */
export function mainSiteAddress(): string {
  return siteAddress({ branch: deploymentBranch(process.env) });
}

/**
 * The main site's home page (sharadox.com) on this deployment's branch, in a language: the account site looks
 * and moves like the main site, so the bar's sections, and the Privacy Policy lead there (production
 * outside Vercel).
 *
 * @example
 * <PageFrame locale={locale} mainSite={mainSiteAddress()} product="account">…</PageFrame>
 */
export function mainSiteHome(locale: Locale): string {
  return `${mainSiteAddress()}/${locale}`;
}
