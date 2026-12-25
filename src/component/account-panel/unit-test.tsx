import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { AccountPanel } from "@sharadox/sharadox-account-web-application/component/account-panel";

afterEach(cleanup);

test("puts the form in a card", () => {
  const { container } = render(<AccountPanel>Form</AccountPanel>);
  expect(container.firstElementChild!.className).toBe("card");
  expect(container.textContent).toBe("Form");
});
