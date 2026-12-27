import { findEmailContact } from "@sharadox/account-web-library/email-contact";
import { issuePunishment } from "@sharadox/account-web-library/punishment-issue";
import { activeIssuedPunishments } from "@sharadox/account-web-library/punishment-list";
import { requestPunishmentReview } from "@sharadox/account-web-library/punishment-review";
import { readEveryPage } from "@sharadox/account-web-library/page";
import { listRules } from "@sharadox/account-web-library/rule";
import type { AccountServer } from "@sharadox/account-web-library/account-server/type";
import type { TestAccount } from "@sharadox/sharadox-account-web-application/server/test-account/type";

/**
 * The test accounts of the development branches (`development`, `<feature>.development`; never `index`), on plus
 * addresses of the owner's development Email, each showing the owner one state: a normal account, a Ban that ends
 * (Spam, 7 days), a permanent Ban (Illegal Content), each an issued `ban` Punishment giving the Ban Role, and a Ban with a Punishment Review waiting for the owner's
 * decision (Harassment). `prepareAccountSystem` makes them when missing (`previewAccounts`); like every account, they
 * are deleted after two years without use, and made again by the next preparation.
 */
export const TEST_ACCOUNTS: readonly TestAccount[] = [
  {
    name: "Test Account",
    identifier: "test-normal",
    email: "administration+normal@sharadox.com",
    state: "normal",
  },
  {
    name: "Test Temporary Ban",
    identifier: "test-temporary-ban",
    email: "administration+temporary-ban@sharadox.com",
    state: "temporary-ban",
    rule: "spam",
  },
  {
    name: "Test Permanent Ban",
    identifier: "test-permanent-ban",
    email: "administration+permanent-ban@sharadox.com",
    state: "permanent-ban",
    rule: "illegal-content",
  },
  {
    name: "Test Punishment Review",
    identifier: "test-punishment-review",
    email: "administration+punishment-review@sharadox.com",
    state: "punishment-review",
    rule: "harassment",
  },
];

/** The statement of the test account's Punishment Review. */
const REVIEW_STATEMENT = "A test account's Punishment Review, for the owner to decide on a development branch.";

/** The account whose Contact is the Email, or undefined. */
async function accountOfEmail(server: AccountServer, email: string): Promise<string | undefined> {
  const contact = await findEmailContact(server.database, server.keyring, email);
  if (!contact) return undefined;
  const row = await server.database
    .selectFrom("account_contact")
    .select("account_id")
    .where("contact_id", "=", contact.contactId)
    .executeTakeFirst();
  return row?.account_id;
}

/**
 * Puts each test account in its state, after `prepareAccountSystem` made them: a Ban for the test account's Rule when
 * it has none in force (a temporary Ban that ended is given again), and a Punishment Review when the review account
 * has none. Only on development branches, and only for the test accounts that exist; running it again changes
 * nothing.
 *
 * @example
 * const prepared = await prepareAccountSystem(server, { owner, rules, previewAccounts: TEST_ACCOUNTS });
 * if (prepared) await prepareTestAccountStates(server, prepared);
 */
export async function prepareTestAccountStates(
  server: AccountServer,
  { ownerAccountId, applicationId }: { ownerAccountId: string; applicationId: string },
  now = Date.now(),
): Promise<void> {
  if (server.application.branch === "index") return;
  const rules = await readEveryPage((page) => listRules(server.database, { applicationId, ...page }));
  for (const account of TEST_ACCOUNTS) {
    if (account.state === "normal") continue;
    const accountId = await accountOfEmail(server, account.email);
    if (!accountId) continue;
    const ruleId = rules.find(({ identifier }) => identifier === account.rule)!.id;
    let punishments = await activeIssuedPunishments(server.database, { accountId, applicationId, now });
    if (punishments.length === 0) {
      // Its `deliver` is never run: a test account is not told about the state it is put in.
      await issuePunishment(server, { actorAccountId: ownerAccountId, ruleId, accountId, now });
      punishments = await activeIssuedPunishments(server.database, { accountId, applicationId, now });
    }
    const [punishment] = punishments;
    if (account.state === "punishment-review" && punishment!.reviewCount === 0)
      await requestPunishmentReview(server.database, {
        keyring: server.keyring,
        accountId,
        issuedPunishmentId: punishment!.issuedPunishmentId,
        statement: REVIEW_STATEMENT,
        now,
      });
  }
}
