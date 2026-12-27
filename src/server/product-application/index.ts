import type { SubApplicationSetUp } from "@sharadox/account-web-library/sub-application-set-up/type";
import {
  CALENDAR_APPLICATION,
  CREDENTIALS_APPLICATION,
} from "@sharadox/sharadox-web-library/content/product-application";
import { EVENT_REMINDER } from "@sharadox/sharadox-account-web-application/server/product-communication";

/**
 * The domain's products in the account system, sub-Applications of the Sharadox Account's (which owns their sign-in),
 * from sharadox-web-library's shared declarations (`content/product-application`): Sharadox Calendar, with its event
 * reminder (`EVENT_REMINDER`), and Sharadox Credentials. Part of the seed (`prepareAccountSystem`'s
 * `subApplications`), so a test data reset brings them back; the same declaration as each product's own deploy step, so
 * running either again changes nothing.
 *
 * @example
 * await prepareAccountSystem(server, { owner, rules, previewAccounts, subApplications: PRODUCT_APPLICATIONS });
 */
export const PRODUCT_APPLICATIONS: readonly SubApplicationSetUp[] = [
  { ...CALENDAR_APPLICATION, communications: [EVENT_REMINDER] },
  CREDENTIALS_APPLICATION,
];
