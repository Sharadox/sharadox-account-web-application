import { ACCOUNT_WORDS, say } from "@sharadox/account-web-library/account-words";
import { AccountPunishmentList } from "@sharadox/account-web-library/account-punishment-list";
import { AccountSection } from "@sharadox/account-web-library/account-section";
import { accountWords } from "@sharadox/sharadox-web-library/content/account-rule";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import { requestPunishmentReviewAction } from "@sharadox/sharadox-account-web-application/action/account";
import { punishmentData } from "@sharadox/sharadox-account-web-application/server/screen-data";

/** Punishments: the account's Punishments in force, in every Application, and asking for a Punishment Review. */
export default async function AccountPunishments({ params }: PageProps<"/[locale]/punishments">) {
  const locale = (await params).locale as Locale;
  return (
    <AccountSection
      id="punishments"
      title={say(ACCOUNT_WORDS.section.punishments, locale)}
      description={say(ACCOUNT_WORDS.sectionText.punishments, locale)}
      read={{ action: "account-punishment", way: "read" }}
    >
      <AccountPunishmentList
        locale={locale}
        punishments={punishmentData()}
        words={accountWords(locale)}
        requestPunishmentReview={requestPunishmentReviewAction.bind(null, locale)}
      />
    </AccountSection>
  );
}
