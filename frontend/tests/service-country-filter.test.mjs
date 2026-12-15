import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

const pagination = { exports: {} };
const paginationSource = readFileSync(new URL("../src/lib/api/load-all-pages.ts", import.meta.url), "utf8");
runInNewContext(ts.transpileModule(paginationSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
}).outputText, { module: pagination, exports: pagination.exports });

async function render(kind, country, extra = {}) {
  const calls = [];
  const item = { id: 1, title: "Published ticket", slug: "ticket", country, serviceType: kind, origin: "Tehran", destinationName: "Istanbul", tripType: "one_way", imageId: null, basePrice: "1000", currency: "IRT" };
  const component = ({ children }) => jsx.jsx("div", { children });
  const modules = {
    "react/jsx-runtime": jsx,
    "@/lib/api/load-all-pages": pagination.exports,
    "next/navigation": { redirect: () => assert.fail("unexpected redirect") },
    "next/image": { default: () => null },
    "next/link": { default: ({ children, href }) => jsx.jsx("a", { children, href }) },
    "@/lib/country-name": { normalizeCountryName: (value) => value ?? "", createCountryImageMap: () => new Map() },
    "@/lib/api/public-settings": { getPublicSettings: async () => ({ socialLinks: {} }) },
    "@/lib/api/client": { PUBLIC_API_BASE_URL: "/api", apiGet: async (url) => {
      calls.push(url);
      if (url.startsWith("/erp/flight-rates")) return [];
      if (url === "/settings") return { socialLinks: {} };
      if (url === "/countries") return { items: [{ name: country, imageId: null }] };
      if (url.startsWith("/destinations")) return { items: [{ title: "Istanbul", country, slug: "istanbul" }] };
      if (url.startsWith("/faqs")) return { items: [] };
      return { items: [item], total: 1 };
    } },
    "@/components/content/country-city-fields": { CountryCityFields: ({ country }) => jsx.jsx("input", { type: "hidden", name: "country", value: country }) },
    "@/components/content/flight-result-card": { FlightResultCard: () => jsx.jsx("p", { children: "flight result" }) },
    "@/components/content/transport-result-card": { TransportResultCard: () => jsx.jsx("p", { children: "transport result" }) },
  };
  const compiledModule = { exports: {} };
  const path = kind === "flight" ? "../src/app/(public)/services/flights/page.tsx" : "../src/app/(public)/services/page.tsx";
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, { module: compiledModule, exports: compiledModule.exports, URLSearchParams, require: (name) => modules[name] ?? new Proxy({}, { get: () => component }) });
  const html = renderToStaticMarkup(await compiledModule.exports.default({ searchParams: Promise.resolve({ type: kind, country, ...extra }) }));
  return { html, calls };
}

for (const kind of ["flight", "train", "bus", "visa"]) {
  test(`${kind}: choosing a country loads its results without requiring a city and retains it in filters`, async () => {
    const { html, calls } = await render(kind, "ترکیه");
    const queries = calls.filter((url) => url.startsWith("/services?")).map((url) => new URL(url, "https://example.test").searchParams);
    assert.ok(queries.some((query) => query.get("country") === "ترکیه"));
    if (kind === "visa") {
      assert.ok(!html.includes("اعمال فیلترها"));
      assert.ok(html.includes("ویزاهای"));
    } else {
      assert.ok(html.includes('name="country" value="ترکیه"'));
    }
    assert.ok(html.includes(kind === "flight" ? "flight result" : kind === "visa" ? "Published ticket" : "transport result"));
  });
}

test("the outbound destination's country does not filter reverse-direction return flights", async () => {
  const { calls } = await render("flight", "ترکیه", { origin: "Tehran", destination: "Istanbul", tripType: "round_trip", showResults: "1" });
  const reverse = calls.filter((url) => url.startsWith("/services?")).map((url) => new URL(url, "https://example.test").searchParams).find((query) => query.get("origin") === "Istanbul");
  assert.ok(reverse);
  assert.equal(reverse.has("country"), false);
});
