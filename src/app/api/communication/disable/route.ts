import { connection } from "next/server";
import { accountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import { handleCommunicationDisableRequest } from "@sharadox/sharadox-account-web-application/server/communication-disable";

/** An inactivity warning's link: on to the page that asks (`GET`), or a mail app's one-click unsubscribe (`POST`). */
export async function GET(request: Request) {
  await connection();
  return handleCommunicationDisableRequest(request, await accountServer());
}

export const POST = GET;
