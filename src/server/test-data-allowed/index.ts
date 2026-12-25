type Environment = Record<string, string | undefined>;

/**
 * The Neon endpoint of the development database (project sharadox-database, branch `development`): the only one a
 * reset may touch. A placeholder until the project exists: no real address matches it, so every reset is refused.
 */
export const DEVELOPMENT_DATABASE_ENDPOINT = "ep-sharadox-development-placeholder";

/**
 * The Neon endpoint a database address reaches (`ep-…`, the pooler's too), or undefined for anything else.
 *
 * @example
 * databaseEndpoint("postgresql://user:password@ep-soft-recipe-bbvfxrya-pooler.c-2.us-east-1.aws.neon.tech/neondb"); // "ep-soft-recipe-bbvfxrya"
 */
export function databaseEndpoint(address: string | undefined): string | undefined {
  try {
    const host = new URL(address ?? "").hostname.split(".")[0]!;
    return /^ep-[a-z0-9-]+$/.test(host) ? host.replace(/-pooler$/, "") : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Whether this deployment may reset its test data (and seed what only test accounts get, `prepareTestAuthenticatorApplications`): never production (`VERCEL_ENV`), never the `index` branch, and
 * only on the development database (`DEVELOPMENT_DATABASE_ENDPOINT`); on this machine, only the end-to-end tests'
 * database in memory. The Reset Test Data button shows only where this is true, and the reset checks it again.
 *
 * @example
 * if (testDataResetAllowed()) return <TestDataResetCard … />;
 */
export function testDataResetAllowed(environment: Environment = process.env): boolean {
  if (environment.ACCOUNT_TEST_DATABASE === "memory") return !environment.VERCEL;
  if (environment.VERCEL_ENV === "production") return false;
  const branch = environment.FILE_STORAGE_BRANCH || environment.VERCEL_GIT_COMMIT_REF;
  if (!branch || branch === "index") return false;
  return databaseEndpoint(environment.DATABASE_URL) === DEVELOPMENT_DATABASE_ENDPOINT;
}
