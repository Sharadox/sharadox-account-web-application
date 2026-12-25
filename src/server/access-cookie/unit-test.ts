import { afterEach, beforeEach, expect, test, vi } from "vitest";

type Options = Record<string, unknown>;
const jar = vi.hoisted(() => new Map<string, { value: string; options?: Options }>());
const deleted = vi.hoisted(() => [] as Options[]);
const host = vi.hoisted(() => ({ value: "development.account.sharadox.com" as string | null }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)!.value } : undefined),
    set: (name: string, value: string, options: Options) => void jar.set(name, { value, options }),
    delete: (options: Options) => {
      deleted.push(options);
      jar.delete(options.name as string);
    },
  }),
  headers: async () => new Headers(host.value ? { host: host.value } : {}),
}));
const {
  MAXIMUM_BROWSER_ACCOUNTS,
  accessCookieNames,
  chooseAccess,
  cookieDomain,
  forgetAccessToken,
  forgetEveryAccessToken,
  keepAccessToken,
  parseAccessTokens,
  readAccessTokens,
  readChosenAccess,
} = await import("@sharadox/sharadox-account-web-application/server/access-cookie");

const token = (letter: string) => letter.repeat(43);
const DEVELOPMENT = { access: "__Secure-development-access", current: "__Secure-development-access-current" };
beforeEach(() => {
  jar.clear();
  deleted.length = 0;
  host.value = "development.account.sharadox.com";
  vi.stubEnv("VERCEL_ENV", "preview");
});
afterEach(() => vi.unstubAllEnvs());

test("production and every other deployment have cookies of their own: a session never crosses between them", () => {
  vi.stubEnv("VERCEL_ENV", "production");
  expect(accessCookieNames()).toEqual({ access: "__Secure-access", current: "__Secure-access-current" });
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(accessCookieNames()).toEqual(DEVELOPMENT);
  vi.stubEnv("VERCEL_ENV", "");
  expect(accessCookieNames()).toEqual(DEVELOPMENT);
});

test("a sign in holds for every <something>.sharadox.com application; anywhere else, for that host only", () => {
  expect(cookieDomain("account.sharadox.com")).toBe("sharadox.com");
  expect(cookieDomain("development.account.sharadox.com")).toBe("sharadox.com");
  expect(cookieDomain("sharadox.com")).toBe("sharadox.com");
  expect(cookieDomain("Account.Sharadox.com:443")).toBe("sharadox.com");
  // Another domain signs in on its own, and so does a local server.
  expect(cookieDomain("notsharadox.com")).toBeUndefined();
  expect(cookieDomain("sharadox.com.example.com")).toBeUndefined();
  expect(cookieDomain("localhost:3000")).toBeUndefined();
  expect(cookieDomain(null)).toBeUndefined();
});

test("the cookie holds the browser's Access tokens, well formed, each once, the newest last", () => {
  expect(parseAccessTokens(undefined)).toEqual([]);
  expect(parseAccessTokens(`${token("a")}.bad token.${token("b")}.${token("a")}`)).toEqual([token("b"), token("a")]);
  const many = Array.from({ length: 8 }, (_, index) => token(String.fromCharCode(97 + index))).join(".");
  expect(parseAccessTokens(many)).toHaveLength(MAXIMUM_BROWSER_ACCOUNTS);
});

test("keeping a new Access makes it the one in use; past the most accounts, the oldest token is given back", async () => {
  expect(await keepAccessToken(token("a"), "access-a")).toEqual([]);
  const options = { httpOnly: true, secure: true, sameSite: "lax", path: "/", domain: "sharadox.com" };
  expect(jar.get(DEVELOPMENT.access)!.options).toMatchObject(options);
  expect(jar.get(DEVELOPMENT.current)!.options).toMatchObject(options);
  expect(await readChosenAccess()).toBe("access-a");
  for (const letter of ["b", "c", "d", "e"]) await keepAccessToken(token(letter), `access-${letter}`);
  expect(await keepAccessToken(token("f"), "access-f")).toEqual([token("a")]);
  expect(await readAccessTokens()).toEqual(["b", "c", "d", "e", "f"].map(token));
  await chooseAccess("access-c");
  expect(jar.get(DEVELOPMENT.current)!.value).toBe("access-c");
});

test("production reads only production's cookie, and the other deployments only theirs", async () => {
  await keepAccessToken(token("a"), "access-a");
  vi.stubEnv("VERCEL_ENV", "production");
  host.value = "account.sharadox.com";
  expect(await readAccessTokens()).toEqual([]);
  expect(await readChosenAccess()).toBeUndefined();
  await keepAccessToken(token("p"), "access-p");
  expect(jar.get("__Secure-access")!.value).toBe(token("p"));
  vi.stubEnv("VERCEL_ENV", "preview");
  expect(await readAccessTokens()).toEqual([token("a")]);
});

test("on a local server, the cookie stays on its host (no domain)", async () => {
  host.value = "localhost:3000";
  await keepAccessToken(token("a"), "access-a");
  expect(jar.get(DEVELOPMENT.access)!.options).not.toHaveProperty("domain");
  host.value = null;
  await chooseAccess("access-a");
  expect(jar.get(DEVELOPMENT.current)!.options).not.toHaveProperty("domain");
});

test("forgetting one token, then all of them, on the same domain the cookies were written for", async () => {
  await keepAccessToken(token("a"), "access-a");
  await keepAccessToken(token("b"), "access-b");
  await forgetAccessToken(token("b"));
  expect(await readAccessTokens()).toEqual([token("a")]);
  await forgetAccessToken(token("a"));
  expect(jar.has(DEVELOPMENT.access)).toBe(false);
  expect(jar.has(DEVELOPMENT.current)).toBe(false);
  expect(deleted).toContainEqual(expect.objectContaining({ name: DEVELOPMENT.access, domain: "sharadox.com" }));
  await keepAccessToken(token("c"), "access-c");
  await forgetEveryAccessToken();
  expect(jar.size).toBe(0);
});
