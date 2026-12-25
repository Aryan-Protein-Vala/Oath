import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

// CI still supports Node 20. Compile only the dependency-free payment validators.
const source = await readFile("src/lib/payment-validation.ts", "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
  },
});
const { minorUnits, paypalCapture } = await import(
  "data:text/javascript;base64," + Buffer.from(outputText).toString("base64")
);
test("Amounts use exact minor units and reject coercion and fractional cents", () => {
  assert.equal(minorUnits(10.12), 1012);
  assert.equal(minorUnits("500000.00"), 50000000);
  for (const bad of [[], true, null, {}, "1e3", "0.003", -10, NaN, Infinity])
    assert.equal(minorUnits(bad), 0);
});
test("PayPal requires a single completed USD capture and its own identifier", () => {
  const capture = {
    id: "capture",
    status: "COMPLETED",
    amount: { currency_code: "USD", value: "10.12" },
  };
  const order = {
    id: "order",
    status: "COMPLETED",
    purchase_units: [{ payments: { captures: [capture] } }],
  };
  assert.deepEqual(paypalCapture(order, "order"), {
    id: "capture",
    amount: 10.12,
  });
  assert.equal(paypalCapture(order, "other"), null);
  for (const change of [
    { status: "PENDING" },
    { status: "REFUNDED" },
    { id: null },
    { amount: { currency_code: "INR", value: "10" } },
  ]) {
    const copy = structuredClone(order);
    Object.assign(copy.purchase_units[0].payments.captures[0], change);
    assert.equal(paypalCapture(copy, "order"), null);
  }
  order.purchase_units[0].payments.captures.push(capture);
  assert.equal(paypalCapture(order, "order"), null);
});
