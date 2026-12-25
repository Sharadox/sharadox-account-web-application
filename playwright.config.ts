import { definePlaywrightConfiguration } from "@sharadox/playwright-configuration-web-library/playwright-configuration";

import { END_TO_END_AUTHENTICATOR_SECRETS } from "./src/test/end-to-end-authenticator";
import { OUTBOX } from "./src/test/outbox";

const port = Number(process.env.PORT ?? 3210);

// The site runs on Postgres in memory, with codes written to OUTBOX instead of sent, and the owner's account (and the
// site's Application and Rules) made at the first request.
const configuration = definePlaywrightConfiguration({
  port,
  serverCommand: `ACCOUNT_TEST_DATABASE=memory ACCOUNT_TEST_OUTBOX=${OUTBOX} ACCOUNT_OWNER_EMAIL=owner@example.com TEST_AUTHENTICATOR_SECRETS=${END_TO_END_AUTHENTICATOR_SECRETS} pnpm exec next start -p ${port}`,
});

// Resetting the test data deletes every account, so it runs on its own, once every other test is done.
const RESET = "**/test-data/reset/end-to-end-test.ts";
const projects = configuration.projects!;
const withReset = {
  ...configuration,
  projects: [
    ...projects.map((project) => ({ ...project, testIgnore: RESET })),
    {
      name: "test-data-reset",
      testMatch: RESET,
      dependencies: projects.map(({ name }) => name!),
      use: projects[0]!.use,
    },
  ],
};
export default withReset;
