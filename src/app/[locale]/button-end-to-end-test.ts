import type { Page } from "@playwright/test";
import { expect, test } from "@sharadox/test-web-library/end-to-end-test";
import { findButtonAlignmentProblems } from "@sharadox/test-web-library/button-alignment-check";
import { findButtonContrastProblems } from "@sharadox/test-web-library/button-contrast-check";
import { findButtonTextWraps } from "@sharadox/test-web-library/button-text-wrap-check";
import { signUp, unique } from "@sharadox/sharadox-account-web-application/test/end-to-end-account";

// Every card's buttons side by side share one center line (the Access card's Edit sat above its Delete), every
// button keeps its words on one line, and every button's words pass WCAG AA on what is behind them (Download My Data's white words on gold didn't), on every page,
// at a large screen and the narrowest phone, in both color styles.
const SIGNED_IN = [
  "/en",
  "/en/authentication-methods",
  "/en/access",
  "/en/communications",
  "/en/applications",
  "/en/punishments",
  "/en/data",
];
const SIGNED_OUT = ["/en/authentication", "/en/rules", "/pt/rules"];

/** Opens a page in a color style, its data there, and checks both. */
async function check(page: Page, path: string, colorScheme: "light" | "dark") {
  await page.emulateMedia({ colorScheme });
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  // Every value streamed in: no skeleton left.
  await expect(page.getByRole("status", { name: "Loading…" })).toHaveCount(0);
  const where = `${path}, ${colorScheme}`;
  await expect.poll(() => page.locator("main").evaluate(findButtonAlignmentProblems), { message: where }).toEqual([]);
  await expect.poll(() => page.locator("body").evaluate(findButtonContrastProblems), { message: where }).toEqual([]);
  await expect.poll(() => page.locator("body").evaluate(findButtonTextWraps), { message: where }).toEqual([]);
}

for (const width of [1280, 320])
  test(`at ${width} px every card's buttons share one center line and every button is readable, in both color styles`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the widths are set here");
    test.setTimeout(240_000);
    await page.setViewportSize({ width, height: 900 });
    for (const path of SIGNED_OUT) for (const scheme of ["light", "dark"] as const) await check(page, path, scheme);
    const identifier = `buttons-${unique()}`;
    await signUp(page, `${identifier}@example.com`, identifier);
    for (const path of SIGNED_IN) for (const scheme of ["light", "dark"] as const) await check(page, path, scheme);
  });
