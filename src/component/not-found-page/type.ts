export interface NotFoundPageProperties {
  /** The address that wasn't found; the current one by default. */
  path?: string;
  /** The main site on this deployment's branch (`mainSiteAddress()`, read on the server), where the bar's sections lead. */
  mainSite: string;
  /**
   * With no route's layout around it (the global 404): the account's frame too (`ApplicationFrame` with product `account`: the account pieces'
   * look and the notifications), which the locale's layout gives every other page.
   */
  framed?: boolean;
}
