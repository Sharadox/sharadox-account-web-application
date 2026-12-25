// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installBrowserEnvironment } from "@sharadox/test-web-library/browser-environment";
import { CommunicationDisableForm } from "@sharadox/sharadox-account-web-application/component/communication-disable-form";

beforeEach(() => installBrowserEnvironment());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("asks first, then turns the Communication off for the link's Email with its ticket and says so", async () => {
  const disable = vi.fn(async () => null);
  render(<CommunicationDisableForm locale="en" ticket="a-ticket" disable={disable} />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Turn Off a Communication");
  expect(screen.getByText(/^Turn this Communication off for this Email\?/)).toBeTruthy();
  expect(disable).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Turn Off" })));
  expect(disable).toHaveBeenCalledWith("a-ticket");
  expect(await screen.findByText("Turned off. You can turn it back on in Account Settings.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Turn Off" })).toBeNull();
});

test("a link that no longer works says so, in Portuguese too, and so does one without a ticket", async () => {
  const disable = vi.fn(async () => ({ reason: "ticket" }));
  render(<CommunicationDisableForm locale="pt" ticket="old" disable={disable} />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Desligar" })));
  expect(await screen.findByText("Esta ligação já não funciona. Entre para gerir as suas Comunicações.")).toBeTruthy();
  cleanup();
  render(<CommunicationDisableForm locale="en" ticket="" disable={disable} />);
  expect(screen.getByText("This link no longer works. Sign in to manage your Communications.")).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
});
