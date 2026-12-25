import { answerSession } from "@sharadox/account-web-library/session-answer";
import { companyOrigins } from "@sharadox/sharadox-account-web-application/server/company-origin";
import { readSessionCommunications } from "@sharadox/sharadox-account-web-application/server/session";

/** Marks Communications read from the company's other sites' bell: `{ ids }`, or every unread one. */
export async function POST(request: Request) {
  return answerSession(request, companyOrigins(), readSessionCommunications);
}
