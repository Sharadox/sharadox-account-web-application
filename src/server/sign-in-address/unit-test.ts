import { afterEach, beforeEach, expect, test, vi } from "vitest";

const readPageAddress = vi.fn<() => Promise<string | undefined>>();
vi.mock("@sharadox/sharadox-account-web-application/server/page-address", () => ({ readPageAddress }));
const { readSignInAddress } = await import("@sharadox/sharadox-account-web-application/server/sign-in-address");

beforeEach(() => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "development");
});
afterEach(() => vi.unstubAllEnvs());

test("a protected page sends a signed-out visitor to sign in with its own path and query to come back to", async () => {
  readPageAddress.mockResolvedValueOnce("/en/access?from=mail");
  expect(await readSignInAddress("en")).toBe("/en/authentication?return=%2Fen%2Faccess%3Ffrom%3Dmail");
  readPageAddress.mockResolvedValueOnce("/pt/data");
  expect(await readSignInAddress("pt")).toBe("/pt/authentication?return=%2Fpt%2Fdata");
});

test("no return address where it would only say Account Settings, the sign-in page's own default", async () => {
  readPageAddress.mockResolvedValueOnce("/en");
  expect(await readSignInAddress("en")).toBe("/en/authentication");
  readPageAddress.mockResolvedValueOnce(undefined);
  expect(await readSignInAddress("pt")).toBe("/pt/authentication");
});

test("through the same check as the sign-in page: an address that could lead elsewhere is left out", async () => {
  for (const unsafe of ["//elsewhere.example/en", "https://elsewhere.example/en", "/\\elsewhere.example"]) {
    readPageAddress.mockResolvedValueOnce(unsafe);
    expect(await readSignInAddress("en"), unsafe).toBe("/en/authentication");
  }
});
