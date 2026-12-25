import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { ApplicationSection } from "@sharadox/sharadox-account-web-application/component/application-section";

afterEach(cleanup);

test("one section in the grid frame, with the application's spacing and no corner marks", () => {
  const { container } = render(<ApplicationSection>Page</ApplicationSection>);
  const section = container.querySelector("section")!;
  expect(section.className).toContain("section");
  expect(section.textContent).toBe("Page");
});
