"use client";
import { usePathname } from "next/navigation";
import { ApplicationFrame } from "@sharadox/sharadox-web-library/component/application-frame";
import { NotFound } from "@sharadox/sharadox-web-library/component/not-found";
import { PageFrame } from "@sharadox/sharadox-web-library/component/page-frame";
import { remoteAccount } from "@sharadox/sharadox-web-library/component/remote-account-slot";
import { LOCALES } from "@sharadox/sharadox-web-library/content/locale";
import type { NotFoundPageProperties } from "@sharadox/sharadox-account-web-application/component/not-found-page/type";

/** This site's own session routes, by path (the account part's address: the site itself). */
const THIS_SITE = "";

/**
 * The whole 404 page, with the same bar and footer as every other page of the site: the "[icon] Sharadox / Account" lockup, the
 * main site's sections (at `mainSite`) and the account part, read in the browser from this site's own session routes
 * (as the main site's bar reads them). Not-found pages get no route parameters, so the language comes from the
 * address: its first segment when it is a published locale, otherwise the default. The language switch keeps the rest
 * of the address. `framed` adds the account's frame where no layout gives it (the global 404).
 *
 * @example
 * <NotFoundPage mainSite={mainSiteAddress()} />
 */
export function NotFoundPage({ path, mainSite, framed }: NotFoundPageProperties) {
  const current = usePathname();
  const address = path ?? current ?? "/";
  const { locale, path: after } = LOCALES.splitPath(address);
  const page = (
    <PageFrame
      locale={locale}
      path={after}
      mainSite={mainSite}
      product="account"
      account={remoteAccount(locale, THIS_SITE)}
    >
      <NotFound locale={locale} path={address} />
    </PageFrame>
  );
  return framed ? (
    <ApplicationFrame product="account" locale={locale}>
      {page}
    </ApplicationFrame>
  ) : (
    page
  );
}
