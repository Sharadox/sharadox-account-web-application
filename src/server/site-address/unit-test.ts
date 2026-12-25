import { expect, test } from "vitest";
import { deploymentBranch, siteAddress } from "@sharadox/sharadox-account-web-application/server/site-address";

test("production is sharadox.com and account.sharadox.com; every other branch is its own subdomain before them", () => {
  expect(siteAddress({})).toBe("https://sharadox.com");
  expect(siteAddress({ branch: "index", product: "account" })).toBe("https://account.sharadox.com");
  expect(siteAddress({ branch: "development" })).toBe("https://development.sharadox.com");
  expect(siteAddress({ branch: "sign-in.development", product: "account" })).toBe(
    "https://sign-in.development.account.sharadox.com",
  );
});

test("the branch is index in production, the git branch on previews, none off Vercel or when it can't be a subdomain", () => {
  expect(deploymentBranch({ VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "index" })).toBe("index");
  expect(deploymentBranch({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "account.development" })).toBe(
    "account.development",
  );
  expect(deploymentBranch({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "dependabot/npm" })).toBeUndefined();
  expect(deploymentBranch({})).toBeUndefined();
});
