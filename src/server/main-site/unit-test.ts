import { afterEach, expect, test, vi } from "vitest";
import { mainSiteAddress, mainSiteHome } from "@sharadox/sharadox-account-web-application/server/main-site";

afterEach(() => vi.unstubAllEnvs());

test("the main site's home page on the same branch, where the bar's sections and the Privacy Policy lead", () => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "index");
  expect(mainSiteHome("pt")).toBe("https://sharadox.com/pt");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "development");
  expect(mainSiteHome("en")).toBe("https://development.sharadox.com/en");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "account-subdomain.development");
  expect(mainSiteHome("en")).toBe("https://account-subdomain.development.sharadox.com/en");
});

test("the main site itself on the same branch, for pages that know their language only in the browser (the 404)", () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "development");
  expect(mainSiteAddress()).toBe("https://development.sharadox.com");
});
