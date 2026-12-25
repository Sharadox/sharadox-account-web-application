import { cookies, headers } from "next/headers";
import { SHARADOX_DOMAIN } from "@sharadox/sharadox-account-web-application/server/site-address";

/**
 * The browser's cookies for its Accesses, by environment (owner's decision 2026-12-19): `access`, one token per
 * account signed in on it, joined by dots (base64url has none), and `current`, which of them is in use (an Access id,
 * which grants nothing by itself). Production's and every other deployment's (development and the feature previews,
 * which share the development database) are named apart, so a session made on one is never even read by the other,
 * though both are sent to every sharadox.com host; each token is then checked against that environment's own
 * database. `__Secure-` keeps them on HTTPS; scripts can't read them.
 *
 * @example
 * (await cookies()).get(accessCookieNames().access);
 */
export function accessCookieNames(): { access: string; current: string } {
  const prefix = process.env.VERCEL_ENV === "production" ? "__Secure-" : "__Secure-development-";
  return { access: `${prefix}access`, current: `${prefix}access-current` };
}

/**
 * The domain the Access cookies are written for: the company's own (`sharadox.com`) on any of its hosts, so a
 * sign in on account.sharadox.com holds for every `<something>.sharadox.com` application, which are one
 * site to the visitor (owner's decision 2026-12-19); none elsewhere (a local server, another domain), where the
 * cookies stay on their host and another domain signs in on its own.
 *
 * @example
 * cookieDomain("development.account.sharadox.com"); // "sharadox.com"
 */
export function cookieDomain(host: string | null): string | undefined {
  const name = (host ?? "").replace(/:\d+$/, "").toLowerCase();
  return name === SHARADOX_DOMAIN || name.endsWith(`.${SHARADOX_DOMAIN}`) ? SHARADOX_DOMAIN : undefined;
}

/** The most accounts signed in at once on one browser (the cookie stays well under 4 KB). */
export const MAXIMUM_BROWSER_ACCOUNTS = 5;

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const OPTIONS = { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 400 * 86_400 } as const;

/** How the cookies are written on this host (with the company's domain when it is one of its hosts). */
async function cookieOptions() {
  const domain = cookieDomain((await headers()).get("host"));
  return domain ? { ...OPTIONS, domain } : OPTIONS;
}

/**
 * The well-formed tokens of the cookie's value, each once (its newest place), at most `MAXIMUM_BROWSER_ACCOUNTS`,
 * the newest last.
 *
 * @example
 * parseAccessTokens(cookie?.value); // ["Qm…", "x3…"]
 */
export function parseAccessTokens(value: string | undefined): string[] {
  const tokens = (value ?? "").split(".").filter((token) => TOKEN.test(token));
  const unique = tokens.filter((token, index) => tokens.lastIndexOf(token) === index);
  return unique.slice(-MAXIMUM_BROWSER_ACCOUNTS);
}

/** The browser's Access tokens. */
export async function readAccessTokens(): Promise<string[]> {
  return parseAccessTokens((await cookies()).get(accessCookieNames().access)?.value);
}

/** The Access id of the account in use, if one was chosen. */
export async function readChosenAccess(): Promise<string | undefined> {
  return (await cookies()).get(accessCookieNames().current)?.value;
}

async function writeAccessTokens(tokens: string[]): Promise<void> {
  const jar = await cookies();
  const names = accessCookieNames();
  const options = await cookieOptions();
  if (tokens.length === 0) {
    jar.delete({ name: names.access, ...options });
    jar.delete({ name: names.current, ...options });
  } else jar.set(names.access, tokens.join("."), options);
}

/**
 * Keeps a new Access's token on the browser (signing in or adding an account) and makes its account the one in use.
 * Returns the tokens that no longer fit (the oldest), for their Accesses to be deleted.
 *
 * @example
 * const dropped = await keepAccessToken(result.token, result.accessId);
 */
export async function keepAccessToken(token: string, accessId: string): Promise<string[]> {
  const tokens = [...(await readAccessTokens()).filter((kept) => kept !== token), token];
  const dropped = tokens.slice(0, Math.max(0, tokens.length - MAXIMUM_BROWSER_ACCOUNTS));
  await writeAccessTokens(tokens.slice(dropped.length));
  await chooseAccess(accessId);
  return dropped;
}

/**
 * Makes one of the browser's accounts the one in use (switching accounts).
 *
 * @example
 * await chooseAccess(accessId);
 */
export async function chooseAccess(accessId: string): Promise<void> {
  (await cookies()).set(accessCookieNames().current, accessId, await cookieOptions());
}

/** Forgets one token (its account signed out on this browser). */
export async function forgetAccessToken(token: string): Promise<void> {
  await writeAccessTokens((await readAccessTokens()).filter((kept) => kept !== token));
}

/** Forgets every token (Sign Out of All Accounts). */
export async function forgetEveryAccessToken(): Promise<void> {
  await writeAccessTokens([]);
}
