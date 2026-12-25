import { expect, test, vi } from "vitest";

const cacheLife = vi.fn();
vi.mock("next/cache", () => ({ cacheLife }));
const renderShareImage = vi.fn(async ({ title }: { title?: string }) => new Response(`card ${title}`));
vi.mock("@sharadox/sharadox-web-library/component/share-image", () => ({ renderShareImage }));
const { pageShareCard } = await import("@sharadox/sharadox-account-web-application/utility/page-share-card");

test("draws an account site page's card with its title in the language, as a PNG kept for good", async () => {
  const card = pageShareCard("/rules");
  expect(card.alt).toBe("The Rules");
  const image = await card.image({ params: Promise.resolve({ locale: "pt" }) });
  expect(image.headers.get("content-type")).toBe("image/png");
  expect(await image.text()).toBe("card As Regras");
  expect(cacheLife).toHaveBeenCalledWith("max");
  expect(renderShareImage).toHaveBeenCalledWith(
    expect.objectContaining({
      locale: "pt",
      width: 1200,
      height: 630,
      product: "account",
      site: "account.sharadox.com",
    }),
  );
});
