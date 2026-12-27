import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { supportedLanguage } from "@sharadox/account-web-library/account-language";
import { readAccess } from "@sharadox/account-web-library/access-read";
import { clientAddress } from "@sharadox/web-library/request/client-address";
import { runAccountOperation } from "@sharadox/sharadox-account-web-application/server/account-operation";
import { ACCOUNT_OPERATIONS } from "@sharadox/sharadox-account-web-application/server/account-operation-list";
import type { OperationResult } from "@sharadox/sharadox-account-web-application/server/account-operation/type";
import { accountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import {
  EVERY_ACCOUNT_TAG,
  RULES_TAG,
  accountTag,
} from "@sharadox/sharadox-account-web-application/server/account-tag";

/** The largest request body (an Avatar of 5 MiB, sent as a form, with room to spare). */
export const MAXIMUM_REQUEST_BYTES = 6 * 1024 * 1024;

/** The HTTP status of each refusal; anything else is 422. */
const STATUS: Record<string, number> = {
  operation: 404,
  input: 400,
  access: 401,
  authorization: 403,
  prohibition: 403,
  authentication: 403,
  owner: 403,
  closed: 403,
  "rate-limit": 429,
  quota: 409,
};

/** The HTTP status of a result. */
export const statusOf = (result: OperationResult) => (result.status === "done" ? 200 : (STATUS[result.reason] ?? 422));

/** The request's input: its JSON (none: `{}`), or for a form (an Avatar) its file as `{ contentType, fileName, bytes }`; too big, nothing. */
async function inputOf(request: Request): Promise<unknown> {
  const body = await request.arrayBuffer();
  if (body.byteLength > MAXIMUM_REQUEST_BYTES) return undefined;
  if (body.byteLength === 0) return {};
  const type = request.headers.get("content-type") ?? "";
  if (type.startsWith("multipart/form-data")) {
    const file = (await new Response(body, { headers: { "content-type": type } }).formData()).get("file");
    if (!(file instanceof File)) return undefined;
    return { contentType: file.type, fileName: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
  }
  return JSON.parse(new TextDecoder().decode(body));
}

/**
 * An account operation as an API call (`POST /api/account/<object path>/<verb>`, its `path`), for agents and programs: the Access is the
 * `Authorization: Bearer <token>` header (an Access made in Account Settings, or by signing in through these same
 * calls), the input is JSON (a form with `file` for an Avatar), and the answer is the operation's result as JSON with
 * a status that matches it (`Retry-After` on 429). Same checks as the site's own forms; never cached.
 *
 * @example
 * export const POST = (request, { params }) => params.then(({ path }) => handleAccountRequest(request, path));
 */
export async function handleAccountRequest(request: Request, path: string[]): Promise<Response> {
  const answer = (result: OperationResult) =>
    Response.json(result, {
      status: statusOf(result),
      headers: {
        "cache-control": "no-store",
        ...(result.status === "refused" && result.retryAfterSeconds !== undefined
          ? { "retry-after": String(result.retryAfterSeconds) }
          : {}),
      },
    });
  let input: unknown;
  try {
    input = await inputOf(request);
  } catch {
    input = undefined;
  }
  if (input === undefined) return answer({ status: "refused", reason: "input" });
  const server = await accountServer();
  const token = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const access = token
    ? ((await readAccess(server.database, { token, applicationIdentifier: server.application.identifier })) ?? null)
    : null;
  // An unknown path is an unknown operation (404), as an unknown name is.
  const name = ACCOUNT_OPERATIONS.find((operation) => operation.path === path.join("/"))?.name ?? "";
  const { result, changes } = await runAccountOperation(ACCOUNT_OPERATIONS, name, input, {
    server,
    access,
    clientAddress: clientAddress(request.headers),
    // The visitor's first language, to one the site speaks (exact, then its base language, then English).
    language: await supportedLanguage(server, (request.headers.get("accept-language") ?? "").split(/[,;]/)[0]!.trim()),
    later: (task) => after(task),
    now: Date.now(),
  });
  if (changes && access) revalidateTag(accountTag(access.accountId), { expire: 0 });
  if (changes === "everyone") {
    revalidateTag(EVERY_ACCOUNT_TAG, { expire: 0 });
    revalidateTag(RULES_TAG, { expire: 0 });
  }
  return answer(result);
}
