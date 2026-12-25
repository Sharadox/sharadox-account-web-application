import { ACCOUNT_AREAS } from "@sharadox/account-web-library/account-area";
import { protectForms } from "@sharadox/form-web-library/form-protect";
import { LOCALES } from "@sharadox/sharadox-web-library/content/locale";

// Vercel BotID vouches for the submissions of every page whose forms send a code or make a row (a server action posts
// to the page it runs on): signing in, Sign In with Sharadox, and every Account Settings area (any of them shows
// the Ban screen's Punishment Review to an account under a Ban; the Profile is the site's root). The server refuses what
// it calls a bot. Pages stay open to everyone, crawlers included. A new page with such a form: add its path here.
const ACCOUNT_PATHS = [
  ...ACCOUNT_AREAS.map(({ path }) => (path ? `/${path}` : "")),
  "/authentication",
  "/authorization",
];

protectForms(LOCALES.locales.flatMap((locale) => ACCOUNT_PATHS.map((path) => `/${locale}${path}`)));
