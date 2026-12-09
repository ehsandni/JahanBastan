import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

const source = readFileSync(new URL("../src/components/content/hotel-card.tsx", import.meta.url), "utf8");
const compiled = { exports: {} };
const modules = {
  "react/jsx-runtime": jsx,
  "next/image": { default: ({ fill, ...props }) => { void fill; return jsx.jsx("img", props); } },
  "next/link": { default: props => jsx.jsx("a", props) },
  "@/components/content/hotel-location-map": { hotelMapSearchUrl: () => "https://maps.example.test/hotel" },
  "@/components/content/hotel-stars": { HotelStars: () => null },
  "@/components/content/country-flag": { CountryFlag: () => null },
  "@/components/layout/site-icons": { HotelIcon: () => null, LocationIcon: () => null },
  "./tour-hotel-gallery": { HotelListGallery: () => null },
  "./catalog-layout.module.css": { default: new Proxy({}, { get: (_target, key) => key }) },
};
runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
  exports: compiled.exports, module: compiled, require(name) { assert.ok(modules[name], `Unexpected dependency: ${name}`); return modules[name]; },
});

for (const listLayout of [false, true]) {
  test(`hotel ${listLayout ? "list" : "grid"} card retains details and map links without comparison controls or provider`, () => {
    const markup = renderToStaticMarkup(jsx.jsx(compiled.exports.HotelCard, {
      slug: "izmir-test", name: "IZMIR HOTEL", destination: "ازمیر", country: "ترکیه", starRating: 5, summary: "هتل ساحلی", listLayout,
    }));
    assert.doesNotMatch(markup, /مقایسه|aria-pressed/);
    assert.match(markup, /href="\/hotels\/izmir-test\/"/);
    assert.match(markup, /href="https:\/\/maps.example.test\/hotel"/);
    assert.match(markup, /مشاهده هتل/);
    assert.match(markup, /IZMIR HOTEL/);
  });
}
