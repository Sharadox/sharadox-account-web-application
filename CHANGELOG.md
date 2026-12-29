# Changelog

What changed in each version of `@sharadox/sharadox-account-web-application`, newest first.

## 0.3.8

Branch patterns for return addresses: an Application's `https://*.development.<host>/<path>` pattern is accepted on preview and development deployments, never on production. The seed sets up the Micael Pires Application (application.micaelpires.com, closed, with its three sign-in return addresses). account-web-library 0.45.0-development.464, sharadox-web-library 0.67.1-development.364, micael-pires-web-library 0.5.0-development.24.

## 0.3.7

account-web-library and sharadox-web-library builds carrying end-to-end-encryption-web-library 0.6 (one copy with Calendar's and Credentials' libraries).

## 0.3.6

One copy of each shared library, checked by a test: no override; account 0.43.1, sharadox-web-library 0.66.1.

## 0.3.5

Products declare the folder Actions; a banned account keeps reading its data and is refused every other way.

## 0.3.4

Sharadox Calendar and Sharadox Credentials are closed: only the owner and the test accounts get in; access/create refuses a closed product with `closed` (403) for anyone else, and the API documents it.

## 0.3.3

On development, the seed gives the products' sub-Applications their known client_credentials secrets from TEST_APPLICATION_SECRETS, so Sharadox Calendar keeps signing in as itself after every test data reset.

## 0.3.2

A product's own artificial-intelligence Access (Sharadox Calendar's, Sharadox Credentials') registers its keys on /api/access/key/set (account-key create) and reads its own Access id on GET /api/access/self/read, in /openapi.json, the agent guide and llms.txt; a product's Access never reaches a route that changes the account's keys, wraps or passkeys; each Access card shows its Access ID with a copy button; account-web-library 0.39.

## 0.3.1

Create Access makes keys for Sharadox Calendar and Sharadox Credentials (the site's sub-Applications), listing their Actions under their names, and refuses any other Application. A form refused by the bot check now says it couldn't confirm a person (unconfirmed), not that sending is paused.

## 0.3.0

Products send Communications through the account site: POST /api/communication/send (Sharadox Calendar's event reminder, with the product's own client_credentials Access), in /openapi.json, the agent guide and llms.txt; the products' declarations now come from sharadox-web-library (shared with the products); account-web-library 0.37.

## 0.2.1

account-web-library 0.36 (post-quantum passkeys, key operations in the caller's transaction, public-key read by Identifier or account id, account-key may() for products' tokens) and interface 0.7.1; Calendar and Credentials declare account-key (create, read) in their Index Roles; the passkey sign-in test runs again. One copy of interface-web-library (a pnpm override while sharadox-web-library still asks for ^0.6.5): with two, the account library's notifications went to a provider that wasn't mounted, so "Test data reset." never showed.

## 0.2.0

Passkeys (Sign In With a Passkey, the Passkeys list), the Encryption area, the account's key routes for agents and the domain's products (Calendar, Credentials), the products as sub-Applications in the seed, and the personal columns encrypted on the server (account-web-library 0.35, field keys from FIELD_ENCRYPTION_KEYS and FIELD_INDEX_KEY).

## 0.1.4

The sign-in page holds its size while the screen streams in (account-web-library's AuthenticationScreenFallback as the Suspense fallback): no layout shift.

## 0.1.3

Header logos by the owner's rule (2026-12-26): the plain owner logo, the same on phones, one link to the owner's home.

## 0.1.2

The sign-in page only loads while nobody touches it: account-web-library 0.31.22 starts the proof of work (and the challenge server action that wakes BotID) at the first touch, and 0.31.21 / sharadox-web-library 0.61.4 keep the database client out of the browser.

## 0.1.1

The bar's icons are 14 px, and the Avatar sits in the Sign In button's box (the account icon without a picture, active while its menu is open).

## 0.1.0

- The Sharadox Account at account.sharadox.com, made from the Luis Pires Decor account site without anything specific
  to that company: signing in and creating an account, Account Settings, the Rules, Sign In with Sharadox and the
  account API for agents, with sharadox.com's bar, footer, styles and fonts and the lockup "[icon] Sharadox / Account".
- One sign-in for every `*.sharadox.com` site (`Domain=sharadox.com`), session routes for sharadox.com's bar answering
  only sharadox.com and this site on the same branch.
- Development's test accounts, their Authenticator Applications and Reset Test Data (refused until the development
  database endpoint is set), the daily maintenance with the backup into `sharadox-database`, and the branch files'
  deletion.
- Sharadox Verifiable Source License 0.3.0.
