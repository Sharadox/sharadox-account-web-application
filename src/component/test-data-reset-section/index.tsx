import { connection } from "next/server";
import { Suspense } from "react";
import { accountAuthenticationPath } from "@sharadox/account-web-library/account-area";
import { AccountSection } from "@sharadox/account-web-library/account-section";
import { ACCOUNT_WORDS, say } from "@sharadox/account-web-library/account-words";
import { TestDataResetCard } from "@sharadox/account-web-library/test-data-reset-card";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import { testDataResetAllowed } from "@sharadox/sharadox-account-web-application/server/test-data-reset";

/**
 * The Test Data section, decided when the page is asked for (never at build): Reset Test Data on a development
 * deployment on the development database (`testDataResetAllowed`), nothing anywhere else.
 */
export async function TestDataResetGate({ locale }: { locale: Locale }) {
  await connection();
  if (!testDataResetAllowed()) return null;
  return (
    <AccountSection
      id="test-data"
      title={say(ACCOUNT_WORDS.testData.title, locale)}
      description={say(ACCOUNT_WORDS.testData.sectionText, locale)}
    >
      <TestDataResetCard locale={locale} href="/api/test-data/reset" signInHref={accountAuthenticationPath(locale)} />
    </AccountSection>
  );
}

/**
 * Reset Test Data for testers, on the sign-in page and Account Settings → Data, on development deployments only (the
 * server action refuses anywhere else too).
 *
 * @example
 * <TestDataResetSection locale={locale} />
 */
export function TestDataResetSection({ locale }: { locale: Locale }) {
  return (
    <Suspense fallback={null}>
      <TestDataResetGate locale={locale} />
    </Suspense>
  );
}
