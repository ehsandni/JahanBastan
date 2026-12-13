import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

const source = readFileSync(new URL("../src/components/content/tour-result-dates.tsx", import.meta.url), "utf8");
function nodes(node, predicate) {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(item => nodes(item, predicate));
  return [...(predicate(node) ? [node] : []), ...nodes(node.props?.children, predicate)];
}
function harness({ failOnce = false } = {}) {
  const states = [], refs = [], calls = [];
  let cursor = 0, refCursor = 0;
  const compiled = { exports: {} };
  const departures = [
    { id: 2, departureDate: "2030-02-02", returnDate: "2030-02-07", nights: 5, priceAmount: "200", currency: "EUR", outboundAirlineLogoImageId: 17, canBook: true },
    { id: 1, departureDate: "2030-02-01", returnDate: "2030-02-04", nights: 3, priceAmount: "100", currency: "EUR", canBook: true },
    { id: 1, departureDate: "2030-02-01", canBook: true },
    { id: 3, departureDate: "2030-02-03", canBook: false },
    { id: 4, departureDate: null, canBook: true },
  ];
  const modules = {
    react: {
      useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = typeof value === "function" ? value(states[i]) : value; }]; },
      useRef(initial) { const i = refCursor++; return refs[i] ??= { current: initial }; },
    },
    "react/jsx-runtime": jsx,
    "next/link": { default: ({ children, prefetch, ...props }) => { void prefetch; return jsx.jsx("a", { ...props, children }); } },
    "next/image": { default: ({ unoptimized, ...props }) => { void unoptimized; return jsx.jsx("img", props); } },
    "@/lib/api/client": { PUBLIC_API_BASE_URL: "/api" },
    "@/lib/tour-departure-availability": { hasBookableTourPackage: departure => departure.canBook, tourReturnDate: (_from, to) => to },
    "@/lib/currency": { formatCurrency: (amount, currency) => `${amount} ${currency}` },
    "@/lib/persian-date": { formatPersianDate: value => value },
    "@/components/layout/site-icons": { ArrowLeftIcon: () => null, CalendarIcon: () => null, PlaneIcon: () => null },
    "./tour-date-feedback.module.css": { default: {} },
    "./catalog-layout.module.css": { default: new Proxy({}, { get: (_target, key) => key }) },
  };
  runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    module: compiled, exports: compiled.exports, require: name => modules[name], AbortSignal,
    fetch: async url => { calls.push(url); return { ok: !failOnce || calls.length > 1, json: async () => ({ ranges: [...new Map(departures.filter(item => item.canBook && item.departureDate).map(item => [item.id, { departureId: item.id, departureDate: item.departureDate, returnDate: item.returnDate, nights: item.nights, priceAmount: item.priceAmount, currency: item.currency, airlineLogoImageId: item.outboundAirlineLogoImageId }])).values()].sort((a,b) => a.departureDate.localeCompare(b.departureDate)) }) }; },
  });
  const props = { href: "/tours/sample/", slug: "sample", fallback: null, summaryContent: "Tour", mobileCountry: true, airline: "Test Airline" };
  function render(overrides = {}) { cursor = 0; refCursor = 0; return compiled.exports.TourResultDates({ ...props, ...overrides }); }
  const settle = () => new Promise(resolve => setImmediate(resolve));
  return { calls, render, settle };
}

test("tour ranges load once, deduplicate available departures and preserve each booking ID", async () => {
  const h = harness();
  const tree = h.render();
  tree.props.onToggle({ currentTarget: { open: false } });
  assert.equal(h.calls.length, 0);
  tree.props.onToggle({ currentTarget: { open: true } });
  tree.props.onToggle({ currentTarget: { open: true } });
  await h.settle();
  const loaded = h.render();
  assert.deepEqual(nodes(loaded, node => Boolean(node.props?.href)).map(node => node.props.href), ["/tours/sample/?departureId=1", "/tours/sample/?departureId=2"]);
  const html = renderToStaticMarkup(loaded);
  assert.ok(html.includes('src="/api/media/17"'));
  assert.ok(html.includes("200 EUR"));
  assert.ok(html.includes("مشاهده تور و هتل‌ها"));
  loaded.props.onToggle({ currentTarget: { open: true } });
  await h.settle();
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0], "/api/tour-dates/sample/");
});

test("tour logo fills missing departure logos while date-specific logos take precedence", async () => {
  const h = harness();
  h.render().props.onToggle({ currentTarget: { open: true } });
  await h.settle();
  const html = renderToStaticMarkup(h.render({ airlineLogoUrl: "/api/media/2958" }));
  assert.ok(html.includes('src="/api/media/2958"'));
  assert.ok(html.includes('src="/api/media/17"'));
  assert.ok(html.includes('alt="لوگوی Test Airline"'));
});

test("failed date loading can be retried without inventing a departure", async () => {
  const h = harness({ failOnce: true });
  h.render().props.onToggle({ currentTarget: { open: true } });
  await h.settle();
  const failed = h.render();
  assert.match(renderToStaticMarkup(failed), /جست‌وجوی دوبارهٔ تاریخ‌ها/);
  assert.equal(nodes(failed, node => node.props?.href?.includes("departureId=")).length, 0);
  nodes(failed, node => node.type === "button")[0].props.onClick();
  await h.settle();
  assert.equal(nodes(h.render(), node => node.props?.href?.includes("departureId=")).length, 2);
  assert.equal(h.calls.length, 2);
});

test("changing search criteria never exposes cached dates from the previous search", async () => {
  const h = harness();
  const tree = h.render({ matchingDepartureIds: [1] });
  tree.props.onToggle({ currentTarget: { open: true } });
  await h.settle();
  assert.deepEqual(nodes(h.render({ matchingDepartureIds: [1] }), node => Boolean(node.props?.href)).map(node => node.props.href), ["/tours/sample/?departureId=1"]);
  assert.deepEqual(nodes(h.render({ matchingDepartureIds: [2] }), node => Boolean(node.props?.href)).map(node => node.props.href), ["/tours/sample/?departureId=2"]);
  const empty = h.render({ matchingDepartureIds: [] });
  assert.equal(nodes(empty, node => node.props?.href?.includes("departureId")).length, 0);
  assert.ok(nodes(empty, node => node.props?.role === "status").length);
});

test("dated-tour fallback retains its destination and dates without fetching a native tour", () => {
  const h = harness();
  const tree = h.render({ href: "/tours/departures/dated/", slug: null, fallback: { departureDate: "2030-02-01", returnDate: "2030-02-04", price: "150 EUR" } });
  assert.deepEqual(nodes(tree, node => Boolean(node.props?.href)).map(node => node.props.href), ["/tours/departures/dated/"]);
  assert.equal(h.calls.length, 0);
  assert.ok(renderToStaticMarkup(tree).includes("150 EUR"));
});
