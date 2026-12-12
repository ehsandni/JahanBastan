import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

async function sourceModule(path, dependencies = {}) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const compiled = { exports: {} };
  new Function("require", "module", "exports", outputText)((name) => {
    assert.ok(name in dependencies, `Unexpected dependency: ${name}`);
    return dependencies[name];
  }, compiled, compiled.exports);
  return compiled.exports;
}
const persian = await sourceModule("../src/lib/persian-date.ts");
const { installmentPaymentDate } = await sourceModule("../src/lib/installment-payment-date.ts", { "./persian-date": persian });
const date = (first, offset) => persian.isoToJalaliInput(installmentPaymentDate(persian.jalaliInputToIso(first), offset));

test("monthly checks keep their Persian day across the new year", () => {
  assert.deepEqual(Array.from({ length: 6 }, (_, index) => date("1405/10/01", index)), ["1405/10/01", "1405/11/01", "1405/12/01", "1406/01/01", "1406/02/01", "1406/03/01"]);
});
test("a short month clamps its own due date without shifting later checks", () => {
  assert.equal(date("1405/06/31", 1), "1405/07/30");
  assert.equal(date("1405/06/31", 7), "1406/01/31");
});
test("Esfand respects leap years", () => {
  assert.equal(date("1399/11/30", 1), "1399/12/30");
  assert.equal(date("1400/11/30", 1), "1400/12/29");
});
test("missing dates and invalid offsets do not create a due date", () => {
  assert.equal(installmentPaymentDate("", 0), "");
  assert.equal(installmentPaymentDate("2026-99-99", 0), "");
  assert.equal(installmentPaymentDate("2026-12-22", -1), "");
});
