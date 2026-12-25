import type { Locator } from "@playwright/test";
import { expect, test } from "@sharadox/test-web-library/end-to-end-test";

/**
 * The WCAG contrast ratio of an element's words against what is behind them: its own background color laid over each
 * ancestor's, down to the page (white, as a browser's canvas), every color read as the browser computed it (custom
 * properties, `color-mix()` and alpha included, through a canvas).
 */
function contrastOf(element: Locator) {
  return element.evaluate((node) => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const read = (color: string) => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      const [red, green, blue, alpha] = canvas.getImageData(0, 0, 1, 1).data;
      return { red: red!, green: green!, blue: blue!, alpha: alpha! / 255 };
    };
    type Color = ReturnType<typeof read>;
    const over = (top: Color, bottom: Color): Color => ({
      red: top.red * top.alpha + bottom.red * (1 - top.alpha),
      green: top.green * top.alpha + bottom.green * (1 - top.alpha),
      blue: top.blue * top.alpha + bottom.blue * (1 - top.alpha),
      alpha: 1,
    });
    const layers: Color[] = [];
    for (let current: Element | null = node; current; current = current.parentElement) {
      layers.push(read(getComputedStyle(current).backgroundColor));
    }
    const background = layers.reduceRight((below, layer) => over(layer, below), read("#ffffff"));
    const words = over(read(getComputedStyle(node).color), background);
    const channel = (value: number) => {
      const share = value / 255;
      return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    };
    const luminance = ({ red, green, blue }: Color) =>
      0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
    const [lighter, darker] = [luminance(words), luminance(background)].sort((first, second) => second - first);
    return (lighter! + 0.05) / (darker! + 0.05);
  });
}

test("the Reset Test Data button's words read at WCAG AA on its danger color", async ({ page }) => {
  await page.goto("/en/authentication");
  const button = page.getByRole("button", { name: "Reset Test Data" });
  await expect(button).toBeVisible();
  // Once the button has settled (its color moves smoothly on hover and focus).
  await page.mouse.move(0, 0);
  await page.waitForTimeout(500);
  expect(await contrastOf(button)).toBeGreaterThanOrEqual(4.5);
});
