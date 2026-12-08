import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

const source = readFileSync(new URL("../src/components/search/mobile-flight-routes.tsx", import.meta.url), "utf8");
function render(cards, filter = "all") {
  const compiled = { exports: {} };
  const modules = {
    "react/jsx-runtime": jsx,
    react: { useState: () => [filter, () => {}] },
    "next/link": { default: ({ children, prefetch, ...props }) => { void prefetch; return jsx.jsx("a", { ...props, children }); } },
    "@/components/layout/site-icons": { PlaneIcon: () => null },
    "@/lib/currency": { formatCurrency: (amount, currency) => amount ? `${amount} ${currency}` : "" },
    "./mobile-flight-routes.module.css": { default: {} },
  };
  runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, { module: compiled, exports: compiled.exports, require: name => modules[name] });
  return renderToStaticMarkup(jsx.jsx(compiled.exports.MobileFlightRoutes, { cards }));
}
const offer = (id, amount, currency = "IRR", international = false) => ({ id, href: `/flights/${id}/`, route: { origin: "تهران", destination: "کیش", amount, currency, international } });

test("routes keep the lowest valid offer and preserve its selection link", () => {
  const html = render([offer("missing", ""), offer("large", "300"), offer("small", "100"), offer("invalid", "-1")]);
  assert.equal((html.match(/<a /g) || []).length, 1);
  assert.ok(html.includes('href="/flights/small/"'));
  assert.ok(html.includes("100 IRR"));
});
test("prices in different currencies remain separate", () => {
  const html = render([offer("rial", "100"), offer("usd", "1", "USD")]);
  assert.equal((html.match(/<a /g) || []).length, 2);
});
test("route filters distinguish domestic, international and unknown routes", () => {
  const cards = [offer("domestic", "100"), offer("foreign", "200", "IRR", true), { ...offer("unknown", "50"), route: { ...offer("unknown", "50").route, international: undefined } }];
  assert.ok(render(cards, "domestic").includes('href="/flights/domestic/"'));
  assert.ok(!render(cards, "domestic").includes('href="/flights/foreign/"'));
  assert.ok(render(cards, "international").includes('href="/flights/foreign/"'));
  assert.ok(!render(cards, "international").includes('href="/flights/unknown/"'));
});
test("unavailable routes provide an empty state without fabricated prices", () => {
  assert.ok(render([], "international").includes('role="status"'));
  assert.ok(render([offer("missing", null)]).includes("استعلام قیمت"));
});
