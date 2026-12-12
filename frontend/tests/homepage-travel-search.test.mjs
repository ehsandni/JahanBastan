import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

const source = readFileSync(new URL("../src/components/search/travel-search.tsx", import.meta.url), "utf8");
function load(serviceType, phone = false, initialSearch) {
  const pushed = [], changed = [], visaSearches = [];
  const child = () => null;
  const components = { JalaliDateRangeInput: child, PassengerSelector: child, SearchableRouteSelect: child };
  const modules = {
    "./home-service-bar": { HomeServiceBar: child },
    "./mobile-tour-rooms": { MobileTourRooms: child },
    "./mobile-route-fields": { MobileRouteFields: child },
    "react/jsx-runtime": jsx, react: { useTransition: () => [false, action => action()], useRef: current => ({current}), useSyncExternalStore: (_subscribe, _get, server) => phone || server(), useState: value => [value, () => {}] },
    "next/navigation": { useRouter: () => ({ push: value => pushed.push(value) }) },
    "@/components/search/jalali-date-range-input": { JalaliDateRangeInput: child },
    "@/components/search/passenger-selector": { PassengerSelector: child },
    "@/components/search/searchable-route-select": { SearchableRouteSelect: child },
    "@/components/search/travel-search-icon": { TravelSearchIcon: child },
    "@/components/layout/site-icons": new Proxy({}, { get: () => child }),
    "@/components/ui/button": { Button: child }, "@/components/ui/input": { Select: child },
    "./travel-search.module.css": { default: {} },
  };
  const compiled = { exports: {} };
  class FormData { constructor(values) { this.values = values; } get(key) { return this.values[key]; } }
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, { module: compiled, exports: compiled.exports, require: name => modules[name], URLSearchParams, FormData });
  const transport = Object.fromEntries(["flight", "bus", "train"].map(key => [key, { origins: [], destinations: [], routes: [] }]));
  const tree = compiled.exports.TravelSearch({ initialSearch, serviceType, destinations: [], departures: [], hotelCountries: [], visaCountries: [], transportOptions: transport, tourTransportOptions: transport, onServiceTypeChange: key => changed.push(key), onVisaSearch: country => visaSearches.push(country) });
  const nodes = [];
  function walk(node) { if (!node || typeof node !== "object") return; if (Array.isArray(node)) return node.forEach(walk); nodes.push(node); walk(node.props?.children); }
  walk(tree);
  return { nodes, pushed, changed, components, visaSearches };
}
for (const service of ["tour", "hotel", "flight", "bus", "train", "visa"]) test(`homepage keeps all tabs and submits ${service} to its route`, () => {
  const { nodes, pushed, changed } = load(service);
  const tabs = nodes.filter(node => node.type === "button" && node.props["aria-pressed"] !== undefined);
  assert.equal(tabs.length, 6);
  assert.equal(tabs.filter(node => node.props["aria-pressed"]).length, 1);
  tabs.at(-1).props.onClick();
  assert.equal(changed[0], "visa");
  nodes.find(node => node.type === "form").props.onSubmit({ preventDefault() {}, currentTarget: { country: "ترکیه", visaType: service === "visa" ? "tourist" : "", tripType: service === "bus" ? "one_way" : "round_trip", departureTo: "2027-02-01", adultCount: "2" } });
  const url = new URL(pushed[0], "https://site.test");
  assert.equal(url.pathname, service === "tour" ? "/tours/" : service === "hotel" ? "/hotels/" : service === "flight" ? "/services/flights/" : "/services/");
  if (service === "bus") assert.equal(url.searchParams.has("departureTo"), false);
  if (service === "visa") { assert.equal(url.searchParams.get("visaType"), "tourist"); assert.equal(url.searchParams.get("showResults"), "1"); }
});
test("every service has a separate lightweight panorama ready for deployment", () => {
  const hero = readFileSync(new URL("../src/components/search/homepage-hero.tsx", import.meta.url), "utf8");
  const banners = Object.fromEntries([...hero.matchAll(/(tour|hotel|flight|bus|train|visa): "(\/images\/hero\/[^"]+\.webp)"/g)].map(([, service, path]) => [service, path]));
  assert.equal(new Set(Object.values(banners)).size, 6);
  for (const service of ["tour", "hotel", "flight", "bus", "train", "visa"]) {
    const path = new URL(`../public${banners[service]}`, import.meta.url);
    assert.ok(existsSync(path));
    assert.ok(statSync(path).size < 400_000);
  }
});

test("mobile visa search stays on the homepage and passes the selected country to results", () => {
  const { nodes, pushed, visaSearches } = load("visa", true);
  nodes.find(node => node.type === "form").props.onSubmit({ preventDefault() {}, currentTarget: { country: "کانادا" } });
  assert.deepEqual(visaSearches, ["کانادا"]);
  assert.equal(pushed.length, 0);
});

test("flight result editor retains route dates and passenger categories", () => {
  const initialSearch = { origin: "تهران", destination: "دبی", departureFrom: "2026-12-26", departureTo: "2026-12-28", tripType: "round_trip", adults: 2, children: 1, infants: 1 };
  const { nodes, pushed } = load("flight", true, initialSearch);
  const dates = nodes.find(node => node.props?.initialTripType);
  assert.equal(dates.props.initialDeparture, initialSearch.departureFrom);
  assert.equal(dates.props.initialReturn, initialSearch.departureTo);
  assert.equal(dates.props.initialTripType, "round_trip");
  const passengers = nodes.find(node => node.props?.initialAdults);
  assert.equal(passengers.props.initialAdults, 2);
  assert.equal(passengers.props.initialChildren, 1);
  assert.equal(passengers.props.initialInfants, 1);
  nodes.find(node => node.type === "form").props.onSubmit({ preventDefault() {}, currentTarget: { departure: initialSearch.origin, destination: initialSearch.destination, tripType: "one_way", departureFrom: initialSearch.departureFrom, departureTo: initialSearch.departureTo, adultCount: "2", childCount: "1", infantCount: "1" } });
  const query = new URL(pushed[0], "https://site.test").searchParams;
  assert.equal(query.get("origin"), initialSearch.origin);
  assert.equal(query.get("destination"), initialSearch.destination);
  assert.equal(query.has("departureTo"), false);
  assert.equal(query.get("childCount"), "1");
});

for (const fields of [{}, { departure: "تهران" }, { destination: "دبی" }, { departureFrom: "2027-01-02" }]) test(`mobile flight accepts partial criteria: ${JSON.stringify(fields)}`, () => {
  const { nodes, pushed } = load("flight", true);
  nodes.find(node => node.type === "form").props.onSubmit({ preventDefault() {}, currentTarget: { ...fields, tripType: "one_way", adultCount: "1" } });
  const query = new URL(pushed[0], "https://site.test").searchParams;
  assert.equal(query.get("showResults"), "1");
  assert.equal(query.get("mobileSearch"), "1");
  if (fields.departure) assert.equal(query.get("origin"), fields.departure);
  if (fields.destination) assert.equal(query.get("destination"), fields.destination);
});

for (const destination of ["", "antalya-turkey"]) test(`mobile tour distinguishes departure range from travel dates: ${destination}`, () => {
  const { nodes, pushed } = load("tour", true, { destination });
  nodes.find(node => node.type === "form").props.onSubmit({ preventDefault() {}, currentTarget: { destination, departureFrom: "2027-01-02", departureTo: "2027-01-09" } });
  const query = new URL(pushed[0], "https://site.test").searchParams;
  assert.equal(query.get("mobileSearch"), "1");
  assert.equal(query.get("dateMode"), destination ? "travel" : "departure-range");
});

for (const service of ["tour", "hotel", "flight", "bus", "train"]) test(`mobile ${service} rejects reversed dates`, () => {
  const { nodes, pushed } = load(service, true);
  nodes.find(node => node.type === "form").props.onSubmit({ preventDefault() {}, currentTarget: { tripType: "round_trip", departureFrom: "2027-01-09", departureTo: "2027-01-02" } });
  assert.equal(pushed.length, 0);
});

test("mobile hotel rejects a zero-night stay", () => {
  const { nodes, pushed } = load("hotel", true);
  nodes.find(node => node.type === "form").props.onSubmit({ preventDefault() {}, currentTarget: { departureFrom: "2027-01-02", departureTo: "2027-01-02" } });
  assert.equal(pushed.length, 0);
});

for (const service of ["flight", "bus", "train"]) test(`mobile ${service} rejects the same city as origin and destination`, () => {
  const { nodes, pushed } = load(service, true, { origin: "تهران", destination: "تهران" });
  nodes.find(node => node.type === "form").props.onSubmit({ preventDefault() {}, currentTarget: {} });
  assert.equal(pushed.length, 0);
});

test("mobile tour submits the complete room selection for editing the result search", () => {
  const rooms = JSON.stringify([{ adults: 2, children: 0, infants: 0 }, { adults: 1, children: 1, infants: 0 }]);
  const { nodes, pushed } = load("tour", true);
  nodes.find(node => node.type === "form").props.onSubmit({ preventDefault() {}, currentTarget: { rooms, adultCount: "3", childCount: "1", passengerCount: "4" } });
  const query = new URL(pushed[0], "https://site.test").searchParams;
  assert.equal(query.get("rooms"), rooms);
  assert.equal(query.get("adultCount"), "3");
});
