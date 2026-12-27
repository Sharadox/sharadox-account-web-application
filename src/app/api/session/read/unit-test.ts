// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("@sharadox/sharadox-account-web-application/server/session", () => ({
  readSession: async () => ({ accounts: null, unread: 0 }),
}));
const { GET } = await import("@sharadox/sharadox-account-web-application/app/api/session/read/route");

const ADDRESS = "https://development.account.sharadox.com/api/session/read";
const read = (origin: string) => GET(new Request(ADDRESS, { headers: { origin } }));

beforeEach(() => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "development");
});
afterEach(() => vi.unstubAllEnvs());

test("the domain's products on the same branch read the session with CORS: Calendar and Credentials", async () => {
  for (const origin of ["https://development.calendar.sharadox.com", "https://development.credentials.sharadox.com"]) {
    const answer = await read(origin);
    expect(answer.status, origin).toBe(200);
    expect(answer.headers.get("access-control-allow-origin"), origin).toBe(origin);
    expect(answer.headers.get("access-control-allow-credentials"), origin).toBe("true");
  }
});

test("a product of another branch or production, or a foreign site, gets no CORS", async () => {
  for (const origin of [
    "https://calendar.sharadox.com",
    "https://credentials.sharadox.com",
    "https://other.development.credentials.sharadox.com",
    "https://development.credentials.elsewhere.example",
  ])
    expect((await read(origin)).headers.get("access-control-allow-origin"), origin).toBeNull();
});
