import type { Access } from "@sharadox/account-web-library/access-read/type";
import type { AccountServer } from "@sharadox/account-web-library/account-server/type";

/** One of the browser's accounts: its Access and the token the cookie holds. */
export interface BrowserAccount {
  token: string;
  access: Access;
}

/** Who is signed in on this browser, and which account is in use. */
export interface SignedIn {
  server: AccountServer;
  /** Every account signed in on the browser, oldest first. */
  accounts: BrowserAccount[];
  current: BrowserAccount;
}
