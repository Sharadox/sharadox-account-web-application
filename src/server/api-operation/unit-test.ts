import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import { ACCOUNT_APPLICATION } from "@sharadox/sharadox-web-library/content/account";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { createAccess } from "@sharadox/account-web-library/access-create";
import { createTestSolution } from "@sharadox/account-web-library/test-solution";
import { prepareAccountSystem } from "@sharadox/account-web-library/account-prepare";

const state = vi.hoisted(() => ({
  server: undefined as unknown,
  tags: [] as string[],
  tasks: [] as (() => Promise<void>)[],
}));
vi.mock("next/cache", () => ({ revalidateTag: (tag: string) => void state.tags.push(tag) }));
vi.mock("next/server", () => ({ after: (task: () => Promise<void>) => void state.tasks.push(task) }));
vi.mock("@sharadox/sharadox-account-web-application/server/account-server", () => ({
  accountServer: async () => state.server,
}));
const { handleAccountRequest, statusOf } =
  await import("@sharadox/sharadox-account-web-application/server/api-operation");

let testServer: TestServer;
let token: string;
beforeAll(async () => {
  testServer = await createTestServer();
  testServer.server.application = { ...testServer.server.application, languages: ACCOUNT_APPLICATION.languages };
  state.server = testServer.server;
  const { applicationId } = (await prepareAccountSystem(testServer.server, {
    owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
    rules: [],
  }))!;
  const { accountId } = await createTestAccount(testServer.server.database, "ana", {
    applicationIdentifier: "example",
  });
  token = (
    await createAccess(testServer.server.database, {
      type: "application",
      accountId,
      applicationId,
      authenticatedAt: new Date(),
    })
  ).token;
});
afterAll(async () => testServer.close());
beforeEach(() => void (state.tags = []));

const post = (path: string, body: BodyInit | null, headers: Record<string, string> = {}) =>
  handleAccountRequest(
    new Request(`https://sharadox.com/api/account/${path}`, { method: "POST", body, headers }),
    path.split("/"),
  );
const json = (value: unknown) => JSON.stringify(value);

test("an agent with an Access calls an operation with a Bearer token and JSON", async () => {
  const response = await post("read", json({}), {
    authorization: `Bearer ${token}`,
    "content-type": "application/json",
  });
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toMatchObject({ status: "done", account: { identifier: "ana" } });
  const changed = await post("name/set", json({ name: "Ana" }), { authorization: `Bearer ${token}` });
  expect(changed.status).toBe(200);
  expect(state.tags).toEqual([expect.stringMatching(/^account:/)]);
});

test("refusals carry their HTTP status: no Access, bad input, unknown operation, too big", async () => {
  expect((await post("read", json({}))).status).toBe(401);
  expect((await post("read", null, { authorization: `Bearer ${token}` })).status).toBe(200);
  const bare = new TextEncoder().encode("{}");
  expect((await post("read", bare, { authorization: `Bearer ${token}` })).status).toBe(200);
  expect((await post("read", json({}), { authorization: "Bearer nothing" })).status).toBe(401);
  expect((await post("name/set", "{", { authorization: `Bearer ${token}` })).status).toBe(400);
  expect((await post("nothing", json({}))).status).toBe(404);
  // Operations are called by their path (object, then verb); names and the old noun forms are no paths.
  for (const old of ["account-read", "account-name-change", "name-set", "account/name/set"])
    expect((await post(old, json({}), { authorization: `Bearer ${token}` })).status).toBe(404);
  expect((await post("read", "x".repeat(7 * 1024 * 1024))).status).toBe(400);
  expect(statusOf({ status: "refused", reason: "prohibition" })).toBe(403);
  expect(statusOf({ status: "refused", reason: "quota" })).toBe(409);
  expect(statusOf({ status: "refused", reason: "key-taken" })).toBe(422);
});

test("an Avatar as a form with its file; codes in the caller's language; Retry-After when held back", async () => {
  const form = new FormData();
  form.set(
    "file",
    new File(['<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'], "a.svg", { type: "image/svg+xml" }),
  );
  const avatar = await post("avatar/set", form, { authorization: `Bearer ${token}` });
  expect(await avatar.json()).toMatchObject({ status: "done" });
  // The file's name is checked too: an SVG named as a PNG is refused.
  const misnamed = new FormData();
  misnamed.set(
    "file",
    new File(['<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'], "a.png", { type: "image/svg+xml" }),
  );
  const refused = await post("avatar/set", misnamed, { authorization: `Bearer ${token}` });
  expect(await refused.json()).toMatchObject({ status: "refused" });
  const empty = new FormData();
  expect((await post("avatar/set", empty, { authorization: `Bearer ${token}` })).status).toBe(400);
  const started = await (
    await post(
      "authentication/start",
      json({
        identification: { type: "email", address: "rui@example.com" },
        solution: await createTestSolution(testServer.server),
      }),
    )
  ).json();
  const view = started.view as { ticket: string; methods: { reference: string }[] };
  const solution = await createTestSolution(testServer.server);
  const body = json({ ticket: view.ticket, reference: view.methods[0]!.reference, solution });
  const sent = await post("authentication-code/request", body, { "accept-language": "pt-PT,pt;q=0.9" });
  expect(sent.status).toBe(200);
  while (state.tasks.length) await state.tasks.shift()!();
  // Accept-Language's first tag, to a language the site speaks: pt-PT → pt.
  expect(testServer.codes.at(-1)).toMatchObject({ address: "rui@example.com", language: "pt" });
  const again = await post(
    "authentication-code/request",
    json({
      ticket: view.ticket,
      reference: view.methods[0]!.reference,
      solution: await createTestSolution(testServer.server),
    }),
  );
  expect(again.status).toBe(422);
  expect(Number(again.headers.get("retry-after"))).toBeGreaterThan(0);
  const deleted = await post(
    "application/create",
    json({ identifier: "ana-shop", solution: await createTestSolution(testServer.server) }),
    { authorization: `Bearer ${token}` },
  );
  const { applicationId } = await deleted.json();
  state.tags = [];
  await post("application/delete", json({ applicationId }), { authorization: `Bearer ${token}` });
  expect(state.tags).toEqual([expect.stringMatching(/^account:/), "account", "rules"]);
});
