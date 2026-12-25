import { type ReactNode, Suspense } from "react";
import { AccountButton } from "@sharadox/account-web-library/account-button";
import {
  accountAddPath,
  accountAuthenticationPath,
  accountSectionPath,
  CHOOSE_ACCOUNT,
} from "@sharadox/account-web-library/account-area";
import { AccountMenu } from "@sharadox/account-web-library/account-menu";
import { CommunicationBell } from "@sharadox/account-web-library/communication-bell";
import type { PageFrameAccount } from "@sharadox/sharadox-web-library/component/page-frame/type";
import { accountWords } from "@sharadox/sharadox-web-library/content/account-rule";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import {
  deleteCommunicationAction,
  loadCommunicationsAction,
  markReadAction,
  signOutAction,
  switchAccountAction,
} from "@sharadox/sharadox-account-web-application/action/account";
import {
  isSignedIn,
  menuAccounts,
  unreadCommunications,
} from "@sharadox/sharadox-account-web-application/server/account-promise";

/** Its children only while someone is signed in on this browser (the bell has nothing to show otherwise). */
export async function WhenSignedIn({ children }: { children: ReactNode }) {
  return (await isSignedIn()) ? children : null;
}

/**
 * The account's part of every page's frame: the Sign In button before the call to book while signed out (signing in
 * comes back to the page it was pressed on), and after
 * it, while signed in, the Communication bell and the Avatar with its menu (Account Settings, the browser's other
 * accounts, Add Account, Sign Out). Each piece streams in on its own; the page never waits for it.
 *
 * @example
 * <PageFrame locale={locale} account={pageAccount(locale)}>…</PageFrame>
 */
export function pageAccount(locale: Locale): PageFrameAccount {
  const home = accountSectionPath(locale, "profile");
  const words = accountWords(locale);
  return {
    href: home,
    signedOut: (
      <AccountButton locale={locale} href={accountAuthenticationPath(locale)} signedIn={isSignedIn()} returnHere />
    ),
    signedIn: (
      <>
        <Suspense fallback={null}>
          <WhenSignedIn>
            <CommunicationBell
              locale={locale}
              unread={unreadCommunications()}
              words={words}
              load={loadCommunicationsAction}
              markRead={markReadAction.bind(null, locale)}
              deleteCommunication={deleteCommunicationAction.bind(null, locale)}
              inboxHref={accountSectionPath(locale, "communications", "inbox")}
            />
          </WhenSignedIn>
        </Suspense>
        <AccountMenu
          locale={locale}
          accounts={menuAccounts()}
          words={words}
          settingsHref={home}
          addAccountHref={`${accountAddPath(locale)}${CHOOSE_ACCOUNT}`}
          switchAccount={switchAccountAction}
          signOut={signOutAction}
        />
      </>
    ),
  };
}
