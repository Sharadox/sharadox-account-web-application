import { respondTestDataReset } from "@sharadox/sharadox-account-web-application/server/test-data-reset";

/**
 * Resets the test data of a development deployment: the Reset Test Data button and `sharadox test-data-reset <site>`
 * post here (`respondTestDataReset`). Refused (403) on production or any database but the development one; the
 * deployment's Vercel login guards it too.
 */
export function POST() {
  return respondTestDataReset();
}
