import { expect, test } from "vitest";
import { checkHeadingDescriptions } from "@sharadox/interface-web-library/heading-description-check";

test("every area's section and every titled card says what it is (the owner's rule for applications)", () => {
  expect(checkHeadingDescriptions("src", { components: ["Card", "AccountSection"] })).toEqual([]);
});
