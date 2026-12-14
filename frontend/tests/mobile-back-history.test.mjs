import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import ts from "typescript";

const compiled = { exports: {} };
const source = readFileSync(new URL("../src/lib/mobile-back-history.ts", import.meta.url), "utf8");
runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
  { exports: compiled.exports, module: compiled, URL });
const { routeKey, hasMobileBack, backFallback, rememberPage, previousPage } = compiled.exports;
const entry = (url, y = 0) => ({ url, x: 0, y });

test("query and fragment updates replace the current page rather than create a back destination", () => {
  let pages = rememberPage([], entry("/tours/?country=iran#results", 650));
  pages = rememberPage(pages, entry("/tours/?country=turkey#results", 720));
  assert.equal(pages.length, 1);
  pages = rememberPage(pages, entry("/tours/istanbul/"));
  assert.equal(previousPage(pages, "/tours/istanbul/").url, "/tours/?country=turkey#results");
  assert.equal(previousPage(pages, "/tours/istanbul/").y, 720);
});
test("returning and then opening a new page drops abandoned forward history", () => {
  let pages = [entry("/"), entry("/articles/", 500), entry("/articles/one/")];
  pages = rememberPage(pages, entry("/articles/", 500));
  pages = rememberPage(pages, entry("/articles/two/"));
  assert.equal(pages.length, 3);
  assert.equal(previousPage(pages, "/articles/two/").url, "/articles/");
});
test("primary tabs and checkout flows retain their own navigation", () => {
  for (const path of ["/", "/destinations/", "/payment/", "/contact/", "/account/", "/tours/reservation/", "/tours/checkout/", "/services/flights/checkout/"]) assert.equal(hasMobileBack(path), false, path);
  for (const path of ["/tours/one/", "/articles/one/", "/account/orders/", "/hotels/one/"]) assert.equal(hasMobileBack(path), true, path);
});
test("direct entries use section-specific fallbacks and empty history is safe", () => {
  assert.equal(previousPage([], "/tours/one/"), undefined);
  assert.equal(backFallback("/hotels/"), "/?travel_type=hotel");
  assert.equal(backFallback("/tours/"), "/?travel_type=tour");
  assert.equal(backFallback("/services/?type=train"), "/?travel_type=train");
  assert.equal(backFallback("/articles/one/"), "/articles/");
  assert.equal(backFallback("/hotels/one/"), "/hotels/");
  assert.equal(backFallback("/tours/one/"), "/tours/");
  assert.equal(routeKey("/tours/?country=iran#results"), "/tours");
});

test("without Navigation API, repeated taps navigate once with saved URL and scroll disabled", () => {
  const component = readFileSync(new URL("../src/components/layout/mobile-header-back.tsx", import.meta.url), "utf8");
  const calls = [];
  let stored = JSON.stringify([entry("/articles/?category=travel#results", 640), entry("/articles/one/")]);
  const style = { getPropertyValue: () => "smooth", getPropertyPriority: () => "", setProperty() {}, removeProperty() {} };
  let timer;
  const location = { pathname: "/articles/one/", search: "", hash: "", origin: "https://example.test" };
  const window = { setTimeout: fn => { timer = fn; return 1; }, sessionStorage: { getItem: () => stored, setItem: (_, value) => { stored = value; } } };
  const modules = {
    react: { useEffect() {}, useRef: current => ({ current }), useState: initial => [initial, () => {}] },
    "react/jsx-runtime": { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
    "next/navigation": { usePathname: () => location.pathname, useSearchParams: () => ({}), useRouter: () => ({ replace: (...args) => calls.push(args) }) },
    "@/lib/mobile-back-history": compiled.exports,
    "./mobile-header-back.module.css": { default: {} },
  };
  const output = { exports: {} };
  runInNewContext(ts.transpileModule(component, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    { exports: output.exports, module: output, require: name => modules[name], window, scrollX: 0, scrollY: 0, sessionStorage: window.sessionStorage, location, document: { querySelector: () => null, documentElement: { style } }, history: { scrollRestoration: "auto" }, clearTimeout() {}, URL });
  const button = output.exports.MobileHeaderBack({});
  button.props.onClick();
  button.props.onClick();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "/articles/?category=travel#results");
  assert.equal(calls[0][1].scroll, false);
  timer();
  button.props.onClick();
  assert.equal(calls.length, 2, "navigation failure timeout unlocks the button");
});
