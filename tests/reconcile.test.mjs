import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
async function compile(file, dependencies = {}) {
  const source = await readFile("src/lib/" + file + ".ts", "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  });
  const exports = {};
  new Function("exports", "require", outputText)(
    exports,
    (id) => dependencies[id] ?? require(id),
  );
  return exports;
}
const paypal = await compile("paypal");
const { reconcile } = await compile("reconcile", {
  "./paypal": paypal,
  "./payment-validation": await compile("payment-validation"),
});
test("Only historical PayPal missing-order responses enter manual review, never credit a wallet", async (t) => {
  Object.assign(process.env, {
    PAYPAL_MODE: "sandbox",
    PAYPAL_CLIENT_ID: "test",
    PAYPAL_SECRET: "test",
  });
  let response;
  t.mock.method(globalThis, "fetch", async (url) =>
    url.endsWith("/token") ? Response.json({ access_token: "test" }) : response,
  );
  for (const [days, status, name, review] of [
    [45, 404, "RESOURCE_NOT_FOUND", 1],
    [1, 404, "RESOURCE_NOT_FOUND", 0],
    [45, 404, "UNKNOWN", 0],
    [45, 503, "RESOURCE_NOT_FOUND", 0],
    [45, 401, "UNAUTHORIZED", 0],
  ]) {
    response = Response.json({ name }, { status });
    const row = {
      provider: "paypal",
      provider_order_id: "test",
      attempts: 0,
      created_at: new Date(Date.now() - days * 86400000).toISOString(),
    };
    let changes;
    const db = {
      from() {
        return this;
      },
      select() {
        return this;
      },
      eq() {
        return this;
      },
      lte() {
        return this;
      },
      order() {
        return this;
      },
      limit() {
        return { data: [row] };
      },
      update(fields) {
        changes = fields;
        return this;
      },
      rpc() {
        assert.fail("unexpected credit");
      },
    };
    const summary = await reconcile(db);
    assert.deepEqual(summary, {
      checked: 1,
      credited: 0,
      failed: 1 - review,
      review,
    });
    assert.equal(changes.attempts, 1);
    assert.equal("status" in changes, false);
    assert.equal(
      changes.last_error.includes("review required"),
      Boolean(review),
    );
  }
});
