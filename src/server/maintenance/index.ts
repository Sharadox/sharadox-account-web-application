import { timingSafeEqual } from "node:crypto";
import { runAccountMaintenance } from "@sharadox/account-web-library/account-maintenance";
import type { AccountMaintenanceReport } from "@sharadox/account-web-library/account-maintenance/type";
import type { AccountServer } from "@sharadox/account-web-library/account-server/type";
import { deleteBranchFiles } from "@sharadox/account-web-library/branch-file-delete";

/** What the daily routine did, step by step. */
export interface MaintenanceReport {
  /** The account system's cleanup (`runAccountMaintenance`). */
  account: AccountMaintenanceReport;
}

/** How the maintenance requests are answered: the account server and the environment's `CRON_SECRET`. */
export interface MaintenanceOptions {
  server: AccountServer;
  secret: string | undefined;
}

const NO_STORE = { "cache-control": "no-store" } as const;

/**
 * Whether a request is the site's own maintenance (the daily GitHub workflow, or the one that runs when a branch is
 * deleted): it sends `Authorization: Bearer <CRON_SECRET>` of this environment. Compared in constant time; without a
 * secret configured, nothing is.
 *
 * @example
 * if (!authorizedMaintenance(request, process.env.CRON_SECRET)) return new Response(null, { status: 401 });
 */
export function authorizedMaintenance(request: Request, secret: string | undefined): boolean {
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/**
 * The site's one daily routine, the same on production and development, every cleanup step in order: the account
 * system's (inactive accounts warned 6, 3 and 1 months before and deleted after two years, expired codes, Accesses
 * and authorization codes, ended Punishments, Contacts and Identifiers nobody holds, rate-limit buckets, used
 * challenges, and objects without a row under this branch). Inactivity warnings go out in each account's own
 * language (English unless it chose Portuguese). Returns what each step did.
 *
 * @example
 * const report = await runMaintenance(await accountServer());
 */
export async function runMaintenance(server: AccountServer, now = Date.now()): Promise<MaintenanceReport> {
  const account = await runAccountMaintenance(server, { now });
  return { account };
}

/**
 * `GET /api/maintenance`: the daily routine (`runMaintenance`) for a request with the secret, its report as JSON;
 * 401 without it.
 *
 * @example
 * export const GET = async (request) => handleMaintenanceRequest(request, { server: await accountServer(), secret: process.env.CRON_SECRET });
 */
export async function handleMaintenanceRequest(request: Request, options: MaintenanceOptions): Promise<Response> {
  if (!authorizedMaintenance(request, options.secret)) return new Response(null, { status: 401 });
  return Response.json(await runMaintenance(options.server), { headers: NO_STORE });
}

/**
 * `POST /api/maintenance/branch/delete` with `{ "branch": "<feature>.development" }`, from the workflow that runs
 * when a branch is deleted: its files go (`deleteBranchFiles`: the rows' objects first, then the rows, then anything
 * left under its prefix). 401 without the secret, 400 without a branch, 422 when refused (`index`, `development`,
 * this deployment's own branch, not a branch name, or an object that stayed), else 200 with what went.
 *
 * @example
 * export const POST = async (request) => handleBranchDeleteRequest(request, { server: await accountServer(), secret: process.env.CRON_SECRET });
 */
export async function handleBranchDeleteRequest(request: Request, options: MaintenanceOptions): Promise<Response> {
  if (!authorizedMaintenance(request, options.secret)) return new Response(null, { status: 401 });
  const body = (await request.json().catch(() => null)) as { branch?: unknown } | null;
  if (typeof body?.branch !== "string") return Response.json({ reason: "branch" }, { status: 400, headers: NO_STORE });
  const result = await deleteBranchFiles(options.server, { branch: body.branch });
  return Response.json(result, { status: result.deleted ? 200 : 422, headers: NO_STORE });
}
