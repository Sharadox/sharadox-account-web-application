import { disableCommunicationFromLink } from "@sharadox/account-web-library/communication-disable-link";
import type { AccountServer } from "@sharadox/account-web-library/account-server/type";

/** The page (without a locale: the visitor's comes first) that asks before turning a Communication off. */
export const COMMUNICATION_DISABLE_PAGE = "/communication/disable";

/** The ticket of the request: in the address (the email's link), else in the form posted. */
async function ticketOf(request: Request): Promise<string> {
  const inAddress = new URL(request.url).searchParams.get("ticket");
  if (inAddress) return inAddress;
  const form = await request.formData().catch(() => null);
  const inForm = form?.get("ticket");
  return typeof inForm === "string" ? inForm : "";
}

/**
 * `/api/communication/disable`, the address of an inactivity warning's link and of its one-click unsubscribe
 * (`List-Unsubscribe`, RFC 8058). A `GET` (someone opening the link, or a mail scanner) changes nothing: it goes on to
 * the page that asks (`COMMUNICATION_DISABLE_PAGE`, in the visitor's language). A `POST` (the mail app's own
 * unsubscribe button) turns the Communication off at once for the Email the link was sent to, without a Sign In: 200, or 400 for a ticket that doesn't
 * work.
 *
 * @example
 * export const POST = async (request) => handleCommunicationDisableRequest(request, await accountServer());
 */
export async function handleCommunicationDisableRequest(request: Request, server: AccountServer): Promise<Response> {
  const headers = { "cache-control": "no-store" };
  if (request.method === "GET") {
    const page = new URL(COMMUNICATION_DISABLE_PAGE, request.url);
    page.search = new URL(request.url).search;
    return Response.redirect(page, 307);
  }
  const result = await disableCommunicationFromLink(server, { ticket: await ticketOf(request) });
  return Response.json(result, { status: result.disabled ? 200 : 400, headers });
}
