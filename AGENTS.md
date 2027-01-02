# sharadox-account-web-application: agent guide

Read the workspace guide first, [`../sharadox-tool/AGENTS.md`](https://github.com/Sharadox/sharadox-tool/blob/index/AGENTS.md): its rules are never broken, and its topic files in `../sharadox-tool/agent/topic/` (`site.md`, `domain.md`, `engineering-standard.md`, and `application.md` for anything people sign in to here) hold the details. This file holds only what is particular to this repository.

## What it is for

The **Sharadox Account** site: signing in and creating an account, Account Settings, the Rules, Sign In with Sharadox
and the account API for agents, at https://account.sharadox.com (a subdomain site, kept as it is until it moves to
`sharadox.com/account`; see `application.md`). One Sharadox Account signs in on every `<something>.sharadox.com` site
and on the brands that use Sharadox's accounts (micaelpires.com, with its own schema in Sharadox's database). A thin
Next.js site over `@sharadox/account-web-library` (the screens, the account system, its migrations) and
`@sharadox/sharadox-web-library` (the bar, footer, styles, fonts and logo), so it feels like https://sharadox.com
([sharadox-web-application](https://github.com/Sharadox/sharadox-web-application)) was never left: the main site's
section links lead there on the same branch (`src/server/main-site`), and sharadox.com's bar shows the account part
from this site's session routes.

## Layout

The standard layout (see `engineering-standard.md`), and:

- `src/app/`: the routes (App Router), thin files calling the libraries:
  - `[locale]/(account)/(settings)/`: Account Settings, `/<locale>` (Profile) and `/<locale>/<area>`
    (`authentication-methods`, `encryption`, `access`, `communications`, `applications`, `punishments`, `data`), in
    one layout that sends a signed-out visitor to sign in and back to that page (`src/server/sign-in-address`);
  - `[locale]/(account)/authentication`, `authorization` (Sign In with Sharadox), `communication/disable`;
    `[locale]/rules`;
  - `api/account/[...path]` (every account operation for agents), the key routes `api/passkey/[...path]`,
    `api/access/[...path]`, `api/account/key/[...path]`, `api/account/public-key/[...path]` (`src/server/key-route`),
    `api/account/export/download`, `api/oauth/token`, `api/oauth/introspection`, `api/communication/disable`,
    `api/communication/send` (the products' Communications), `api/maintenance` (the daily routine),
    `api/maintenance/branch/delete`, `api/test-data/reset`; `avatar/[file]`;
  - `openapi.json`, `llms.txt` (the site's own, about the business and how agents use an account),
    `.well-known/security.txt`, `robots.ts`, `sitemap.ts`, `manifest.ts`, the icons and every page's
    `opengraph-image.tsx`.
- `src/action/account/`: the screens' server actions.
- `src/server/`: the site's server code, one thing per folder: `access-cookie` (cookie names and domain),
  `account-server` (starts the account library's server from the environment, with the passkeys' relying party),
  `account-operation-list` (every operation, defined once), `key-operation-list` (passkeys and the end-to-end keys,
  for the screens; agents use the key routes), `key-route`, `product-application` (Calendar and Credentials as
  sub-Applications, from sharadox-web-library), `product-communication` (Calendar's event reminder and who may send),
  `account-data` and `screen-data` (cached reads, streamed per card), `maintenance`, `test-account`,
  `test-data-reset`, `main-site`, `openapi-document`, `agent-guide`, and the rest.
- `src/component/`: the few site-only pieces (`account-slot`, `account-panel`, `application-section`,
  `communication-disable-form`, `not-found-page`, `page-heading`, `test-data-reset-section`).
- `src/script/database-migrate/`: the deploy step that applies the account library's migrations.
- `src/test/`: end-to-end helpers (`end-to-end-account`, `outbox`: codes written to `test-results/outbox.jsonl`).
- `src/style/global`: sharadox.com's global stylesheet.
- `src/proxy.ts`: hands each page of Account Settings its own path and query (`src/server/page-address`), for the
  return address after signing in; it runs on those pages only (a unit test keeps its matcher in step with the areas).
- `.github/workflows/`: `daily-maintenance.yml` and `branch-file-deletion.yml` are this repository's own, on GitHub's
  runners (the rest comes from `workflow-sync`).
- `vercel.json`: build, then `pnpm database:migrate`.
- `.env.example`: the local variable names.

## Commands

`pnpm install`, then `pnpm verify` runs every quick check (format, lint, type check, unit tests, build); `ship` runs it before pushing. Also:

- **Test:** `pnpm test:unit` (Vitest), `pnpm test:end-to-end` (Playwright, on Postgres in memory; the Reset Test
  Data test runs alone, after every other), `pnpm test:benchmark`.
- **Build:** `pnpm build`. Migrations: `pnpm database:migrate`, a Vercel deploy step only (off Vercel it does
  nothing).
- **Run:** `PORT=<free port> pnpm development:start`. The end-to-end tests use `PORT`, 3210 by default.
- **Documentation:** `pnpm documentation:build` (TypeDoc).
- **Test data:** `sharadox test-data-reset sharadox-account-web-application` (development only).

## Particular to it

- **Addresses:** `index` → https://account.sharadox.com, `development` → https://development.account.sharadox.com,
  `<feature>.development` → `https://<feature>.development.account.sharadox.com`.
- **One sign-in per domain:** the Access cookies carry `Domain=sharadox.com`, so a sign-in here holds on every
  `<something>.sharadox.com` site.
- **sharadox.com's bar** shows the account part, read in its visitors' browsers from this site's `/api/session/…`
  routes with their cookies: only for the exact origins of the main site, this site and the products (calendar,
  credentials) on the same branch (`src/server/company-origin`; the key routes take the same list), a change only
  with one of them as its `Origin`, never cached, simple requests only (no preflight: Vercel's protection refuses
  `OPTIONS`).
- **Sign In returns** through `src/server/return-address`: this site's paths, or `https` addresses of the main site
  and this site on the same branch. Account Settings' pages send a signed-out visitor to sign in with their own path
  and query as the return address, checked the same way. A signed-in visitor on the sign-in page also stays when
  proving it's them (`?confirm`).
- **Agent API:** every operation is `/api/account/…` with `Authorization: Bearer <Access token>`, described in
  `/openapi.json` and `/llms.txt`.
- **Database:** `sharadox-database`; development and every feature preview share its `development` branch.
  Migrations run only as the deploy step; a feature preview never migrates. A migration keeps the previous deployment
  working (add first, remove later).
- **Test data:** the reset route also refuses on `index` and on any database but development's
  (`DEVELOPMENT_DATABASE_ENDPOINT` in `src/server/test-data-allowed`, a placeholder until the Neon project exists).
- **Daily maintenance:** `.github/workflows/daily-maintenance.yml` (GitHub's runners, 02:23 UTC) calls each
  environment's `/api/maintenance` with its `CRON_SECRET` through Vercel's Protection Bypass for Automation, then
  backs up the production database into `sharadox-database` (`index/backup/`); on the first of each month the
  restore drill instead. Scheduled runs use `index`, so none runs before the first release.
- **Storage and email:** Avatars in sharadox.com's bucket `sharadox-web-application`
  (`<branch>/account/avatar/<UUIDv7>.<extension>`); emails through the SES role
  `/sharadox/ses/sharadox-account-web-application-email-sending`.
- **Secrets:** `ACCOUNT_SECRET` and `CRON_SECRET` are one per environment.
- The account's logic belongs in `@sharadox/account-web-library`, the brand's look in `@sharadox/sharadox-web-library`,
  generic pieces in `@sharadox/interface-web-library`.
- Visual snapshots are updated only after looking at the difference (`sharadox site-verify <site> --update-snapshots`).

## Specialist

An agent opened here is this repository's specialist (the workspace guide's "Agents and worktrees"): it changes only this repository, ships with `ship`, `check` and `merge`, and reports back to the orchestrator.

## License

Sharadox Verifiable Source License (Licença de Código Verificável Sharadox), version 0.3.0 (`LICENSE.md`; see `license.md`).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
