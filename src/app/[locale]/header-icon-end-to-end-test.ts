import { expect, test } from "@sharadox/test-web-library/end-to-end-test";
import type { Locator, Page } from "@playwright/test";
import { signUp, unique } from "@sharadox/sharadox-account-web-application/test/end-to-end-account";

// The bar's icons are 14 px, the size of its words (the buttons keep their size), and the Avatar sits in the Sign In
// button's box: the account icon without a picture, the picture inside its outline with one, active while open.

const size = async (locator: Locator): Promise<[number, number]> => {
  const box = (await locator.boundingBox())!;
  return [Math.round(box.width), Math.round(box.height)];
};
const look = (locator: Locator) =>
  locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return { edge: style.boxShadow, radius: style.borderRadius };
  });
const banner = (page: Page) => page.getByRole("banner");

test("signed out, every icon in the bar is 14 px: the style switches' and the Sign In button's", async ({ page }) => {
  await page.goto("/en/rules");
  const signIn = banner(page).getByRole("link", { name: "Sign In" });
  await expect(signIn).toBeVisible();
  expect(await size(signIn.locator("svg"))).toEqual([14, 14]);
  for (const icon of await banner(page).locator('[role="radiogroup"] svg').filter({ visible: true }).all())
    expect(await size(icon)).toEqual([14, 14]);
});

test("signed in, the Avatar is the Sign In button's box with the account icon, the bell's icon is 14 px, and it is active while open", async ({
  page,
}) => {
  await page.goto("/en/rules");
  const signIn = banner(page).getByRole("link", { name: "Sign In" });
  await expect(signIn).toBeVisible();
  const signedOut = { box: await size(signIn), look: await look(signIn) };
  const identifier = `icon-${unique()}`;
  await signUp(page, `${identifier}@example.com`, identifier);
  await page.goto("/en/rules");
  const avatar = banner(page).getByRole("button", { name: /Ana Silva/ });
  await expect(avatar).toBeVisible();
  expect(await size(avatar)).toEqual(signedOut.box);
  expect(await look(avatar)).toEqual(signedOut.look);
  expect(await size(avatar.locator("svg"))).toEqual([14, 14]);
  await expect(avatar.locator("img")).toHaveCount(0);
  expect(
    await size(
      banner(page)
        .getByRole("button", { name: /Communications/ })
        .locator("svg")
        .first(),
    ),
  ).toEqual([14, 14]);
  await avatar.click();
  await expect(avatar).toHaveAttribute("aria-expanded", "true");
  await page.mouse.move(0, 400);
  await page.waitForTimeout(700);
  expect((await look(avatar)).edge).not.toEqual(signedOut.look.edge);
});

test("with a picture, the Avatar shows it inside the same box, its outline kept", async ({ page }) => {
  const identifier = `picture-${unique()}`;
  await signUp(page, `${identifier}@example.com`, identifier);
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "a.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#e4572e"/></svg>',
      ),
    });
  const avatar = banner(page).getByRole("button", { name: /Ana Silva/ });
  await expect(avatar.locator("img")).toHaveCount(1, { timeout: 15000 });
  const [width] = await size(avatar);
  const [pictureWidth] = await size(avatar.locator("img").first());
  // The picture fills the inside of the 1 px outline.
  expect(width - pictureWidth).toBe(2);
  expect((await look(avatar)).edge).toContain("inset");
});
