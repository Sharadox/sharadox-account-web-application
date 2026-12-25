import type { OperationResult } from "@sharadox/sharadox-account-web-application/server/account-operation/type";

/**
 * A done operation with its data.
 *
 * @example
 * return done({ accesses });
 */
export function done(data: Record<string, unknown> = {}): OperationResult {
  return { status: "done", ...data };
}

/**
 * A refused operation: why, and when to try again.
 *
 * @example
 * return refused("rate-limit", 30);
 */
export function refused(reason: string, retryAfterSeconds?: number): OperationResult {
  return { status: "refused", reason, ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }) };
}

/**
 * An account library result with a flag (`{ created: true, … }` or `{ created: false, reason }`) as an operation's.
 *
 * @example
 * return fromFlag(await createApplication(database, { ownerAccountId, key }), "created");
 */
export function fromFlag(result: object, flag: string): OperationResult {
  const { [flag]: succeeded, ...data } = result as Record<string, unknown>;
  // Some results say only that nothing matched (`{ removed: false }`).
  if (!succeeded) return refused(String(data.reason ?? "none"), data.retryAfterSeconds as number | undefined);
  return done(data);
}

/**
 * An account library result with a status (`{ status: "sent", … }` or `{ status: "refused", reason }`) as an
 * operation's: done with the library's status as `outcome`, functions left out (`deliver` runs on the server).
 *
 * @example
 * return fromStatus(await startAuthentication(server, { identification }));
 */
export function fromStatus(result: { status: string } & Record<string, unknown>): OperationResult {
  const { status, ...data } = result;
  if (status === "refused") return refused(String(data.reason), data.retryAfterSeconds as number | undefined);
  const kept = Object.fromEntries(Object.entries(data).filter(([, value]) => typeof value !== "function"));
  return done({ outcome: status, ...kept });
}
