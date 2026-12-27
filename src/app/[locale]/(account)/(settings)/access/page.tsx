import { AccessCreatePanel } from "@sharadox/account-web-library/access-create-panel";
import { AccessPanel } from "@sharadox/account-web-library/access-panel";
import { ACCOUNT_WORDS, say } from "@sharadox/account-web-library/account-words";
import { AccountSection } from "@sharadox/account-web-library/account-section";
import { accountWords } from "@sharadox/sharadox-web-library/content/account-rule";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import {
  createAccessAction,
  deleteAccessAction,
  deleteAllAccessesAction,
  readAccessPageAction,
  setAccessTypeAction,
} from "@sharadox/sharadox-account-web-application/action/account";
import { applicationWords } from "@sharadox/sharadox-account-web-application/server/application-word";
import { accessData, grantableActionData } from "@sharadox/sharadox-account-web-application/server/screen-data";

/** Access: where the account is signed in and its keys for agents and programs, and creating one. */
export default async function AccountAccess({ params }: PageProps<"/[locale]/access">) {
  const locale = (await params).locale as Locale;
  const section = ACCOUNT_WORDS.section;
  const words = { ...accountWords(locale), ...applicationWords(locale) };
  return (
    <>
      <AccountSection
        id="accesses"
        read={{ action: "access", way: "read" }}
        title={say(section.accesses, locale)}
        description={say(ACCOUNT_WORDS.sectionText.accesses, locale)}
      >
        <AccessPanel
          locale={locale}
          accesses={accessData()}
          readAccessPage={readAccessPageAction}
          words={words}
          setAccessType={setAccessTypeAction.bind(null, locale)}
          deleteAccess={deleteAccessAction.bind(null, locale)}
          deleteAllAccesses={deleteAllAccessesAction.bind(null, locale)}
        />
      </AccountSection>
      <AccountSection
        id="create-access"
        title={say(section.createAccess, locale)}
        description={say(ACCOUNT_WORDS.sectionText.createAccess, locale)}
      >
        <AccessCreatePanel
          locale={locale}
          actions={grantableActionData()}
          words={words}
          createAccess={createAccessAction.bind(null, locale)}
        />
      </AccountSection>
    </>
  );
}
