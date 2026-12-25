import { mergeConfig } from "vitest/config";
import { defineApplicationTest } from "@sharadox/vitest-configuration-web-library/application-test";
import { NOT_MEASURED } from "@sharadox/vitest-configuration-web-library/coverage";

// The account's tests start Postgres in memory (PGlite), which takes a few seconds when several start at once (much
// longer on a shared CI runner). The end-to-end helpers run only in Playwright, so they are measured there, not here
// (route files are left out the same way by the application configuration).
export default mergeConfig(defineApplicationTest({ root: new URL("./", import.meta.url) }), {
  test: {
    testTimeout: 120_000,
    hookTimeout: 120_000,
    coverage: { exclude: [...NOT_MEASURED, "src/app/**", "src/test/end-to-end-account/**"] },
  },
});
