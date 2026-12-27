import type { AccountServer } from "@sharadox/account-web-library/account-server/type";
import { readTestApplicationSecrets } from "@sharadox/account-web-library/test-application-secret";
import { prepareTestApplicationSecrets } from "@sharadox/account-web-library/test-application-secret-prepare";
import type { TestApplicationSecretPrepare } from "@sharadox/account-web-library/test-application-secret-prepare/type";
import { testDataResetAllowed } from "@sharadox/sharadox-account-web-application/server/test-data-allowed";

type Environment = Record<string, string | undefined>;

/**
 * Gives the products' development sub-Applications (Sharadox Calendar's `sharadox-calendar-web-application`) their
 * known `client_credentials` secret, from `TEST_APPLICATION_SECRETS` (a JSON list `[{ "identifier", "secret" }]`,
 * secrets of 32 characters or more; a sensitive Preview variable of this project), so a product's preview keeps
 * signing in as itself after every test data reset, which empties every secret. Part of the seed, after
 * `prepareAccountSystem` set up the sub-Applications (`PRODUCT_APPLICATIONS`); only where a test data reset is
 * allowed (`testDataResetAllowed`: never production, never `index`, only the development database), and only when
 * the variable is set. Null when it did nothing; a malformed variable throws without its value.
 *
 * @example
 * await prepareTestApplicationSecretSeed(server, process.env);
 */
export async function prepareTestApplicationSecretSeed(
  server: AccountServer,
  environment: Environment,
): Promise<TestApplicationSecretPrepare | null> {
  if (!testDataResetAllowed(environment) || !environment.TEST_APPLICATION_SECRETS) return null;
  return prepareTestApplicationSecrets(server, readTestApplicationSecrets(environment.TEST_APPLICATION_SECRETS));
}
