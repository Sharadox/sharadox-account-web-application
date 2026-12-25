import { expect, test } from "@sharadox/test-web-library/end-to-end-test";
import { prepareVisualSnapshot } from "@sharadox/test-web-library/visual-snapshot";

// The bar, signed out, exactly as the main site draws its own (sharadox-web-application keeps the same picture
// of its bar), with the lockup "[icon] Sharadox / Account": both come from sharadox-web-library.
for (const locale of ["en", "pt"]) {
  test(`the bar (${locale}) looks right, signed out`, async ({ page, isMobile }) => {
    await prepareVisualSnapshot(page, `/${locale}/rules`);
    if (!isMobile)
      await expect(page.getByRole("banner").getByRole("link", { name: /^(Sign In|Iniciar Sessão)$/ })).toBeVisible();
    await expect(page.getByRole("banner")).toHaveScreenshot(`bar-${locale}.png`);
  });
}
