import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import ts from "typescript";
const { outputText } = ts.transpileModule(
  await readFile("src/lib/sweep-auth.ts", "utf8"),
  {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  },
);
const { validSweepSignature } = await import(
  "data:text/javascript;base64," + Buffer.from(outputText).toString("base64")
);
test("Scheduled sweeps accept fresh, signed GET requests only", () => {
  const key = "fixture-".repeat(8);
  const time = 1800000000;
  const sign = createHmac("sha256", key)
    .update("GET /api/cron/sweep " + time)
    .digest("hex");
  const headers = new Headers({
    "x-oath-time": String(time),
    "x-oath-signature": sign,
  });
  assert(validSweepSignature(headers, key, time * 1000));
  for (const offset of [-61, 61])
    assert.equal(
      validSweepSignature(headers, key, (time + offset) * 1000),
      false,
    );
  for (const secret of [undefined, "", key + "x"])
    assert.equal(validSweepSignature(headers, secret, time * 1000), false);
  assert.equal(validSweepSignature(new Headers(), key, time * 1000), false);
  headers.set("x-oath-signature", "bad");
  assert.equal(validSweepSignature(headers, key, time * 1000), false);
});
