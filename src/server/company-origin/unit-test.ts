import { afterEach, expect, test, vi } from "vitest";
import { companyOrigins } from "@sharadox/sharadox-account-web-application/server/company-origin";

afterEach(() => vi.unstubAllEnvs());

test("the company's sites on this deployment's branch only: the main site and the account site", () => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "index");
  expect(companyOrigins()).toEqual(["https://sharadox.com", "https://account.sharadox.com"]);
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "development");
  expect(companyOrigins()).toEqual(["https://development.sharadox.com", "https://development.account.sharadox.com"]);
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "account-header.development");
  expect(companyOrigins()).toEqual([
    "https://account-header.development.sharadox.com",
    "https://account-header.development.account.sharadox.com",
  ]);
});

test("none outside Vercel (a local server) or on a branch that can't be a subdomain", () => {
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "");
  expect(companyOrigins()).toEqual([]);
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "Not/A_Subdomain");
  expect(companyOrigins()).toEqual([]);
});
