import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { createAccess } from "@sharadox/account-web-library/access-create";
import { createTestApplication } from "@sharadox/account-web-library/test-application";

const browser = vi.hoisted(() => ({ tokens: [] as string[], chosen: undefined as string | undefined }));
const shared = vi.hoisted(() => ({ server: undefined as unknown }));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T>(work: T) => work }));
vi.mock("@sharadox/sharadox-account-web-application/server/access-cookie", () => ({
  readAccessTokens: async () => browser.tokens,
  readChosenAccess: async () => browser.chosen,
}));
vi.mock("@sharadox/sharadox-account-web-application/server/account-server", () => ({
  accountServer: async () => shared.server,
}));
const { readSignedIn } = await import("@sharadox/sharadox-account-web-application/server/signed-in");

let testServer: TestServer;
beforeAll(async () => {
  testServer = await createTestServer();
  shared.server = testServer.server;
});
afterAll(async () => testServer.close());

test("nobody signed in: no tokens, or none still in force", async () => {
  browser.tokens = [];
  expect(await readSignedIn()).toBeUndefined();
  browser.tokens = ["x".repeat(43)];
  expect(await readSignedIn()).toBeUndefined();
});

test("the browser's accounts in force, and the one in use: the chosen one, else the newest", async () => {
  const { database } = testServer.server;
  const ana = await createTestAccount(database, "ana");
  const rui = await createTestAccount(database, "rui");
  const applicationId = await createTestApplication(database, ana.accountId);
  const first = await createAccess(database, { type: "application", accountId: ana.accountId, applicationId });
  const second = await createAccess(database, { type: "application", accountId: rui.accountId, applicationId });
  browser.tokens = [first.token, "y".repeat(43), second.token];
  browser.chosen = undefined;
  const signedIn = (await readSignedIn())!;
  expect(signedIn.accounts.map(({ access }) => access.accountId)).toEqual([ana.accountId, rui.accountId]);
  expect(signedIn.current.access.id).toBe(second.accessId);
  expect(signedIn.server).toBe(testServer.server);
  browser.chosen = first.accessId;
  expect((await readSignedIn())!.current.token).toBe(first.token);
});
