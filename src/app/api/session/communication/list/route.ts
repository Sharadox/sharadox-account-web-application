import { answerSession } from "@sharadox/account-web-library/session-answer";
import { companyOrigins } from "@sharadox/sharadox-account-web-application/server/company-origin";
import { listSessionCommunications } from "@sharadox/sharadox-account-web-application/server/session";

/** The bell's latest Communications, for the bar of the company's other sites on this branch. */
export async function GET(request: Request) {
  return answerSession(request, companyOrigins(), listSessionCommunications);
}
