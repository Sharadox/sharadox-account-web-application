import { ACCOUNT_WORDS, say } from "@sharadox/account-web-library/account-words";
import { AccountSection } from "@sharadox/account-web-library/account-section";
import { CommunicationInbox } from "@sharadox/account-web-library/communication-inbox";
import { CommunicationList } from "@sharadox/account-web-library/communication-list";
import { accountWords } from "@sharadox/sharadox-web-library/content/account-rule";
import { productCommunicationDescriptions } from "@sharadox/sharadox-web-library/content/product-communication";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import {
  deleteCommunicationAction,
  markReadAction,
  setCommunicationAction,
  readCommunicationPageAction,
  readCommunicationSettingPageAction,
} from "@sharadox/sharadox-account-web-application/action/account";
import {
  communicationData,
  communicationSettingData,
} from "@sharadox/sharadox-account-web-application/server/screen-data";

/** Communications: the inbox (the bell's), and which ones the account gets, on this site and at each Email. */
export default async function AccountCommunications({ params }: PageProps<"/[locale]/communications">) {
  const locale = (await params).locale as Locale;
  const section = ACCOUNT_WORDS.section;
  const words = accountWords(locale);
  return (
    <>
      <AccountSection
        id="inbox"
        read={{ action: "communication", way: "read" }}
        title={say(section.inbox, locale)}
        description={say(ACCOUNT_WORDS.sectionText.inbox, locale)}
      >
        <CommunicationInbox
          locale={locale}
          communications={communicationData()}
          readCommunicationPage={readCommunicationPageAction}
          words={words}
          markRead={markReadAction.bind(null, locale)}
          deleteCommunication={deleteCommunicationAction.bind(null, locale)}
        />
      </AccountSection>
      <AccountSection
        id="communications"
        read={{ action: "communication-setting", way: "read" }}
        title={say(section.communications, locale)}
        description={say(ACCOUNT_WORDS.sectionText.communications, locale)}
      >
        <CommunicationList
          locale={locale}
          communications={communicationSettingData()}
          readCommunicationSettingPage={readCommunicationSettingPageAction}
          words={words}
          descriptions={productCommunicationDescriptions(locale)}
          setCommunication={setCommunicationAction.bind(null, locale)}
        />
      </AccountSection>
    </>
  );
}
