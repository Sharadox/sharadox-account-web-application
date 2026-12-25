import type { AccountServer } from "@sharadox/account-web-library/account-server/type";
import { prepareTestAuthenticators } from "@sharadox/account-web-library/test-authenticator-prepare";
import type { TestAuthenticatorPrepare } from "@sharadox/account-web-library/test-authenticator-prepare/type";
import { readTestAuthenticatorSecrets } from "@sharadox/account-web-library/test-authenticator-secret";
import { testDataResetAllowed } from "@sharadox/sharadox-account-web-application/server/test-data-allowed";

type Environment = Record<string, string | undefined>;

/**
 * Gives the development test accounts (the owner's and the account states')
 * their Authenticator Application, from `TEST_AUTHENTICATOR_SECRETS` (`<identifier>:<base 32 secret>,…`, a sensitive
 * Preview variable of this project; the snapshot's `SHARADOX_DEVELOPMENT_TEST_AUTHENTICATOR_SECRETS`), so
 * agents sign in as them with `testAuthenticatorCode` and no mailbox. Part of the seed, after the accounts are made;
 * only where a test data reset is allowed (`testDataResetAllowed`: never production, never `index`, only the
 * development database), and only when the variable is set. Null when it did nothing.
 *
 * @example
 * await prepareTestAuthenticatorApplications(server, process.env);
 */
export async function prepareTestAuthenticatorApplications(
  server: AccountServer,
  environment: Environment,
): Promise<TestAuthenticatorPrepare | null> {
  if (!testDataResetAllowed(environment) || !environment.TEST_AUTHENTICATOR_SECRETS) return null;
  return prepareTestAuthenticators(server, readTestAuthenticatorSecrets(environment.TEST_AUTHENTICATOR_SECRETS));
}
