import type { Kysely } from "kysely";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createMemoryDatabase } from "@sharadox/database-web-library/memory-database";
import type { MemoryDatabase } from "@sharadox/database-web-library/memory-database/type";
import type { AccountServerDatabase } from "@sharadox/account-web-library/account-database/type";
import { accountMigrations } from "@sharadox/account-web-library/account-migration";
import { checkAccountSystemMigrations } from "@sharadox/account-web-library/account-system-migration-check";
import { migrateAccountSystem } from "@sharadox/account-web-library/account-system-migrate";
import { TEST_FIELD_KEYRING } from "@sharadox/account-web-library/test-database";
import { createFieldKey } from "@sharadox/field-encryption-web-library/field-keyring";
import {
  databaseEndpoint,
  directDatabaseAddress,
  migrateDeployDatabase,
  migrationModeOf,
} from "@sharadox/sharadox-account-web-application/script/database-migrate";

const opened = vi.hoisted(() => ({ addresses: [] as string[], schemas: [] as (string | undefined)[], destroyed: 0 }));
vi.mock("@sharadox/database-web-library/database", () => ({
  createDatabase: ({ connectionString, schema }: { connectionString: string; schema?: string }) => {
    opened.addresses.push(connectionString);
    opened.schemas.push(schema);
    return {
      destroy: async () => {
        opened.destroyed += 1;
      },
      // migrateAccountSystem works on one connection (Kysely's connection()).
      connection: () => ({
        execute: () => Promise.reject(new Error("unreachable in this test")),
      }),
    };
  },
}));

let memory: MemoryDatabase<AccountServerDatabase>;
let connected: string[];
let lines: string[];
beforeEach(async () => {
  memory = await createMemoryDatabase<AccountServerDatabase>();
  connected = [];
  lines = [];
});
afterEach(() => memory.close());

const POOLED = "postgresql://owner:password@ep-quiet-lake-a1b2c3-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require";
const DIRECT = "postgresql://owner:password@ep-quiet-lake-a1b2c3.us-east-1.aws.neon.tech/neondb?sslmode=require";
/** The field keys a deployment's environment holds (made here: never a real key). */
const KEYS = {
  FIELD_ENCRYPTION_KEYS: JSON.stringify([{ identifier: "test-one", key: createFieldKey() }]),
  FIELD_INDEX_KEY: createFieldKey(),
};
const run = (environment: Record<string, string | undefined>) =>
  migrateDeployDatabase(
    { ...KEYS, ...environment },
    {
      connect: (address) => {
        connected.push(address);
        return { database: memory.database as Kysely<unknown>, close: async () => {} };
      },
      log: (line) => lines.push(line),
    },
  );

test("index (production) and development migrate; every other branch (a feature preview) only looks; off Vercel nothing", () => {
  expect(migrationModeOf({ VERCEL: "1", VERCEL_GIT_COMMIT_REF: "index" })).toBe("migrate");
  expect(migrationModeOf({ VERCEL: "1", VERCEL_GIT_COMMIT_REF: "development" })).toBe("migrate");
  expect(migrationModeOf({ VERCEL: "1", VERCEL_GIT_COMMIT_REF: "paging.development" })).toBe("check");
  expect(migrationModeOf({})).toBe("skip");
  expect(() => migrationModeOf({ VERCEL: "1" })).toThrow("VERCEL_GIT_COMMIT_REF");
});

test("migrations go through the direct address, never Neon's pooler; the endpoint is named, never the address", () => {
  expect(directDatabaseAddress({ DATABASE_URL: POOLED })).toBe(DIRECT);
  expect(directDatabaseAddress({ DATABASE_URL: DIRECT })).toBe(DIRECT);
  expect(directDatabaseAddress({ DATABASE_URL: POOLED, DATABASE_URL_UNPOOLED: "postgres://u:p@elsewhere/db" })).toBe(
    "postgres://u:p@elsewhere/db",
  );
  expect(() => directDatabaseAddress({})).toThrow("DATABASE_URL is missing");
  expect(() => directDatabaseAddress({ DATABASE_URL: "mysql://u:p@host/db" })).toThrow("DATABASE_URL");
  expect(databaseEndpoint(POOLED)).toBe("ep-quiet-lake-a1b2c3");
  expect(databaseEndpoint(DIRECT)).toBe("ep-quiet-lake-a1b2c3");
});

test("development's build applies what is pending, then nothing on the next build", async () => {
  await run({ VERCEL: "1", VERCEL_GIT_COMMIT_REF: "development", DATABASE_URL: POOLED });
  expect(connected).toEqual([DIRECT]);
  expect(await checkAccountSystemMigrations(memory.database)).toEqual({ pending: [], unknown: [] });
  expect(lines[0]).toBe("database: ep-quiet-lake-a1b2c3 (branch development, migrate)");
  expect(lines).toContain(`applied account/${accountMigrations.at(-1)!.name}`);
  lines = [];
  await run({ VERCEL: "1", VERCEL_GIT_COMMIT_REF: "development", DATABASE_URL: POOLED });
  expect(lines).toEqual(["database: ep-quiet-lake-a1b2c3 (branch development, migrate)", "no migration pending"]);
  expect(lines.join("\n")).not.toContain("password");
});

test("a feature preview never migrates the shared database: it says what it would apply and what it doesn't know", async () => {
  await run({ VERCEL: "1", VERCEL_GIT_COMMIT_REF: "paging.development", DATABASE_URL: DIRECT });
  expect((await checkAccountSystemMigrations(memory.database)).unknown).toEqual([]);
  expect(await memory.database.introspection.getTables()).toEqual([]);
  expect(lines[0]).toBe("database: ep-quiet-lake-a1b2c3 (branch paging.development, check)");
  expect(lines).toContain(`pending (applied once merged into development): account/${accountMigrations[0]!.name}`);
  await migrateAccountSystem(memory.database, { keyring: TEST_FIELD_KEYRING });
  await memory.database
    .insertInto("account_migration" as never)
    .values({ name: "9999-newer", checksum: "x" } as never)
    .execute();
  lines = [];
  await run({ VERCEL: "1", VERCEL_GIT_COMMIT_REF: "paging.development", DATABASE_URL: DIRECT });
  expect(lines.slice(1)).toEqual([
    "no migration pending",
    "unknown to this branch (development is ahead of it): account/9999-newer",
  ]);
});

test("migrating needs the field keys (0020 encrypts the personal columns): without them the build fails, naming them", async () => {
  await expect(
    run({ VERCEL: "1", VERCEL_GIT_COMMIT_REF: "development", DATABASE_URL: DIRECT, FIELD_ENCRYPTION_KEYS: undefined }),
  ).rejects.toThrow("FIELD_ENCRYPTION_KEYS");
  expect(await memory.database.introspection.getTables()).toEqual([]);
  // Only looking needs none.
  await run({
    VERCEL: "1",
    VERCEL_GIT_COMMIT_REF: "paging.development",
    DATABASE_URL: DIRECT,
    FIELD_INDEX_KEY: undefined,
  });
  expect(lines[0]).toBe("database: ep-quiet-lake-a1b2c3 (branch paging.development, check)");
});

test("off Vercel (tests and CI use Postgres in memory) it connects to nothing", async () => {
  await run({ DATABASE_URL: DIRECT });
  expect(connected).toEqual([]);
  expect(lines).toEqual(["not a Vercel build: no database to migrate"]);
});

test("a failed migration fails the build", async () => {
  await migrateAccountSystem(memory.database, { keyring: TEST_FIELD_KEYRING });
  await memory.database
    .updateTable("account_migration" as never)
    .set({ checksum: "edited" } as never)
    .execute();
  await expect(run({ VERCEL: "1", VERCEL_GIT_COMMIT_REF: "index", DATABASE_URL: DIRECT })).rejects.toThrow(
    "changed after it was applied",
  );
});

test("by default it opens the direct address with Neon's driver, in the account schema, and closes it whatever happens", async () => {
  await expect(
    migrateDeployDatabase(
      { ...KEYS, VERCEL: "1", VERCEL_GIT_COMMIT_REF: "development", DATABASE_URL: POOLED },
      { log: () => {} },
    ),
  ).rejects.toThrow("unreachable");
  expect(opened).toEqual({ addresses: [DIRECT], schemas: ["account"], destroyed: 1 });
});
