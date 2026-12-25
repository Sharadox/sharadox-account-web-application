import { expect, test } from "vitest";
import {
  done,
  fromFlag,
  fromStatus,
  refused,
} from "@sharadox/sharadox-account-web-application/server/operation-result";

test("done and refused", () => {
  expect(done({ a: 1 })).toEqual({ status: "done", a: 1 });
  expect(done()).toEqual({ status: "done" });
  expect(refused("quota")).toEqual({ status: "refused", reason: "quota" });
  expect(refused("rate-limit", 30)).toEqual({ status: "refused", reason: "rate-limit", retryAfterSeconds: 30 });
});

test("a library's flag result: its data when true, its reason when false", () => {
  expect(fromFlag({ created: true, applicationId: "x" }, "created")).toEqual({ status: "done", applicationId: "x" });
  expect(fromFlag({ created: false, reason: "key-taken" }, "created")).toEqual({
    status: "refused",
    reason: "key-taken",
  });
  expect(fromFlag({ removed: false }, "removed")).toEqual({ status: "refused", reason: "none" });
  expect(fromFlag({ added: false, reason: "rate-limit", retryAfterSeconds: 5 }, "added")).toEqual({
    status: "refused",
    reason: "rate-limit",
    retryAfterSeconds: 5,
  });
});

test("a library's status result: refused stays, anything else is done with its outcome, never a function", () => {
  expect(fromStatus({ status: "refused", reason: "ticket" })).toEqual({ status: "refused", reason: "ticket" });
  expect(fromStatus({ status: "refused", reason: "too-soon", retryAfterSeconds: 12, resendAt: new Date(0) })).toEqual({
    status: "refused",
    reason: "too-soon",
    retryAfterSeconds: 12,
  });
  expect(fromStatus({ status: "sent", view: { step: "methods" }, deliver: async () => {} })).toEqual({
    status: "done",
    outcome: "sent",
    view: { step: "methods" },
  });
});
