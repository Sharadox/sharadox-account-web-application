import { ACCOUNT_PAGE } from "@sharadox/sharadox-account-web-application/content/account-page";
import { pageShareCard } from "@sharadox/sharadox-account-web-application/utility/page-share-card";

/** The account site's share card, with its title in each language, for every page of Account Settings. */
const card = pageShareCard(ACCOUNT_PAGE.home.path);
export const { size, contentType, alt, generateStaticParams } = card;
export default card.image;
