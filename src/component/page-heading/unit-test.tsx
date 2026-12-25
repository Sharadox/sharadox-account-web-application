import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { PageHeading } from "@sharadox/sharadox-account-web-application/component/page-heading";

afterEach(cleanup);

test("the page's one heading, with its eyebrow and text", () => {
  render(<PageHeading eyebrow="Rules" title="The Rules" text="The same for everyone." />);
  expect(screen.getByRole("heading", { level: 1, name: "The Rules" })).toBeTruthy();
  expect(screen.getByText("The same for everyone.")).toBeTruthy();
});

test("without text, no paragraph", () => {
  const { container } = render(<PageHeading eyebrow="Rules" title="The Rules" />);
  // The eyebrow alone.
  expect(container.querySelectorAll("p")).toHaveLength(1);
});
