import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { accountAreas } from "@sharadox/account-web-library/account-area";
import { AccountShell } from "@sharadox/account-web-library/account-shell";
import { WayRefusalProvider } from "@sharadox/account-web-library/way-refusal";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import { wayAnswerData } from "@sharadox/sharadox-account-web-application/server/screen-data";
import { readSignedIn } from "@sharadox/sharadox-account-web-application/server/signed-in";
import { readSignInAddress } from "@sharadox/sharadox-account-web-application/server/sign-in-address";

/**
 * Signed out: off to sign in, then back to this very page (its path and query, handed on by `src/proxy.ts`).
 * Otherwise Account Settings, the same for every account: what its Roles don't let it do is disabled up front, with
 * why, and what it may not read shows a notice in its place (`WayRefusalProvider`, from what `may` answers for each
 * way, computed here on the server). The server still refuses every operation itself.
 */
async function AccountGate({ locale, children }: { locale: Locale; children: ReactNode }) {
  if (!(await readSignedIn())) redirect(await readSignInAddress(locale));
  return (
    <WayRefusalProvider locale={locale} answers={wayAnswerData()}>
      <AccountShell locale={locale} areas={accountAreas({ locale })}>
        {children}
      </AccountShell>
    </WayRefusalProvider>
  );
}

/** Account Settings: its areas across the top, kept while moving between them (only the area's page changes). */
export default async function AccountSettingsLayout({ children, params }: LayoutProps<"/[locale]">) {
  const locale = (await params).locale as Locale;
  return (
    <Suspense fallback={null}>
      <AccountGate locale={locale}>{children}</AccountGate>
    </Suspense>
  );
}
