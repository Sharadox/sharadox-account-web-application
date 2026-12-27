import { expect, test } from "vitest";
import { ACCOUNT_OPERATIONS } from "@sharadox/sharadox-account-web-application/server/account-operation-list";
import { openApiDocument } from "@sharadox/sharadox-account-web-application/server/openapi-document";

const document = openApiDocument("https://development.sharadox.com") as {
  openapi: string;
  servers: { url: string }[];
  paths: Record<
    string,
    {
      post: {
        operationId: string;
        "x-action"?: string;
        "x-way"?: string;
        security: unknown[];
        requestBody: { content: Record<string, { schema: { properties?: Record<string, unknown> } }> };
      };
    }
  >;
  components: { securitySchemes: Record<string, unknown> };
};

test("an OpenAPI 3.1 document of every account operation, for this deployment's address", () => {
  expect(document.openapi).toBe("3.1.0");
  expect(document.servers).toEqual([{ url: "https://development.sharadox.com" }]);
  expect(document.components.securitySchemes.access).toEqual({ type: "http", scheme: "bearer" });
  for (const operation of ACCOUNT_OPERATIONS) {
    const path = document.paths[`/api/account/${operation.path}`]!.post;
    expect(path.operationId).toBe(operation.name);
    expect(path.security).toEqual(operation.access === "none" ? [] : [{ access: [] }]);
  }
  const rename = document.paths["/api/account/name/set"]!.post.requestBody.content["application/json"]!;
  expect(rename.schema.properties).toHaveProperty("name");
  const avatar = document.paths["/api/account/avatar/set"]!.post.requestBody.content["multipart/form-data"]!;
  expect(avatar.schema.properties).toEqual({ file: { type: "string", format: "binary" } });
  expect(document.paths).toHaveProperty("/api/oauth/token");
  expect(document.paths).toHaveProperty("/api/oauth/introspection");
  for (const path of [
    "application-account/list",
    "application-account/delete",
    "application/language/list",
    "application/language/set",
    "punishment/list",
    "issued-punishment/list",
    "punishment/lift",
    "role/create",
    "role/action/set",
    "role/member/add",
    "punishment/create",
    "punishment/role/add",
    "rule/punishment/set",
    "rule/list",
    "communication-setting/list",
    "application/address/list",
    "action/list",
    "application/role/list",
    "role/member/list",
    "application/punishment/list",
  ])
    expect(document.paths).toHaveProperty(`/api/account/${path}`);
  // Every list a page at a time: a cursor and a limit of at most 100.
  const page = document.paths["/api/account/communication/list"]!.post.requestBody.content["application/json"]!;
  expect(page.schema.properties).toMatchObject({ cursor: expect.anything(), limit: { maximum: 100, minimum: 1 } });
  // Each operation names its Action and the way it does it.
  const lift = document.paths["/api/account/punishment/lift"]!.post;
  expect({ action: lift["x-action"], way: lift["x-way"] }).toEqual({ action: "issued-punishment", way: "delete" });
  // As granular as possible: a way named create is never done through write.
  const ways = Object.fromEntries(
    [
      "punishment/create",
      "punishment/delete",
      "punishment/role/add",
      "punishment/role/remove",
      "rule/punishment/set",
      "rule/punishment/delete",
    ].map((path) => {
      const operation = document.paths[`/api/account/${path}`]!.post;
      return [path, `${operation["x-action"]}:${operation["x-way"]}`];
    }),
  );
  expect(ways).toEqual({
    "punishment/create": "punishment:create",
    "punishment/delete": "punishment:delete",
    "punishment/role/add": "punishment-role:create",
    "punishment/role/remove": "punishment-role:delete",
    "rule/punishment/set": "rule-punishment:write",
    "rule/punishment/delete": "rule-punishment:delete",
  });
  expect(document.paths["/api/account/challenge/issue"]!.post["x-action"]).toBeUndefined();
});

test("the description names every operation that needs a recent Authentication, by its path", () => {
  const { description } = (openApiDocument("https://sharadox.com") as { info: { description: string } }).info;
  expect(description).toContain("application-account/delete, ");
  expect(description).toContain(" delete, ");
  expect(description).not.toContain("application-management");
  expect(description).not.toContain("account-deletion");
  // The ways needing it: deleting the account does; reading it doesn't.
  const needing = /last 10 minutes \(([^)]*)\)/.exec(description)![1]!.split(", ");
  expect(needing).toContain("delete");
  expect(needing).toContain("role/action/set");
  expect(needing).not.toContain("read");
  expect(description).toContain("prohibition");
  expect(description).toContain("nextCursor");
});

test("access/create requires its type, any of the three; access/type/set switches it; access/list shows each one's", () => {
  const create = document.paths["/api/account/access/create"]!.post.requestBody.content["application/json"]!.schema as {
    properties: Record<string, unknown>;
    required: string[];
  };
  expect(create.properties.type).toEqual({ type: "string", enum: ["human", "artificial-intelligence", "application"] });
  expect(create.required).toContain("type");
  const summaries = document.paths as unknown as Record<string, { post: { summary: string } }>;
  expect(summaries["/api/account/access/list"]!.post.summary).toContain("`type`");
  expect(summaries["/api/account/access/create"]!.post.summary).toContain("no default");
  const set = document.paths["/api/account/access/type/set"]!.post.requestBody.content["application/json"]!.schema as {
    properties: Record<string, unknown>;
    required: string[];
  };
  expect(set.properties.type).toEqual({ type: "string", enum: ["human", "artificial-intelligence", "application"] });
  expect(set.required).toEqual(expect.arrayContaining(["accessId", "type"]));
  expect(summaries["/api/account/access/type/set"]!.post.summary).toContain("sign-in");
});

test("the key routes too: passkeys, Sign In With a Passkey and the end-to-end keys, at /api/<path>", async () => {
  const { KEY_ROUTE_PATHS } = await import("@sharadox/account-web-library/key-route-answer");
  const paths = document.paths as unknown as Record<
    string,
    Record<string, { operationId: string; summary: string; "x-action"?: string; "x-way"?: string; security: unknown[] }>
  >;
  for (const path of KEY_ROUTE_PATHS) {
    const route = paths[`/api/${path}`];
    expect(route, path).toBeTruthy();
    const operation = (route!.post ?? route!.get)!;
    expect(operation.summary.length, path).toBeGreaterThan(10);
    expect(operation.operationId, path).toBe(path.replaceAll("/", "-"));
  }
  // Reads are GETs; the passkey sign-in for programs needs no Access; the rest name their Action and way.
  // The keys' own routes (what the products call) need only the Access.
  expect(paths["/api/account/key/read"]!.get).toMatchObject({ security: [{ access: [] }] });
  expect(paths["/api/account/key/read"]!.get!["x-action"]).toBeUndefined();
  expect(paths["/api/account/key/create"]!.post).toMatchObject({ "x-action": "account-key", "x-way": "create" });
  expect(paths["/api/passkey/authentication/start"]!.post!.security).toEqual([]);
  expect(paths["/api/passkey/registration/start"]!.post).toMatchObject({ "x-action": "passkey", "x-way": "create" });
  // An Access's own keys ask create (what the products declare): a product's agent registers its keys.
  expect(paths["/api/access/key/set"]!.post).toMatchObject({ "x-action": "account-key", "x-way": "create" });
  // What a token is: the Access alone, a GET.
  expect(paths["/api/access/self/read"]!.get).toMatchObject({ security: [{ access: [] }] });
  expect(paths["/api/access/self/read"]!.get!["x-action"]).toBeUndefined();
  expect(paths["/api/access/self/read"]!.get!.summary).toContain("accessId");
  const { description } = (openApiDocument("https://sharadox.com") as { info: { description: string } }).info;
  expect(description).toContain('{ "status": "done", "result": … }');
});

test("lists the products' Communication sending, with the products' own Access", () => {
  const send = document.paths["/api/communication/send"]!.post;
  expect(send.operationId).toBe("communication-send");
  expect(send.security).toEqual([{ applicationAccess: [] }]);
  expect(document.components.securitySchemes.applicationAccess).toEqual({ type: "http", scheme: "bearer" });
  expect(document.components.securitySchemes.access).toEqual({ type: "http", scheme: "bearer" });
});

test("a closed product answers 403 closed: on its key routes, and on access/create for an account it doesn't let in", () => {
  const paths = document.paths as unknown as Record<
    string,
    Record<string, { summary: string; responses: Record<string, { description: string }> }>
  >;
  expect(paths["/api/account/access/create"]!.post!.responses.default!.description).toContain("403 authorization");
  for (const route of [paths["/api/account/access/create"]!.post!, paths["/api/account/public-key/read"]!.get!])
    expect(route.responses.default!.description).toMatch(/403 [^)]*closed/);
  expect(paths["/api/account/access/create"]!.post!.summary).toContain("`closed`");
  const { description } = (openApiDocument("https://sharadox.com") as { info: { description: string } }).info;
  expect(description).toContain("Sharadox Calendar and Sharadox Credentials are not open yet");
});
