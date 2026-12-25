import { openApiDocument } from "@sharadox/sharadox-account-web-application/server/openapi-document";

/** The account API's OpenAPI document, for agents (linked from `/llms.txt`), for the address it was asked on. */
export function GET(request: Request) {
  return Response.json(openApiDocument(new URL(request.url).origin));
}
