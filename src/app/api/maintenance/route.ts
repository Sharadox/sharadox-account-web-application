import { connection } from "next/server";
import { accountServer } from "@sharadox/sharadox-account-web-application/server/account-server";
import { handleMaintenanceRequest } from "@sharadox/sharadox-account-web-application/server/maintenance";

/** The daily routine, called by the site's daily GitHub workflow with this environment's CRON_SECRET. */
export async function GET(request: Request) {
  await connection();
  return handleMaintenanceRequest(request, { server: await accountServer(), secret: process.env.CRON_SECRET });
}
