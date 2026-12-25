import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { BRAND_ICON } from "@sharadox/sharadox-account-web-application/content/static-file";

// brand-asset-copy (prepare) copies the brand files brand-asset.json lists into public/source/; the site links to
// exactly those (the manifest's icons), and serves no other (owner's decision, 2026-12-13).
test("brand-asset.json copies exactly the brand files the site uses, and only those", () => {
  const configuration = JSON.parse(readFileSync(join(import.meta.dirname, "../brand-asset.json"), "utf8"));
  const folder = BRAND_ICON.replace("/source/", "");
  expect(configuration).toEqual({
    package: "@sharadox/sharadox-brand-web-library",
    all: false,
    files: [`${folder}/192x192.png`, `${folder}/512x512.png`, `${folder}/index.png`],
  });
});
