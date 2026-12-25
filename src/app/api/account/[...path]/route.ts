import { handleAccountRequest } from "@sharadox/sharadox-account-web-application/server/api-operation";

/**
 * Every account operation as an API call, for agents and programs: `POST /api/account/<object path>/<verb>` (for
 * example `/api/account/name/set`, `/api/account/avatar/delete`) with `Authorization: Bearer <Access token>` and a JSON
 * body (see `/openapi.json`).
 */
export async function POST(request: Request, { params }: RouteContext<"/api/account/[...path]">) {
  return handleAccountRequest(request, (await params).path);
}
