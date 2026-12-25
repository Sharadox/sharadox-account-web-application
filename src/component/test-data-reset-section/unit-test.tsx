import { expect, test, vi } from "vitest";

const allowed = vi.hoisted(() => ({ value: false }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@sharadox/sharadox-account-web-application/server/test-data-reset", () => ({
  testDataResetAllowed: () => allowed.value,
}));
const { TestDataResetGate, TestDataResetSection } =
  await import("@sharadox/sharadox-account-web-application/component/test-data-reset-section");

test("only on a development deployment: the Test Data section with Reset Test Data, back to sign in after", async () => {
  expect(await TestDataResetGate({ locale: "en" })).toBeNull();
  allowed.value = true;
  const section = (await TestDataResetGate({ locale: "pt" })) as { props: Record<string, unknown> };
  expect(section.props).toMatchObject({ id: "test-data", title: "Dados de Teste" });
  const card = section.props.children as { props: Record<string, unknown> };
  expect(card.props).toMatchObject({
    locale: "pt",
    href: "/api/test-data/reset",
    signInHref: "/pt/authentication",
  });
  expect(TestDataResetSection({ locale: "en" }).props.children).toMatchObject({ props: { locale: "en" } });
});
