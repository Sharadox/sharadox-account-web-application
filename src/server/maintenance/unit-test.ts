import { expect, test } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import { createTestApplication } from "@sharadox/account-web-library/test-application";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { createTestFile } from "@sharadox/account-web-library/test-file";
import {
  authorizedMaintenance,
  handleBranchDeleteRequest,
  handleMaintenanceRequest,
  runMaintenance,
} from "@sharadox/sharadox-account-web-application/server/maintenance";

const address = "https://development.sharadox.com/api/maintenance";
const request = (authorization?: string, body?: unknown) =>
  new Request(`${address}${body === undefined ? "" : "/branch-deletion"}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(authorization ? { authorization } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

test("only the daily workflow, with the environment's secret, compared in constant time", () => {
  expect(authorizedMaintenance(request("Bearer a-secret"), "a-secret")).toBe(true);
  expect(authorizedMaintenance(request("Bearer another"), "a-secret")).toBe(false);
  expect(authorizedMaintenance(request("Bearer a-secret-but-longer"), "a-secret")).toBe(false);
  expect(authorizedMaintenance(request(), "a-secret")).toBe(false);
  expect(authorizedMaintenance(request("Bearer "), undefined)).toBe(false);
  expect(authorizedMaintenance(request("Bearer "), "")).toBe(false);
});

test("the daily routine runs every cleanup step in order and reports each", async () => {
  const { server, close } = await createTestServer();
  const report = await runMaintenance(server, Date.now());
  expect(Object.keys(report)).toEqual(["account"]);
  expect(report.account).toMatchObject({
    authenticationCodes: 0,
    accesses: 0,
    issuedPunishments: 0,
    inactiveAccountsDeleted: 0,
    inactivityWarnings: 0,
    orphanObjects: 0,
  });
  expect(await runMaintenance(server)).toMatchObject({ account: { accesses: 0 } });
  await close();
});

test("the maintenance request: refused without the secret, else the report, never cached", async () => {
  const { server, close } = await createTestServer();
  expect((await handleMaintenanceRequest(request("Bearer wrong"), { server, secret: "a-secret" })).status).toBe(401);
  const answer = await handleMaintenanceRequest(request("Bearer a-secret"), { server, secret: "a-secret" });
  expect(answer.status).toBe(200);
  expect(answer.headers.get("cache-control")).toBe("no-store");
  expect(await answer.json()).toMatchObject({ account: { accesses: 0 } });
  await close();
});

test("a deleted branch's files go: its rows and objects, never index's or development's", async () => {
  const testServer = await createTestServer();
  const { server, close } = testServer;
  const owner = await createTestAccount(server.database, "owner");
  const applicationId = await createTestApplication(server.database, owner.accountId);
  const kept = await createTestFile(server, { applicationId });
  const gone = await createTestFile(server, { applicationId, branch: "avatar.development" });
  const options = { server, secret: "a-secret" };
  expect((await handleBranchDeleteRequest(request("Bearer wrong", { branch: "x" }), options)).status).toBe(401);
  expect((await handleBranchDeleteRequest(request("Bearer a-secret", { nothing: 1 }), options)).status).toBe(400);
  const broken = new Request(`${address}/branch/delete`, {
    method: "POST",
    headers: { authorization: "Bearer a-secret" },
    body: "not json",
  });
  expect((await handleBranchDeleteRequest(broken, options)).status).toBe(400);
  const protectedBranch = await handleBranchDeleteRequest(request("Bearer a-secret", { branch: "index" }), options);
  expect(protectedBranch.status).toBe(422);
  expect(await protectedBranch.json()).toEqual({ deleted: false, reason: "branch-protected" });
  const answer = await handleBranchDeleteRequest(request("Bearer a-secret", { branch: "avatar.development" }), options);
  expect(answer.status).toBe(200);
  expect(await answer.json()).toMatchObject({ deleted: true });
  const rows = await server.database.selectFrom("file").select("id").execute();
  expect(rows.map(({ id }) => id)).toEqual([kept.fileId]);
  expect(gone.fileId).not.toBe(kept.fileId);
  await close();
});
