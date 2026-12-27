import { expect, test } from "vitest";
import { identifierWord } from "@sharadox/account-web-library/identifier-words";
import { applicationWords } from "@sharadox/sharadox-account-web-application/server/application-word";

test("the Applications an Access may be for are named, not shown as identifiers, in each language", () => {
  const english = applicationWords("en");
  expect(identifierWord(english, "sharadox-web-application")).toBe("Sharadox Account");
  expect(identifierWord(english, "sharadox-calendar-web-application")).toBe("Sharadox Calendar");
  expect(identifierWord(english, "sharadox-credentials-web-application")).toBe("Sharadox Credentials");
  const portuguese = applicationWords("pt");
  expect(identifierWord(portuguese, "sharadox-web-application")).toBe("Conta Sharadox");
  // Product names are brand names, the same in every language.
  expect(identifierWord(portuguese, "sharadox-calendar-web-application")).toBe("Sharadox Calendar");
});
