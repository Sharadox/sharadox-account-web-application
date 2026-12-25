import { expect, test } from "vitest";
import { avatarAddress, avatarResponse } from "@sharadox/sharadox-account-web-application/server/avatar-response";

test("an image in its own type, cached for good, unable to run anything", async () => {
  const response = avatarResponse({ bytes: new Uint8Array([1, 2]), contentType: "image/png" });
  expect(response.status).toBe(200);
  expect(Object.fromEntries(response.headers)).toMatchObject({
    "content-type": "image/png",
    "cache-control": "public, max-age=31536000, immutable",
    "x-content-type-options": "nosniff",
    "content-disposition": "inline",
    "content-security-policy": expect.stringContaining("sandbox"),
  });
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2]));
});

test("an SVG opened on its own is downloaded; nothing found is never cached", () => {
  const svg = avatarResponse({ bytes: new Uint8Array(), contentType: "image/svg+xml" });
  expect(svg.headers.get("content-disposition")).toBe('attachment; filename="avatar.svg"');
  const missing = avatarResponse(undefined);
  expect(missing.status).toBe(404);
  expect(missing.headers.get("cache-control")).toBe("no-store");
});

test("an Avatar's address", () => {
  expect(avatarAddress({ fileId: "f", key: "development/account/avatar/f.webp" })).toBe("/avatar/f.webp");
});
