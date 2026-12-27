import { expect, test } from "@sharadox/test-web-library/end-to-end-test";
import { signUp, unique } from "@sharadox/sharadox-account-web-application/test/end-to-end-account";

// The Access page at the narrowest phone: a card's Edit and Delete share one row (they stacked on the right), and an
// open type list is never painted over by what follows its card (the next card, Sign Out of All).
test("at 320 px an Access card's actions share one row, and its open type list is the topmost thing at every option", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the width is set here");
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 320, height: 640 });
  const identifier = `access-${unique()}`;
  await signUp(page, `${identifier}@example.com`, identifier);
  await page.goto("/en/access");
  // The cookie panel sits over the lower options until answered (the card grew with its Access ID).
  await page.getByRole("button", { name: "Got It", exact: true }).click();
  const card = page.locator("#accesses article").first();
  const [edit, remove] = [
    (await card.getByRole("button", { name: "Edit" }).boundingBox())!,
    (await card.getByRole("button", { name: "Delete" }).boundingBox())!,
  ];
  expect(Math.abs(edit.y + edit.height / 2 - (remove.y + remove.height / 2))).toBeLessThan(1);
  await card.getByRole("button", { name: "Edit" }).click();
  await card.getByRole("combobox", { name: "Type" }).click();
  for (const option of await page.getByRole("option").all()) {
    await option.scrollIntoViewIfNeeded();
    const box = (await option.boundingBox())!;
    const topmost = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.closest("[role=option]")?.textContent ?? null,
      { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    );
    expect(topmost).toBe(await option.textContent());
  }
});

// Every label and value pair on an Access card is laid out alike at 320 px: each label above its value (Created and
// Expires sat side by side while the rest stacked, and a long value jumped beside the next label).
test("at 320 px every label on an Access card sits above its value, on every card alike", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the width is set here");
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 320, height: 640 });
  const identifier = `pairs-${unique()}`;
  await signUp(page, `${identifier}@example.com`, identifier);
  await page.goto("/en/access");
  await expect(page.locator("#accesses article dd").first()).toBeVisible();
  const pairs = await page.locator("#accesses article").evaluateAll((cards) =>
    cards.flatMap((card) =>
      Array.from(card.querySelectorAll("dt")).map((label) => {
        const value = label.nextElementSibling!.getBoundingClientRect();
        const box = label.getBoundingClientRect();
        return {
          label: label.textContent,
          below: value.top >= box.bottom - 1,
          left: Math.round(value.left - box.left),
        };
      }),
    ),
  );
  expect(pairs.length).toBeGreaterThan(3);
  for (const pair of pairs) expect(pair, String(pair.label)).toMatchObject({ below: true, left: 0 });
});

// The Communications header: each Email column says "Email", its address on one line (an ellipsis when it doesn't
// fit, never broken mid-word: it broke as "administration+normal@sharad / ox.com"), and the full address in a tip.
test("each Email column's address stays on one line under Email, the whole address in its tip", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the width is set here");
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  const identifier = `administration-plus-a-long-address-${unique()}`;
  const address = `${identifier}@example.com`;
  await signUp(page, address, identifier);
  await page.goto("/en/communications");
  const column = page.getByTestId("communication-columns").first().getByRole("group", { name: address });
  await expect(column).toBeVisible();
  const line = column.locator("span", { hasText: address }).last();
  const { height, lineHeight } = await line.evaluate((element) => ({
    height: element.getBoundingClientRect().height,
    lineHeight: parseFloat(getComputedStyle(element).lineHeight) || 20,
  }));
  expect(height).toBeLessThan(lineHeight * 1.5);
  await column.getByRole("button", { name: address }).hover();
  await expect(page.getByRole("tooltip").filter({ hasText: address })).toBeVisible();
});
