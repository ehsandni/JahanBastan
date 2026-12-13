import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

const child = () => null;
function load(file, modules = {}, globals = {}) {
  const compiled = { exports: {} };
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  runInNewContext(code, { exports: compiled.exports, module: compiled, AbortController, AbortSignal, URLSearchParams,
    process: { env: { NODE_ENV: "production" } },
    require: name => name === "react/jsx-runtime" ? jsx : modules[name] ?? new Proxy({}, { get: () => child }), ...globals });
  return compiled.exports;
}
const filters = load("lib/hotel-country-filters.ts");
const state = load("lib/hotel-search-state.ts", { "./hotel-country-filters": filters });
const cities = [{ title: "کوالالامپور", slug: "kuala", country: "مالزی" }, { title: "کیش", slug: "kish", country: "ایران" }];
function nodes(node, predicate) {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(item => nodes(item, predicate));
  return [...(predicate(node) ? [node] : []), ...nodes(node.props?.children, predicate)];
}
const hotel = (id, name, stars, region, meal, category, amenity, city = cities[0], maxGuests = null) => ({
  id, name, starRating: stars, region, serviceType: meal, serviceCategory: category, amenitiesDescription: amenity,
  destination: city, maxGuests, slug: `hotel-${id}`,
});
const inventory = [
  hotel(1, "Royal", 5, "KLCC", "BB", "city", "وای‌فای|استخر", cities[0], 6),
  hotel(2, "Central", 4, "KLCC", "RO", "city", "وای‌فای|پارکینگ", cities[0], 2),
  hotel(3, "Garden", 4, "Bukit", "BB", "resort", "استخر|پارکینگ"),
  hotel(4, "Island", 3, null, null, null, null, cities[1], 20),
];
function harness(overrides = {}, { fail = false, incomplete = false, readPage } = {}) {
  const states = [], effects = [], calls = [];
  let cursor = 0;
  const react = {
    useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = typeof value === "function" ? value(states[i]) : value; }]; },
    useMemo: fn => fn(), useEffect: fn => effects.push(fn),
  };
  const { MobileHotelCountry } = load("components/content/mobile-hotel-country.tsx", {
    react, "@/lib/hotel-country-filters": filters, "@/lib/hotel-search-state": state,
    "@/lib/api/client": { PUBLIC_API_BASE_URL: "/api" }, "@/lib/persian-date": { formatPersianDate: value => value },
  }, { fetch: async path => {
    calls.push(path);
    if (fail) return { ok: false };
    if (incomplete) return { ok: true, json: async () => ({ items: [], total: 4 }) };
    const query = new URL(path, "https://test").searchParams;
    if (readPage) return { ok: true, json: () => readPage(Number(query.get("offset"))) };
    const term = filters.normalizeHotelText(query.get("q") || "");
    const rows = inventory.filter(row => (!query.get("country") || row.destination.country === query.get("country"))
      && (!query.get("destinationSlug") || row.destination.slug === query.get("destinationSlug"))
      && (!term || [row.name, row.region || "", row.destination.title, row.destination.country].some(text => filters.normalizeHotelText(text).includes(term)))
      && (!query.get("passengerCount") || row.maxGuests == null || row.maxGuests >= Number(query.get("passengerCount"))));
    return { ok: true, json: async () => ({ items: rows.slice(Number(query.get("offset"))), total: rows.length }) };
  } });
  const props = { country: "", passengerCount: "", selectedDestinationSlug: "", destinations: cities, ...overrides };
  const render = () => {
    cursor = 0;
    const tree = MobileHotelCountry(props);
    const rails = nodes(tree, node => node.props?.cityHotels);
    return [tree, ...rails.map(node => node.type(node.props))];
  };
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const open = () => { nodes(render(), node => node.type === "button" && node.props['aria-controls'])[0].props.onClick(); return render(); };
  return { calls, render, open,
    async mount() { render(); effects[0](); await settle(); return render(); },
    apply(values) {
      let tree = open();
      for (const [label, value] of Object.entries(values)) {
        nodes(tree, node => node.props?.label === label && node.props.onChange)[0].props.onChange(value); tree = render();
      }
      nodes(tree, node => node.type === "form")[0].props.onSubmit({ preventDefault() {} }); return render();
    },
    clear() { nodes(open(), node => node.type === "button" && node.props.children === "پاک کردن فیلترها")[0].props.onClick(); return render(); },
  };
}
const ids = tree => nodes(tree, node => node.props?.['aria-label']?.startsWith("مشاهده هتل")).map(node => Number(node.key));

for (const [query, country, slug, expected] of [
  ["کوالالامپور", "", "", "هتل‌های کوالالامپور"], ["كيش", "", "", "هتل‌های کیش"],
  ["مالزی", "", "", "هتل‌های مالزی"], ["Royal", "", "", "هتل‌های مرتبط با «Royal»"],
  ["ناشناخته", "", "", "هتل‌های مرتبط با «ناشناخته»"], ["", "مالزی", "", "هتل‌های مالزی"],
  ["", "", "kish", "هتل‌های کیش"], ["", "", "", "همهٔ هتل‌ها"],
]) test(`hotel heading describes the actual search: ${query}/${country}/${slug}`, () => {
  assert.equal(state.hotelSearchHeading(query, country, slug, cities), expected);
});

for (const [values, expected] of [
  [{}, [1,2,3,4]], [{ "تعداد ستاره": "4" }, [2,3]], [{ "منطقهٔ هتل": "KLCC" }, [1,2]],
  [{ "وعده‌های غذایی": "BB" }, [1,3]], [{ "دسته‌بندی هتل": "city" }, [1,2]],
  [{ "امکانات هتل": "وای‌فای" }, [1,2]], [{ "امکانات هتل": ["وای‌فای", "استخر"] }, [1]],
  [{ "تعداد ستاره": "4", "وعده‌های غذایی": "BB" }, [3]],
  [{ "تعداد ستاره": "4", "منطقهٔ هتل": "KLCC", "وعده‌های غذایی": "BB" }, []],
  [{ "دسته‌بندی هتل": "city", "امکانات هتل": ["وای‌فای", "پارکینگ"] }, [2]],
]) test(`hotel page applies advanced filters to the same hotel: ${JSON.stringify(values)}`, async () => {
  const h = harness(); await h.mount();
  const tree = h.apply(values);
  assert.deepEqual(ids(tree), expected);
  const count = nodes(tree, node => node.type === "p" && node.props.role === "status")[0].props.children;
  assert.equal(count, `${expected.length.toLocaleString("fa-IR")} هتل موجود`);
});

for (const [props, expected] of [
  [{ hotelSearch: "Royal" }, [1]], [{ hotelSearch: "كوالالامپور" }, [1,2,3]],
  [{ hotelSearch: "ناشناخته" }, []], [{ passengerCount: "3" }, [1,3,4]],
  [{ country: "مالزی", passengerCount: "3" }, [1,3]], [{ selectedDestinationSlug: "kish" }, [4]],
]) test(`hotel primary search and partial inputs return the correct subset: ${JSON.stringify(props)}`, async () => {
  const h = harness(props); assert.deepEqual(ids(await h.mount()), expected);
});

test("clearing supplementary filters preserves the main destination and guest constraints", async () => {
  const h = harness({ hotelSearch: "کوالالامپور", passengerCount: "3" }); await h.mount();
  assert.deepEqual(ids(h.apply({ "تعداد ستاره": "4" })), [3]);
  assert.deepEqual(ids(h.clear()), [1,3]);
});
test("the editor keeps dates and every guest category; duplicated selectors are absent", async () => {
  const guests = { adults: 2, children: 2, olderChildren: 1, infants: 1 };
  const h = harness({ hotelSearch: "کوالالامپور", initialGuests: guests, departureFrom: "2030-01-01", departureTo: "2030-01-04" });
  const tree = await h.mount();
  const initial = nodes(tree, node => Boolean(node.props?.initialSearch))[0].props.initialSearch;
  assert.equal(initial.destination, "کوالالامپور"); assert.equal(initial.departureFrom, "2030-01-01");
  assert.equal(initial.departureTo, "2030-01-04"); assert.equal(initial.olderChildren, 1); assert.equal(initial.children, 2);
  const labels = nodes(h.open(), node => Boolean(node.props?.label && node.props.onChange)).map(node => node.props.label);
  assert.deepEqual(labels, ["تعداد ستاره", "منطقهٔ هتل", "وعده‌های غذایی", "دسته‌بندی هتل", "امکانات هتل"]);
});
for (const failure of [{ fail: true }, { incomplete: true }]) test(`failed inventory never looks like a legitimate empty result: ${JSON.stringify(failure)}`, async () => {
  const tree = await harness({}, failure).mount();
  assert.equal(ids(tree).length, 0);
  assert.ok(nodes(tree, node => node.type === "button" && node.props.children === "تلاش دوباره").length);
  assert.equal(nodes(tree, node => node.type === "p" && node.props.children === "هتلی مطابق فیلترهای انتخابی پیدا نشد.").length, 0);
});
test("a complete server inventory needs no duplicate mobile request", async () => {
  const h = harness({ initialHotels: inventory, initialTotal: inventory.length });
  assert.deepEqual(ids(await h.mount()), [1, 2, 3, 4]);
  assert.equal(h.calls.length, 0);
});

test("mobile inventory continues after the server-rendered page", async () => {
  const h = harness({ initialHotels: inventory.slice(0, 2), initialTotal: inventory.length });
  assert.deepEqual(ids(await h.mount()), [1, 2, 3, 4]);
  assert.equal(h.calls.length, 1);
  assert.equal(new URL(h.calls[0], "https://test").searchParams.get("offset"), "2");
});

test("legacy and complete passenger URLs restore the same guest categories", () => {
  assert.equal(JSON.stringify(state.hotelSearchGuests({ passengerCount: "5", childCount: "2", infantCount: "1", olderChildCount: "1" })), JSON.stringify({ adults: 2, children: 2, infants: 1, olderChildren: 1 }));
  assert.equal(state.hotelSearchGuests({}).adults, 2);
});

test("the hidden mobile layout never fetches a desktop user's inventory", async () => {
  const h = harness({ active: false, initialHotels: inventory.slice(0, 1), initialTotal: 4 });
  assert.deepEqual(ids(await h.mount()), [1]);
  assert.equal(h.calls.length, 0);
});

test("hotel pages load two at a time and finish in order when the second arrives first", async () => {
  const rows = Array.from({ length: 225 }, (_, id) => ({ ...inventory[0], id, slug: String(id) }));
  let release;
  const first = new Promise(resolve => { release = resolve; });
  const h = harness({ initialHotels: rows.slice(0, 24), initialTotal: rows.length }, {
    readPage: async offset => {
      if (offset === 24) await first;
      return { items: rows.slice(offset, offset + 100), total: rows.length };
    },
  });
  const offsets = () => h.calls.map(url => Number(new URL(url, "https://test").searchParams.get("offset")));
  await h.mount();
  assert.deepEqual(offsets(), [24, 124]);
  release();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(offsets(), [24, 124, 224]);
  const rail = nodes(h.render(), node => node.props?.cityHotels)[0];
  assert.deepEqual(Array.from(rail.props.cityHotels, h => h.id), rows.map(h => h.id));
});
