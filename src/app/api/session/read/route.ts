import { answerSession } from "@sharadox/account-web-library/session-answer";
import { companyOrigins } from "@sharadox/sharadox-account-web-application/server/company-origin";
import { readSession } from "@sharadox/sharadox-account-web-application/server/session";

/**
 * Who is signed in on this browser, for the bar of the company's other sites on this branch (the main site): its
 * accounts and the bell's count, through the browser's cookies (`RemoteAccountBar`). CORS only for those sites.
 */
export async function GET(request: Request) {
  return answerSession(request, companyOrigins(), () => readSession(new URL(request.url).origin));
}
