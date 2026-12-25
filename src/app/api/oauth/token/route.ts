import { handleApplicationTokenRequest } from "@sharadox/account-web-library/application-token-endpoint";
import { clientAddress } from "@sharadox/web-library/request/client-address";
import { accountServer } from "@sharadox/sharadox-account-web-application/server/account-server";

/** Sign In with Sharadox: an Application exchanges its authorization code for an Access (OAuth 2.0, PKCE). */
export async function POST(request: Request) {
  return handleApplicationTokenRequest(await accountServer(), request, {
    clientAddress: clientAddress(request.headers),
  });
}
