import { accountAuthenticationPath } from "@sharadox/account-web-library/account-area";
import { readPageAddress } from "@sharadox/sharadox-account-web-application/server/page-address";
import { safeReturnAddress } from "@sharadox/sharadox-account-web-application/server/return-address";

/**
 * Where a page that needs someone signed in sends a visitor who isn't: the Authentication page, coming back to this
 * page (its path and query, checked as the Authentication page checks it: `safeReturnAddress`) once signed in. Account
 * Settings' Profile, where the Authentication page leads by default, needs no return address. It reads the request's
 * headers, so only ever inside a `Suspense`.
 *
 * @example
 * if (!(await readSignedIn())) redirect(await readSignInAddress(locale)); // "/en/authentication?return=%2Fen%2Faccess"
 */
export async function readSignInAddress(locale: string): Promise<string> {
  const back = safeReturnAddress(await readPageAddress(), locale);
  return accountAuthenticationPath(locale, back === `/${locale}` ? undefined : back);
}
