import { headers } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";

/** The request header the proxy (`src/proxy.ts`) sets to the page's own address, for the page to read. */
export const PAGE_ADDRESS_HEADER = "x-page-address";

/**
 * The proxy's work: hands the page its own path and query (no host: a return address on this site), in place of
 * anything the browser sent under that name. Layouts get no address otherwise.
 *
 * @example
 * export const proxy = pageAddressPass;
 */
export function pageAddressPass(request: NextRequest): NextResponse {
  const passed = new Headers(request.headers);
  passed.set(PAGE_ADDRESS_HEADER, `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.next({ request: { headers: passed } });
}

/**
 * The page's own path and query, as the proxy handed it on (undefined where it didn't run). It reads the request's
 * headers, so only ever inside a `Suspense`.
 *
 * @example
 * const here = await readPageAddress(); // "/en/access?from=mail"
 */
export async function readPageAddress(): Promise<string | undefined> {
  return (await headers()).get(PAGE_ADDRESS_HEADER) ?? undefined;
}
