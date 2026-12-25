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

- `/<locale>`: Account Settings' Profile; `/<locale>/<area>` its other areas (`authentication-methods`, `access`,
  `communications`, `applications`, `punishments`, `data`); `/<locale>/authentication` (sign in or create an account);
  `/<locale>/authorization` (Sign In with Sharadox); `/<locale>/communication/disable`; `/<locale>/rules`.
- `/api/account/…`, `/api/oauth/…`, `/api/communication/disable`, `/api/maintenance`, `/api/test-data/reset`,
  `/api/session/…`, `/avatar/<file>`, `/openapi.json`, `/llms.txt`.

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
account-web-library's `answerSession`), with the browser's cookies, only for exactly sharadox.com's and this site's
origins on the same branch (`src/server/company-origin`), a change only with one of them as its `Origin`, never cached.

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
  check on every form page (`src/instrumentation-client.ts`), quotas per account (`src/server/account-quota`).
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
  `test-punishment-review`; codes from account-web-library's `testAuthenticatorCode`).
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
