import type { ReactElement } from "react";
import { expect, test, vi } from "vitest";
import { ApplicationSection } from "@sharadox/sharadox-account-web-application/component/application-section";

vi.mock("@sharadox/sharadox-account-web-application/component/account-slot", () => ({
  pageAccount: () => ({ href: "/en" }),
}));
vi.mock("@sharadox/sharadox-account-web-application/server/main-site", () => ({
  mainSiteAddress: () => "https://development.sharadox.com",
}));

const { default: AccountLayout, generateMetadata } = await import("./layout");

test("the account's pages sit in an application's section, in sharadox.com's frame with the Account lockup", async () => {
  const frame = (await AccountLayout({
    children: null,
    params: Promise.resolve({ locale: "en" }),
  } as never)) as ReactElement<{ mainSite: string; product: string; children: ReactElement }>;
  expect(frame.props.mainSite).toBe("https://development.sharadox.com");
  expect(frame.props.product).toBe("account");
  expect(frame.props.children.type).toBe(ApplicationSection);
});

test("someone's own Account Settings stay out of search results, on the account site's own address", async () => {
  const metadata = await generateMetadata({ params: Promise.resolve({ locale: "pt" }) } as never);
  expect(metadata.robots).toEqual({ index: false, follow: true });
  expect(String(metadata.metadataBase)).toBe("https://account.sharadox.com/");
});
