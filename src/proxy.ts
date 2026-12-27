import type { NextRequest, NextResponse } from "next/server";
import { pageAddressPass } from "@sharadox/sharadox-account-web-application/server/page-address";

/**
 * Hands each page of Account Settings its own address (`server/page-address`), so a signed-out visitor sent to sign in
 * comes back to that page (a layout gets no address otherwise). It runs on those pages only (`config.matcher`, a
 * unit test keeps it in step with the areas), never on the rest of the site.
 */
export function proxy(request: NextRequest): NextResponse {
  return pageAddressPass(request);
}

export const config = {
  // Account Settings: `/<locale>` (Profile) and `/<locale>/<area>` (account-web-library's ACCOUNT_AREAS). Constants
  // only: Next.js reads them at build.
  matcher: [
    "/(en|pt)",
    "/(en|pt)/(authentication-methods|encryption|access|communications|applications|punishments|data)",
  ],
};
