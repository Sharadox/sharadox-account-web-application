import { expect, test } from "vitest";
import { readTestAuthenticatorSecrets } from "@sharadox/account-web-library/test-authenticator-secret";
import { END_TO_END_AUTHENTICATOR_SECRETS } from "@sharadox/sharadox-account-web-application/test/end-to-end-authenticator";

test("the end-to-end server's secret is the test account's, as the seed reads it", () => {
  expect(readTestAuthenticatorSecrets(END_TO_END_AUTHENTICATOR_SECRETS)).toEqual([
    { identifier: "test-normal", secret: new TextEncoder().encode("end-to-end-test-secret-1") },
  ]);
});
