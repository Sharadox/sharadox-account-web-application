import { answerSiteKeyRoute } from "@sharadox/sharadox-account-web-application/server/key-route";

/**
 * The account's key routes under `/api/account/public-key/…` (account-web-library's `KEY_ROUTE_PATHS`), for this site's pages,
 * the domain's products on the same branch (with the browser's cookies) and agents (`Authorization: Bearer <Access
 * token>`): see `answerSiteKeyRoute`. A change is a POST of JSON, sent as plain text or not (no preflight); a read may
 * be a GET.
 */
async function answer(request: Request, { params }: RouteContext<"/api/account/public-key/[...path]">) {
  return answerSiteKeyRoute(request, ["account", "public-key", ...(await params).path]);
}

export const GET = answer;
export const POST = answer;
