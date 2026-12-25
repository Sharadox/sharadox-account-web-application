import { answerSession } from "@sharadox/account-web-library/session-answer";
import { companyOrigins } from "@sharadox/sharadox-account-web-application/server/company-origin";
import { deleteSessionCommunication } from "@sharadox/sharadox-account-web-application/server/session";

/** Deletes a Communication from the company's other sites' bell: `{ id }`. */
export async function POST(request: Request) {
  return answerSession(request, companyOrigins(), deleteSessionCommunication);
}
