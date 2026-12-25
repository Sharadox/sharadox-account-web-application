import type { ScreenAnswer } from "@sharadox/account-web-library/screen-action/type";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";

export interface CommunicationDisableFormProperties {
  locale: Locale;
  /** The email link's ticket (empty: the link had none). */
  ticket: string;
  /** The server action around `disableCommunicationFromLink`: null once done, else why not. */
  disable: (ticket: string) => Promise<ScreenAnswer>;
}
