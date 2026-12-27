import { ACCOUNT_WORDS, say } from "@sharadox/account-web-library/account-words";
import { AccountSection } from "@sharadox/account-web-library/account-section";
import { EncryptionPanel } from "@sharadox/account-web-library/encryption-panel";
import { StoredDataList } from "@sharadox/account-web-library/stored-data-list";
import { SITE } from "@sharadox/sharadox-web-library/content/site";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import {
  addAccountKeyPasskeyWrapAction,
  createAccountKeyAction,
  readAccountKeyAction,
  setAccountKeyRecoveryAction,
  startPasskeyUnlockAction,
  verifyPasskeyUnlockAction,
} from "@sharadox/sharadox-account-web-application/action/account";
import { encryptionStateData } from "@sharadox/sharadox-account-web-application/server/screen-data";

/**
 * Encryption: the account's end-to-end keys (set up, unlocked on this device with a passkey or the recovery phrase, a
 * new recovery phrase, locked again), which passkeys open the data, and what Sharadox stores, field by field, and how
 * (End-to-End Encrypted, Encrypted on Our Servers, Not Encrypted, with why). The keys are made and opened in the
 * browser; the server keeps them sealed.
 */
export default async function AccountEncryption({ params }: PageProps<"/[locale]/encryption">) {
  const locale = (await params).locale as Locale;
  return (
    <>
      <EncryptionPanel
        locale={locale}
        applicationName={SITE.name}
        state={encryptionStateData()}
        readAccountKey={readAccountKeyAction.bind(null, locale)}
        createAccountKey={createAccountKeyAction.bind(null, locale)}
        setAccountKeyRecovery={setAccountKeyRecoveryAction.bind(null, locale)}
        addAccountKeyPasskeyWrap={addAccountKeyPasskeyWrapAction.bind(null, locale)}
        startPasskeyUnlock={startPasskeyUnlockAction.bind(null, locale)}
        verifyPasskeyUnlock={verifyPasskeyUnlockAction.bind(null, locale)}
      />
      <AccountSection
        id="stored-data"
        title={say(ACCOUNT_WORDS.section.storedData, locale)}
        description={say(ACCOUNT_WORDS.sectionText.storedData, locale)}
      >
        <StoredDataList locale={locale} applicationName={SITE.name} />
      </AccountSection>
    </>
  );
}
