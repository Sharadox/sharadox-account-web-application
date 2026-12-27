// @vitest-environment happy-dom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { installBrowserEnvironment } from "@sharadox/test-web-library/browser-environment";

const pathname = vi.fn<() => string | null>(() => "/pt/nada");
vi.mock("next/navigation", () => ({
  usePathname: () => pathname(),
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));
const { NotFoundPage } = await import("@sharadox/sharadox-account-web-application/component/not-found-page");

const MAIN_SITE = "https://development.sharadox.com";
/** Every address asked, over every test (this site's session is read once per page load, then shared). */
const requests: string[] = [];

beforeEach(() => {
  installBrowserEnvironment();
  // Nobody signed in on this browser, as this site's session route answers.
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      requests.push(url);
      return Response.json({ accounts: null, unread: 0 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("speaks the language of the address and keeps the rest of it in the language switch", async () => {
  await act(async () => render(<NotFoundPage mainSite={MAIN_SITE} />));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Esta página está fora do mapa.");
  expect(screen.getByRole("link", { name: "EN" }).getAttribute("href")).toBe("/en/nada");
});

test("the same bar and footer as every other page of the site: the owner's logo, the main site's sections, the account part", async () => {
  history.replaceState(null, "", "/pt/nada?de=email");
  await act(async () => render(<NotFoundPage mainSite={MAIN_SITE} />));
  const header = screen.getByRole("banner");
  expect(header.querySelector('a[aria-label="Página Inicial da Sharadox"]')?.getAttribute("href")).toBe(
    `${MAIN_SITE}/pt`,
  );
  expect(header.querySelector('a[aria-label="Sharadox Account"]')).toBeNull();
  // The account part, read from this site's own session route; the Sign In button comes back to the 404's address; the footer's Account leads to Account Settings.
  expect(new Set(requests)).toEqual(new Set(["/api/session/read"]));
  expect(screen.getByRole("link", { name: "Iniciar Sessão" }).getAttribute("href")).toBe(
    `/pt/authentication?return=${encodeURIComponent("/pt/nada?de=email")}`,
  );
  expect(screen.getByRole("link", { name: "Conta" }).getAttribute("href")).toBe("/pt");
});

test("on its own (no route's layout around it), it brings the account's frame: its look and its notifications", async () => {
  const { container } = await act(async () => render(<NotFoundPage mainSite={MAIN_SITE} framed />));
  expect(screen.getByRole("region", { name: "Comunicações" })).toBeTruthy();
  expect(container.innerHTML).toContain("--account-");
});

test.each([
  ["/somewhere/else", "/en"],
  ["/pt", "/en"],
])("falls back to the default language and the home page (%s)", async (path, english) => {
  await act(async () => render(<NotFoundPage path={path} mainSite={MAIN_SITE} />));
  expect(screen.getByRole("link", { name: "EN" }).getAttribute("href")).toBe(english);
});

test("works before the address is known", async () => {
  pathname.mockReturnValueOnce(null);
  await act(async () => render(<NotFoundPage mainSite={MAIN_SITE} />));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("This page is off the map.");
});
