import type { StoredObject } from "@sharadox/account-web-library/file-storage/type";

/**
 * The answer for an Avatar's address (`/avatar/<file id>.<extension>`): the file as it was uploaded, in its own type
 * and never another (`nosniff`), kept for good by every cache (a new Avatar is a new file), and unable to run or
 * load anything (a Content-Security-Policy of nothing but inline styles, sandboxed). An SVG opened on its own is
 * downloaded rather than shown. Not found: 404, never cached.
 *
 * @example
 * return avatarResponse(await readAvatarObject(server, { fileId }));
 */
export function avatarResponse(object: StoredObject | undefined): Response {
  if (!object) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  const svg = object.contentType === "image/svg+xml";
  return new Response(object.bytes as BodyInit, {
    headers: {
      "content-type": object.contentType,
      "cache-control": "public, max-age=31536000, immutable",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "content-disposition": svg ? 'attachment; filename="avatar.svg"' : "inline",
      "x-content-type-options": "nosniff",
      "cross-origin-resource-policy": "same-site",
    },
  });
}

/**
 * The address of an Avatar: its file id and its extension (from its object key), outside the locale.
 *
 * @example
 * avatarAddress({ fileId: "0193…", key: "development/account/avatar/0193….png" }); // "/avatar/0193….png"
 */
export function avatarAddress({ fileId, key }: { fileId: string; key: string }): string {
  return `/avatar/${fileId}.${key.split(".").at(-1)}`;
}
