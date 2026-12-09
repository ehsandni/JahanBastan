import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

test("mobile follow-up reuses route and calendar controls and keeps human-readable selections", () => {
  const states = [];
  let cursor = 0;
  const compiled = { exports: {} };
  const MobileRouteFields = () => null, JalaliDateRangeInput = () => null;
  const modules = {
    react: { useRef: () => ({ current: null }), useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = value; }]; } },
    "react/jsx-runtime": jsx,
    "@/components/search/mobile-route-fields": { MobileRouteFields },
    "@/components/search/jalali-date-range-input": { JalaliDateRangeInput },
    "./site-icons": { CreditCardIcon: () => null, PhoneIcon: () => null },
    "./footer-newsletter.module.css": { default: {} },
  };
  const source = readFileSync(new URL("../src/components/layout/tour-follow-up-mobile-fields.tsx", import.meta.url), "utf8");
  runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    module: compiled, exports: compiled.exports, require: name => modules[name],
  });
  const render = () => { cursor = 0; return compiled.exports.TourFollowUpMobileFields({ origins: [{ value: "tehran", label: "تهران" }], destinations: [{ value: "antalya-slug", label: "آنتالیا" }] }).props.children; };
  let fields = render();
  const routes = fields.find(node => node.type === MobileRouteFields);
  assert.equal(routes.props.origins[0].value, "تهران");
  assert.equal(routes.props.destinations[0].value, "آنتالیا");
  routes.props.onOrigin("تهران"); routes.props.onDestination("آنتالیا");
  fields = render();
  assert.equal(fields.find(node => node.type === "input" && node.props.name === "origin").props.value, "تهران");
  assert.equal(fields.find(node => node.type === MobileRouteFields).props.destination, "آنتالیا");
  assert.equal(fields.find(node => node.type === JalaliDateRangeInput).props.mobileDateLabel, "بازه تاریخ سفر");
  assert.equal(fields[0].props.children[1].props.children[1].props.name, "phone");
  assert.equal(fields.at(-1).props.children[1].props.children[1].props.required, undefined);
});
