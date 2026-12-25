// The build's database step (`pnpm database:migrate`, after `next build` in vercel.json's buildCommand): Node runs
// this file as it is, so it loads the step by its file address. A failure exits non-zero and fails the deployment.
const { migrateDeployDatabase } = (await import(
  new URL("../index.ts", import.meta.url).href
)) as typeof import("@sharadox/sharadox-account-web-application/script/database-migrate");

await migrateDeployDatabase(process.env);
