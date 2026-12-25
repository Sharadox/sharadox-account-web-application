import { Suspense } from "react";
import { AccountPanel } from "@sharadox/sharadox-account-web-application/component/account-panel";
import type { Locale } from "@sharadox/sharadox-web-library/content/locale/type";
import { disableCommunicationFromLinkAction } from "@sharadox/sharadox-account-web-application/action/account";
import { CommunicationDisableForm } from "@sharadox/sharadox-account-web-application/component/communication-disable-form";

async function Form({
  locale,
  searchParams,
}: {
  locale: Locale;
  searchParams: PageProps<"/[locale]/communication/disable">["searchParams"];
}) {
  const ticket = (await searchParams).ticket;
  return (
    <CommunicationDisableForm
      locale={locale}
      ticket={typeof ticket === "string" ? ticket : ""}
      disable={disableCommunicationFromLinkAction}
    />
  );
}

/** An email's link that turns a Communication off for its Email (the inactivity warnings), without a Sign In: it asks first. */
export default async function CommunicationDisable({
  params,
  searchParams,
}: PageProps<"/[locale]/communication/disable">) {
  const locale = (await params).locale as Locale;
  return (
    <AccountPanel>
      <Suspense fallback={null}>
        <Form locale={locale} searchParams={searchParams} />
      </Suspense>
    </AccountPanel>
  );
}
