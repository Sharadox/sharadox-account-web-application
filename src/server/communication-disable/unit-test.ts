import { expect, test } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { sealCommunicationDisable } from "@sharadox/account-web-library/communication-disable-link";
import { isCommunicationEnabled } from "@sharadox/account-web-library/communication-disabled";
import {
  COMMUNICATION_DISABLE_PAGE,
  handleCommunicationDisableRequest,
} from "@sharadox/sharadox-account-web-application/server/communication-disable";

const address = "https://development.sharadox.com/api/communication/disable";

test("opening the email's link changes nothing: it goes on to the page that asks, the ticket with it", async () => {
  const { server, close } = await createTestServer();
  const answer = await handleCommunicationDisableRequest(new Request(`${address}?ticket=a%2Bb`), server);
  expect(answer.status).toBe(307);
  expect(answer.headers.get("location")).toBe(
    `https://development.sharadox.com${COMMUNICATION_DISABLE_PAGE}?ticket=a%2Bb`,
  );
  await close();
});

test("a mail app's one-click unsubscribe (RFC 8058) turns the warnings off for that Email, the ticket in the address", async () => {
  const { server, close } = await createTestServer();
  const { accountId, contactId } = await createTestAccount(server.database, "ana");
  const ticket = sealCommunicationDisable(server, { accountId, identifier: "inactivity-warning", contactId });
  const answer = await handleCommunicationDisableRequest(
    new Request(`${address}?ticket=${encodeURIComponent(ticket)}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    }),
    server,
  );
  expect(answer.status).toBe(200);
  expect(await answer.json()).toEqual({ disabled: true, identifier: "inactivity-warning" });
  const warning = { accountId, identifier: "inactivity-warning", type: "contact", contactId } as const;
  expect(await isCommunicationEnabled(server.database, warning)).toBe(false);
  await close();
});

test("the ticket can come in the form too; a wrong or missing one is refused", async () => {
  const { server, close } = await createTestServer();
  const { accountId, contactId } = await createTestAccount(server.database, "ana");
  const ticket = sealCommunicationDisable(server, { accountId, identifier: "inactivity-warning", contactId });
  const form = new URLSearchParams({ ticket });
  const answer = await handleCommunicationDisableRequest(new Request(address, { method: "POST", body: form }), server);
  expect(answer.status).toBe(200);
  const wrong = await handleCommunicationDisableRequest(
    new Request(`${address}?ticket=wrong`, { method: "POST" }),
    server,
  );
  expect(wrong.status).toBe(400);
  expect(await wrong.json()).toEqual({ disabled: false, reason: "ticket" });
  const missing = await handleCommunicationDisableRequest(new Request(address, { method: "POST" }), server);
  expect(missing.status).toBe(400);
  await close();
});
