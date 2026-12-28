import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile("src/lib/utils.ts", "utf8");
async function currency(rate) {
  const { outputText } = ts.transpileModule(
    source.replace("process.env.NEXT_PUBLIC_INR_PER_USD", String(rate)),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
      },
    },
  );
  return import(
    "data:text/javascript;base64," + Buffer.from(outputText).toString("base64")
  );
}
test("Transaction rows, balances and confirmations agree in both regions", async () => {
  const {
    formatCurrency: f,
    formatCurrencyPrecise,
    parseMoney,
  } = await currency(90);
  assert.equal(f, formatCurrencyPrecise);
  assert.equal(f(0.5), "$0.50");
  assert.equal(f(0.01, "in"), "₹0.90");
  assert.equal(f(1234.56, "in"), "₹1,11,110.40");
  assert.equal(f(1234.56), "$1,234.56");
  for (const raw of ["1.005", "1e3", "-5", "Infinity", "4.001", "", "0.009"])
    assert.equal(parseMoney(raw), 0);
  assert.equal(parseMoney(".50"), 0.5);
});
test("Fee and total round once in ledger cents, including half-cent boundaries", async () => {
  const { calculateHouseCut, stakeWithFee, formatCurrency } =
    await currency(90);
  for (let c = 1; c <= 100000; c++) {
    const cut = Math.floor((c + 5) / 10);
    assert.equal(calculateHouseCut(c / 100), cut / 100);
    assert.equal(stakeWithFee(c / 100), (c + cut) / 100);
  }
  assert.equal(formatCurrency(stakeWithFee(0.35), "in"), "₹35.10");
});
test("Withdraw all retains paise and maps back to the original ledger balance", async () => {
  for (const rate of [90, 83.45678, 91.25]) {
    const { convertToUSD, convertToLocal } = await currency(rate);
    for (let c = 0; c <= 5000000; c += 157) {
      assert.equal(convertToUSD(convertToLocal(c / 100, "in"), "in"), c / 100);
      assert.equal(convertToUSD(c / 100), c / 100);
    }
  }
});

test("Wall results distinguish returned stakes from nonfinancial outcomes", async () => {
  const { wallOutcome } = await currency(90);
  for (const region of ["in", "global"]) {
    assert.equal(wallOutcome(0, false, region), "Oath kept");
    assert.equal(wallOutcome(0, true, region), "Oath broken");
  }
  assert.equal(wallOutcome(5.56, false, "in"), "₹500.40 returned");
  assert.equal(wallOutcome(5.56, true, "in"), "₹500.40 forfeited");
  assert.equal(wallOutcome(5.56, false, "global"), "$5.56 returned");
  assert.equal(wallOutcome(5.56, true, "global"), "$5.56 forfeited");
});

test("Stake and fee settle in the entered currency, independently of display", async () => {
  const { stakeQuote, formatCurrency, convertToLocal } = await currency(90);
  for (const [amount, fee, total] of [[500,50,550],[31.50,3.15,34.65],[12.05,1.21,13.26],[0.90,0.09,0.99]]) {
    const q = stakeQuote(amount,"in");
    assert.equal(convertToLocal(q.stakeUsd,"in"), amount);
    assert.equal(convertToLocal(q.feeUsd,"in"), fee);
    assert.equal(convertToLocal(q.totalUsd,"in"), total);
  }
  assert.equal(formatCurrency(stakeQuote(500,"in").totalUsd,"in"),"₹550.00");
  assert.equal(stakeQuote(7.25,"global").totalUsd,7.98);
});
