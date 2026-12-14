import { hasDetail } from "../src/lib/has-detail.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const source = readFileSync(new URL("../src/components/search/mobile-flight-preview.tsx", import.meta.url), "utf8");
const compiled = { exports: {} };
const persianDateModule = { exports: {} };
runInNewContext(ts.transpileModule(readFileSync(new URL("../src/lib/persian-date.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
  { exports: persianDateModule.exports, module: persianDateModule, Intl, Date });
const modules = {
  react: React,
  "react/jsx-runtime": jsx,
  "next/image": { default: ({ unoptimized, ...props }) => { void unoptimized; return jsx.jsx("img", props); } },
  "next/link": { default: props => jsx.jsx("a", props) },
  "@/lib/api/client": { PUBLIC_API_BASE_URL: "/backend-gateway" },
  "@/lib/has-detail": { hasDetail },
  "@/lib/persian-date": persianDateModule.exports,
  "./mobile-flight-preview.module.css": { default: {} },
};
runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText,
  { exports: compiled.exports, module: compiled, require: name => modules[name], Intl, Date });
const leg = (carrier, logo) => ({ carrier, carrier_logo_sha256: logo, departure: "2026-12-26T08:00:00Z", arrival: "2026-12-26T09:00:00Z", origin: "تهران", destination: "کیش" });
function render(legs) {
  return renderToStaticMarkup(jsx.jsx(compiled.exports.MobileFlightPreview, { card: { title: "پرواز", href: "/services/flights/", transport: { flightLegs: legs } } }));
}
test("airline name stays visible when its logo exists", () => {
  const html = render([leg("کیش ایر", "logo-hash")]);
  assert.match(html, /<span>کیش ایر<\/span>/);
  assert.match(html, /airline-logos\/logo-hash/);
  assert.match(html, /alt=""/);
});
test("both round-trip legs show their own airline names and direction labels", () => {
  const html = render([leg("ایران ایر تور", "outbound"), leg("کیش ایر", "return")]);
  for (const text of ["ایران ایر تور", "کیش ایر", "پرواز رفت", "پرواز برگشت"]) assert.ok(html.includes(`>${text}<`));
});
test("airline name remains visible without a logo", () => {
  const html = render([leg("ایران ایر", null)]);
  assert.match(html, /<span>ایران ایر<\/span>/);
  assert.ok(!html.includes("airline-logos/"));
});

test("missing flight metadata hides the complete row while zero baggage remains", () => {
  const html = render([{ ...leg("کیش ایر"), cabin_class_code: "اعلام نشده", baggage_kg: 0, service_number: "9760" }]);
  assert.doesNotMatch(html, /کلاس پروازی|اعلام نشده/);
  assert.match(html, /۰ کیلوگرم/);
  assert.match(html, /9760/);
});
