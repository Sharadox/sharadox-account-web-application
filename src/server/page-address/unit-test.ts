import { NextRequest } from "next/server";
import { expect, test, vi } from "vitest";

const headers = vi.fn<() => Promise<Headers>>();
vi.mock("next/headers", () => ({ headers }));
const { PAGE_ADDRESS_HEADER, pageAddressPass, readPageAddress } =
  await import("@sharadox/sharadox-account-web-application/server/page-address");

/** The request headers a response from the proxy hands on to the page (`NextResponse.next({ request })`). */
function passedOn(response: Response, name: string): string | null {
  return response.headers.get(`x-middleware-request-${name}`);
}

test("the proxy hands the page its own path and query, never its host, and never what the browser claimed", () => {
  const request = new NextRequest("https://development.account.sharadox.com/en/access?from=mail&x=1#accesses", {
    headers: { [PAGE_ADDRESS_HEADER]: "https://elsewhere.example" },
  });
  expect(passedOn(pageAddressPass(request), PAGE_ADDRESS_HEADER)).toBe("/en/access?from=mail&x=1");
  expect(passedOn(pageAddressPass(new NextRequest("https://account.sharadox.com/pt")), PAGE_ADDRESS_HEADER)).toBe(
    "/pt",
  );
});

test("the page reads it back on the server, undefined when no proxy set it", async () => {
  headers.mockResolvedValueOnce(new Headers({ [PAGE_ADDRESS_HEADER]: "/en/data?x=1" }));
  expect(await readPageAddress()).toBe("/en/data?x=1");
  headers.mockResolvedValueOnce(new Headers());
  expect(await readPageAddress()).toBeUndefined();
});
