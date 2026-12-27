# sharadox-account-web-application: agent guide

The guide for any agent (or person) working in this repository. It is vendor-neutral: an agent product that looks for
another file name gets a one-line file pointing here. The details are in the [README](README.md).

## What it is for

The **Sharadox Account** site: signing in and creating an account, Account Settings, the Rules, Sign In with Sharadox
and the account API for agents, at https://account.sharadox.com. One Sharadox Account signs in on every
`<something>.sharadox.com` site and on the brands that use Sharadox's accounts (micaelpires.com, a Sharadox product
with its own schema in Sharadox's database). A thin Next.js site over `@sharadox/account-web-library` (the screens,
the account system, its migrations) and `@sharadox/sharadox-web-library` (the bar, footer, styles, fonts and the
"[icon] Sharadox / Account" lockup), so it feels like https://sharadox.com
([sharadox-web-application](https://github.com/Sharadox/sharadox-web-application)) was never left: the main site's
section links lead there on the same branch (`src/server/main-site`), and sharadox.com's bar shows the account part
from this site's session routes.

## Layout

- `src/app/`: the routes (App Router), thin files calling the libraries:
  - `[locale]/(account)/(settings)/`: Account Settings, `/<locale>` (Profile) and `/<locale>/<area>`
    (`authentication-methods`, `encryption`, `access`, `communications`, `applications`, `punishments`, `data`), in one layout that
    sends a signed-out visitor to sign in and back to that page (`src/server/sign-in-address`);
  - `[locale]/(account)/authentication`, `authorization` (Sign In with Sharadox), `communication/disable`;
    `[locale]/rules`;
  - `api/account/[...path]` (every account operation for agents), the key routes `api/passkey/[...path]`,
    `api/access/[...path]`, `api/account/key/[...path]`, `api/account/public-key/[...path]` (`src/server/key-route`), `api/account/export/download`, `api/oauth/token`,
    `api/oauth/introspection`, `api/communication/disable`, `api/communication/send` (the products' Communications), `api/maintenance` (the daily routine),
    `api/maintenance/branch/delete`, `api/test-data/reset`; `avatar/[file]`;
  - `openapi.json`, `llms.txt` (the site's own, about the business and how agents use an account), `.well-known/security.txt`,
    `robots.ts`, `sitemap.ts`, `manifest.ts`, the icons (byte copies of the brand's, checked by a test) and every
    page's `opengraph-image.tsx`.
- `src/action/account/`: the screens' server actions.
- `src/server/`: the site's server code, one thing per folder: `access-cookie` (cookie names and domain),
  `account-server` (starts the account library's server from the environment, with the passkeys' relying party),
  `account-operation-list` (every operation, defined once), `key-operation-list` (passkeys and the end-to-end keys,
  for the screens; agents use the key routes), `key-route`, `product-application` (Calendar and Credentials as
  sub-Applications, from sharadox-web-library), `product-communication` (Calendar's event reminder and who may send), `account-data` and `screen-data` (cached reads, streamed per card), `maintenance`,
  `test-account`, `test-data-reset`, `main-site`, `openapi-document`, `agent-guide`, and the rest.
- `src/component/`: the few site-only pieces (`account-slot`, `account-panel`, `application-section`,
  `communication-disable-form`, `not-found-page`, `page-heading`, `test-data-reset-section`).
- `src/script/database-migrate/`: the deploy step that applies the account library's migrations.
- `src/test/`: end-to-end helpers (`end-to-end-account`, `outbox`: codes written to `test-results/outbox.jsonl`).
- `src/style/global`: sharadox.com's global stylesheet (its link and form-element reset in `@layer reset`).
- `src/instrumentation-client.ts`: Vercel BotID's Basic check (`protectForms`) on every path with a form.
- `src/proxy.ts`: hands each page of Account Settings its own path and query (`src/server/page-address`), for the
  return address after signing in; it runs on those pages only (a unit test keeps its matcher in step with the areas).
- `source/license/`: the license texts, `portuguese.md` (binding) and `english.md` (translation).
- `.github/`: `continuous-integration.yml`, `branch-domain.yml` and Dependabot, written by the tool's `workflow-sync`
  from `Sharadox/git-hub-action-library` (do not edit by hand); `daily-maintenance.yml` and `branch-file-deletion.yml`
  are this repository's own, on GitHub's runners.
- `brand-asset.json`: the brand files `brand-asset-copy` copies from `@sharadox/sharadox-brand-web-library` into
  `public/source/` on install (not committed).
- `next.config.ts` (from `@sharadox/next-js-configuration-web-library`; old static addresses redirect with 307),
  `vercel.json` (build, then `pnpm database:migrate`), `playwright.config.ts`, `vitest.config.ts`,
  `eslint.config.mjs`, `prettier.config.mjs`, `tsconfig.json`, `typedoc.json`: the shared configurations.
- `.env.example`: the local variable names (values never live in the repository).
- `README.md` (everything in detail), `CHANGELOG.md`, `SECURITY.md`, `LICENSE.md` (the license hub), `llms.txt`
  (this repository summarized for language models).

## Commands

- **Install:** through the tool (private `@sharadox` packages need `NPM_INSTALL_TOKEN`):
  `node ../sharadox-tool/source/command/entry/index.ts with-credentials pnpm install`; `worktree-create` does it for a
  new worktree.
- **Test:** `pnpm test:unit` (Vitest), `pnpm test:end-to-end` (Playwright, on Postgres in memory; the Reset Test
  Data test runs alone, after every other), `pnpm test:benchmark`.
- **Build:** `pnpm build` (waits for the type check: both write `.next`). Migrations: `pnpm database:migrate`, a
  Vercel deploy step only (off Vercel it does nothing).
- **Lint:** `pnpm lint`, `pnpm type-check`, `pnpm format:check` (`pnpm format` fixes it).
- **Run:** `PORT=<free port> pnpm development:start` (never 3211–3213, the CI runners'). The end-to-end tests use
  `PORT`, 3210 by default.
- **Documentation:** `pnpm documentation:build` (TypeDoc).
- **Every check at once:** `pnpm verify` (Turborepo, cached); the tool's `ship` runs the quick ones before pushing.

The workspace's `sharadox` program (`node ../sharadox-tool/source/command/entry/index.ts <command>`) runs the branch
flow: `worktree-create sharadox-account-web-application <feature>`, `ship`, `check`, `merge`, `bump`,
`channel-use`, `site-verify`, and `test-data-reset sharadox-account-web-application` (development only).

## Rules

Read the [workspace guide](https://github.com/Sharadox/sharadox-tool/blob/index/AGENTS.md)
(`../sharadox-tool/AGENTS.md` in the workspace) first: its rules are never broken. The ones that matter most here:

- **Test first**, in its own worktree (`~/source/.worktree/sharadox-account-web-application/<feature>.development`),
  never in the main folder. Never push to `index` or `development`; work reaches `index` only when the owner asks.
- **Addresses:** `index` → https://account.sharadox.com, `development` → https://development.account.sharadox.com,
  `<feature>.development` → `https://<feature>.development.account.sharadox.com`; never a `vercel.app` address. Every
  redirect is temporary (307/302).
- **One sign-in per domain:** the Access cookies carry `Domain=sharadox.com`, so a sign-in here holds on every
  `<something>.sharadox.com` site. Environments never share a session: production's cookies are `__Secure-access`
  and `__Secure-access-current`, every other deployment's `__Secure-development-access` and
  `__Secure-development-access-current`, and every token is checked against that environment's own database. Tests
  cover both.
- **sharadox.com's bar** shows the account part, read in its visitors' browsers
  from this site's `/api/session/…` routes with their cookies: only for the exact origins of the main site, this
  site and the products (calendar, credentials) on the same branch (`src/server/company-origin`; the key routes take
  the same list), a change only with one of them as its `Origin`, never
  cached, simple requests only (no preflight: Vercel's protection refuses `OPTIONS`).
- **Sign In returns:** `?return=` brings the person back to the page they signed in from (`src/server/return-address`:
  this site's paths, or `https` addresses of the main site and this site on the same branch; anything else, and the
  sign-in page itself, goes to Account Settings). Account Settings' pages send a signed-out visitor to sign in with
  their own path and query as the return address, checked the same way. A signed-in visitor on the sign-in page goes
  on at once, unless adding an account (`?add`) or proving it's them (`?confirm`).
- **Applications' rules** (the workspace guide's Sites → Applications): layouts keep the bar and menus (no full
  reloads), every card draws at once with its data in its own `Suspense` (no `loading.tsx`), cached per account
  (`"use cache"`, `cacheTag`, `updateTag` in every action that changes it), instant changes that go back if refused,
  one loader per pending action, a notification for every result, Edit then Save and Cancel, Title Case.
  Agent-first: every operation is also an API call (`/api/account/…`, `Authorization: Bearer <Access token>`),
  described in `/openapi.json` and `/llms.txt`.
- **Database:** `sharadox-database` (Neon, aws-us-east-1), branches `index` (production) and `development`
  (development and every feature preview share it); every table of the account system in the schema `account`; each
  Sharadox product (micaelpires.com) gets its own schema. Migrations run only as the deploy step; a feature preview
  never migrates. A migration keeps the previous deployment working (add first, remove later). See the
  `neon-database` skill.
- **Test data** lives on development only: the owner's `administration@sharadox.com` (name and identifier
  `Sharadox`) and the `administration+…` test accounts. `sharadox test-data-reset sharadox-account-web-application`
  (or the Reset Test Data button, shown on development deployments only) puts the seed back exactly; the route refuses
  on production, on `index` and on any database but development's (`DEVELOPMENT_DATABASE_ENDPOINT` in
  `src/server/test-data-allowed`, a placeholder until the Neon project exists).
- **Daily maintenance:** `.github/workflows/daily-maintenance.yml` (GitHub's runners, 02:23 UTC) calls each
  environment's `/api/maintenance` with its `CRON_SECRET` through Vercel's Protection Bypass for Automation, then
  backs up the production database into `sharadox-database` (`index/backup/`); on the first of each month the
  restore drill instead. Scheduled runs use `index`, so none runs before the first release.
- **Storage and email:** Avatars in sharadox.com's bucket `sharadox-web-application` (keys
  `<branch>/account/avatar/<UUIDv7>.<extension>`, production's role only under `index/`); every automated email from
  `"Sharadox" <communications@web.sharadox.com>` through the SES role
  `/sharadox/ses/sharadox-account-web-application-email-sending`. Every object has a row; the object is deleted first.
- **Secrets:** never printed, never committed; variable names in the README, values only in Vercel, GitHub secrets
  and the credentials snapshot (`ACCOUNT_SECRET` and `CRON_SECRET` are one per environment). Nothing that costs money
  without the owner's yes.
- **Names:** American English, no abbreviations, object then verb (`account-name-set`, `/api/account/name/set`),
  one thing per file, folders singular; the account words of the workspace guide, the same in code and on screens.
- Thin route files: the account's logic belongs in `@sharadox/account-web-library`, the brand's look in
  `@sharadox/sharadox-web-library`; generic pieces in `@sharadox/interface-web-library`. Visual snapshots
  are updated only after looking at the difference.
- **License:** Sharadox Verifiable Source License (Licença de Código Verificável Sharadox), version 0.3.0, ©
  Micael Pires (Sharadox). `LICENSE.md` is the only license file at the root; the texts are in `source/license/`.

## Specialist agent

An agent opened in this repository is its **specialist**. It takes work from the **orchestrator**, the agent at the
workspace root that follows the [workspace guide](https://github.com/Sharadox/sharadox-tool/blob/index/AGENTS.md),
and:

1. plans the work here and sends the orchestrator, in one round, anything only the owner can answer;
2. may split the work among **doer** agents, each on its own `<feature>.development` branch in its own worktree, test
   first;
3. reviews their work against this file and the workspace guide (tests and coverage, documentation, names, license)
   and ships it with the tool (`ship`, `check`, `merge`);
4. reports back to the orchestrator: what changed, the pull requests and their checks, the previews, and anything
   left for the owner.

It changes only this repository: work the account library, sharadox-web-library, the brand library or sharadox.com
needs goes back to the orchestrator, libraries before the sites that use them.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
