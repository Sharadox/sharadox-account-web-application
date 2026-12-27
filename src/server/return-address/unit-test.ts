import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { safeReturnAddress } from "@sharadox/sharadox-account-web-application/server/return-address";

beforeEach(() => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "development");
});
afterEach(() => vi.unstubAllEnvs());

test("a path on this site, as it is", () => {
  expect(safeReturnAddress("/en/access#accesses", "en")).toBe("/en/access#accesses");
  expect(safeReturnAddress(["/pt/rules?x=1", "/x"], "pt")).toBe("/pt/rules?x=1");
});

test("a page of the company's sites on the same branch, over https: path and query kept", () => {
  for (const address of [
    "https://development.sharadox.com/en/privacy?x=1&y=2",
    "https://development.sharadox.com/pt",
    "https://development.account.sharadox.com/en/access",
    "https://development.sharadox.com/pt/portfolio/luis-pires-decor-website-and-rebranding?x=1",
    "https://development.account.sharadox.com/en/rules",
    // The domain's products on the same branch (signing in from Calendar or Credentials goes back there).
    "https://development.calendar.sharadox.com/en?view=week",
    "https://development.credentials.sharadox.com/en/folder/x",
  ])
    expect(safeReturnAddress(address, "en")).toBe(address);
});

test("refused, back to Account Settings: anything that could lead elsewhere or to another environment", () => {
  for (const unsafe of [
    // Other sites, and tricks to reach them.
    "https://elsewhere.example/en",
    "//elsewhere.example",
    "/\\elsewhere.example",
    "/\telsewhere",
    "https://development.sharadox.com.elsewhere.example/en",
    "https://elsewhere.example/https://development.sharadox.com/en",
    "https://user:password@development.sharadox.com/en",
    "https://development.sharadox.com@elsewhere.example/en",
    "javascript:alert(1)",
    "data:text/html,hello",
    // The company's own sites, but not this environment, not https, or another port.
    "https://sharadox.com/en",
    "https://account.sharadox.com/en",
    "https://development.platform.sharadox.com/en",
    "https://other.development.platform.sharadox.com/en",
    "https://credentials.sharadox.com/en",
    "https://calendar.sharadox.com/en",
    "https://other.development.credentials.sharadox.com/en",
    "https://other.development.sharadox.com/en",
    "https://www.development.sharadox.com/en",
    "http://development.sharadox.com/en",
    "https://development.sharadox.com:8443/en",
    // Signing in again would only come back here.
    "/en/authentication",
    "/pt/authentication?x=1",
    "https://development.account.sharadox.com/en/authentication",
    // Nothing, or too long.
    "",
    undefined,
    `/en/${"a".repeat(2001)}`,
  ])
    expect(safeReturnAddress(unsafe, "en"), String(unsafe)).toBe("/en");
});

test("a local server (no branch) takes paths on itself only", () => {
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "");
  expect(safeReturnAddress("/en/data", "en")).toBe("/en/data");
  expect(safeReturnAddress("https://sharadox.com/en", "pt")).toBe("/pt");
});
