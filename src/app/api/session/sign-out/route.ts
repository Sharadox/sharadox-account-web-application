import { answerSession } from "@sharadox/account-web-library/session-answer";
import { companyOrigins } from "@sharadox/sharadox-account-web-application/server/company-origin";
import { signOutSession } from "@sharadox/sharadox-account-web-application/server/session";

/** Signs an account (or, with an empty `account`, every one) out of this browser, from the company's other sites' bar. */
export async function POST(request: Request) {
  return answerSession(request, companyOrigins(), signOutSession);
}
