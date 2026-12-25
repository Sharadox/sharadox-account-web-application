import { may } from "@sharadox/account-web-library/authorization-check";
import type { Access } from "@sharadox/account-web-library/access-read/type";
import type { AccountServer } from "@sharadox/account-web-library/account-server/type";
import type { AuthorizationAnswer } from "@sharadox/account-web-library/authorization-check/type";

/**
 * Whether the account of an Access may read itself (`account`, `read`) in the site's Application, as its Roles decide
 * (a Prohibition, such as the Ban Role's, refuses it): Sign In with Sharadox hands an account to another
 * Application only when it may.
 *
 * @example
 * if (!(await mayReadAccount(server, access)).allowed) return { reason: "prohibition" };
 */
export function mayReadAccount(server: AccountServer, access: Access): Promise<AuthorizationAnswer> {
  return may(server.database, {
    access,
    applicationIdentifier: server.application.identifier,
    actionIdentifier: "account",
    way: "read",
  });
}
