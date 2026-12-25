import { answerSession } from "@sharadox/account-web-library/session-answer";
import { companyOrigins } from "@sharadox/sharadox-account-web-application/server/company-origin";
import { switchSession } from "@sharadox/sharadox-account-web-application/server/session";

/** Switches the browser's account in use, from the bar of the company's other sites on this branch: `{ account }`. */
export async function POST(request: Request) {
  return answerSession(request, companyOrigins(), switchSession);
}
