import type { SubApplicationSetUp } from "@sharadox/account-web-library/sub-application-set-up/type";
import {
  CALENDAR_APPLICATION,
  CREDENTIALS_APPLICATION,
} from "@sharadox/sharadox-web-library/content/product-application";
import { MICAEL_PIRES_APPLICATION } from "@sharadox/micael-pires-web-library/application-declaration";
import { EVENT_REMINDER } from "@sharadox/sharadox-account-web-application/server/product-communication";
import { TEST_ACCOUNTS } from "@sharadox/sharadox-account-web-application/server/test-account";

/**
 * The test accounts, as each product's preview accounts: every product is closed (its shared
 * declaration), and the set-up lets in its owner and its preview accounts alone (their entry Roles,
 * `calendar-entry`, `credentials-entry`), off production only, with no Role of their own.
 */
const PREVIEW_ACCOUNTS = TEST_ACCOUNTS.map(({ name, identifier, email }) => ({ name, identifier, email, roles: [] }));

/**
 * The domain's products in the account system, sub-Applications of the Sharadox Account's (which owns their sign-in),
 * from sharadox-web-library's shared declarations (`content/product-application`): Sharadox Calendar, with its event
 * reminder (`EVENT_REMINDER`), Sharadox Credentials, and the Micael Pires Application (application.micaelpires.com,
 * micael-pires-web-library's declaration, with its sign-in return addresses: production's, development's and the
 * feature branches' pattern, honored only off production), all closed (not open yet, on every branch: only the owner
 * and, off production, the test accounts get in; the owner lets others in by giving the entry Role). Part of the seed (`prepareAccountSystem`'s
 * `subApplications`), so a test data reset brings them back; the same declaration as each product's own deploy step, so
 * running either again changes nothing.
 *
 * @example
 * await prepareAccountSystem(server, { owner, rules, previewAccounts, subApplications: PRODUCT_APPLICATIONS });
 */
export const PRODUCT_APPLICATIONS: readonly SubApplicationSetUp[] = [
  { ...CALENDAR_APPLICATION, communications: [EVENT_REMINDER], previewAccounts: PREVIEW_ACCOUNTS },
  { ...CREDENTIALS_APPLICATION, previewAccounts: PREVIEW_ACCOUNTS },
  { ...MICAEL_PIRES_APPLICATION, previewAccounts: PREVIEW_ACCOUNTS },
];
