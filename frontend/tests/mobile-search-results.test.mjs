import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

function load(file, modules = {}, globals = {}) {
  const compiled = { exports: {} };
  const child = () => null;
  const source = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  runInNewContext(code, { exports: compiled.exports, module: compiled, URLSearchParams, AbortController, AbortSignal,
    require: name => name === "react/jsx-runtime" ? jsx : modules[name] ?? new Proxy({}, { get: () => child }), ...globals });
  return compiled.exports;
}
const search = load("lib/travel-search.ts");
const roomSelection = load("lib/tour-search-rooms.ts");
const pagination = load("lib/api/load-all-pages.ts");
const availability = load("lib/tour-departure-availability.ts");
function nodes(node, predicate) {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(item => nodes(item, predicate));
  return [...(predicate(node) ? [node] : []), ...nodes(node.props?.children, predicate)];
}
const child = () => null;
const currency = { formatCurrency: (amount, unit) => `${amount} ${unit}` };
const departure = (id, from, to, capacity = null, status = "open") => ({ id, departureDate: from, returnDate: to,
  bookingStatus: status, capacityRemaining: capacity, priceAmount: String(id * 10), currency: "EUR",
  hotelPrices: [{ doublePrice: "100", singlePrice: null, isAvailable: true, capacityRemaining: capacity }] });
const dates = [departure(1, "2030-01-01", "2030-01-07", 4), departure(2, "2030-01-03", "2030-01-09", 2), departure(3, "2030-01-01", "2030-01-05", 20, "sold_out")];
async function tourPage(params = {}, fail = false, many = false) {
  const calls = [];
  const row = { id: 1, title: "Tour", slug: "tour", destination: { title: "City" }, departureDate: "2030-01-01", returnDate: "2030-01-05", priceAmount: "1", currency: "EUR" };
  const all = many ? Array.from({ length: 105 }, (_, index) => ({ ...row, id: index + 1, slug: `tour-${index}` })) : [row];
  const page = load("app/(public)/tours/page.tsx", {
    "@/lib/travel-search": search, "@/lib/tour-departure-availability": availability,
    "@/lib/tour-search-rooms": roomSelection,
    "./departures/catalog": { getDepartures: async () => [], getTourDestinations: async () => [] },
    "@/lib/dated-tour-catalog": load("lib/dated-tour-catalog.ts", { "@/lib/currency": currency, "@/lib/currency-conversion": load("lib/currency-conversion.ts", { "@/lib/currency": currency }) }),
    "@/lib/currency": currency, "@/lib/persian-date": { formatPersianDate: value => value },
    "@/lib/country-name": { normalizeCountryName: value => value, createCountryImageMap: () => new Map() },
    "@/components/content/tour-result-row": { TourResultRow: child },
    "next/navigation": { redirect: url => { throw new Error(`redirect:${url}`); } },
    "@/lib/api/client": { apiGet: async path => {
      calls.push(path);
      if (fail && path.startsWith("/tours?")) throw new Error("offline");
      if (path === "/tours/filter-options") return { destinations: [], origins: [] };
      if (/^\/tours\//.test(path)) return { departures: dates };
      if (path.startsWith("/tours?")) {
        const query = new URL(path, "https://test").searchParams;
        const offset = Number(query.get("offset"));
        return { items: all.slice(offset, offset + Number(query.get("pageSize"))), total: all.length };
      }
      return { items: [] };
    } },
  });
  const tree = await page.default({ searchParams: Promise.resolve({ mobileSearch: "1", ...params }) });
  return { calls, rows: nodes(tree, node => node.type === child && node.props?.dateRanges).map(node => node.props), editor: nodes(tree, node => Boolean(node.props?.initialSearch))[0]?.props.initialSearch };
}

for (const [mode, from, to, passengers, expected] of [
  ["travel", "2030-01-01", "2030-01-07", 2, [1]],
  ["travel", "2030-01-01", "2030-01-05", 2, []],
  ["travel", "2030-01-01", "2030-01-09", 2, []],
  ["travel", "2030-01-03", "", 2, [2]],
  ["travel", "", "2030-01-09", 2, [2]],
  ["departure-range", "2030-01-01", "2030-01-03", 2, [1,2]],
  ["departure-range", "2030-01-02", "", 2, [2]],
  ["departure-range", "", "2030-01-02", 2, [1]],
  ["travel", "", "", 3, [1]],
  ["travel", "", "", 5, []],
]) test(`tour results match actual departure dates/capacity: ${mode}/${from}/${to}/${passengers}`, async () => {
  const { rows } = await tourPage({ dateMode: mode, departureFrom: from, departureTo: to, passengerCount: String(passengers) });
  assert.deepEqual(rows.flatMap(row => Array.from(row.matchingDepartureIds ?? [])), expected);
  if (expected.length) assert.equal(rows[0].dateRanges.departure, dates.find(date => date.id === expected[0]).departureDate);
  if (expected.length) assert.equal(rows[0].duration, 7);
});
test("mobile tour search paginates after matching inventory, including beyond the first API page", async () => {
  const { rows, calls } = await tourPage({ page: "9", passengerCount: "2" }, false, true);
  assert.equal(rows.length, 9);
  assert.ok(calls.some(path => path.includes("offset=100")));
});
test("tour upstream failure remains a failure, never an empty result", async () => {
  await assert.rejects(tourPage({}, true), /offline/);
});

test("tour result editor preserves each room and uses its actual party size for capacity", async () => {
  const rooms = [{ adults: 2, children: 0, infants: 0 }, { adults: 2, children: 1, infants: 0 }];
  const { rows, editor } = await tourPage({ rooms: JSON.stringify(rooms), passengerCount: "2" });
  assert.equal(rows.length, 0); // Five travelers cannot use the four-seat fixture.
  assert.equal(editor.adults, 4);
  assert.equal(editor.children, 1);
  assert.equal(JSON.stringify(editor.rooms), JSON.stringify(rooms));
});

test("legacy result links retain the total passenger categories in the shared editor", async () => {
  const { editor } = await tourPage({ passengerCount: "4", childCount: "1", infantCount: "1" });
  assert.equal(editor.adults, 2);
  assert.equal(editor.children, 1);
  assert.equal(editor.infants, 1);
});

test("malformed or oversized room selections fall back to bounded passenger totals", () => {
  for (const encoded of ["invalid", "[]", '[{"adults":0,"children":1,"infants":0}]', '[{"adults":21,"children":0,"infants":0}]']) {
    const rooms = roomSelection.readTourSearchRooms(encoded, { adults: 2, children: 1, infants: 0 });
    assert.equal(JSON.stringify(rooms), '[{"adults":2,"children":1,"infants":0}]');
  }
});

function hooks() {
  const state = [], effects = [];
  let cursor = 0;
  return { effects, reset: () => { cursor = 0; }, react: {
    useState(value) { const i = cursor++; if (!(i in state)) state[i] = value; return [state[i], value => { state[i] = typeof value === "function" ? value(state[i]) : value; }]; },
    useMemo: fn => fn(), useRef: current => ({ current }), useEffect: fn => effects.push(fn),
  } };
}
test("mobile hotels send the homepage query on every inventory page and preserve stay dates", async () => {
  const h = hooks(), calls = [];
  const hotel = index => ({ id: index, name: `Hotel ${index}`, slug: `hotel-${index}`, destination: { slug: "mashhad", title: "مشهد" }, starRating: 4 });
  const component = load("components/content/mobile-hotel-country.tsx", {
    react: h.react, "@/lib/api/client": { PUBLIC_API_BASE_URL: "/api" },
    "@/lib/persian-date": { formatPersianDate: value => value },
    "@/lib/hotel-country-filters": { emptyHotelFilters: {}, matchesHotelFilters: () => true, hotelFilterTerms: () => [], hotelMealTerms: () => [] },
  }, { fetch: async path => {
    calls.push(path); const offset = Number(new URL(path, "https://test").searchParams.get("offset"));
    return { ok: true, json: async () => ({ items: Array.from({ length: offset ? 1 : 100 }, (_, i) => hotel(i + offset)), total: 101 }) };
  } });
  const props = { country: "ایران", passengerCount: "2", selectedDestinationSlug: "", hotelSearch: "مشهد", departureFrom: "2030-01-01", departureTo: "2030-01-03" };
  component.MobileHotelCountry(props); h.effects[0]();
  await new Promise(resolve => setImmediate(resolve)); h.reset();
  const tree = component.MobileHotelCountry(props);
  assert.equal(calls.length, 2);
  for (const path of calls) {
    const query = new URL(path, "https://test").searchParams;
    assert.equal(query.get("q"), "مشهد"); assert.equal(query.get("passengerCount"), "2"); assert.equal(query.get("country"), "ایران");
  }
  const [rail] = nodes(tree, node => node.props?.cityHotels);
  const renderRail = () => {
    h.reset();
    component.MobileHotelCountry(props);
    return rail.type(rail.props);
  };
  const rendered = renderRail();
  const links = nodes(rendered, node => node.props?.['aria-label']?.startsWith("مشاهده هتل"));
  assert.equal(links.length, 101);
  assert.equal(nodes(rendered, node => node.type === "h3").length, 4);
  const track = nodes(rendered, node => node.props?.onScroll)[0];
  track.props.onScroll({ type: "scroll", currentTarget: { scrollWidth: 10100, scrollLeft: -10000 } });
  assert.equal(nodes(renderRail(), node => node.type === "h3").length, 101);
  assert.ok(calls.every(path => new URL(path, "https://test").searchParams.get("view") === "filters"));
  assert.ok(nodes(tree, node => node.props?.role === "status").some(node => JSON.stringify(node.props.children).includes("نیاز به استعلام")));
});
test("visa country search includes all defined visa types and each type can be selected", () => {
  const h = hooks();
  const { MobileVisaResults } = load("components/search/mobile-visa-results.tsx", {
    react: h.react, "./homepage-search-guide": { useHomepageSearchService: () => ({ visaCountry: "کانادا", visaSearchVersion: 1 }) },
    "@/lib/country-name": { normalizeCountryName: value => value }, "@/lib/persian-number": { toPersianDigits: value => value },
  });
  const types = ["tourist", "business", "student", "residency", "exhibition"];
  const props = { active: true, cards: [...types.map((visaType, i) => ({ id: i, country: "کانادا", visaType })), { id: 6, country: "چین", visaType: "tourist" }] };
  let tree = MobileVisaResults(props);
  assert.equal(nodes(tree, node => node.type === "article").length, 5);
  for (const name of ["ویزای توریستی", "ویزای تجاری", "ویزای دانشجویی", "ویزای اقامتی", "ویزای نمایشگاهی"]) {
    const button = nodes(tree, node => node.type === "button" && node.props.children?.includes(name))[0];
    button.props.onClick(); h.reset(); tree = MobileVisaResults(props);
    assert.equal(nodes(tree, node => node.type === "article").length, 1);
  }
});
test("Persian and Arabic keyboard variants match without stripping word joiners", () => {
  assert.equal(search.normalizeSearchText("  كيش  "), search.normalizeSearchText("کیش"));
  assert.ok(search.normalizeSearchText("سن‌پترزبورگ").includes("‌"));
});

for (const [adults, children, infants, expected] of [[1,0,0,3], [2,0,1,3], [2,1,0,2], [4,0,0,1]]) test(`flight capacity applies to seats, including every return leg: ${adults}/${children}/${infants}`, async () => {
  const flights = [2,3,null].map((capacity, i) => ({ id: String(i), product_ids: [String(i)], origin: "تهران", destination: "دبی", carrier: "Air", departure: "2030-01-01T10:00:00Z", arrival: "2030-01-01T12:00:00Z", remaining_capacity: 20,
    return_leg: { origin: "دبی", destination: "تهران", carrier: "Air", departure: "2030-01-07T10:00:00Z", arrival: "2030-01-07T12:00:00Z", remaining_capacity: capacity }, amount: "100", currency: "IRR", international: true }));
  const { default: Page } = load("app/(public)/services/flights/page.tsx", {
    "@/lib/travel-search": search, "@/lib/api/load-all-pages": pagination, "@/lib/currency": currency,
    "@/lib/country-name": { normalizeCountryName: value => value },
    "@/lib/flight-destination-country": { flightDestinationCountries: () => () => "ایران" },
    "@/components/content/erp-flight-result-card": { ErpFlightResultCard: child },
    "@/lib/api/public-settings": { getPublicSettings: async () => ({ socialLinks: {} }) },
    "@/lib/api/client": { apiGet: async path => path.startsWith("/erp/flight-rates") ? flights : path === "/settings" ? { socialLinks: {} } : { items: [], total: 0 } },
  });
  const tree = await Page({ searchParams: Promise.resolve({ mobileSearch: "1", showResults: "1", origin: "تهران", destination: "دبی", tripType: "round_trip", departureFrom: "2030-01-01", departureTo: "2030-01-07", adultCount: String(adults), childCount: String(children), infantCount: String(infants) }) });
  assert.equal(nodes(tree, node => node.type === child && node.props.flight).length, expected);
});
