/** What resetting the test data came to: the Identifiers of the accounts back, or why not. */
export type TestDataReset =
  | { status: "done"; accounts: string[] }
  | {
      status: "refused";
      /** `environment`: not a development deployment on the development database; the rest: `resetAccountSystem`'s. */
      reason: "environment" | "branch-protected" | "file-storage";
    };
