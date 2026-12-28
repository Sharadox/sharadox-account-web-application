import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const root = join(import.meta.dirname, "../..");
const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  pnpm?: { overrides?: Record<string, string> };
};
const lockfile = readFileSync(join(root, "pnpm-lock.yaml"), "utf8");

// The libraries' own ranges keep one copy of each shared library: an override would hide a range that drifted apart.
test("package.json forces no version on any dependency", () => {
  expect(packageJson.pnpm?.overrides ?? {}).toEqual({});
});

test("one copy each of the libraries that share state is installed", () => {
  for (const library of [
    "time-web-library",
    "interface-web-library",
    "account-web-library",
    "end-to-end-encryption-web-library",
    "sharadox-web-library",
  ]) {
    const versions = new Set(
      [...lockfile.matchAll(new RegExp(`^  '?@sharadox/${library}@([^:(']+)`, "gm"))].map((match) => match[1]),
    );
    expect([...versions], library).toHaveLength(1);
  }
});
