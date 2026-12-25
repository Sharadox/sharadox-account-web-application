import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { LocaleTransitionStyle } from "@sharadox/internationalization-web-library/locale-transition-style";
import { translate } from "@sharadox/internationalization-web-library/translate";
import { pageMetadata } from "@sharadox/metadata-web-library/page-metadata";
import { SmoothScroll } from "@sharadox/scroll-web-library/smooth-scroll";
import { StyleScript } from "@sharadox/style-web-library/style-script";
import { ApplicationFrame } from "@sharadox/sharadox-web-library/component/application-frame";
import { StructuredData } from "@sharadox/sharadox-web-library/component/structured-data";
import { ACCOUNT } from "@sharadox/sharadox-web-library/content/account";
import { LOCALES } from "@sharadox/sharadox-web-library/content/locale";
import { SITE } from "@sharadox/sharadox-web-library/content/site";
import { STYLES } from "@sharadox/sharadox-web-library/content/style";
import { separated } from "@sharadox/web-library/text/separated";
import "@sharadox/sharadox-account-web-application/style/global/index.scss";

export const generateStaticParams = () => LOCALES.staticParams();
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  colorScheme: "dark light",
};

/**
 * The account site's metadata (account.sharadox.com, on every branch its own address): "Account · Sharadox", and
 * every page's title before Sharadox's name; the account's share card is the opengraph-image beside it.
 */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!LOCALES.isLocale(locale)) return {};
  return pageMetadata({
    name: SITE.name,
    url: SITE.accountUrl,
    locales: LOCALES,
    locale,
    title: separated(translate(ACCOUNT.account, locale), SITE.name),
    titleTemplate: separated("%s", SITE.name),
    description: translate(ACCOUNT.description, locale),
    keywords: SITE.keywords[locale],
  });
}

/**
 * Every page of the account site, like sharadox.com's: Geist, the styles the visitor chose (set before React loads),
 * smooth scrolling, and the account's frame (the interface pieces in Sharadox's look and the notifications).
 */
export default async function Layout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!LOCALES.isLocale(locale)) notFound();
  return (
    // The style script sets data-style-* on <html> before React loads, so the attributes differ on purpose.
    <html
      lang={LOCALES.languageTag(locale)}
      className={`${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <StyleScript configuration={STYLES} />
        <LocaleTransitionStyle />
      </head>
      <body id="top">
        <StructuredData locale={locale} />
        <SmoothScroll />
        <ApplicationFrame product="account" locale={locale}>
          {children as ReactNode}
        </ApplicationFrame>
      </body>
    </html>
  );
}
