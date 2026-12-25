import type { Metadata } from "next";
import { NotFoundPage } from "@sharadox/sharadox-account-web-application/component/not-found-page";
import { mainSiteAddress } from "@sharadox/sharadox-account-web-application/server/main-site";

export const metadata: Metadata = { title: "404" };

export default function NotFound() {
  return <NotFoundPage mainSite={mainSiteAddress()} />;
}
