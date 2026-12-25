import { beforeEach, expect, test, vi } from "vitest";

const calls = vi.hoisted(() => ({ update: [] as string[], revalidate: [] as unknown[][], inAction: true }));
vi.mock("next/cache", () => ({
  updateTag: (tag: string) => {
    if (!calls.inAction) throw new Error("updateTag can only be called from within a Server Action.");
    calls.update.push(tag);
  },
  revalidateTag: (...parameters: unknown[]) => void calls.revalidate.push(parameters),
}));
const { expireTag } = await import("@sharadox/sharadox-account-web-application/server/tag-expire");

beforeEach(() => {
  calls.update = [];
  calls.revalidate = [];
});

test("in a server action, the change shows at once to whoever made it (updateTag)", () => {
  calls.inAction = true;
  expireTag("account-a");
  expect(calls.update).toEqual(["account-a"]);
  expect(calls.revalidate).toEqual([]);
});

test("in a route handler (the session routes), the tag expires at once instead (revalidateTag)", () => {
  calls.inAction = false;
  expireTag("account-a");
  expect(calls.update).toEqual([]);
  expect(calls.revalidate).toEqual([["account-a", { expire: 0 }]]);
});
