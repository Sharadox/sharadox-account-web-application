import { afterEach, expect, test, vi } from "vitest";
import { TEST_EVENT_REMINDER } from "@sharadox/account-web-library/test-communication";
import {
  EVENT_REMINDER,
  communicationSendApplications,
} from "@sharadox/sharadox-account-web-application/server/product-communication";

afterEach(() => vi.unstubAllEnvs());

/** Europe/Lisbon's name in each language, as the reminder writes it. */
const ZONE_NAMES = { en: "Portugal Time", pt: "Hora da Europa Ocidental" };

test("Calendar's event reminder, from sharadox-web-library, is the one the account library describes", () => {
  expect(EVENT_REMINDER.identifier).toBe(TEST_EVENT_REMINDER.identifier);
  const origins = ["https://development.calendar.sharadox.com"];
  const address = "https://development.calendar.sharadox.com/en/calendar/day";
  for (const allDay of [false, true]) {
    const values = { startsAt: "2027-01-04T14:00:00Z", timeZone: "Europe/Lisbon", allDay, address };
    for (const language of ["en", "pt"] as const) {
      // The same words, but a timed event's subject and text also name its time zone (sharadox-web-library 0.66.2).
      const described = TEST_EVENT_REMINDER.words[language]!(values);
      const zone = allDay ? "" : ` (${ZONE_NAMES[language]})`;
      expect(EVENT_REMINDER.words[language]!(values), language).toEqual({
        ...described,
        subject: `${described.subject}${zone}`,
        text: `${described.text}${zone}`,
      });
    }
    expect(EVENT_REMINDER.values({ origins }).safeParse(values).success).toBe(true);
  }
  const refused = [
    { startsAt: "2027-01-04T14:00:00+01:00", timeZone: "Europe/Lisbon", allDay: false, address },
    { startsAt: "2027-01-04T14:00:00Z", timeZone: "Nowhere/Never", allDay: false, address },
    {
      startsAt: "2027-01-04T14:00:00Z",
      timeZone: "Europe/Lisbon",
      allDay: false,
      address: "https://calendar.sharadox.com/",
    },
    { startsAt: "2027-01-04T14:00:00Z", timeZone: "Europe/Lisbon", allDay: false, address, title: "Dentist" },
  ];
  for (const values of refused) {
    expect(EVENT_REMINDER.values({ origins }).safeParse(values).success).toBe(false);
    expect(TEST_EVENT_REMINDER.values({ origins }).safeParse(values).success).toBe(false);
  }
});

test("only Calendar sends, with its event reminder, its addresses on Calendar's origin on this branch alone", () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "development");
  expect(communicationSendApplications()).toEqual([
    {
      identifier: "sharadox-calendar-web-application",
      origins: ["https://development.calendar.sharadox.com"],
      communications: [EVENT_REMINDER],
    },
  ]);
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "index");
  expect(communicationSendApplications()[0]!.origins).toEqual(["https://calendar.sharadox.com"]);
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "");
  expect(communicationSendApplications()[0]!.origins).toEqual([]);
});
