import { mkdtemp, readFile } from "node:fs/promises";
import { serverLanguages } from "@sharadox/account-web-library/account-language";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql, type Kysely } from "kysely";
import { expect, test, vi } from "vitest";
import { migrateAccountSystem } from "@sharadox/account-web-library/account-system-migrate";
import { createMemoryDatabase } from "@sharadox/database-web-library/memory-database";

const created = vi.hoisted(() => ({
  connectionStrings: [] as string[],
  schemas: [] as (string | undefined)[],
  senders: [] as unknown[],
}));
vi.mock("@sharadox/database-web-library/database", async () => ({
  createDatabase: ({ connectionString, schema }: { connectionString: string; schema?: string }) => {
    created.connectionStrings.push(connectionString);
    created.schemas.push(schema);
    return shared.database;
  },
}));
vi.mock("@sharadox/email-web-library/email-sender", () => ({
  createEmailSender: (configuration: unknown) => {
    created.senders.push(configuration);
    return { send: async () => {} };
  },
}));
const shared = vi.hoisted(() => ({ database: undefined as unknown }));
shared.database = (await createMemoryDatabase()).database;

const { accountServer, siteOrigin, startAccountServer } =
  await import("@sharadox/sharadox-account-web-application/server/account-server");

const deployed = {
  DATABASE_URL: "postgres://user:password@example.com/database",
  ACCOUNT_SECRET: "a-root-secret-of-at-least-thirty-two-characters",
  EMAIL_SERVER_AMAZON_SES_ROLE: "arn:aws:iam::123456789012:role/sharadox/ses/sharadox-web-application-email-sending",
  EMAIL_SERVER_AMAZON_SES_REGION: "us-east-1",
  EMAIL_SENDER_ADDRESS: "communications@web.sharadox.com",
  FILE_STORAGE_AMAZON_S3_BUCKET: "sharadox-web-application",
  FILE_STORAGE_AMAZON_S3_REGION: "us-east-1",
  FILE_STORAGE_AMAZON_S3_ROLE: "arn:aws:iam::123456789012:role/sharadox/storage/files",
  VERCEL_GIT_COMMIT_REF: "development",
  ACCOUNT_OWNER_EMAIL: "administration@sharadox.com",
};

test("deployed, the server never migrates (the build does): on a database without its tables it doesn't start", async () => {
  await expect(startAccountServer(deployed)).rejects.toThrow();
  const { rows } = await sql`select to_regclass('account_migration') as found`.execute(
    shared.database as Kysely<unknown>,
  );
  expect(rows).toEqual([{ found: null }]);
  await migrateAccountSystem(shared.database as Kysely<unknown>);
});

test("deployed: Neon, the site's one sender through Amazon SES, S3 files under the branch, the Application and test accounts", async () => {
  const server = await startAccountServer(deployed);
  expect(created.connectionStrings).toEqual([deployed.DATABASE_URL, deployed.DATABASE_URL]);
  // The account system's own schema in the domain's database (sharadox-database; the main site has none).
  expect(created.schemas).toEqual(["account", "account"]);
  expect(created.senders.at(-1)).toEqual(expect.objectContaining({ kind: "amazon-ses", region: "us-east-1" }));
  expect(server.application).toEqual({
    identifier: "sharadox-web-application",
    branch: "development",
    languages: ["pt"],
  });
  expect(await serverLanguages(server)).toEqual(["en", "pt"]);
  expect(server.secret).toBe(deployed.ACCOUNT_SECRET);
  const application = await server.database
    .selectFrom("application")
    .select("identifier")
    .where("identifier", "=", "sharadox-web-application")
    .executeTakeFirst();
  expect(application).toBeTruthy();
  const testAccount = await server.database
    .selectFrom("identifier")
    .select("value")
    .where("value", "=", "test-permanent-ban")
    .executeTakeFirst();
  expect(testAccount).toBeTruthy();
});

test("the site's address per branch", () => {
  expect(siteOrigin("index")).toBe("https://account.sharadox.com");
  expect(siteOrigin("development")).toBe("https://development.account.sharadox.com");
  expect(siteOrigin("avatar.development")).toBe("https://avatar.development.account.sharadox.com");
});

test("what's missing is named, and the test database never runs on Vercel", async () => {
  await expect(startAccountServer({ ...deployed, ACCOUNT_SECRET: "" })).rejects.toThrow("ACCOUNT_SECRET");
  await expect(startAccountServer({ ...deployed, ACCOUNT_SECRET: undefined })).rejects.toThrow("ACCOUNT_SECRET");
  await expect(startAccountServer({ ...deployed, ACCOUNT_SECRET: "short" })).rejects.toThrow("ACCOUNT_SECRET");
  await expect(startAccountServer({ ...deployed, EMAIL_SENDER_ADDRESS: undefined })).rejects.toThrow(
    "EMAIL_SENDER_ADDRESS",
  );
  await expect(startAccountServer({ ...deployed, VERCEL_GIT_COMMIT_REF: undefined })).rejects.toThrow(
    "VERCEL_GIT_COMMIT_REF",
  );
  await expect(startAccountServer({ ACCOUNT_TEST_DATABASE: "memory", VERCEL: "1" })).rejects.toThrow("Vercel");
  await expect(startAccountServer({ ACCOUNT_TEST_DATABASE: "memory" })).rejects.toThrow("ACCOUNT_TEST_OUTBOX");
});

test("for end-to-end tests: Postgres in memory, files in memory, and codes written to the outbox", async () => {
  const outbox = join(await mkdtemp(join(tmpdir(), "outbox-")), "outbox.jsonl");
  const server = await startAccountServer({
    ACCOUNT_TEST_DATABASE: "memory",
    ACCOUNT_TEST_OUTBOX: outbox,
    ACCOUNT_OWNER_EMAIL: "administration@sharadox.com",
  });
  expect(server.application.branch).toBe("development");
  expect(server.application.languages).toEqual(["pt"]);
  await server.emailChannel.send({ address: "ana@example.com", code: "123456", language: "en", expiresAt: new Date() });
  await server.emailChannel.communicate({
    address: "ana@example.com",
    language: "en",
    content: { type: "contact-added", address: "b@example.com" },
  });
  const lines = (await readFile(outbox, "utf8"))
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  expect(lines).toEqual([
    { to: "ana@example.com", code: "123456" },
    { to: "ana@example.com", communication: "contact-added" },
  ]);
  // Without an owner's Email, only the tables: the site's Application waits for its owner.
  const ownerless = await startAccountServer({ ACCOUNT_TEST_DATABASE: "memory", ACCOUNT_TEST_OUTBOX: outbox });
  expect(await ownerless.database.selectFrom("application").select("id").execute()).toEqual([]);
});

test("one server per instance: a failed start is tried again on the next request", async () => {
  const environment = { ...deployed, ACCOUNT_SECRET: "" };
  await expect(accountServer(environment)).rejects.toThrow("ACCOUNT_SECRET");
  const server = await accountServer(deployed);
  expect(await accountServer(deployed)).toBe(server);
});
