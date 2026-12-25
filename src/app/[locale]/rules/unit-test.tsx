import type { ReactElement } from "react";
import { expect, test, vi } from "vitest";
import { ApplicationSection } from "@sharadox/sharadox-account-web-application/component/application-section";

vi.mock("@sharadox/sharadox-account-web-application/action/account", () => ({ readRulePageAction: vi.fn() }));
vi.mock("@sharadox/sharadox-account-web-application/component/account-slot", () => ({
  pageAccount: () => ({ href: "/pt" }),
}));
vi.mock("@sharadox/sharadox-account-web-application/server/account-data", () => ({
  cachedRules: async () => [],
}));
vi.mock("@sharadox/sharadox-account-web-application/server/main-site", () => ({
  mainSiteAddress: () => "https://development.sharadox.com",
}));
vi.mock("next/server", () => ({ connection: async () => {} }));

const { default: RulesPage, generateMetadata } = await import("./page");

test("the Rules sit in an application's section, like the account's other pages, under the Account lockup", async () => {
  const frame = (await RulesPage({ params: Promise.resolve({ locale: "pt" }) } as never)) as ReactElement<{
    product: string;
    children: ReactElement;
  }>;
  expect(frame.props.product).toBe("account");
  expect(frame.props.children.type).toBe(ApplicationSection);
});

test("the Rules are a public page of the account site, titled in the page's language", async () => {
  const metadata = await generateMetadata({ params: Promise.resolve({ locale: "pt" }) } as never);
  expect(metadata.title).toMatchObject({ default: "As Regras" });
  expect(String(metadata.metadataBase)).toBe("https://account.sharadox.com/");
  expect(metadata.robots).not.toEqual({ index: false, follow: true });
});
