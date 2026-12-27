import type { Kysely } from "kysely";
import { createDatabase } from "@sharadox/database-web-library/database";
import { ACCOUNT_SCHEMA } from "@sharadox/account-web-library/account-system-schema";
import { checkAccountSystemMigrations } from "@sharadox/account-web-library/account-system-migration-check";
import { migrateAccountSystem } from "@sharadox/account-web-library/account-system-migrate";
import { readFieldKeyring } from "@sharadox/field-encryption-web-library/field-keyring";

type Environment = Record<string, string | undefined>;

/** What a build does with the database: migrate it, only look at it (a feature preview), or nothing (off Vercel). */
export type MigrationMode = "migrate" | "check" | "skip";

/** The branches whose builds migrate their database: production (`index`) and `development`. */
const MIGRATING_BRANCHES = new Set(["index", "development"]);

/**
 * What this build does with the database. Production (`index`) and `development` migrate their own database. Every
 * other branch is a feature preview on the shared development database: it only looks, so a branch not merged yet
 * (whose migration may still change) never writes the schema development and the other previews run on. Off Vercel
 * (tests, CI) there is no database: nothing.
 *
 * @example
 * migrationModeOf({ VERCEL: "1", VERCEL_GIT_COMMIT_REF: "development" }); // "migrate"
 */
export function migrationModeOf(environment: Environment): MigrationMode {
  if (!environment.VERCEL) return "skip";
  const branch = environment.VERCEL_GIT_COMMIT_REF;
  if (!branch) throw new Error("VERCEL_GIT_COMMIT_REF is missing");
  return MIGRATING_BRANCHES.has(branch) ? "migrate" : "check";
}

/**
 * The database's direct address, for migrations: `DATABASE_URL_UNPOOLED` when set, else `DATABASE_URL` with Neon's
 * pooler left out of its host (`ep-…-pooler.` → `ep-….`). Migrations need one real session (their transaction and
 * advisory lock), never a connection pooler's. Throws naming the variable, never its value.
 *
 * @example
 * directDatabaseAddress(process.env); // "postgresql://…@ep-quiet-lake-a1b2c3.us-east-1.aws.neon.tech/neondb"
 */
export function directDatabaseAddress(environment: Environment): string {
  if (environment.DATABASE_URL_UNPOOLED) return environment.DATABASE_URL_UNPOOLED;
  const address = environment.DATABASE_URL;
  if (!address) throw new Error("DATABASE_URL is missing");
  if (!/^postgres(?:ql)?:\/\//.test(address)) throw new Error("DATABASE_URL must be a postgres:// address");
  const url = new URL(address);
  url.hostname = url.hostname.replace(/^([^.]+)-pooler\./, "$1.");
  return url.toString();
}

/**
 * The database's endpoint (its host's first label, Neon's endpoint id, without `-pooler`): which database a build
 * reaches, safe to log (the address holds the password).
 *
 * @example
 * databaseEndpoint(address); // "ep-quiet-lake-a1b2c3"
 */
export const databaseEndpoint = (address: string): string =>
  new URL(address).hostname.split(".")[0]!.replace(/-pooler$/, "");

/** How `migrateDeployDatabase` reaches the database and says what it did (both replaced in tests). */
export interface DeployDatabaseOptions {
  /** Opens the database and says how to close it. */
  connect?: (address: string) => { database: Kysely<unknown>; close: () => Promise<void> };
  log?: (line: string) => void;
}

/** The database through Neon's driver, in the account system's schema, closed with its pool. */
const openDatabase = (address: string) => {
  const database = createDatabase<unknown>({ connectionString: address, schema: ACCOUNT_SCHEMA });
  return { database, close: () => database.destroy() };
};

/**
 * The build's database step, run after the build succeeded and before the deployment serves anyone (Vercel's
 * buildCommand: a failure here fails the deployment). Production and development apply the account system's pending
 * migrations (`migrateAccountSystem` with the field keys, `FIELD_ENCRYPTION_KEYS` and `FIELD_INDEX_KEY`, behind its
 * lock, on the direct address); a feature preview only says what it
 * would apply and what the database has that it doesn't know; off Vercel, nothing. The running site never migrates.
 *
 * @example
 * await migrateDeployDatabase(process.env);
 */
export async function migrateDeployDatabase(
  environment: Environment,
  { connect = openDatabase, log = console.log }: DeployDatabaseOptions = {},
): Promise<void> {
  const mode = migrationModeOf(environment);
  if (mode === "skip") return log("not a Vercel build: no database to migrate");
  // Migrating needs the field keys (0020-field-encryption encrypts the personal columns): without them the build fails
  // before connecting, naming the missing variable, never a value. Only looking (a feature preview) needs none.
  const keyring = mode === "migrate" ? readFieldKeyring(environment) : undefined;
  const address = directDatabaseAddress(environment);
  log(`database: ${databaseEndpoint(address)} (branch ${environment.VERCEL_GIT_COMMIT_REF}, ${mode})`);
  const { database, close } = connect(address);
  try {
    if (mode === "migrate") {
      const applied = await migrateAccountSystem(database, { keyring: keyring! });
      if (applied.length === 0) log("no migration pending");
      for (const name of applied) log(`applied ${name}`);
      return;
    }
    const { pending, unknown } = await checkAccountSystemMigrations(database);
    if (pending.length === 0) log("no migration pending");
    for (const name of pending) log(`pending (applied once merged into development): ${name}`);
    for (const name of unknown) log(`unknown to this branch (development is ahead of it): ${name}`);
  } finally {
    await close();
  }
}
