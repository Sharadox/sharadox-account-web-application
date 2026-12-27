import { productOrigins } from "@sharadox/account-web-library/product-origins";
import { siteAddress, deploymentBranch } from "@sharadox/sharadox-account-web-application/server/site-address";

/**
 * The domain's products whose pages open the account's keys from this site (cross-origin, with the browser's cookies):
 * Sharadox Calendar (calendar.sharadox.com) and Sharadox Credentials (credentials.sharadox.com).
 */
export const PRODUCTS = ["calendar", "credentials"] as const;

/**
 * The exact origins of the products (`PRODUCTS`, or the ones given) on the same branch as an account site's origin (account-web-library's
 * `productOrigins`): never another branch's, never a wildcard, so production never trusts a preview. None for an
 * address that isn't an account site of the domain (a local server).
 *
 * @example
 * productSiteOrigins("https://development.account.sharadox.com");
 * // ["https://development.calendar.sharadox.com", "https://development.credentials.sharadox.com"]
 */
export function productSiteOrigins(accountOrigin: string, products: readonly string[] = PRODUCTS): string[] {
  try {
    return productOrigins(accountOrigin, products);
  } catch {
    return [];
  }
}

/**
 * The exact origins of the company's sites on this deployment's branch (production, development or a feature): the
 * main site (sharadox.com), the account site and the products (`PRODUCTS`). Only they may read the browser's session
 * from here (CORS) and be gone back to after signing in; another branch's sites (another environment) never are. None
 * on a local server, which has no branch.
 *
 * @example
 * companyOrigins();
 * // ["https://development.sharadox.com", "https://development.account.sharadox.com",
 * //  "https://development.calendar.sharadox.com", "https://development.credentials.sharadox.com"]
 */
export function companyOrigins(): string[] {
  const branch = deploymentBranch(process.env);
  if (!branch) return [];
  const account = siteAddress({ branch, product: "account" });
  return [siteAddress({ branch }), account, ...productSiteOrigins(account)];
}
