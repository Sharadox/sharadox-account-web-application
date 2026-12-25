import { AccountDeleteCard } from "@sharadox/account-web-library/account-delete-card";
import { ACCOUNT_WORDS, say } from "@sharadox/account-web-library/account-words";
import { AccountSection } from "@sharadox/account-web-library/account-section";
import { DownloadPanel } from "@sharadox/account-web-library/download-panel";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import { deleteAccountAction } from "@sharadox/sharadox-account-web-application/action/account";
import { deleteIdentifierData } from "@sharadox/sharadox-account-web-application/server/screen-data";
import { TestDataResetSection } from "@sharadox/sharadox-account-web-application/component/test-data-reset-section";

/** Data: downloading everything the account holds, deleting the account, and on development deployments Reset Test Data. */
export default async function AccountData({ params }: PageProps<"/[locale]/data">) {
  const locale = (await params).locale as Locale;
  const section = ACCOUNT_WORDS.section;
  return (
    <>
      <AccountSection
        id="download"
        read={{ action: "account-export", way: "read" }}
        title={say(section.download, locale)}
        description={say(ACCOUNT_WORDS.sectionText.download, locale)}
      >
        <DownloadPanel locale={locale} href="/api/account/export/download" />
      </AccountSection>
      <AccountSection
        id="delete"
        title={say(section.delete, locale)}
        description={say(ACCOUNT_WORDS.sectionText.delete, locale)}
      >
        <AccountDeleteCard
          locale={locale}
          identifier={deleteIdentifierData()}
          deleteAccount={deleteAccountAction.bind(null, locale)}
        />
      </AccountSection>
      <TestDataResetSection locale={locale} />
    </>
  );
}
