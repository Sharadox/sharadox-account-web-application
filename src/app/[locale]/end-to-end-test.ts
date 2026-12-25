import { expect, test } from "@sharadox/test-web-library/end-to-end-test";
import { describeShareCards } from "@sharadox/test-web-library/share-card-suite";
import { accountSitePages } from "@sharadox/sharadox-account-web-application/content/account-page";
import { SITE } from "@sharadox/sharadox-web-library/content/site";
import { signUp, unique } from "@sharadox/sharadox-account-web-application/test/end-to-end-account";

// The account site (account.sharadox.com) looks and moves exactly like sharadox.com: its bar and footer, with the
// "[icon] Sharadox / Account" lockup as two links (sharadox.com's home, then the account's), and every section link of
// the main site's leading there (production outside Vercel, as in these tests).

for (const locale of ["en", "pt"] as const)
  test(`the bar's lockup is two links side by side, "Sharadox" to sharadox.com and "Sharadox Account" home (${locale})`, async ({
    page,
  }) => {
    await page.goto(`/${locale}/rules`);
    const banner = page.getByRole("banner");
    const mark = banner.getByRole("link", { name: "Sharadox", exact: true });
    const word = banner.getByRole("link", { name: "Sharadox Account", exact: true });
    await expect(mark).toHaveAttribute("href", `${SITE.url}/${locale}`);
    await expect(word).toHaveAttribute("href", `/${locale}`);
    const [left, right] = [(await mark.boundingBox())!, (await word.boundingBox())!];
    // Every Sharadox site's logo is one size, and the two parts sit on one line, the word right after the mark.
    expect(Math.abs(left.y + left.height / 2 - (right.y + right.height / 2))).toBeLessThan(1);
    expect(right.x).toBeGreaterThanOrEqual(left.x + left.width - 1);
  });

test("on the narrowest phone (320 px) the bar still fits: nothing scrolls sideways", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/en/rules");
  await expect(page.getByRole("banner").getByRole("link", { name: "Sharadox Account", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("the footer's sections and the Privacy Policy lead to sharadox.com, in the same tab", async ({ page }) => {
  await page.goto("/en/rules");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", `${SITE.url}/en/privacy`);
  const sections = await footer.getByRole("navigation").first().locator('a[href*="#"]').all();
  expect(sections.length).toBeGreaterThan(2);
  for (const link of sections) {
    expect(await link.getAttribute("href")).toMatch(new RegExp(`^${SITE.url}/en#`));
    expect(await link.getAttribute("target")).toBeNull();
  }
});

test("a sign in keeps its Access in this environment's own cookies, secure and out of scripts' reach", async ({
  page,
  context,
}) => {
  const identifier = `cookie-${unique()}`;
  await signUp(page, `${identifier}@example.com`, identifier);
  const cookies = await context.cookies();
  const access = cookies.find(({ name }) => name === "__Secure-development-access");
  expect(access).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax", path: "/" });
  expect(cookies.find(({ name }) => name === "__Secure-development-access-current")).toBeDefined();
  // Never production's names outside production; on this local host, no shared domain.
  expect(cookies.some(({ name }) => name.startsWith("__Secure-access"))).toBe(false);
  expect(access!.domain).toBe("localhost");
});

// Account Settings and the Rules each have their own card (its segment's opengraph-image), on the account site's
// addresses.
describeShareCards({
  origin: "https://account.sharadox.com",
  alt: (path) => accountSitePages("en").find((page) => page.path === path)?.title ?? SITE.name,
});

test("Account Settings has its own card too, with its title, on the account site's address", async ({ request }) => {
  for (const locale of ["en", "pt"]) {
    const html = await (await request.get(`/${locale}`)).text();
    const card = /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1] ?? "";
    expect(card, locale).toMatch(
      new RegExp(`^https://account\\.sharadox\\.com/${locale}/opengraph-image(-[a-z0-9]+)?\\?`),
    );
    expect(html, locale).toContain(`<meta property="og:image:alt" content="Account"/>`);
    const image = await request.get(new URL(card).pathname + new URL(card).search);
    expect(image.status(), locale).toBe(200);
    expect(image.headers()["content-type"], locale).toBe("image/png");
  }
});
