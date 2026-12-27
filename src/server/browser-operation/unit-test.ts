import { explainRefusal } from "@sharadox/account-web-library/account-words";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { createTestServer } from "@sharadox/account-web-library/test-server";
import { ACCOUNT_APPLICATION } from "@sharadox/sharadox-web-library/content/account";
import type { TestServer } from "@sharadox/account-web-library/test-server/type";
import { createTestSolution } from "@sharadox/account-web-library/test-solution";
import { createAccess } from "@sharadox/account-web-library/access-create";
import { readAccess } from "@sharadox/account-web-library/access-read";
import { createTestAccount } from "@sharadox/account-web-library/test-account";
import { prepareAccountSystem } from "@sharadox/account-web-library/account-prepare";

const state = vi.hoisted(() => ({
  server: undefined as unknown,
  tokens: [] as string[],
  chosen: undefined as string | undefined,
  tags: [] as string[],
  tasks: [] as (() => Promise<void>)[],
}));
const bot = vi.hoisted(() => ({ unwanted: false }));
vi.mock("@sharadox/form-web-library/bot-identify", () => ({ isUnwantedBot: async () => bot.unwanted }));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T>(work: T) => work }));
vi.mock("next/cache", () => ({ updateTag: (tag: string) => void state.tags.push(tag) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9" }) }));
vi.mock("next/server", () => ({ after: (task: () => Promise<void>) => void state.tasks.push(task) }));
vi.mock("@sharadox/sharadox-account-web-application/server/account-server", () => ({
  accountServer: async () => state.server,
}));
vi.mock("@sharadox/sharadox-account-web-application/server/access-cookie", () => ({
  readAccessTokens: async () => state.tokens,
  readChosenAccess: async () => state.chosen,
  chooseAccess: async (accessId: string) => void (state.chosen = accessId),
  keepAccessToken: async (token: string, accessId: string) => {
    state.tokens = [...state.tokens, token];
    state.chosen = accessId;
    const dropped = state.tokens.slice(0, Math.max(0, state.tokens.length - 2));
    state.tokens = state.tokens.slice(dropped.length);
    return dropped;
  },
  forgetAccessToken: async (token: string) => void (state.tokens = state.tokens.filter((kept) => kept !== token)),
  forgetEveryAccessToken: async () => void (state.tokens = []),
}));
const { runFromBrowser, signOutFromBrowser, switchFromBrowser } =
  await import("@sharadox/sharadox-account-web-application/server/browser-operation");

type View = { ticket: string; step: string; methods: { reference: string }[] };
type Loose = Record<string, unknown> & { view: View; accessId: string; accountId: string; applicationId: string };
const go = async (name: string, input: unknown, locale: string) =>
  (await runFromBrowser(name, input, locale)) as unknown as Loose;

let testServer: TestServer;
let applicationId: string;
const solve = () => createTestSolution(testServer.server);
const readToken = (token: string) =>
  readAccess(testServer.server.database, { token, applicationIdentifier: testServer.server.application.identifier });
beforeAll(async () => {
  testServer = await createTestServer();
  testServer.server.application = { ...testServer.server.application, languages: ACCOUNT_APPLICATION.languages };
  state.server = testServer.server;
  applicationId = (await prepareAccountSystem(testServer.server, {
    owner: { name: "Owner", identifier: "Owner", email: "owner@example.com" },
    rules: [],
  }))!.applicationId;
});
afterAll(async () => testServer.close());
beforeEach(() => {
  state.tags = [];
});
const flush = async () => {
  while (state.tasks.length) await state.tasks.shift()!();
};

/** Signs an Email in (or up) from the browser, as the page does. */
async function signInFromBrowser(address: string, identifier: string, locale = "en") {
  let view = (
    await go("authentication-start", { identification: { type: "email", address }, solution: await solve() }, locale)
  ).view as View;
  const solution = await solve();
  view = (
    await go(
      "authentication-code-request",
      { ticket: view.ticket, reference: view.methods[0]!.reference, solution },
      locale,
    )
  ).view as View;
  await flush();
  const code = testServer.codes.filter((delivery) => delivery.address === address).at(-1)!;
  view = (
    await go(
      "authentication-prove",
      { ticket: view.ticket, reference: view.methods[0]!.reference, code: code.code, solution: await solve() },
      locale,
    )
  ).view as View;
  if (view.step === "create-account")
    return {
      result: await go(
        "account-create",
        { ticket: view.ticket, name: "Ana", identifier, solution: await solve() },
        locale,
      ),
      code,
    };
  return {
    result: await go("authentication-complete", { ticket: view.ticket, solution: await solve() }, locale),
    code,
  };
}

test("signing up keeps the Access in the cookie, never on the page; Emails go in the page's language", async () => {
  const { result, code } = await signInFromBrowser("ana@example.com", "ana", "pt");
  expect(code.language).toBe("pt");
  expect(result).toMatchObject({ status: "done", outcome: "created" });
  expect(result).not.toHaveProperty("token");
  expect(state.tokens).toHaveLength(1);
  expect(state.chosen).toBe(result.accessId);
  expect(state.tags).toEqual([`account:${result.accountId}`]);
  expect(await go("account-read", {}, "xx")).toMatchObject({ account: { identifier: "ana" } });
});

test("changes are read again: the account's own, and everyone's", async () => {
  const name = await go("account-name-set", { name: "Ana Silva" }, "en");
  expect(name).toEqual({ status: "done", name: "Ana Silva" });
  expect(state.tags).toEqual([expect.stringMatching(/^account:/)]);
  state.tags = [];
  expect(await go("account-name-set", { name: "" }, "en")).toMatchObject({ status: "refused" });
  expect(state.tags).toEqual([]);
  const created = await go("application-create", { identifier: "ana-shop", solution: await solve() }, "en");
  state.tags = [];
  await go("application-delete", { applicationId: created.applicationId }, "en");
  expect(state.tags).toEqual([expect.stringMatching(/^account:/), "account", "rules"]);
});

test("past the most accounts, the oldest is signed out; switching only to one of the browser's own", async () => {
  // A token the browser kept whose Access is gone already: dropped without anything to delete.
  state.tokens = ["z".repeat(43), ...state.tokens];
  const oldest = state.tokens[1]!;
  await signInFromBrowser("rui@example.com", "rui");
  const { result } = await signInFromBrowser("eva@example.com", "eva");
  expect(state.tokens).toHaveLength(2);
  expect(await readToken(oldest)).toBeUndefined();
  expect(await switchFromBrowser("00000000-0000-7000-8000-000000000000")).toEqual({
    status: "refused",
    reason: "access",
  });
  const rui = state.tokens[0]!;
  const ruiAccess = (await readToken(rui))!;
  expect(await switchFromBrowser(ruiAccess.accountId)).toEqual({ status: "done" });
  expect(state.chosen).toBe(ruiAccess.id);
  expect(result).toMatchObject({ outcome: "created" });
});

test("signing out forgets that account's token; signing out of all forgets every one", async () => {
  const before = state.tokens.length;
  expect(await go("sign-out", {}, "en")).toEqual({ status: "done" });
  expect(state.tokens).toHaveLength(before - 1);
  const { database } = testServer.server;
  const other = await createTestAccount(database, "zoe");
  state.tokens = [
    ...state.tokens,
    (await createAccess(database, { type: "application", accountId: other.accountId, applicationId })).token,
  ];
  expect(await signOutFromBrowser(other.accountId)).toEqual({ status: "done" });
  expect(state.tokens).toHaveLength(before - 1);
  state.tokens = [
    ...state.tokens,
    (await createAccess(database, { type: "application", accountId: other.accountId, applicationId })).token,
  ];
  expect(await signOutFromBrowser()).toEqual({ status: "done" });
  expect(state.tokens).toEqual([]);
  expect(await signOutFromBrowser()).toEqual({ status: "done" });
  expect(await go("account-read", {}, "en")).toEqual({ status: "refused", reason: "access" });
});

test("a bot can't send a code or make a row from a page, told only that no person was confirmed; it can read", async () => {
  bot.unwanted = true;
  expect(await runFromBrowser("authentication-code-request", {}, "en")).toEqual({
    status: "refused",
    reason: "unconfirmed",
  });
  expect(await runFromBrowser("application-create", { key: "bot-shop" }, "en")).toEqual({
    status: "refused",
    reason: "unconfirmed",
  });
  expect(await runFromBrowser("challenge-issue", {}, "en")).toMatchObject({ status: "done" });
  // A person flagged by mistake is told to try again, not that sending is paused (that is the sending cap's).
  expect(explainRefusal({ reason: "unconfirmed" }, "en")).toBe(
    "We couldn't confirm this came from a person. Please try again.",
  );
  expect(explainRefusal({ reason: "unconfirmed" }, "pt")).toBe(
    "Não conseguimos confirmar que isto veio de uma pessoa. Tente novamente.",
  );
  // Adding a passkey makes a row too.
  expect(await runFromBrowser("passkey-registration-complete", { response: {} }, "en")).toEqual({
    status: "refused",
    reason: "unconfirmed",
  });
  bot.unwanted = false;
});

test("the key operations (passkeys, the end-to-end keys) run from the browser as the account in use", async () => {
  state.tokens = [];
  await signInFromBrowser("kai@example.com", "kai");
  expect(await go("account-key-read", {}, "en")).toEqual({ status: "done", key: null });
  state.tokens = [];
  expect(await go("account-key-read", {}, "en")).toEqual({ status: "refused", reason: "access" });
});
