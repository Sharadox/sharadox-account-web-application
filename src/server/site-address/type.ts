/** Which of Sharadox's sites, on which branch. */
export interface SiteAddressOptions {
  /** The git branch (`index`, `development`, `<feature>.development`); production when left out. */
  branch?: string;
  /** The product's subdomain (`account`); sharadox.com itself when left out. */
  product?: string;
}
