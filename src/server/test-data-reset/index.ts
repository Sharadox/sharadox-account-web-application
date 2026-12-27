import { decryptIdentifierValue } from "@sharadox/account-web-library/identifier-value-field";
import { revalidateTag } from "next/cache";
import { resetAccountSystem } from "@sharadox/account-web-library/account-system-reset";
import { forgetEveryAccessToken } from "@sharadox/sharadox-account-web-application/server/access-cookie";
import { EVERY_ACCOUNT_TAG, RULES_TAG } from "@sharadox/sharadox-account-web-application/server/account-tag";
import { accountServer, prepareAccountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import { testDataResetAllowed } from "@sharadox/sharadox-account-web-application/server/test-data-allowed";
import type { TestDataReset } from "@sharadox/sharadox-account-web-application/server/test-data-reset/type";

type Environment = Record<string, string | undefined>;

// Kept here for the modules that import them from the reset; the check lives in its own module.
export {
  DEVELOPMENT_DATABASE_ENDPOINT,
  databaseEndpoint,
  testDataResetAllowed,
} from "@sharadox/sharadox-account-web-application/server/test-data-allowed";

/**
 * Resets the test data of a development deployment, for testers to start again: refused unless
 * `testDataResetAllowed`; then the account library's `resetAccountSystem` (every file's object first, then every row
 * but the migrations' defaults) and the site's preparation again (`prepareAccountServer`: the owner, the
 * Application, its Rules, the test accounts and their Bans and Punishment Review). Every Access is gone with it: the
 * caller clears the cache and this browser's cookies. Answers the Identifiers of the accounts back.
 *
 * @example
 * const reset = await resetTestData();
 */
export async function resetTestData(environment: Environment = process.env): Promise<TestDataReset> {
  if (!testDataResetAllowed(environment)) return { status: "refused", reason: "environment" };
  const server = await accountServer(environment);
  const reset = await resetAccountSystem(server);
  if (!reset.reset) return { status: "refused", reason: reset.reason };
  await prepareAccountServer(server, environment);
  const accounts = await server.database
    .selectFrom("account_identifier")
    .innerJoin("identifier", "identifier.id", "account_identifier.identifier_id")
    .select("identifier.value_ciphertext")
    .orderBy("account_identifier.created_at")
    .execute();
  // Identifiers are encrypted on the server: each is opened with the server's field keys.
  return {
    status: "done",
    accounts: await Promise.all(
      accounts.map(({ value_ciphertext }) => decryptIdentifierValue(server.keyring, value_ciphertext)),
    ),
  };
}

/**
 * The reset route's answer (`POST /api/test-data/reset`, from the Reset Test Data button and `sharadox
 * test-data-reset`): `resetTestData`, then, once done, every cached account read cleared and the caller's browser
 * signed out (every Access is gone anyway); 200 with the accounts back, or 403 with why not.
 *
 * @example
 * export const POST = () => respondTestDataReset();
 */
export async function respondTestDataReset(environment: Environment = process.env): Promise<Response> {
  const reset = await resetTestData(environment);
  if (reset.status === "done") {
    revalidateTag(EVERY_ACCOUNT_TAG, { expire: 0 });
    revalidateTag(RULES_TAG, { expire: 0 });
    await forgetEveryAccessToken();
  }
  return Response.json(reset, {
    status: reset.status === "done" ? 200 : 403,
    headers: { "cache-control": "no-store" },
  });
}
