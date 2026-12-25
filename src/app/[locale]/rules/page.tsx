import type { Metadata } from "next";
import { connection } from "next/server";
import { translate } from "@sharadox/internationalization-web-library/translate";
import { RuleList } from "@sharadox/account-web-library/rule-list";
import { PageFrame } from "@sharadox/sharadox-web-library/component/page-frame";
import { ACCOUNT_APPLICATION, ACCOUNT_PATH } from "@sharadox/sharadox-web-library/content/account";
import { ACCOUNT_RULE_PAGE, accountWords } from "@sharadox/sharadox-web-library/content/account-rule";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import { SITE } from "@sharadox/sharadox-web-library/content/site";
import { siteMetadata } from "@sharadox/sharadox-web-library/utility/site-metadata";
import { readRulePageAction } from "@sharadox/sharadox-account-web-application/action/account";
import { pageAccount } from "@sharadox/sharadox-account-web-application/component/account-slot";
import { ApplicationSection } from "@sharadox/sharadox-account-web-application/component/application-section";
import { PageHeading } from "@sharadox/sharadox-account-web-application/component/page-heading";
import { ACCOUNT_PAGE } from "@sharadox/sharadox-account-web-application/content/account-page";
import { cachedRules } from "@sharadox/sharadox-account-web-application/server/account-data";
import { mainSiteAddress } from "@sharadox/sharadox-account-web-application/server/main-site";

export async function generateMetadata({ params }: PageProps<"/[locale]/rules">): Promise<Metadata> {
  const locale = (await params).locale as Locale;
  return siteMetadata({
    locale,
    url: SITE.accountUrl,
    path: ACCOUNT_PAGE.rules.path,
    title: translate(ACCOUNT_PAGE.rules.title, locale),
    description: translate(ACCOUNT_PAGE.rules.description, locale),
  });
}

/** The Rules, read at request time (never at build, when there is no database to read). */
async function rules() {
  await connection();
  return cachedRules();
}

/** The public Rules, and the Punishments of each: the same for everyone. */
export default async function RulesPage({ params }: PageProps<"/[locale]/rules">) {
  const locale = (await params).locale as Locale;
  return (
    <PageFrame
      locale={locale}
      path={ACCOUNT_PATH.rules}
      mainSite={mainSiteAddress()}
      product="account"
      account={pageAccount(locale)}
    >
      <ApplicationSection>
        <PageHeading
          eyebrow={translate(ACCOUNT_RULE_PAGE.eyebrow, locale)}
          title={translate(ACCOUNT_RULE_PAGE.title, locale)}
          text={translate(ACCOUNT_RULE_PAGE.text, locale)}
        />
        <RuleList
          locale={locale}
          applicationIdentifier={ACCOUNT_APPLICATION.identifier}
          rules={rules()}
          readRulePage={readRulePageAction}
          words={accountWords(locale)}
        />
      </ApplicationSection>
    </PageFrame>
  );
}
