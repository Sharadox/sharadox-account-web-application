import { expect, test } from "@sharadox/test-web-library/end-to-end-test";
import { testAuthenticatorCode } from "@sharadox/account-web-library/test-authenticator-secret";
import { END_TO_END_AUTHENTICATOR_SECRETS } from "@sharadox/sharadox-account-web-application/test/end-to-end-authenticator";

test("an agent signs in as a test account with its Authenticator Application, no mailbox", async ({ page }) => {
  // One browser project signs the account in: a code works once, and the projects run at once.
  test.skip(test.info().project.name !== test.info().config.projects[0]!.name, "a code works once: one project");
  await page.goto("/en/authentication");
  await page.getByRole("button", { name: "Identifier", exact: true }).click();
  await page.getByRole("main").getByRole("textbox").first().fill("test-normal");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Choose one of your Authentication Methods and prove it.")).toBeVisible();
  await page.getByRole("button", { name: "Enter Code" }).click();
  await page
    .getByRole("textbox", { name: "Code, digit 1 of 6" })
    .fill(testAuthenticatorCode(END_TO_END_AUTHENTICATOR_SECRETS, "test-normal"));
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByText("@test-normal")).toBeVisible();
});
