import { answerCommunicationSend } from "@sharadox/account-web-library/communication-send-answer";
import { accountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import { communicationSendApplications } from "@sharadox/sharadox-account-web-application/server/product-communication";

/**
 * A product's Communication to an account (`POST /api/communication/send`): Sharadox Calendar's event reminder, with
 * the product's own Access (`client_credentials`), without the product ever holding the account's Email. A POST,
 * so never prerendered.
 */
export async function POST(request: Request) {
  return answerCommunicationSend(await accountServer(), request, { applications: communicationSendApplications() });
}
