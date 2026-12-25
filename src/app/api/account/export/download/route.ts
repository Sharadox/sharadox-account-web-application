import { runFromBrowser } from "@sharadox/sharadox-account-web-application/server/browser-operation";

/** Everything the account in use holds, as a JSON file to download (Data, Download Your Data). */
export async function GET() {
  const result = await runFromBrowser("account-export", {}, "en");
  if (result.status !== "done") return Response.json(result, { status: 401, headers: { "cache-control": "no-store" } });
  return new Response(JSON.stringify(result.export, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="sharadox-account.json"',
      "cache-control": "no-store",
    },
  });
}
