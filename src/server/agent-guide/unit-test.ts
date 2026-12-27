import { expect, test } from "vitest";
import { ACCOUNT_AGENT_GUIDE } from "@sharadox/sharadox-account-web-application/server/agent-guide";

test("tells agents where the API is, how to authenticate, and the limits", () => {
  for (const part of [
    "/openapi.json",
    "Authorization: Bearer",
    "50 accesses",
    "/api/oauth/token",
    "/en/rules",
    "/api/account/<object path>/<verb>",
    "rule/list",
    "communication-setting/list",
    "application-account/delete",
    "x-action",
    "x-way",
    "prohibition",
    "role/action/set",
    "nextCursor",
    "role/member/list",
    "`human`",
    "`artificial-intelligence`",
    "`application`",
    "access/create requires `type`",
    "access/type/set",
    "POST /api/communication/send",
    "client_credentials",
    "event-reminder",
    "not open yet",
    "`closed`, 403",
  ])
    expect(ACCOUNT_AGENT_GUIDE).toContain(part);
});
