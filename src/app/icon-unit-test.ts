import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

// Next.js looks for the root icons in src/app (/favicon.ico, /apple-icon.png, /icon.svg), so they are committed there:
// copies of the brand's generated files, never drawn again by hand or by another tool.
const brand = join(
  import.meta.dirname,
  "../../node_modules/@sharadox/sharadox-brand-web-library/distribution",
  "icon/rounded/black/brand/add/background/square/black/background",
);

test("the root icons are the brand's own files, byte for byte", () => {
  for (const [file, generated] of [
    ["favicon.ico", "favicon.ico"],
    ["apple-icon.png", "180x180.png"],
    ["icon.svg", "index.svg"],
  ])
    expect(readFileSync(join(import.meta.dirname, file!)).equals(readFileSync(join(brand, generated!))), file).toBe(
      true,
    );
});
