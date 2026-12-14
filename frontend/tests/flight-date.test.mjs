import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = fileURLToPath(new URL("../src/", import.meta.url));
const cache = new Map();
const mocks = {
  react: React,
  "react/jsx-runtime": jsx,
  "next/image": { default: ({ unoptimized, ...props }) => { void unoptimized; return jsx.jsx("img", props); } },
  "next/link": { default: props => jsx.jsx("a", props) },
  "@/lib/api/client": { PUBLIC_API_BASE_URL: "/backend-gateway" },
  "@/components/layout/site-icons": { SuitcaseIcon: () => null },
  "@/lib/currency": {},
  "@/lib/customer-session": {},
  "@/lib/erp-flight-checkout-navigation": {},
  "@/lib/erp-flight-checkout-recovery": {},
};

function load(path) {
  if (cache.has(path)) return cache.get(path);
  const compiled = { exports: {} };
  const require = name => {
    if (name in mocks) return mocks[name];
    if (name.endsWith(".css")) return { default: {} };
    const target = name.startsWith("@/") ? resolve(root, name.slice(2)) : resolve(dirname(path), name);
    return load(target + (target.endsWith(".ts") || target.endsWith(".tsx") ? "" : name.startsWith("@/lib/") ? ".ts" : ".tsx"));
  };
  const source = readFileSync(path, "utf8");
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    { exports: compiled.exports, module: compiled, require, Intl, Date });
  cache.set(path, compiled.exports);
  return compiled.exports;
}

const { formatFlightDate } = load(resolve(root, "lib/persian-date.ts"));
const { FlightTimeline } = load(resolve(root, "components/content/erp-flight-result-card.tsx"));
const { MobileFlightPreview } = load(resolve(root, "components/search/mobile-flight-preview.tsx"));
const outbound = { carrier: "ایران ایر تور", departure: "2026-12-26T00:05:00+03:30", arrival: "2026-12-26T01:00:00+03:30", origin: "تهران", destination: "دبی", service_number: "234", cabin_class_code: "ECONOMY" };
const returning = { ...outbound, departure: "2026-12-28T13:00:00+03:30", arrival: "2026-12-28T14:00:00+03:30", origin: "دبی", destination: "تهران" };

test("flight date has weekday, Persian comma, day, month and year in reading order", () => {
  assert.equal(formatFlightDate(outbound.departure), "شنبه، ۵ دی ۱۴۰۵");
  assert.equal(formatFlightDate(returning.departure), "دوشنبه، ۷ دی ۱۴۰۵");
  assert.equal(formatFlightDate("2026-12-26"), "شنبه، ۵ دی ۱۴۰۵");
});

test("flight date uses Tehran's calendar day at UTC midnight boundaries", () => {
  assert.equal(formatFlightDate("2026-12-25T20:29:00Z"), "جمعه، ۴ دی ۱۴۰۵");
  assert.equal(formatFlightDate("2026-12-25T20:30:00Z"), "شنبه، ۵ دی ۱۴۰۵");
  assert.equal(formatFlightDate(new Date(outbound.departure)), "شنبه، ۵ دی ۱۴۰۵");
});

test("unavailable flight dates do not throw or show Invalid Date", () => {
  for (const value of [undefined, null, "", "invalid", new Date(NaN)]) assert.equal(formatFlightDate(value), "—");
});

test("results, booking and account flight timelines isolate both dates as RTL", () => {
  for (const [leg, label, expected] of [[outbound, "پرواز رفت", "شنبه، ۵ دی ۱۴۰۵"], [returning, "پرواز برگشت", "دوشنبه، ۷ دی ۱۴۰۵"]]) {
    const html = renderToStaticMarkup(jsx.jsx(FlightTimeline, { leg, label, detailed: true }));
    assert.ok(html.includes(`<dt>تاریخ پرواز</dt><dd><bdi dir="rtl">${expected}</bdi></dd>`));
    assert.ok(html.includes(`<time dir="rtl" dateTime="${leg.departure}">${expected}</time>`));
    assert.ok(!html.includes("۱۴۰۵ دی"));
  }
});

test("overnight arrival gets its own calendar date", () => {
  const html = renderToStaticMarkup(jsx.jsx(FlightTimeline, { label: "پرواز رفت", leg: { ...outbound, departure: "2026-12-26T23:30:00+03:30", arrival: "2026-12-27T01:00:00+03:30" } }));
  assert.match(html, /dir="rtl">یکشنبه، ۶ دی ۱۴۰۵<\/span>/);
});

test("homepage one-way and round-trip flight details share the same date format", () => {
  for (const legs of [[outbound], [outbound, returning]]) {
    const html = renderToStaticMarkup(jsx.jsx(MobileFlightPreview, { card: { title: "پرواز", href: "/services/flights/", transport: { flightLegs: legs } } }));
    assert.match(html, /<dt>تاریخ پرواز<\/dt><dd><bdi dir="rtl">شنبه، ۵ دی ۱۴۰۵<\/bdi><\/dd>/);
    if (legs.length === 2) assert.match(html, /<bdi dir="rtl">دوشنبه، ۷ دی ۱۴۰۵<\/bdi>/);
  }
});

test("tour flight details omit missing labels and preserve the flight number", () => {
  const leg = { ...outbound, cabin_class_code: "اعلام نشده", baggage_kg: " ", service_number: "9760" };
  const html = renderToStaticMarkup(jsx.jsx(FlightTimeline, { leg, label: "پرواز رفت", detailed: true }));
  assert.doesNotMatch(html, /کلاس پروازی|اعلام نشده|بار مجاز/);
  assert.match(html, /9760/);
});
