import { connection } from "next/server";
import { accountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import { handleBranchDeleteRequest } from "@sharadox/sharadox-account-web-application/server/maintenance";

/** A deleted branch's files, called by the site's branch deletion workflow with this environment's CRON_SECRET. */
export async function POST(request: Request) {
  await connection();
  return handleBranchDeleteRequest(request, { server: await accountServer(), secret: process.env.CRON_SECRET });
}
