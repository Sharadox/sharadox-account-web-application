import * as shapes from "@sharadox/account-web-library/communication-value-shape";
import { declareCommunication } from "@sharadox/account-web-library/declared-communication";
import type { CommunicationSendApplication } from "@sharadox/account-web-library/communication-send-answer/type";
import { eventReminder } from "@sharadox/sharadox-web-library/content/event-reminder";
import { CALENDAR_APPLICATION } from "@sharadox/sharadox-web-library/content/product-application";
import { productSiteOrigins } from "@sharadox/sharadox-account-web-application/server/company-origin";
import { deploymentBranch, siteAddress } from "@sharadox/sharadox-account-web-application/server/site-address";

/**
 * Sharadox Calendar's event reminder (`event-reminder`), declared from sharadox-web-library's shared content, exactly as
 * Calendar declares it: only when, never what.
 *
 * @example
 * await setUpSubApplication(server, { ...CALENDAR_APPLICATION, communications: [EVENT_REMINDER] });
 */
export const EVENT_REMINDER = declareCommunication(eventReminder(shapes));

/**
 * The products that may send Communications through this site (`answerCommunicationSend`'s `applications`): Sharadox
 * Calendar with its event reminder, its addresses only to Calendar's origin on this deployment's branch (none on a
 * local server, which has no branch).
 *
 * @example
 * answerCommunicationSend(server, request, { applications: communicationSendApplications() });
 */
export function communicationSendApplications(): CommunicationSendApplication[] {
  const branch = deploymentBranch(process.env);
  return [
    {
      identifier: CALENDAR_APPLICATION.identifier,
      origins: branch ? productSiteOrigins(siteAddress({ branch, product: "account" }), ["calendar"]) : [],
      communications: [EVENT_REMINDER],
    },
  ];
}
