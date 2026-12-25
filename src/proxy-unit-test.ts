import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { expect, test } from "vitest";
import { ACCOUNT_AREAS, accountSectionPath } from "@sharadox/account-web-library/account-area";
import { LOCALES } from "@sharadox/sharadox-web-library/content/locale";
import { config, proxy } from "@sharadox/sharadox-account-web-application/proxy";
import { PAGE_ADDRESS_HEADER } from "@sharadox/sharadox-account-web-application/server/page-address";

const runs = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });

test("runs on every page of Account Settings, in each language, and nowhere else", () => {
  for (const locale of LOCALES.locales)
    for (const { key } of ACCOUNT_AREAS) {
      const path = accountSectionPath(locale, key);
      expect(runs(path), path).toBe(true);
      expect(runs(`${path}?from=mail`), path).toBe(true);
    }
  for (const elsewhere of [
    "/en/authentication",
    "/en/authorization",
    "/en/rules",
    "/pt/communication/disable",
    "/api/session/read",
    "/en/access/more",
    "/de/access",
    "/source/photo/a.jpg",
  ])
    expect(runs(elsewhere), elsewhere).toBe(false);
});

test("hands the page its address", () => {
  const response = proxy(new NextRequest("https://account.sharadox.com/en/data?x=1"));
  expect(response.headers.get(`x-middleware-request-${PAGE_ADDRESS_HEADER}`)).toBe("/en/data?x=1");
});
