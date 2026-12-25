import { companyOrigins } from "@sharadox/sharadox-account-web-application/server/company-origin";

/** The longest return address taken. */
const MAXIMUM_LENGTH = 2000;
/** Any origin, to read a path as an address. */
const HERE = "https://here.invalid";
/** A path on this site: one slash, then anything but another slash or a backslash, and no control characters. */
const PATH = /^\/(?![/\\])[^\\\u0000-\u001f\u007f]*$/;
/** The Authentication page itself, which would only lead back to itself. */
const AUTHENTICATION = /^\/[a-z]{2}\/authentication\/?$/;

/** The address to go back to, or undefined when it may not be. */
function checked(address: string): string | undefined {
  if (address.length > MAXIMUM_LENGTH) return undefined;
  if (PATH.test(address)) {
    const url = new URL(address, HERE);
    return url.origin === HERE && !AUTHENTICATION.test(url.pathname) ? address : undefined;
  }
  if (!URL.canParse(address)) return undefined;
  const url = new URL(address);
  const origins = companyOrigins();
  const account = origins[1];
  if (url.protocol !== "https:" || url.username || url.password) return undefined;
  if (!origins.includes(url.origin)) return undefined;
  if (url.origin === account && AUTHENTICATION.test(url.pathname)) return undefined;
  return url.href;
}

/**
 * Where to go back to after signing in or proving it's you: a path on this site (never `//host` or `/\host`), or a
 * page of the company's sites on this same branch over https (the main site and the account site:
 * `companyOrigins`,
 * never another environment's, another port or with credentials); never the Authentication page itself. Anything
 * else (another site, another environment, too long) goes to Account Settings, so nobody can be sent elsewhere
 * through it.
 *
 * @example
 * safeReturnAddress("/en/access", "en"); // "/en/access"
 * safeReturnAddress("https://development.sharadox.com/en/services", "en"); // as it is, on development
 * safeReturnAddress("https://elsewhere.example", "en"); // "/en"
 */
export function safeReturnAddress(value: string | string[] | undefined, locale: string): string {
  const address = Array.isArray(value) ? value[0] : value;
  return (address && checked(address)) || `/${locale}`;
}
