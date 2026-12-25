import { SITE } from "@sharadox/sharadox-web-library/content/site";
import type { SiteAddressOptions } from "@sharadox/sharadox-account-web-application/server/site-address/type";

/** A branch name that can be a subdomain: kebab-case labels joined by dots (`feature.development`). */
const BRANCH = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*$/;

/** Sharadox's own domain (`sharadox.com`), from its site's address. */
export const SHARADOX_DOMAIN = new URL(SITE.url).host;

/**
 * The address of one of Sharadox's sites on a branch: production (`index`, or no branch) on sharadox.com, every
 * other branch as its own subdomain before the product's (`<branch>.<product>.sharadox.com`, the domains policy).
 *
 * @example
 * siteAddress({ branch: "development" }); // "https://development.sharadox.com"
 * siteAddress({ branch: "development", product: "account" }); // "https://development.account.sharadox.com"
 */
export function siteAddress({ branch, product }: SiteAddressOptions): string {
  const labels = [branch && branch !== "index" ? branch : undefined, product, SHARADOX_DOMAIN].filter(Boolean);
  return `https://${labels.join(".")}`;
}

/**
 * The git branch a Vercel deployment runs from: `index` in production, the branch on previews; none outside Vercel
 * (a local server), or when the name couldn't be a subdomain.
 *
 * @example
 * siteAddress({ branch: deploymentBranch(process.env) });
 */
export function deploymentBranch(environment: Record<string, string | undefined>): string | undefined {
  if (environment.VERCEL_ENV === "production") return "index";
  const branch = environment.VERCEL_GIT_COMMIT_REF;
  return branch && BRANCH.test(branch) ? branch : undefined;
}
