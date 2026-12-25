import type { Kysely } from "kysely";
import type { AccountDatabase } from "@sharadox/account-web-library/account-database/type";
import { findIndexRole } from "@sharadox/account-web-library/role";

/**
 * Whether a Role identifier names an Application's Index Role, in any case. Since account-web-library 0.30 an Index
 * Role is named after its Application (`<application>-index`, unique across every Application), so the server's own
 * mark (`role_index`) says which it is, never the old name `index`.
 *
 * @example
 * if (await isIndexRoleIdentifier(database, applicationId, "ana-shop-index")) return NO_PAGE;
 */
export async function isIndexRoleIdentifier(
  database: Kysely<AccountDatabase>,
  applicationId: string,
  roleIdentifier: string,
): Promise<boolean> {
  const roleId = await findIndexRole(database, applicationId);
  if (!roleId) return false;
  const role = await database
    .selectFrom("role")
    .select("identifier")
    .where("id", "=", roleId)
    .executeTakeFirstOrThrow();
  return role.identifier.toLowerCase() === roleIdentifier.toLowerCase();
}
