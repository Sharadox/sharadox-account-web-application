import { handleAccessIntrospection } from "@sharadox/account-web-library/access-introspection";
import { clientAddress } from "@sharadox/web-library/request/client-address";
import { accountServer } from "@sharadox/sharadox-account-web-application/server/account-server";

/** Whether an Access token is active, for the Application it was given to (RFC 7662). */
export async function POST(request: Request) {
  return handleAccessIntrospection(await accountServer(), request, { clientAddress: clientAddress(request.headers) });
}
