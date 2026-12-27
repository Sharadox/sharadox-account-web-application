import type { z } from "zod";
import type { Access } from "@sharadox/account-web-library/access-read/type";
import type { AccountServer } from "@sharadox/account-web-library/account-server/type";
import type { Way } from "@sharadox/account-web-library/way/type";
import type { AccountQuotaKind } from "@sharadox/sharadox-account-web-application/server/account-quota/type";

/** Who may call an operation: anyone, any Access, or an Access allowed one way of one of the account system's Actions. */
export type OperationAccess = "none" | "any" | { action: string; way: Way };

/** What an operation came to: done (with its data), or refused (why, and when to try again). */
export type OperationResult =
  ({ status: "done" } & Record<string, unknown>) | { status: "refused"; reason: string; retryAfterSeconds?: number };

/** Where an operation is called from: the server, the caller's Access (cookie or Bearer token) and request. */
export interface OperationContext {
  server: AccountServer;
  /** The Access making the call; null without one. */
  access: Access | null;
  /** The caller's IP address, from the platform. */
  clientAddress: string;
  /** The language Emails go out in (`en`, `pt`: the account's, or the page's for an Email without one). */
  language: string;
  /** Runs work after the answer is sent (Emails), so the answer's timing reveals nothing. */
  later: (task: () => Promise<void>) => void;
  /** The time of the call (milliseconds since 1970). */
  now: number;
}

/** What an operation's own code gets: the context, and the calling account (empty for `access: "none"`). */
export interface RunContext extends OperationContext {
  accountId: string;
}

/** One thing a person (or an agent with an Access) can do with the account system. */
export interface AccountOperation<Input = unknown> {
  /** Its name, object then verb (`account-name-set`): the server actions call it, and the API document's operationId. */
  name: string;
  /** Where the API calls it: `POST /api/account/<path>`, the object's path then the verb (`name/set`, `avatar/delete`). */
  path: string;
  /** What it does, in English, for the API document. */
  summary: string;
  access: OperationAccess;
  /** Its input, checked (with sizes capped) before anything runs. */
  input: z.ZodType<Input>;
  /**
   * It creates rows: the caller's proof of work (`solution`) when `proof`, the rate limits of row creation (per
   * account and per address), and the account's quota of that kind of row, all before it runs.
   */
  creates?: { proof: boolean; quota?: AccountQuotaKind };
  /**
   * It runs its own transaction on the database (account-web-library's passkey registration, account key setup and
   * passkey wrap call `database.transaction()`, which a transaction can't): run outside the caller's acting transaction,
   * so its rows record no Application Account, as the library's key routes do. Until the library runs them in the
   * caller's transaction (`inTransaction`).
   */
  ownTransaction?: true;
  /** What it changes: the calling account's cached data, or every account's (another account's too). */
  changes?: "account" | "everyone";
  run: (context: RunContext, input: Input) => Promise<OperationResult>;
}

/** Any account operation, whatever its input (for lists of them). */
export type SomeAccountOperation = Omit<AccountOperation, "run"> & {
  run: (context: RunContext, input: never) => Promise<OperationResult>;
};
