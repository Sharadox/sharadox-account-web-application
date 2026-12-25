import type { Metadata } from "next";
import { translate } from "@sharadox/internationalization-web-library/translate";
import { PageFrame } from "@sharadox/sharadox-web-library/component/page-frame";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import { SITE } from "@sharadox/sharadox-web-library/content/site";
import { siteMetadata } from "@sharadox/sharadox-web-library/utility/site-metadata";
import { ApplicationSection } from "@sharadox/sharadox-account-web-application/component/application-section";
import { pageAccount } from "@sharadox/sharadox-account-web-application/component/account-slot";
import { ACCOUNT_PAGE } from "@sharadox/sharadox-account-web-application/content/account-page";
import { mainSiteAddress } from "@sharadox/sharadox-account-web-application/server/main-site";

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  return {
    ...siteMetadata({
      locale,
      url: SITE.accountUrl,
      path: ACCOUNT_PAGE.home.path,
      title: translate(ACCOUNT_PAGE.home.title, locale),
      description: translate(ACCOUNT_PAGE.home.description, locale),
    }),
    // Someone's own account is nobody else's search result (the Rules and the rest of the site are).
    robots: { index: false, follow: true },
  };
}

/**
 * The account site's frame, kept while moving between its areas (only the page changes): sharadox.com's bar, with the
 * "[icon] Sharadox / Account" lockup (two links) and the account in it, and its footer, both leading to sharadox.com
 * on the same branch.
 */
export default async function AccountLayout({ children, params }: LayoutProps<"/[locale]">) {
  const locale = (await params).locale as Locale;
  return (
    <PageFrame locale={locale} mainSite={mainSiteAddress()} product="account" account={pageAccount(locale)}>
      <ApplicationSection>{children}</ApplicationSection>
    </PageFrame>
  );
}
