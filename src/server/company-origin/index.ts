import { siteAddress, deploymentBranch } from "@sharadox/sharadox-account-web-application/server/site-address";

/**
 * The exact origins of the company's sites on this deployment's branch (production, development or a feature): the
 * main site (sharadox.com) and the account site. Only they may read the browser's session from here (CORS) and be gone back to after
 * signing in; another branch's sites (another environment) never are. None on a local server, which has no branch.
 *
 * @example
 * companyOrigins(); // ["https://development.sharadox.com", "https://development.account.sharadox.com"]
 */
export function companyOrigins(): string[] {
  const branch = deploymentBranch(process.env);
  if (!branch) return [];
  return [siteAddress({ branch }), siteAddress({ branch, product: "account" })];
}
