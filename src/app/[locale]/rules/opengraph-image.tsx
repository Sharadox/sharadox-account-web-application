import { ACCOUNT_PAGE } from "@sharadox/sharadox-account-web-application/content/account-page";
import { pageShareCard } from "@sharadox/sharadox-account-web-application/utility/page-share-card";

/** The Rules' own share card, with their title in each language. */
const card = pageShareCard(ACCOUNT_PAGE.rules.path);
export const { size, contentType, alt, generateStaticParams } = card;
export default card.image;
