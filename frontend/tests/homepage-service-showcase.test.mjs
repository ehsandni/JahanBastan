import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as react from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
const source = readFileSync(new URL("../src/components/search/homepage-service-showcase.tsx", import.meta.url), "utf8");
function render(serviceType, component = "HomepageServiceShowcase") {
  const compiled = { exports: {} };
  const modules = {
    "./mobile-visa-results": { MobileVisaResults: () => null },
    "./mobile-flight-routes": { MobileFlightRoutes: () => null },
    "./mobile-flight-preview": { MobileFlightPreview: () => null },
    react,
    "react/jsx-runtime": jsx,
    "@/components/layout/site-icons": { PlaneIcon: () => null, BusIcon: () => null, TrainIcon: () => null },
    "./homepage-transport-cards.module.css": { default: {} },
    "next/image": { default: () => null },
    "next/link": { default: ({ children, ...props }) => jsx.jsx("a", { ...props, children }) },
    "./homepage-search-guide": { useHomepageSearchService: () => ({ serviceType }) },
    "@/components/content/country-flag": { CountryFlag: () => null },
    "./homepage-showcase-rev48.module.css": { default: {} },
  };
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, { module: compiled, exports: compiled.exports, require: name => modules[name] });
  const panels = Object.fromEntries(["tour", "hotel", "flight", "train", "bus", "visa"].map(key => [key, { title: `panel-${key}`, tiles: [{ id: "domestic", title: "Domestic route", international: false, href: "/domestic/" }, { id: "international", title: "International route", international: true, href: "/international/" }], recommendations: [{ id: key, title: `selected-${key}`, href: `/${key}/`, imageUrl: null }], href: "/all/", action: "View" }]));
  return renderToStaticMarkup(jsx.jsx(compiled.exports[component], { panels }));
}
test("only the selected service panel appears", () => {
  for (const key of ["tour", "hotel", "flight", "train", "bus", "visa"]) {
    const html = render(key);
    assert.ok(html.includes(`data-service-showcase="${key}"`));
    assert.equal((html.match(/data-service-showcase=/g) ?? []).length, 1);
  }
  assert.ok(!render("visa").includes("Visa catalogue"));
});
test("tour country grid lists each destination and other panels link to all countries", () => {
  assert.ok(render("flight").includes("selected-flight"));
  assert.ok(render("flight").includes('href="/flight/"'));
  assert.ok(render("tour").includes('id="tour-country-grid"'));
  assert.ok(render("tour").includes('href="/domestic/"'));
  assert.ok(render("tour").includes('href="/international/"'));
  for (const key of ["hotel", "visa", "flight", "train", "bus"]) {
    assert.ok(render(key).includes('href="/all/"'));
    if (["visa", "hotel"].includes(key)) assert.ok(render(key).includes("همه کشورها"));
  }
});

test("recommendations switch with every search tab and never repeat below", () => {
  for (const key of ["tour", "hotel", "flight", "train", "bus", "visa"]) {
    const html = render(key, "HomepageServiceRecommendations");
    assert.ok(html.includes(`selected-${key}`));
    assert.ok(!html.includes("گزینه‌های منتشرشده برای سفر بعدی شما"));
    assert.ok(!html.includes('data-service-showcase='));
    for (const other of ["tour", "hotel", "flight", "train", "bus", "visa"].filter(value => value !== (key))) assert.ok(!html.includes(`selected-${other}`));
  }
});

test("homepage shows live country lists after search, alongside promotions and the search guide", () => {
  const page = readFileSync(new URL("../src/app/(public)/page.tsx", import.meta.url), "utf8");
  assert.ok(page.indexOf("<HomepageHero") < page.indexOf("<HomepageServiceShowcase"));
  assert.ok(!page.includes("<HomepageTourPromos"));
  assert.ok(page.indexOf("<HomepageServiceShowcase") < page.indexOf("<HomepageSearchGuide"));
  assert.ok(!page.includes("<HomepageServiceRecommendations"));
  assert.ok(page.includes("<HomepagePromos"));
});
