import { expect, test } from "vitest";
import {
  EVERY_ACCOUNT_TAG,
  RULES_TAG,
  accountTag,
} from "@sharadox/sharadox-account-web-application/server/account-tag";

test("one tag per account, one for every account, one for the Rules", () => {
  expect(accountTag("a")).toBe("account:a");
  expect(new Set([accountTag("a"), EVERY_ACCOUNT_TAG, RULES_TAG]).size).toBe(3);
});
