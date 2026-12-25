import { expect, test } from "vitest";
import { OUTBOX } from "@sharadox/sharadox-account-web-application/test/outbox";

test("the outbox is a JSON-lines file among the test results", () => {
  expect(OUTBOX).toBe(`${process.cwd()}/test-results/outbox.jsonl`);
});
