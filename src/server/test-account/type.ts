import type { PreparedAccount } from "@sharadox/account-web-library/account-prepare/type";

/** What a test account shows the owner: a normal account, a Ban that ends, a permanent Ban, or a Punishment Review to decide. */
export type TestAccountState = "normal" | "temporary-ban" | "permanent-ban" | "punishment-review";

/** A test account of the development branches: who it is, the state it shows, and the Rule its Punishment is for. */
export type TestAccount = PreparedAccount &
  ({ state: "normal" } | { state: Exclude<TestAccountState, "normal">; rule: string });
