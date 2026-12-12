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
const { birthDateParts, birthDateIso, birthDateDays, changeBirthDatePart } = await sourceModule("../src/lib/account-birth-date.ts", { "./persian-date": persian });
const maximum = "2026-12-12";

test("Gregorian passport selectors preserve ISO dates and Gregorian leap days", () => {
  const min = "2027-04-12", max = "2056-12-12";
  const parts = birthDateParts("2032-02-29", true);
  assert.deepEqual(parts, { year: "2032", month: "2", day: "29" });
  assert.equal(birthDateIso(parts, max, min, true), "2032-02-29");
  assert.equal(birthDateDays(parts, max, min, true).length, 29);
  assert.equal(birthDateDays({ ...parts, year: "2031" }, max, min, true).length, 28);
  assert.equal(changeBirthDatePart(parts, "year", "2031", max, min, true).day, "");
  assert.equal(birthDateIso(birthDateParts("2027-04-11", true), max, min, true), null);
});

test("passport expiry accepts future dates and enforces the minimum validity date", () => {
  const minimum = "2027-04-12";
  const maximumExpiry = "2056-12-12";
  assert.equal(birthDateIso(birthDateParts("2027-04-11"), maximumExpiry, minimum), null);
  assert.equal(birthDateIso(birthDateParts(minimum), maximumExpiry, minimum), minimum);
  assert.equal(birthDateIso(birthDateParts("2035-03-21"), maximumExpiry, minimum), "2035-03-21");
  const parts = birthDateParts(minimum);
  assert.equal(birthDateDays(parts, maximumExpiry, minimum)[0], Number(parts.day));
});

test("the three Jalali selections round-trip through the existing API date format", () => {
  for (const iso of ["1990-03-21", "2000-02-29", "2021-03-20", maximum]) {
    assert.equal(birthDateIso(birthDateParts(iso), maximum), iso);
  }
  assert.equal(birthDateIso({ year: "1369", month: "1", day: "1" }, maximum), "1990-03-21");
});

test("empty and partial dates cannot become a fabricated complete birthday", () => {
  assert.equal(birthDateIso(birthDateParts(null), maximum), null);
  assert.equal(birthDateIso({ day: "1", month: "1", year: "" }, maximum), null);
  assert.equal(birthDateIso({ day: "", month: "1", year: "1369" }, maximum), null);
});

test("month lengths and leap years restrict the available days", () => {
  const days = (year, month) => birthDateDays({ year, month, day: "" }, maximum);
  assert.equal(days("1399", "12").length, 30);
  assert.equal(days("1400", "12").length, 29);
  assert.equal(days("1402", "1").length, 31);
  assert.equal(days("1402", "7").length, 30);
  assert.equal(birthDateIso({ year: "1400", month: "12", day: "30" }, maximum), null);
});

test("changing month or leap year clears an invalid day rather than silently shifting it", () => {
  assert.deepEqual(changeBirthDatePart({ year: "1399", month: "12", day: "30" }, "year", "1400", maximum), { year: "1400", month: "12", day: "" });
  assert.deepEqual(changeBirthDatePart({ year: "1402", month: "1", day: "31" }, "month", "7", maximum), { year: "1402", month: "7", day: "" });
});

test("future birthdays are excluded and the current month ends at today", () => {
  const today = birthDateParts(maximum);
  assert.equal(birthDateIso(birthDateParts("2026-12-13"), maximum), null);
  assert.equal(birthDateDays(today, maximum).at(-1), Number(today.day));
  assert.equal(changeBirthDatePart({ ...today, month: "12" }, "year", today.year, maximum).month, "");
});
