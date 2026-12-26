import { expect, test } from "vitest";
import {
  DEVELOPMENT_DATABASE_ENDPOINT,
  databaseEndpoint,
  testDataResetAllowed,
} from "@sharadox/sharadox-account-web-application/server/test-data-allowed";

const development = `postgresql://user:password@${DEVELOPMENT_DATABASE_ENDPOINT}-pooler.c-2.us-east-1.aws.neon.tech/neondb`;
const production = "postgresql://user:password@ep-curly-grass-bl2ey2x1-pooler.c-2.us-east-1.aws.neon.tech/neondb";
const deployed = {
  VERCEL: "1",
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "development",
  DATABASE_URL: development,
};

test("a database address's Neon endpoint, the pooler's too; anything else is none", () => {
  expect(databaseEndpoint(development)).toBe(DEVELOPMENT_DATABASE_ENDPOINT);
  expect(
    databaseEndpoint(`postgresql://user:password@${DEVELOPMENT_DATABASE_ENDPOINT}.us-east-1.aws.neon.tech/neondb`),
  ).toBe(DEVELOPMENT_DATABASE_ENDPOINT);
  expect(databaseEndpoint("postgresql://user:password@localhost/neondb")).toBeUndefined();
  expect(databaseEndpoint("not an address")).toBeUndefined();
  expect(databaseEndpoint(undefined)).toBeUndefined();
});

test("only a development deployment on the development database, or the end-to-end tests' database on this machine", () => {
  expect(testDataResetAllowed(deployed)).toBe(true);
  expect(testDataResetAllowed({ ...deployed, VERCEL_GIT_COMMIT_REF: "shop.development" })).toBe(true);
  expect(testDataResetAllowed({ ...deployed, VERCEL_ENV: "production" })).toBe(false);
  expect(testDataResetAllowed({ ...deployed, VERCEL_GIT_COMMIT_REF: "index" })).toBe(false);
  expect(testDataResetAllowed({ ...deployed, VERCEL_GIT_COMMIT_REF: undefined })).toBe(false);
  expect(testDataResetAllowed({ ...deployed, DATABASE_URL: production })).toBe(false);
  expect(testDataResetAllowed({ ...deployed, DATABASE_URL: undefined })).toBe(false);
  expect(testDataResetAllowed({ ACCOUNT_TEST_DATABASE: "memory" })).toBe(true);
  expect(testDataResetAllowed({ ...deployed, ACCOUNT_TEST_DATABASE: "memory" })).toBe(false);
  expect(testDataResetAllowed({})).toBe(false);
});

test("the development endpoint is sharadox-database's development branch, never its index", () => {
  expect(DEVELOPMENT_DATABASE_ENDPOINT).toBe("ep-old-haze-blaai7jm");
  expect(databaseEndpoint(production)).toBe("ep-curly-grass-bl2ey2x1");
  expect(testDataResetAllowed({ VERCEL_GIT_COMMIT_REF: "development", DATABASE_URL: production })).toBe(false);
});
