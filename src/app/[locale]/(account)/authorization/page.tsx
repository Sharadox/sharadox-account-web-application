import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { accountAddPath, accountAuthenticationPath, CHOOSE_ACCOUNT } from "@sharadox/account-web-library/account-area";
import { AuthorizationScreen } from "@sharadox/account-web-library/authorization-screen";
import { AccountPanel } from "@sharadox/sharadox-account-web-application/component/account-panel";
import { accountWords } from "@sharadox/sharadox-web-library/content/account-rule";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import {
  cancelAuthorizationAction,
  proceedAuthorizationAction,
} from "@sharadox/sharadox-account-web-application/action/account";
import { cachedProfile } from "@sharadox/sharadox-account-web-application/server/account-data";
import { accountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import {
  isKnownRequest,
  parseAuthorizationRequest,
} from "@sharadox/sharadox-account-web-application/server/authorization-request";
import { readSignedIn } from "@sharadox/sharadox-account-web-application/server/signed-in";

type Search = PageProps<"/[locale]/authorization">["searchParams"];

async function Authorization({ locale, searchParams }: { locale: Locale; searchParams: Search }) {
  const search = await searchParams;
  const request = parseAuthorizationRequest(search);
  if (!request || !(await isKnownRequest(await accountServer(), request))) notFound();
  const here = `/${locale}/authorization?${new URLSearchParams(search as Record<string, string>).toString()}`;
  const signedIn = await readSignedIn();
  if (!signedIn) redirect(accountAuthenticationPath(locale, here));
  const view = cachedProfile(signedIn.current.access.accountId).then((profile) => ({
    applicationIdentifier: request.applicationIdentifier,
    returnHost: new URL(request.returnAddress).host,
    account: {
      name: profile?.name ?? "",
      identifier: profile?.identifier ?? "",
      avatarUrl: profile?.avatarUrl ?? null,
    },
  }));
  return (
    <AuthorizationScreen
      locale={locale}
      request={view}
      words={accountWords(locale)}
      proceed={proceedAuthorizationAction.bind(null, locale, request)}
      cancel={cancelAuthorizationAction.bind(null, locale, request)}
      addAccountHref={`${accountAddPath(locale, here)}${CHOOSE_ACCOUNT}`}
    />
  );
}

/**
 * Sign In with Sharadox: an Application sends the person here (OAuth 2.0 with PKCE: `client_id`,
 * `redirect_uri`, `code_challenge`, `state`); they choose an account and Continue (back with a code for
 * `/api/oauth/token`) or Cancel.
 */
export default async function AccountAuthorization({ params, searchParams }: PageProps<"/[locale]/authorization">) {
  const locale = (await params).locale as Locale;
  return (
    <AccountPanel>
      <Suspense fallback={null}>
        <Authorization locale={locale} searchParams={searchParams} />
      </Suspense>
    </AccountPanel>
  );
}
