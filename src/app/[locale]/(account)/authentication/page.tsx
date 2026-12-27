import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ADD_ACCOUNT } from "@sharadox/account-web-library/account-area";
import { AuthenticationScreen } from "@sharadox/account-web-library/authentication-screen";
import { AuthenticationScreenFallback } from "@sharadox/account-web-library/authentication-screen-fallback";
import { AccountPanel } from "@sharadox/sharadox-account-web-application/component/account-panel";
import { ACCOUNT_PATH } from "@sharadox/sharadox-web-library/content/account";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import {
  authenticationIdentifierAvailabilityAction,
  challengeAction,
  completeAction,
  createAccountAction,
  proveAction,
  requestCodeAction,
  startActionAuthenticationAction,
  startAuthenticationAction,
  startPasskeyAction,
} from "@sharadox/sharadox-account-web-application/action/account";
import { safeReturnAddress } from "@sharadox/sharadox-account-web-application/server/return-address";
import { readSignedIn } from "@sharadox/sharadox-account-web-application/server/signed-in";
import { TestDataResetSection } from "@sharadox/sharadox-account-web-application/component/test-data-reset-section";

// The Authentication of an Action (`?confirm`), proving it's you as the account in use, starts in the browser (it
// needs a solved proof of work). One bound action per locale, the same between renders (the screen asks for that).
const START_ACTION = {
  en: startActionAuthenticationAction.bind(null, "en"),
  pt: startActionAuthenticationAction.bind(null, "pt"),
} satisfies Record<Locale, unknown>;

async function Authentication({
  locale,
  searchParams,
}: {
  locale: Locale;
  searchParams: PageProps<"/[locale]/authentication">["searchParams"];
}) {
  const search = await searchParams;
  const returnAddress = safeReturnAddress(search.return, locale);
  // Someone already signed in has nothing to do here (Account Settings, or the page that sent them), unless they are
  // adding another account (`?add`) or proving it's them before an Action (`?confirm`).
  if (!(ADD_ACCOUNT in search) && !("confirm" in search) && (await readSignedIn())) redirect(returnAddress);
  return (
    <AuthenticationScreen
      locale={locale}
      returnAddress={returnAddress}
      {...("confirm" in search ? { startAction: START_ACTION[locale] } : {})}
      rulesHref={`/${locale}${ACCOUNT_PATH.rules}`}
      challenge={challengeAction.bind(null, locale)}
      start={startAuthenticationAction.bind(null, locale)}
      startPasskey={startPasskeyAction.bind(null, locale)}
      requestCode={requestCodeAction.bind(null, locale)}
      prove={proveAction.bind(null, locale)}
      complete={completeAction.bind(null, locale)}
      identifierAvailability={authenticationIdentifierAvailabilityAction.bind(null, locale)}
      createAccount={createAccountAction.bind(null, locale)}
    />
  );
}

/**
 * Signing in (with an Identifier, an Email or a passkey: Sign In With a Passkey), creating an account, adding another account to this browser (`?add`), or proving it's you before an
 * Action (`?confirm`), then back to `?return` (checked: `safeReturnAddress`), Account Settings without one; on a
 * development deployment, Reset Test Data below. Someone signed in, doing neither, goes straight there.
 */
export default async function AccountAuthentication({ params, searchParams }: PageProps<"/[locale]/authentication">) {
  const locale = (await params).locale as Locale;
  return (
    <>
      <AccountPanel>
        <Suspense fallback={<AuthenticationScreenFallback locale={locale} passkey />}>
          <Authentication locale={locale} searchParams={searchParams} />
        </Suspense>
      </AccountPanel>
      <TestDataResetSection locale={locale} />
    </>
  );
}
