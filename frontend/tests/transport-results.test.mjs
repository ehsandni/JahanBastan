import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

const empty = () => null;
const css = new Proxy({}, { get: (_, key) => key });
function load(file, modules = {}) {
  const compiled = { exports: {} };
  runInNewContext(ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText, { module: compiled, exports: compiled.exports, URLSearchParams,
    require: name => name === "react/jsx-runtime" ? jsx : name.endsWith(".css") ? { default: css } : modules[name] ?? new Proxy({}, { get: () => empty }) });
  return compiled.exports;
}
function nodes(node, predicate) {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(item => nodes(item, predicate));
  return [...(predicate(node) ? [node] : []), ...nodes(node.props?.children, predicate)];
}
function content(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node !== "object") return String(node);
  if (Array.isArray(node)) return node.map(content).join("");
  return content(node.props?.children);
}
const state = load("lib/transport-search-state.ts");
for (const kind of ["bus", "train"]) {
  const label = kind === "bus" ? "اتوبوس" : "قطار";
  for (const [origin, destination, country, expected] of [
    ["تهران", "مشهد", "", `بلیت ${label} تهران به مشهد`],
    ["تهران", "", "", `بلیت‌های ${label} از تهران`],
    ["", "مشهد", "", `بلیت‌های ${label} به مشهد`],
    ["", "", "ایران", `بلیت‌های ${label} ایران`],
    ["", "", "", `بلیت‌های ${label}`],
  ]) test(`${kind} heading describes complete and partial search: ${origin}/${destination}/${country}`, () => {
    assert.equal(state.transportSearchHeading(kind, origin, destination, country), expected);
  });
}
for (const [params, expected] of [
  [{}, [1, 0, 0]], [{ passengerCount: "5", childCount: "2", infantCount: "1" }, [2, 2, 1]],
  [{ adultCount: "3", childCount: "1", infantCount: "1" }, [3, 1, 1]],
  [{ adultCount: "-10", childCount: "NaN", infantCount: "1.5" }, [1, 0, 0]],
  [{ adultCount: "19", childCount: "3", infantCount: "4" }, [19, 1, 0]],
]) test(`transport editor bounds and retains passenger categories: ${JSON.stringify(params)}`, () => {
  assert.deepEqual(Object.values(state.transportSearchGuests(params)), expected);
});

test("clearing ticket facets preserves route, dates, party, trip type and country", () => {
  const params = { type: "train", origin: "تهران", destination: "مشهد", country: "ایران", departureFrom: "2027-01-02", departureTo: "2027-01-04", tripType: "round_trip", adultCount: "2", childCount: "1", infantCount: "1", ...Object.fromEntries(state.transportFacetKeys.map(key => [key, "1"])) };
  const result = new URL(state.transportSearchHref(params, true), "https://test").searchParams;
  for (const key of state.transportFacetKeys) assert.equal(result.has(key), false);
  for (const key of ["type", "origin", "destination", "country", "departureFrom", "departureTo", "tripType", "adultCount", "childCount", "infantCount"]) assert.equal(result.get(key), params[key]);
  assert.equal(result.get("showResults"), "1");
});

const fixture = { id: 1, kind: "bus", slug: "sample", title: "بلیت آزمایشی", summary: "خدمات سفر", direction: "outbound", origin: "تهران", destinationName: "مشهد", originTerminal: "پایانهٔ بیهقی", destinationTerminal: "پایانهٔ امام رضا", departureDate: "2027-01-02", returnDate: "2027-01-04", departureTime: "22:00:00", arrivalTime: "06:30:00", returnTime: "10:15:00", returnArrivalTime: "18:45:00", providerCompany: "همسفر", providerIconImageId: null, transportClass: "VIP", compartmentType: null, passengerCategory: null, carTransport: false, baggageAllowance: "20", availableSeats: 4, basePrice: "950000", currency: "IRT", refundPolicy: null, isFeatured: false };
function card(props = {}, context = {}) {
  const selected = [];
  const selection = { roundTrip: false, activeLeg: "outbound", isSelected: () => false, selectTicket: item => selected.push(item), ...context };
  const { TransportResultCard } = load("components/content/transport-result-card.tsx", {
    "@/components/content/ticket-selection-provider": { useTicketSelection: () => selection },
    "@/lib/currency": load("lib/currency.ts"), "@/lib/persian-date": load("lib/persian-date.ts"),
    "@/lib/travel-duration": load("lib/travel-duration.ts"), "@/lib/baggage": load("lib/baggage.ts"),
  });
  const tree = TransportResultCard({ ...fixture, ...props });
  return { tree, mobile: nodes(tree, node => node.type === "article")[0], selected };
}
test("mobile bus card displays real route, overnight duration, fare, terminals and capacity", () => {
  const { mobile } = card();
  const text = content(mobile);
  for (const expected of ["تهران", "مشهد", "همسفر", "VIP", "۲۲:۰۰", "۰۶:۳۰", "۸ ساعت و ۳۰ دقیقه", "پایانهٔ بیهقی", "پایانهٔ امام رضا", "۴ صندلی باقی‌مانده", "۹۵۰٬۰۰۰ تومان"]) assert.ok(text.includes(expected), expected);
});
test("embedded return ticket reverses cities, terminals, times and selected booking direction", () => {
  const { mobile, selected } = card({ kind: "train", direction: "return", useReturnLeg: true }, { roundTrip: true, activeLeg: "return" });
  assert.equal(mobile.props['aria-label'], "قطار مشهد به تهران، همسفر");
  const text = content(mobile);
  assert.ok(text.includes("۱۰:۱۵")); assert.ok(text.includes("۱۸:۴۵"));
  nodes(mobile, node => node.type === "button" && node.props.onClick)[0].props.onClick();
  assert.equal(selected[0].origin, "مشهد"); assert.equal(selected[0].destination, "تهران");
  assert.equal(selected[0].departureTime, "10:15:00"); assert.equal(selected[0].direction, "return");
});
test("direct return ticket does not reverse an already reversed service", () => {
  const { mobile } = card({ direction: "return", origin: "مشهد", destinationName: "تهران", useReturnLeg: false }, { roundTrip: true, activeLeg: "return" });
  assert.equal(mobile.props['aria-label'], "اتوبوس مشهد به تهران، همسفر");
  assert.ok(content(mobile).includes("۲۲:۰۰"));
});
test("train details preserve compartment, traveler restrictions and car transport", () => {
  const { mobile } = card({ kind: "train", compartmentType: "private", passengerCategory: "women", carTransport: true });
  for (const expected of ["دربست", "ویژه خواهران", "امکان حمل خودرو"]) assert.ok(content(mobile).includes(expected));
});
for (const kind of ["bus", "train"]) test(`${kind} sold-out ticket cannot be selected on mobile`, () => {
  const { mobile } = card({ kind, availableSeats: 0 }, { roundTrip: true });
  const action = nodes(mobile, node => node.type === "button" && node.props.disabled)[0];
  assert.ok(action); assert.equal(content(action), "تکمیل ظرفیت");
  assert.equal(nodes(mobile, node => node.props.onClick).length, 0);
});
test("unknown capacity and missing fare/time are not presented as confirmed inventory", () => {
  const { mobile } = card({ availableSeats: null, basePrice: null, departureTime: null, arrivalTime: null, departureDate: null });
  const text = content(mobile);
  assert.doesNotMatch(text, /اعلام نشده/);
  for (const expected of ["ظرفیت استعلامی", "استعلام قیمت"]) assert.ok(text.includes(expected));
  assert.ok(!text.includes("صندلی باقی‌مانده"));
});
test("the inactive round-trip leg is excluded from results", () => {
  assert.equal(card({ direction: "return" }, { roundTrip: true, activeLeg: "outbound" }).tree, null);
});

function selectionHarness() {
  const states = []; let cursor = 0;
  const react = { createContext: () => ({ Provider: "provider" }), useMemo: fn => fn(),
    useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], value => states[i] = value]; } };
  const { TicketSelectionProvider } = load("components/content/ticket-selection-provider.tsx", { react });
  return { render(overrides = {}) { cursor = 0; return TicketSelectionProvider({ kind: "train", roundTrip: true, compactMobile: true, legCounts: { outbound: 2, return: 0 }, children: null, ...overrides }); } };
}
test("round-trip selection advances to return, explains unavailable return inventory, and clears stale return when changing outbound", () => {
  const h = selectionHarness();
  const outbound = { key: "out", direction: "outbound", origin: "تهران", destination: "مشهد", departureTime: "22:00", travelServiceId: 1 };
  let tree = h.render(); tree.props.value.selectTicket(outbound);
  tree = h.render(); assert.equal(tree.props.value.activeLeg, "return");
  assert.ok(content(tree).includes("بلیت برگشتی مطابق جست‌وجوی شما موجود نیست."));
  tree.props.value.selectTicket({ ...outbound, key: "return", direction: "return", travelServiceId: 2 });
  tree = h.render(); assert.equal(tree.props.value.isSelected("return"), true);
  tree.props.value.selectLeg("outbound"); tree = h.render(); tree.props.value.selectTicket({ ...outbound, key: "new" });
  tree = h.render(); assert.equal(tree.props.value.isSelected("return"), false); assert.equal(tree.props.value.isSelected("new"), true);
});
test("empty round-trip inventory omits inactive selection steps on mobile", () => {
  const tree = selectionHarness().render({ showMobileSelection: false });
  assert.equal(nodes(tree, node => node.props.className === "mobileSelection").length, 0);
});
test("advanced filters and sort retain primary search fields, without repeating route inputs", () => {
  const { TransportResultsTools } = load("components/content/transport-results-tools.tsx", { "@/lib/transport-search-state": state });
  const params = { type: "train", origin: "تهران", destination: "مشهد", tripType: "round_trip", departureFrom: "2027-01-02", departureTo: "2027-01-04", adultCount: "3", childCount: "1", infantCount: "1", provider: "رجا", minPrice: "0", maxPrice: "1000" };
  const tree = TransportResultsTools({ kind: "train", params, minPrice: 0, maxPrice: 1000 });
  const form = nodes(tree, node => node.type === "form")[0];
  for (const key of ["type", "origin", "destination", "tripType", "departureFrom", "departureTo", "adultCount", "childCount", "infantCount"]) {
    const fields = nodes(form, node => node.type === "input" && node.props.name === key);
    assert.equal(fields.length, 1); assert.equal(fields[0].props.type, "hidden"); assert.equal(fields[0].props.value, params[key]);
  }
  assert.ok(nodes(tree, node => node.props.title === "فیلترهای بلیت (۱)").length);
  const sort = nodes(tree, node => node.type === "form")[1];
  assert.equal(nodes(sort, node => node.type === "input" && node.props.name === "provider")[0].props.value, "رجا");
});

for (const kind of ["bus", "train"]) {
  const Editor = () => null, Provider = () => null;
  async function page(params, fail = false) {
    const calls = [];
    const { default: Page } = load("app/(public)/services/page.tsx", {
      "@/lib/transport-search-state": state,
      "@/lib/country-name": { normalizeCountryName: value => value || "", createCountryImageMap: () => new Map() },
      "@/components/search/transport-search-editor": { TransportSearchEditor: Editor },
      "@/components/content/ticket-selection-provider": { TicketSelectionProvider: Provider },
      "@/lib/api/client": { apiGet: async path => {
        calls.push(path);
        if (path === "/settings") return { socialLinks: {} };
        if (!path.startsWith("/services?")) return { items: [] };
        if (fail) throw new Error("temporary upstream outage");
        return { total: 1, items: [{ ...fixture, serviceType: kind, tripType: "round_trip" }] };
      } },
    });
    return { tree: await Page({ searchParams: Promise.resolve({ type: kind, showResults: "1", ...params }) }), calls };
  }
  test(`${kind} result editor and count retain round-trip route, dates and party`, async () => {
    const { tree } = await page({ origin: "تهران", destination: "مشهد", departureFrom: "2027-01-02", departureTo: "2027-01-04", tripType: "round_trip", adultCount: "3", childCount: "1", infantCount: "1" });
    const editor = nodes(tree, node => node.type === Editor)[0];
    assert.equal(editor.props.initialSearch.origin, "تهران"); assert.equal(editor.props.initialSearch.destination, "مشهد");
    assert.equal(editor.props.initialSearch.departureFrom, "2027-01-02"); assert.equal(editor.props.initialSearch.departureTo, "2027-01-04");
    assert.equal(editor.props.initialSearch.adults, 3); assert.equal(editor.props.initialSearch.children, 1); assert.equal(editor.props.initialSearch.infants, 1);
    assert.ok(nodes(tree, node => node.props.role === "status").some(node => content(node) === "۱ بلیت رفت · ۲ بلیت برگشت"));
  });
  test(`${kind} one-way result editor ignores a stale return date and does not request return inventory`, async () => {
    const { tree, calls } = await page({ origin: "تهران", destination: "مشهد", tripType: "one_way", departureTo: "2027-01-04" });
    assert.equal(nodes(tree, node => node.type === Editor)[0].props.initialSearch.departureTo, "");
    assert.ok(nodes(tree, node => node.props.role === "status").some(node => content(node) === "۱ بلیت موجود"));
    const queries = calls.filter(path => path.startsWith("/services?")).map(path => new URL(path, "https://test").searchParams);
    assert.ok(queries.every(query => !query.has("departureTo")));
    assert.ok(queries.every(query => query.get("origin") !== "مشهد"));
  });
  test(`${kind} upstream failure has a retry state, not a genuine zero-inventory message on mobile`, async () => {
    const { tree } = await page({ tripType: "one_way" }, true);
    const error = nodes(tree, node => node.props.role === "alert")[0];
    assert.ok(content(error).includes("دریافت بلیت‌ها انجام نشد")); assert.ok(content(error).includes("تلاش دوباره"));
    assert.equal(nodes(tree, node => node.type === Provider)[0].props.showMobileSelection, false);
    assert.ok(nodes(tree, node => node.props.role === "status").some(node => content(node) === "تعداد بلیت‌ها در دسترس نیست"));
    assert.ok(nodes(tree, node => node.props.className?.includes("ticketList") && node.props.className.includes("desktopResultsHeading")).length);
  });
}
