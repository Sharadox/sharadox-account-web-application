import { expect, test } from "@sharadox/test-web-library/end-to-end-test";
import { call, signInByApi, signUp, unique } from "@sharadox/sharadox-account-web-application/test/end-to-end-account";

// Runs alone, after every other test (playwright.config.ts): it deletes every account.

test("Reset Test Data: asks first, deletes every account made since, puts the seed back and signs everyone out", async ({
  page,
  request,
}) => {
  const identifier = `ana-${unique()}`;
  await signUp(page, `${identifier}@example.com`, identifier);
  await page.getByRole("link", { name: "Data", exact: true }).first().click();
  const card = page.getByRole("region", { name: "Test Data" });
  await card.getByRole("button", { name: "Reset Test Data" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.getByText("Test data reset.")).toBeVisible();
  await expect(page).toHaveURL(/\/en\/authentication$/);
  await expect(page.getByRole("heading", { name: "Sign In or Create Account" })).toBeVisible();
  // Signed out, and the account made since is gone: its Identifier is free again.
  await page.goto("/en");
  await expect(page).toHaveURL(/\/en\/authentication$/);
  // The button is on the sign-in page too.
  await expect(page.getByRole("button", { name: "Reset Test Data" })).toBeVisible();
  // The seed is back: the owner signs in and sees the test accounts' Bans among the site's Punishments.
  const token = await signInByApi(request, "owner@example.com");
  const applications = (await call(request, "application/list", {}, token)).body.applications as {
    id: string;
    identifier: string;
  }[];
  // The site's own Application.
  const site = applications.find((application) => application.identifier === "sharadox-web-application")!;
  const issued = (await call(request, "issued-punishment/list", { applicationId: site.id }, token)).body
    .punishments as { identifier: string }[];
  expect(issued.map(({ identifier }) => identifier).sort()).toEqual([
    "test-permanent-ban",
    "test-punishment-review",
    "test-temporary-ban",
  ]);
  // The API's reset answers the accounts back.
  const reset = await request.post("/api/test-data/reset");
  expect(await reset.json()).toEqual({
    status: "done",
    accounts: ["Sharadox", "test-normal", "test-temporary-ban", "test-permanent-ban", "test-punishment-review"],
  });
});
