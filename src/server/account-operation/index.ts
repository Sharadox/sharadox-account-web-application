import type { Kysely } from "kysely";
import type { AccountDatabase } from "@sharadox/account-web-library/account-database/type";
import type { AccountServer } from "@sharadox/account-web-library/account-server/type";
import { asActor } from "@sharadox/account-web-library/actor";
import { may } from "@sharadox/account-web-library/authorization-check";
import { PageInputError } from "@sharadox/account-web-library/page";
import { deriveSecret } from "@sharadox/account-web-library/secret-derive";
import { addressGroup } from "@sharadox/protection-web-library/address-group";
import { limitRate } from "@sharadox/protection-web-library/rate-limit";
import { redeemSolution } from "@sharadox/protection-web-library/solution-redeem";
import type { Solution } from "@sharadox/protection-web-library/proof-of-work/type";
import { withinQuota } from "@sharadox/sharadox-account-web-application/server/account-quota";
import { refused } from "@sharadox/sharadox-account-web-application/server/operation-result";
import type {
  AccountOperation,
  OperationContext,
  OperationResult,
  SomeAccountOperation,
} from "@sharadox/sharadox-account-web-application/server/account-operation/type";

/** How many rows one account may create in an hour, and one address group (an IPv4 address, an IPv6 /64). */
export const ROW_CREATION_LIMITS = {
  perAccount: { capacity: 30, refillPerSecond: 30 / 3_600 },
  perAddress: { capacity: 60, refillPerSecond: 60 / 3_600 },
} as const;

/** What running an operation came to, and what it changed (for the caller to refresh its caches). */
export interface OperationOutcome {
  result: OperationResult;
  changes?: "account" | "everyone";
}

/**
 * Runs one of the account operations for a caller, checking everything first, in order: the input (sizes capped), the
 * Access (and that it may do the operation's Action in its way: `may`, where a Role's Prohibition, such as the Ban
 * Role's, beats any Permission, and a way that needs it asks for a recent Authentication), then, for operations that
 * create rows, the proof of work, the rate limits of row creation and the account's quota. Nothing runs unless all of
 * it passes. A list's cursor made by another list is refused as `input` too. With an Access, the operation runs acting as the caller's Application Account (`asActor`), so every row
 * it makes or changes records who did it (but an operation that runs its own transaction, `ownTransaction`).
 *
 * @example
 * const { result, changes } = await runAccountOperation(ACCOUNT_OPERATIONS, "account-name-set", { name }, context);
 */
export async function runAccountOperation(
  operations: readonly SomeAccountOperation[],
  name: string,
  input: unknown,
  context: OperationContext,
): Promise<OperationOutcome> {
  const operation = operations.find((candidate) => candidate.name === name) as AccountOperation | undefined;
  if (!operation) return { result: refused("operation") };
  const parsed = operation.input.safeParse(input ?? {});
  if (!parsed.success) return { result: refused("input") };
  const { server, access, now } = context;
  if (operation.access !== "none") {
    if (!access) return { result: refused("access") };
    if (operation.access !== "any") {
      const answer = await may(server.database, {
        access,
        applicationIdentifier: server.application.identifier,
        actionIdentifier: operation.access.action,
        way: operation.access.way,
        now,
      });
      if (!answer.allowed) return { result: refused(answer.reason) };
    }
  }
  const accountId = access?.accountId ?? "";
  if (operation.creates) {
    const blocked = await checkRowCreate(operation.creates, parsed.data, context, accountId);
    if (blocked) return { result: blocked };
  }
  let result: OperationResult;
  try {
    result =
      access && !operation.ownTransaction
        ? await acting(server, access, (actingServer) =>
            operation.run({ ...context, server: actingServer, accountId }, parsed.data),
          )
        : await operation.run({ ...context, accountId }, parsed.data);
  } catch (error) {
    // A cursor shaped right but made by another list.
    if (error instanceof PageInputError) return { result: refused("input") };
    throw error;
  }
  return { result, ...(operation.changes && result.status === "done" ? { changes: operation.changes } : {}) };
}

/**
 * Runs `work` in a transaction acting as the Access's account's Application Account (`asActor`): the server it gets
 * uses that transaction while it runs, and the real database afterwards (work sent `later`, such as Emails and the
 * bell, runs after the transaction ends, as the system).
 */
async function acting<Result>(
  server: AccountServer,
  access: NonNullable<OperationContext["access"]>,
  work: (server: AccountServer) => Promise<Result>,
): Promise<Result> {
  let transaction: Kysely<AccountDatabase> | undefined;
  const actingServer = { ...server };
  Object.defineProperty(actingServer, "database", { get: () => transaction ?? server.database, enumerable: true });
  try {
    return await asActor(
      server.database,
      { accountId: access.accountId, applicationId: access.applicationId },
      (database) => {
        transaction = database;
        return work(actingServer);
      },
    );
  } finally {
    transaction = undefined;
  }
}

/** The checks before a row is created; the refusal, or undefined when it may go ahead. */
async function checkRowCreate(
  creates: NonNullable<AccountOperation["creates"]>,
  input: unknown,
  { server, clientAddress, now }: OperationContext,
  accountId: string,
): Promise<OperationResult | undefined> {
  if (creates.proof) {
    const solution = (input as { solution?: Solution }).solution;
    if (!solution) return refused("proof");
    const proof = await redeemSolution(server.database, solution, {
      secret: deriveSecret(server.secret, "proof-of-work"),
      now,
    });
    if (!proof.valid) return refused("proof");
  }
  const rate = await limitRate(
    server.database,
    [
      ...(accountId ? [{ key: `row-creation:account:${accountId}`, rule: ROW_CREATION_LIMITS.perAccount }] : []),
      { key: `row-creation:address:${addressGroup(clientAddress)}`, rule: ROW_CREATION_LIMITS.perAddress },
    ],
    { secret: deriveSecret(server.secret, "rate-limit"), now },
  );
  if (!rate.allowed) return refused("rate-limit", rate.retryAfterSeconds);
  if (creates.quota && accountId && !(await withinQuota(server.database, { accountId, kind: creates.quota })))
    return refused("quota");
  return undefined;
}
