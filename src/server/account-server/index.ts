import { appendFile } from "node:fs/promises";
import { createDatabase } from "@sharadox/database-web-library/database";
import { ACCOUNT_SCHEMA } from "@sharadox/account-web-library/account-system-schema";
import { readDatabaseConfiguration } from "@sharadox/database-web-library/database-configuration";
import { createEmailSender } from "@sharadox/email-web-library/email-sender";
import { readEmailServerConfiguration } from "@sharadox/email-web-library/email-server-configuration";
import { inlineImage } from "@sharadox/email-web-library/inline-image";
import type { AccountServerDatabase } from "@sharadox/account-web-library/account-database/type";
import type { AccountServer } from "@sharadox/account-web-library/account-server/type";
import { prepareAccountSystem } from "@sharadox/account-web-library/account-prepare";
import { migrateAccountSystem } from "@sharadox/account-web-library/account-system-migrate";
import {
  amazonS3FileStorageFromEnvironment,
  fileStorageBranch,
} from "@sharadox/account-web-library/amazon-s3-file-storage";
import { createEmailChannel } from "@sharadox/account-web-library/email-channel";
import { DEFAULT_LANGUAGE } from "@sharadox/account-web-library/language";
import { createMemoryFileStorage } from "@sharadox/account-web-library/memory-file-storage";
import { passkeyRelyingParty } from "@sharadox/account-web-library/passkey-relying-party";
import { readFieldKeyring } from "@sharadox/field-encryption-web-library/field-keyring";
import type { PasskeyRelyingParty } from "@sharadox/account-web-library/passkey-relying-party/type";
import { ACCOUNT_APPLICATION } from "@sharadox/sharadox-web-library/content/account";
import { preparedRules } from "@sharadox/sharadox-web-library/content/account-rule";
import { SHARADOX_EMAIL } from "@sharadox/sharadox-web-library/content/email-design";
import { EMAIL_LOGO } from "@sharadox/sharadox-web-library/content/email-logo";
import { EMAIL_LOGO_DARK } from "@sharadox/sharadox-web-library/content/email-logo-dark";
import { SITE } from "@sharadox/sharadox-web-library/content/site";
import { siteAddress } from "@sharadox/sharadox-account-web-application/server/site-address";
import { productSiteOrigins } from "@sharadox/sharadox-account-web-application/server/company-origin";
import { PRODUCT_APPLICATIONS } from "@sharadox/sharadox-account-web-application/server/product-application";
import { prepareTestAuthenticatorApplications } from "@sharadox/sharadox-account-web-application/server/test-authenticator";
import { prepareTestApplicationSecretSeed } from "@sharadox/sharadox-account-web-application/server/test-application-secret";
import {
  TEST_ACCOUNTS,
  prepareTestAccountStates,
} from "@sharadox/sharadox-account-web-application/server/test-account";

type Environment = Record<string, string | undefined>;

/** The languages the site's Application speaks besides English (always spoken): `pt`. */
const SPOKEN_LANGUAGES = ACCOUNT_APPLICATION.languages.filter((language) => language !== DEFAULT_LANGUAGE);

// Kept on the global object: Next.js bundles pages and route handlers apart, and they must share one server (in the
// end-to-end tests, one database in memory).
const shared = globalThis as { accountServer?: Promise<AccountServer> };

/**
 * The account server, made once per server instance (see `startAccountServer`). A failed start is tried again on
 * the next request.
 *
 * @example
 * const { database } = await accountServer();
 */
export function accountServer(environment: Environment = process.env): Promise<AccountServer> {
  shared.accountServer ??= startAccountServer(environment).catch((error: unknown) => {
    shared.accountServer = undefined;
    throw error;
  });
  return shared.accountServer;
}

/** The owner's Name and Identifier (the company's content) with the Email the environment gives, if any. */
const ownerOf = (environment: Environment) => {
  const email = environment.ACCOUNT_OWNER_EMAIL?.trim();
  return email ? { ...ACCOUNT_APPLICATION.owner, email } : null;
};

/**
 * The address a branch's deployment of the account site answers on: production (`index`) on
 * account.sharadox.com, every other branch on `<branch>.account.sharadox.com`.
 *
 * @example
 * siteOrigin("development"); // "https://development.account.sharadox.com"
 */
export function siteOrigin(branch: string): string {
  return siteAddress({ branch, product: "account" });
}

/**
 * The relying party of the account site's passkeys at its origin: the registrable domain (`sharadox.com`, so a passkey
 * made here works on every product of the domain), the name authenticators show (Sharadox), and the origins allowed
 * to answer: this site's, then the products' on the same branch (`productSiteOrigins`), whose pages ask for the same
 * passkeys to open the account's keys. A local server (`http://localhost:<port>`) has no products.
 *
 * @example
 * siteRelyingParty("https://development.account.sharadox.com");
 * // { identifier: "sharadox.com", name: "Sharadox", origins: ["https://development.account.sharadox.com",
 * //   "https://development.calendar.sharadox.com", "https://development.credentials.sharadox.com"] }
 */
export function siteRelyingParty(accountOrigin: string): PasskeyRelyingParty {
  return passkeyRelyingParty({ address: accountOrigin, name: SITE.name, origins: productSiteOrigins(accountOrigin) });
}

/**
 * Sets the account system up (the library's `prepareAccountSystem`: the owner's account, the site's Application and
 * its Rules, on development branches the test accounts, and the products' sub-Applications, `PRODUCT_APPLICATIONS`,
 * whose Index Roles every account gets), then puts the test accounts in their states and, on the
 * development database, gives
 * them their Authenticator Applications (`prepareTestAuthenticatorApplications`) and the products' sub-Applications
 * their known secrets (`prepareTestApplicationSecretSeed`): the seed,
 * also put back after a test data reset (`resetTestData`). It never migrates: the build did (`pnpm database:migrate`,
 * src/script/database-migrate), before this deployment served anyone.
 *
 * @example
 * await prepareAccountServer(server, process.env);
 */
export async function prepareAccountServer(server: AccountServer, environment: Environment): Promise<void> {
  const prepared = await prepareAccountSystem(server, {
    owner: ownerOf(environment),
    rules: preparedRules(),
    previewAccounts: TEST_ACCOUNTS,
    subApplications: PRODUCT_APPLICATIONS,
  });
  if (!prepared) return;
  await prepareTestAccountStates(server, prepared);
  await prepareTestAuthenticatorApplications(server, environment);
  // After prepareAccountSystem set up the products' sub-Applications: their known secrets need them to exist.
  await prepareTestApplicationSecretSeed(server, environment);
}

/**
 * Makes the account server from the environment and sets the account system up (never migrating: the build did): Neon (`DATABASE_URL`), the
 * root secret `ACCOUNT_SECRET` (32 characters or more), the site's one sender for every automated email
 * (`EMAIL_SENDER_ADDRESS`, communications@web.sharadox.com, through Amazon SES as the site's role:
 * `EMAIL_SERVER_AMAZON_SES_ROLE`, `EMAIL_SERVER_AMAZON_SES_REGION`), files in S3 (`FILE_STORAGE_AMAZON_S3_*`, under
 * the branch Vercel built, `VERCEL_GIT_COMMIT_REF`), passkeys for the branch's origin and its products
 * (`siteRelyingParty`), and the site's Application owned by the account of
 * `ACCOUNT_OWNER_EMAIL` (left out: no Application yet), and the field keys that encrypt the personal columns
 * (`FIELD_ENCRYPTION_KEYS`, `FIELD_INDEX_KEY`: field-encryption-web-library's `readFieldKeyring`). `ACCOUNT_TEST_DATABASE=memory` starts the end-to-end tests'
 * server instead (never on Vercel).
 *
 * @example
 * const server = await startAccountServer(process.env);
 */
export async function startAccountServer(environment: Environment): Promise<AccountServer> {
  if (environment.ACCOUNT_TEST_DATABASE === "memory") return startForTests(environment);
  const secret = environment.ACCOUNT_SECRET ?? "";
  if (secret.length < 32) throw new Error("ACCOUNT_SECRET is missing or shorter than 32 characters");
  const address = environment.EMAIL_SENDER_ADDRESS?.trim();
  if (!address) throw new Error("EMAIL_SENDER_ADDRESS is missing");
  const branch = fileStorageBranch(environment);
  // The personal columns' field keys (FIELD_ENCRYPTION_KEYS, FIELD_INDEX_KEY): missing, the server doesn't start.
  const keyring = readFieldKeyring(environment);
  const server: AccountServer = {
    // The account system's own schema in the domain's database (sharadox-database; the main site has none).
    database: createDatabase<AccountServerDatabase>({
      ...readDatabaseConfiguration(environment),
      schema: ACCOUNT_SCHEMA,
    }),
    emailChannel: createEmailChannel({
      sender: createEmailSender(readEmailServerConfiguration(environment)),
      from: { name: SITE.name, address },
      design: SHARADOX_EMAIL,
      // The inactivity warning's link (and one-click unsubscribe) is /api/communication/disable: a POST works there
      // without a locale, and a GET goes on to the page in the visitor's language.
      siteAddress: `${siteOrigin(branch)}/api`,
      logos: [inlineImage("logo", EMAIL_LOGO), inlineImage("logo-dark", EMAIL_LOGO_DARK)],
    }),
    fileStorage: amazonS3FileStorageFromEnvironment(environment),
    secret,
    keyring,
    application: { identifier: ACCOUNT_APPLICATION.identifier, branch, languages: SPOKEN_LANGUAGES },
    relyingParty: siteRelyingParty(siteOrigin(branch)),
  };
  await prepareAccountServer(server, environment);
  return server;
}

/**
 * For end-to-end tests on this machine only: Postgres and files in memory, the test database's field keys
 * (`TEST_FIELD_KEYRING`), and every Email written as a JSON line to
 * `ACCOUNT_TEST_OUTBOX` instead of being sent (`{ to, code }` or `{ to, communication }`). Every test signs in from this
 * machine's one address, so the limits are wide (they are tested in the library) and the proof of work is light.
 */
async function startForTests(environment: Environment): Promise<AccountServer> {
  if (environment.VERCEL) throw new Error("the test database is never used on Vercel");
  const outbox = environment.ACCOUNT_TEST_OUTBOX;
  if (!outbox) throw new Error("ACCOUNT_TEST_OUTBOX is missing");
  const { createMemoryDatabase } = await import("@sharadox/database-web-library/memory-database");
  const { TEST_FIELD_KEYRING } = await import("@sharadox/account-web-library/test-database");
  const { database } = await createMemoryDatabase<AccountServerDatabase>();
  // A database made just now: its tables come here (deployed, the build makes them).
  await migrateAccountSystem(database, { keyring: TEST_FIELD_KEYRING });
  const write = (line: object) => appendFile(outbox, `${JSON.stringify(line)}\n`);
  const server: AccountServer = {
    database,
    emailChannel: {
      send: ({ address, code }) => write({ to: address, code }),
      communicate: ({ address, content }) => write({ to: address, communication: content.type }),
    },
    fileStorage: createMemoryFileStorage(),
    secret: "a-test-secret-that-never-leaves-this-machine",
    keyring: TEST_FIELD_KEYRING,
    application: {
      identifier: ACCOUNT_APPLICATION.identifier,
      branch: "development",
      languages: SPOKEN_LANGUAGES,
    },
    relyingParty: siteRelyingParty(`http://localhost:${environment.PORT ?? 3210}`),
    limits: {
      difficulty: 4,
      perAddress: { capacity: 1_000, refillPerSecond: 10 },
      verificationsPerAddress: { capacity: 1_000, refillPerSecond: 10 },
      applicationRequestsPerAddress: { capacity: 1_000, refillPerSecond: 10 },
    },
  };
  await prepareAccountServer(server, environment);
  return server;
}
