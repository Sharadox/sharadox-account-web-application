import { ACCOUNT_WORDS, say } from "@sharadox/account-web-library/account-words";
import { AccountSection } from "@sharadox/account-web-library/account-section";
import { AuthenticatorApplicationList } from "@sharadox/account-web-library/authenticator-application-list";
import { EmailList } from "@sharadox/account-web-library/email-list";
import { PasskeyPanel } from "@sharadox/account-web-library/passkey-panel";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import {
  challengeAction,
  confirmAuthenticatorApplicationAction,
  confirmEmailAction,
  removeAuthenticatorApplicationAction,
  removeEmailAction,
  requestEmailAction,
  setRequiredAction,
  startAuthenticatorApplicationAction,
  readEmailPageAction,
  readAuthenticatorApplicationPageAction,
  completePasskeyRegistrationAction,
  deletePasskeyAction,
  readPasskeyPageAction,
  startPasskeyRegistrationAction,
} from "@sharadox/sharadox-account-web-application/action/account";
import {
  authenticatorApplicationData,
  emailData,
  passkeyData,
} from "@sharadox/sharadox-account-web-application/server/screen-data";

/** Authentication: the account's Emails, passkeys and Authenticator Applications, each required or not. */
export default async function AccountAuthenticationMethods({ params }: PageProps<"/[locale]/authentication-methods">) {
  const locale = (await params).locale as Locale;
  const section = ACCOUNT_WORDS.section;
  const setRequired = setRequiredAction.bind(null, locale);
  return (
    <>
      <AccountSection
        id="emails"
        read={{ action: "authentication-method", way: "read" }}
        title={say(section.emails, locale)}
        description={say(ACCOUNT_WORDS.sectionText.emails, locale)}
      >
        <EmailList
          locale={locale}
          emails={emailData()}
          readEmailPage={readEmailPageAction}
          challenge={challengeAction.bind(null, locale)}
          requestEmail={requestEmailAction.bind(null, locale)}
          confirmEmail={confirmEmailAction.bind(null, locale)}
          removeEmail={removeEmailAction.bind(null, locale)}
          setRequired={setRequired}
        />
      </AccountSection>
      <AccountSection
        id="passkeys"
        read={{ action: "authentication-method", way: "read" }}
        title={say(section.passkeys, locale)}
        description={say(ACCOUNT_WORDS.sectionText.passkeys, locale)}
      >
        <PasskeyPanel
          locale={locale}
          passkeys={passkeyData()}
          readPasskeyPage={readPasskeyPageAction}
          startPasskeyRegistration={startPasskeyRegistrationAction.bind(null, locale)}
          completePasskeyRegistration={completePasskeyRegistrationAction.bind(null, locale)}
          deletePasskey={deletePasskeyAction.bind(null, locale)}
          setRequired={setRequired}
        />
      </AccountSection>
      <AccountSection
        id="authenticator-applications"
        read={{ action: "authentication-method", way: "read" }}
        title={say(section.authenticatorApplications, locale)}
        description={say(ACCOUNT_WORDS.sectionText.authenticatorApplications, locale)}
      >
        <AuthenticatorApplicationList
          locale={locale}
          authenticatorApplications={authenticatorApplicationData()}
          readAuthenticatorApplicationPage={readAuthenticatorApplicationPageAction}
          startAuthenticatorApplication={startAuthenticatorApplicationAction.bind(null, locale)}
          confirmAuthenticatorApplication={confirmAuthenticatorApplicationAction.bind(null, locale)}
          removeAuthenticatorApplication={removeAuthenticatorApplicationAction.bind(null, locale)}
          setRequired={setRequired}
        />
      </AccountSection>
    </>
  );
}
