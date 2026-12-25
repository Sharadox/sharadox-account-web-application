import { connection } from "next/server";
import { readAvatarObject } from "@sharadox/account-web-library/avatar-read";
import { accountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import { avatarResponse } from "@sharadox/sharadox-account-web-application/server/avatar-response";

/**
 * An Avatar, by its file id (`/avatar/<file id>.<extension>`; a name with an extension skips the locale), as it was
 * uploaded and unable to run anything.
 */
export async function GET(_request: Request, { params }: RouteContext<"/avatar/[file]">) {
  await connection();
  const fileId = (await params).file.replace(/\.[a-z0-9]+$/, "");
  if (!/^[0-9a-f-]{36}$/.test(fileId)) return avatarResponse(undefined);
  return avatarResponse(await readAvatarObject(await accountServer(), { fileId }));
}
