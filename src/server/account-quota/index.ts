import { sql, type Kysely } from "kysely";
import type { AccountDatabase } from "@sharadox/account-web-library/account-database/type";
import type { AccountQuotaKind } from "@sharadox/sharadox-account-web-application/server/account-quota/type";

/**
 * The most rows of each kind one account may hold: enough for any person or company, small enough that nobody can
 * fill the database (and the bill) from one account. Actions and Rules count across every Application the account
 * owns. Roles and Punishments have none (the owner's choice): only the rate limits of row creation hold them.
 */
export const ACCOUNT_QUOTAS: Readonly<Record<AccountQuotaKind, number>> = {
  accesses: 50,
  applications: 5,
  actions: 100,
  rules: 50,
  emails: 5,
  authenticatorApplications: 5,
};

/**
 * How many rows of a kind an account holds.
 *
 * @example
 * await accountRowCount(database, { accountId, kind: "accesses" }); // 3
 */
export async function accountRowCount(
  database: Kysely<AccountDatabase>,
  { accountId, kind }: { accountId: string; kind: AccountQuotaKind },
): Promise<number> {
  const count = sql<string>`count(*)`.as("count");
  const owned = (table: "action" | "rule") =>
    database
      .selectFrom(table)
      .innerJoin("application", "application.id", `${table}.application_id`)
      .select(count)
      .where("application.owner_account_id", "=", accountId);
  const query = {
    accesses: () => database.selectFrom("access").select(count).where("account_id", "=", accountId),
    applications: () => database.selectFrom("application").select(count).where("owner_account_id", "=", accountId),
    actions: () => owned("action"),
    rules: () => owned("rule"),
    emails: () => database.selectFrom("account_contact").select(count).where("account_id", "=", accountId),
    authenticatorApplications: () =>
      database
        .selectFrom("device_authentication_method")
        .innerJoin(
          "authentication_method",
          "authentication_method.id",
          "device_authentication_method.authentication_method_id",
        )
        .select(count)
        .where("authentication_method.account_id", "=", accountId),
  }[kind];
  const row = await query().executeTakeFirstOrThrow();
  return Number(row.count);
}

/**
 * Whether the account may create one more row of a kind (`ACCOUNT_QUOTAS`).
 *
 * @example
 * if (!(await withinQuota(database, { accountId, kind: "applications" }))) return { status: "refused", reason: "quota" };
 */
export async function withinQuota(
  database: Kysely<AccountDatabase>,
  { accountId, kind }: { accountId: string; kind: AccountQuotaKind },
): Promise<boolean> {
  return (await accountRowCount(database, { accountId, kind })) < ACCOUNT_QUOTAS[kind];
}
