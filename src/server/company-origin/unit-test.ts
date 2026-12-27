import { afterEach, expect, test, vi } from "vitest";
import {
  PRODUCTS,
  companyOrigins,
  productSiteOrigins,
} from "@sharadox/sharadox-account-web-application/server/company-origin";

afterEach(() => vi.unstubAllEnvs());

test("the company's sites on this deployment's branch only: the main site, the account site and the products", () => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "index");
  expect(companyOrigins()).toEqual([
    "https://sharadox.com",
    "https://account.sharadox.com",
    "https://calendar.sharadox.com",
    "https://credentials.sharadox.com",
  ]);
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "development");
  expect(companyOrigins()).toEqual([
    "https://development.sharadox.com",
    "https://development.account.sharadox.com",
    "https://development.calendar.sharadox.com",
    "https://development.credentials.sharadox.com",
  ]);
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "account-header.development");
  expect(companyOrigins()).toEqual([
    "https://account-header.development.sharadox.com",
    "https://account-header.development.account.sharadox.com",
    "https://account-header.development.calendar.sharadox.com",
    "https://account-header.development.credentials.sharadox.com",
  ]);
});

test("production never trusts a preview, and no origin is a wildcard", () => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "index");
  for (const origin of companyOrigins()) {
    expect(origin).not.toContain("*");
    expect(origin).not.toContain("development");
  }
});

test("the products: Sharadox Calendar and Sharadox Credentials, on the account site's own branch", () => {
  expect(PRODUCTS).toEqual(["calendar", "credentials"]);
  expect(productSiteOrigins("https://encryption.development.account.sharadox.com")).toEqual([
    "https://encryption.development.calendar.sharadox.com",
    "https://encryption.development.credentials.sharadox.com",
  ]);
  // A local server (the end-to-end tests) has no products.
  expect(productSiteOrigins("http://localhost:3210")).toEqual([]);
});

test("none outside Vercel (a local server) or on a branch that can't be a subdomain", () => {
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "");
  expect(companyOrigins()).toEqual([]);
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "Not/A_Subdomain");
  expect(companyOrigins()).toEqual([]);
});
