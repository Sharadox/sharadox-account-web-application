// @vitest-environment node
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";

let testServer: TestServer;
vi.mock("@sharadox/sharadox-account-web-application/server/account-server", () => ({
  accountServer: async () => testServer.server,
}));
const { POST } = await import("@sharadox/sharadox-account-web-application/app/api/communication/send/route");

beforeAll(async () => {
  testServer = await createTestServer();
});
afterAll(async () => testServer.close());

const ADDRESS = "https://development.account.sharadox.com/api/communication/send";

test("a product's Communication needs the product's own Access: refused as access (401) without one", async () => {
  const answer = await POST(
    new Request(ADDRESS, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ accountId: crypto.randomUUID(), communication: "event-reminder", values: {} }),
    }),
  );
  expect(answer.status).toBe(401);
  expect(await answer.json()).toEqual({ status: "refused", reason: "access" });
});
