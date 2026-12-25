import { expect, test, vi } from "vitest";

const protectForms = vi.fn();
vi.mock("@sharadox/form-web-library/form-protect", () => ({ protectForms }));

test("protects every page whose forms send a code or make a row, in each language", async () => {
  await import("@sharadox/sharadox-account-web-application/instrumentation-client");
  const [paths] = protectForms.mock.calls[0] as [string[]];
  for (const path of [
    "/en",
    "/pt",
    "/en/authentication",
    "/en/authentication-methods",
    "/en/access",
    "/en/applications",
    "/pt/data",
    "/en/authorization",
  ])
    expect(paths).toContain(path);
  // Each path once (Account Settings' Profile is the site's root).
  expect(new Set(paths).size).toBe(paths.length);
});
