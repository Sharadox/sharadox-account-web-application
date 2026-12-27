# sharadox-account-web-application

The **Sharadox Account** site: signing in and creating an account, Account Settings, the Rules, Sign In with Sharadox
and the account API for agents, at https://account.sharadox.com. One Sharadox Account signs in on every
`<something>.sharadox.com` site, and on the brands that use Sharadox's accounts (micaelpires.com, through its own
account site, as a Sharadox product). It looks and moves exactly like https://sharadox.com
([sharadox-web-application](https://github.com/Sharadox/sharadox-web-application)): the same bar, footer, styles
(color and corner) and fonts from `@sharadox/sharadox-web-library`, with the lockup "[icon] Sharadox / Account" as two
links (sharadox.com's home on the same branch, then Account Settings), and every section link of the main site leading
there on the same branch (`src/server/main-site`).

It was made from the Luis Pires Decor account site (luis-pires-decor-account-web-application), without anything
specific to that company (its platform, lead access, invoices, 3D and gold styles).

Built on the Sharadox engineering standard (see `template-web-application`): TypeScript, Next.js App Router, Turborepo
with the Vercel Remote Cache, Sass modules, ESLint, Prettier, Vitest, Playwright.

## Addresses

- `/<locale>`: Account Settings' Profile; `/<locale>/<area>` its other areas (`authentication-methods`, `encryption`,
  `access`, `communications`, `applications`, `punishments`, `data`); `/<locale>/authentication` (sign in or create an account);
  `/<locale>/authorization` (Sign In with Sharadox); `/<locale>/communication/disable`; `/<locale>/rules`.
- `/api/account/…`, `/api/oauth/…`, `/api/communication/disable`, `/api/communication/send`, `/api/maintenance`, `/api/test-data/reset`,
  `/api/session/…`, the key routes (`/api/passkey/…`, `/api/account/key/…`, `/api/account/public-key/read`,
  `/api/access/key/set`, `/api/access/self/read`), `/avatar/<file>`, `/openapi.json`, `/llms.txt`.

Account Settings and the sign-in pages are `noindex`; the Rules and the rest are open to search engines and AI
crawlers (`robots.ts`, `sitemap.ts`).

## Sessions

A sign in here holds for every `<something>.sharadox.com` site: the Access cookies are written for the domain
`sharadox.com` (`src/server/access-cookie`, `cookieDomain`); a local server keeps them on its host. Environments never
share a session: production's cookies are `__Secure-access` and `__Secure-access-current`, every other deployment's
(development and the feature previews, which share the development database) `__Secure-development-access` and
`__Secure-development-access-current`, and each token is checked against that environment's own database.

sharadox.com stays static and without a database: its bar reads the session in the browser from this site's routes
`/api/session/read` (GET), `/api/session/account/switch`, `/api/session/sign-out`, `/api/session/communication/list`
(GET), `/api/session/communication/read` and `/api/session/communication/delete` (`src/server/session`,
account-web-library's `answerSession`), with the browser's cookies, only for exactly the company's origins on the same
branch (`src/server/company-origin`: sharadox.com, this site and the products, Sharadox Calendar and Sharadox
Credentials, through account-web-library's `productOrigins`; never another branch's, never a wildcard, so production
never trusts a preview), a change only with one of them as its `Origin`, never cached. The same origins are the
return addresses a sign-in may go back to.

## Passkeys and end-to-end encryption

- **Passkeys:** the server's relying party (`src/server/account-server`, `siteRelyingParty`) is the registrable domain,
  `sharadox.com`, named Sharadox, with this site's origin and the products' on the same branch, so a passkey made here
  works on calendar.sharadox.com and credentials.sharadox.com too (a local server: `localhost`, no products). The
  sign-in page offers Sign In With a Passkey (`AuthenticationScreen`'s `startPasskey`; its fallback draws the button
  too); Authentication lists the passkeys (`PasskeyPanel`: add, Required, delete; adding and deleting ask for a recent
  Authentication).
- **Encryption** (`/<locale>/encryption`): `EncryptionPanel` (set up the account's end-to-end keys with a recovery
  phrase, unlock them on this device with a passkey or the phrase, a new phrase, which passkeys open the data) and
  `StoredDataList` (every field the account system stores, and how: End-to-End Encrypted, Encrypted on Our Servers,
  Not Encrypted, with why). The keys are made and opened in the browser, in memory only; the server keeps them sealed.
- **Key operations** (`src/server/key-operation-list`): what those screens do, run by their server actions with the
  same checks as every account operation. For agents and the products they are account-web-library's key routes
  (`answerKeyRoute`, `src/server/key-route`, one catch-all per prefix: `src/app/api/passkey`, `access`,
  `account/key`, `account/public-key`), described in `/openapi.json`: with a Bearer token from anywhere, with the
  browser's cookies only from the company's origins on this branch. Passkeys and the encryption state are read fresh
  on every request (the key routes change them without this site's cache tags).
- **The products in the account system:** `src/server/product-application` declares Sharadox Calendar
  (`sharadox-calendar-web-application`, Action `calendar`, Roles `calendar-index`, `calendar-ban`) and Sharadox
  Credentials (`sharadox-credentials-web-application`, Action `credentials`, Roles `credentials-index`,
  `credentials-ban`) as sub-Applications of this site's; the seed sets them up (`prepareAccountSystem`'s
  `subApplications`), so every account has their Index Roles and a test data reset brings them back. The
  declarations themselves are sharadox-web-library's (`content/product-application`: `CALENDAR_APPLICATION`,
  `CREDENTIALS_APPLICATION`), shared with the products, so the two always match; Calendar's carries its
  `event-reminder` Communication (`src/server/product-communication`'s `EVENT_REMINDER`, declared from
  sharadox-web-library's `content/event-reminder`). **Both are closed** on every branch (owner's decision,
  2026-12-27; account-web-library 0.41.0's Closed Applications): only the owner and, off production, the test
  accounts (each product's `previewAccounts`, from `TEST_ACCOUNTS`) hold the entry Roles `calendar-entry` and
  `credentials-entry`; any other account gets `closed` (403) on every product route and from Create Access. The owner
  lets someone in by giving them the entry Role (Roles). A test data reset empties the closed and entry tables, and the
  seed puts them back. The migration (0022) is the library's, run by `pnpm database:migrate`.
- **Communications from products:** `POST /api/communication/send` (account-web-library's `answerCommunicationSend`,
  in `/openapi.json` with the `applicationAccess` scheme): Sharadox Calendar, with its own Access from the token
  endpoint (`client_credentials`), sends its event reminder to an account (`{ accountId, communication, values }`)
  without ever holding the account's Email; the addresses may lead only to Calendar's origin on this deployment's
  branch (`communicationSendApplications`). The Communications screen names and describes it
  (sharadox-web-library's `content/product-communication`).
- **Browser storage:** none added here. The account key stays in the page's memory; passkeys live in the person's
  authenticator. "Keep This Device Unlocked" (an IndexedDB key on the product's own origin, with its share kept here
  through `/api/account/key/device-share/…`) belongs to the products' unlock screen.

## The account

The screens come from `@sharadox/account-web-library`, dressed with sharadox-web-library's interface style
(`ApplicationFrame product="account"` in the locale layout, with the notifications); this site gives them their data
and their server actions.

- **Frame:** `src/app/[locale]/layout.tsx` (Geist, `StyleScript` with every style group, structured data, smooth
  scrolling, `ApplicationFrame`), `src/app/[locale]/(account)/layout.tsx` (`PageFrame` with `mainSite`,
  `product="account"` and the account part of the bar), `src/component/application-section`, `page-heading`,
  `account-panel` (site-local until sharadox-web-library has them).
- **Routes:** the same as the Luis Pires Decor account site: authentication (`?return=` back to the page it started
  from, checked by `src/server/return-address`; `?add`; `?confirm`), Account Settings in one layout that sends a
  signed-out visitor to sign in and back, Sign In with Sharadox (`/authorization`), the Rules, the Communication
  disable page and the 404 pages (`src/component/not-found-page`, with the same bar and footer).
- **Operations:** every account operation is defined once (`src/server/account-operation-list`) and runs three ways:
  the screens' server actions (`src/action/account`), the API for agents (`POST /api/account/<object path>/<verb>`
  with `Authorization: Bearer <Access token>`, described by `/openapi.json` and `/llms.txt`), and the tests.
- **Speed:** every card draws at once; its data streams in its own `Suspense` (`src/server/screen-data`), cached per
  account (`src/server/account-data`, `"use cache"`, `cacheTag`, `updateTag`; `staleTimes.dynamic` 300 s).
- **Protection:** proof of work on every code sent, rate limits per account and per address, Vercel BotID's Basic
  check on every form page (`src/instrumentation-client.ts`; what it calls a bot is refused `unconfirmed`, "We couldn't
  confirm this came from a person", never the sending cap's `unavailable`), quotas per account (`src/server/account-quota`).
- **Create Access:** a key may be made for the site's own Application or any of its sub-Applications (Sharadox
  Calendar, Sharadox Credentials: an artificial-intelligence or Application Access works only in the Application it
  was made for), never another, and never a closed one for an account it doesn't let in (`findGrantableApplication`:
  `closed`, 403); the panel lists their Actions by Application, named by `src/server/application-word`
  (`listGrantableActions`, cached minutes, as a product's deploy step can add Actions without this site's tags).
- **Migrations:** a Vercel deploy step (`vercel.json` runs `pnpm database:migrate` after the build): `index` and
  `development` apply the account library's pending migrations; a feature preview only logs them. The database is
  sharadox.com's, `sharadox-database` (Neon, `aws-us-east-1`, branches `index` and `development`), the account system
  in its own schema `account`; a Sharadox product (micaelpires.com) gets its own schema there.
- **Start:** at the first request `prepareAccountSystem` makes the owner's account (name and identifier `Sharadox`,
  `ACCOUNT_OWNER_EMAIL`), the Application `sharadox-web-application` and its Rules (sharadox-web-library's
  `content/account-rule`). On development branches only, the test accounts (`src/server/test-account`):
  `administration+normal@`, `+temporary-ban@`, `+permanent-ban@` and `+punishment-review@sharadox.com`, with their
  Bans and Punishment Review, and the Authenticator Applications agents sign in with
  (`TEST_AUTHENTICATOR_SECRETS`: `Sharadox`, `test-normal`, `test-temporary-ban`, `test-permanent-ban`,
  `test-punishment-review`; codes from account-web-library's `testAuthenticatorCode`), and the products' known
  Application secrets (`TEST_APPLICATION_SECRETS`, `src/server/test-application-secret`), set after the
  sub-Applications so Sharadox Calendar's `client_credentials` survive every test data reset.
- **Reset Test Data (development only):** `POST /api/test-data/reset` deletes every account and everything made since
  (files first) and puts the seed back. It refuses on production, on `index` and on any database but the development
  endpoint (`src/server/test-data-allowed`, `DEVELOPMENT_DATABASE_ENDPOINT`: a placeholder until the Neon project
  exists, so every reset is refused). The button (sign-in page, Account Settings → Data) shows only where allowed;
  `sharadox test-data-reset sharadox-account-web-application` calls the route from the tool.
- **Daily maintenance:** `.github/workflows/daily-maintenance.yml` on GitHub's runners at 02:23 UTC: each
  environment's `/api/maintenance` (https://account.sharadox.com and https://development.account.sharadox.com) through
  Vercel's Protection Bypass for Automation, then the production database's backup into the bucket `sharadox-database`
  (`index/backup/`, kept 35 days) with GitHub's identity (`vars.BACKUP_ROLE`); on the first of each month the restore
  drill instead.
- **Branch files:** `.github/workflows/branch-file-deletion.yml` deletes a deleted branch's files through
  development's `/api/maintenance/branch/delete`.
- **End-to-end tests** run on Postgres in memory with codes written to `test-results/outbox.jsonl`.

## Environment (Vercel)

Names only; values in the credentials snapshot. Set for production and preview unless said otherwise:

- `DATABASE_URL` (Neon, pooled; `DATABASE_URL_UNPOOLED` too if the integration sets it), `ACCOUNT_SECRET` (32+
  characters, one per environment), `CRON_SECRET` (one per environment)
- `ACCOUNT_OWNER_EMAIL` (administration@sharadox.com on previews, the owner's real Email on production)
- `EMAIL_SENDER_ADDRESS` (`"Sharadox" <communications@web.sharadox.com>`), `EMAIL_SERVER_AMAZON_SES_ROLE`
  (`/sharadox/ses/sharadox-account-web-application-email-sending`), `EMAIL_SERVER_AMAZON_SES_REGION` (us-east-1)
- `FILE_STORAGE_AMAZON_S3_BUCKET` (`sharadox-web-application`), `FILE_STORAGE_AMAZON_S3_REGION` (us-east-1),
  `FILE_STORAGE_AMAZON_S3_ROLE` (`/sharadox/storage/sharadox-account-web-application-storage` on production, `-preview`
  on preview); objects under `<branch>/account/…`
- `TEST_AUTHENTICATOR_SECRETS` (preview only, sensitive)
- `TEST_APPLICATION_SECRETS` (preview only, sensitive): a JSON list `[{ "identifier":
"sharadox-calendar-web-application", "secret": "<32 characters or more>" }]`, each product's known
  `client_credentials` secret, which the development seed stores (as its SHA-256) after every start and test data
  reset; the product's own variable holds the same secret. Malformed, the seed stops without printing it.
- `TURBOREPO_REMOTE_CACHE_SIGNATURE_KEY`

GitHub secrets: `PRODUCTION_CRON_SECRET`, `DEVELOPMENT_CRON_SECRET`, `VERCEL_AUTOMATION_BYPASS_SECRET`,
`BACKUP_ENCRYPTION_KEY`, `DATABASE_BACKUP_URL`; repository variable `BACKUP_ROLE`.

## Commands

- `pnpm development:start`
- `pnpm verify`: everything continuous integration runs, cached by Turborepo.
- `pnpm exec playwright test --update-snapshots`: accept intended visual changes.

## Branches and addresses

| Branch                  | Address                                                  | Who can open it  |
| ----------------------- | -------------------------------------------------------- | ---------------- |
| `index`                 | https://account.sharadox.com                             | Everyone         |
| `development`           | https://development.account.sharadox.com                 | Vercel team only |
| `<feature>.development` | https://&lt;feature&gt;.development.account.sharadox.com | Vercel team only |

Work on `<feature>.development` and review it at its own address. Then merge into `development` (squash) and on into
`index` (merge commit). There is no `vercel.app` address.

## License

Sharadox Verifiable Source License (Licença de Código Verificável Sharadox), version 0.3.0: © Micael Pires (Sharadox).
See `LICENSE.md`; the Portuguese text in `source/license/portuguese.md` is the binding one.
