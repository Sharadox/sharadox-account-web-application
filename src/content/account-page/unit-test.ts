import { expect, test } from "vitest";
import { ACCOUNT_PAGE, accountSitePages } from "@sharadox/sharadox-account-web-application/content/account-page";

test("Account Settings at the root and the Rules, each titled in the page's language", () => {
  expect(ACCOUNT_PAGE.rules.path).toBe("/rules");
  expect(accountSitePages("pt").map((page) => [page.path, page.title])).toEqual([
    ["", "Conta"],
    ["/rules", "As Regras"],
  ]);
  expect(accountSitePages("en")[0]!.description).toContain("Sharadox");
});
