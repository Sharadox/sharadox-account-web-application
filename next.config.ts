import { defineNextConfiguration } from "@sharadox/next-js-configuration-web-library/next-configuration";
import { LOCALES } from "@sharadox/sharadox-web-library/content/locale";

export default defineNextConfiguration({
  root: new URL("./", import.meta.url),
  styleLibrary: "@sharadox/sharadox-web-library",
  locales: LOCALES,
  productionDomain: "sharadox.com",
  next: {
    // Pages are prerendered with holes where per-visit data streams in (who is signed in, the account's data); data
    // read once is kept on the server ("use cache", cacheTag) until something changes it (updateTag): see
    // server/account-data.
    cacheComponents: true,
    // The share cards are drawn from sharadox-web-library's fonts and background and the brand's drawings
    // (renderShareImage): kept with every page's opengraph-image, in case a card is drawn again on the server.
    outputFileTracingIncludes: {
      "**/{opengraph,twitter}-image": ["./node_modules/@sharadox/sharadox-web-library/distribution/asset/**"],
    },
    // Postgres in memory for the end-to-end tests: loaded as it is, with its WebAssembly beside it.
    serverExternalPackages: ["@electric-sql/pglite"],
    experimental: {
      // An Avatar may be up to 5 MiB; anything bigger is refused before it reaches the action.
      serverActions: { bodySizeLimit: "6mb" },
      // A page already seen is shown again from the browser for 5 minutes, without asking the server. Every action
      // that changes something clears it (updateTag), so a change shows at once; a reload reads everything again.
      staleTimes: { dynamic: 300 },
    },
  },
});
