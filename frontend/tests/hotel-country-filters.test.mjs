import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import ts from "typescript";

const compiled = { exports: {} };
const source = readFileSync(new URL("../src/lib/hotel-country-filters.ts", import.meta.url), "utf8");
runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports: compiled.exports, module: compiled });
const { emptyHotelFilters, matchesHotelFilters, hotelMealTerms } = compiled.exports;
const hotels = [
  { name: "Royal Hotel", destination: { slug: "antalya" }, starRating: 5, region: "لارا", serviceCategory: "ساحلی", diningDescription: "صبحانه|شام", amenitiesDescription: "استخر|وای‌فای" },
  { name: "City Hotel", destination: { slug: "istanbul" }, starRating: 4, region: "تکسیم", serviceCategory: "شهری", diningDescription: "صبحانه", amenitiesDescription: "وای‌فای|پارکینگ" },
  { name: "هتل كيش", destination: { slug: "antalya" }, starRating: 3, region: null, serviceCategory: null, diningDescription: null, amenitiesDescription: null },
];
const result = filters => hotels.filter(hotel => matchesHotelFilters(hotel, { ...emptyHotelFilters, ...filters })).map(hotel => hotel.name);
for (const [field, value, expected] of [
  ["name", " ROYAL ", ["Royal Hotel"]], ["name", "هتل کیش", ["هتل كيش"]],
  ["city", "istanbul", ["City Hotel"]], ["stars", "3", ["هتل كيش"]],
  ["region", "لارا", ["Royal Hotel"]], ["meal", "شام", ["Royal Hotel"]],
  ["category", "شهری", ["City Hotel"]], ["amenity", "پارکینگ", ["City Hotel"]],
]) test(`${field}: selected value returns only matching hotels`, () => assert.deepEqual(result({ [field]: value }), expected));
test("combined filters intersect, rather than union, results", () => {
  assert.deepEqual(result({ city: "antalya", stars: "5", meal: "شام", amenity: "استخر", category: "ساحلی", region: "لارا", name: "royal" }), ["Royal Hotel"]);
  assert.deepEqual(result({ city: "istanbul", meal: "شام" }), []);
});
test("clear restores all hotels including incomplete metadata", () => assert.equal(result(emptyHotelFilters).length, 3));
test("multiple facilities require all selected facilities on the same hotel", () => {
  assert.deepEqual(result({ amenity: ["استخر", "وای‌فای"] }), ["Royal Hotel"]);
  assert.deepEqual(result({ amenity: ["استخر", "پارکینگ"] }), []);
  assert.equal(result({ amenity: [] }).length, 3);
});
test("missing metadata never fabricates a match or facility substring", () => {
  assert.deepEqual(result({ amenity: "پارک" }), []);
  assert.deepEqual(result({ meal: "ناهار" }), []);
});
test("imported board basis wins over restaurant prose and has a readable label", () => {
  assert.deepEqual(Array.from(hotelMealTerms({ serviceType: "BB", diningDescription: "رستوران هتل غذاهای بین‌المللی ارائه می‌کند." })), ["BB"]);
  assert.deepEqual(Array.from(hotelMealTerms({ diningDescription: "رستوران هتل غذاهای بین‌المللی ارائه می‌کند." })), []);
  assert.ok(matchesHotelFilters({ ...hotels[0], serviceType: "UALL" }, { ...emptyHotelFilters, meal: "UALL" }));
  assert.ok(!matchesHotelFilters({ ...hotels[0], serviceType: "BB" }, { ...emptyHotelFilters, meal: "شام" }));
});
