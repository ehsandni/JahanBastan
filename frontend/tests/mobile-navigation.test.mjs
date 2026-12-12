import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

const source = readFileSync(new URL("../src/components/layout/mobile-bottom-nav.tsx", import.meta.url), "utf8");
function render(pathname) {
  const compiled = { exports: {} };
  const modules = {
    "react/jsx-runtime": jsx,
    "next/link": { default: ({ children, prefetch, ...props }) => jsx.jsx("a", { ...props, "data-prefetch": prefetch, children }) },
    "next/navigation": { usePathname: () => pathname },
    "../account-panel-icon": { AccountPanelIcon: ({ className, name }) => jsx.jsx("svg", { className, "data-account-icon": name }) },
    "./site-icons": Object.fromEntries(["CompassIcon", "CreditCardIcon", "PhoneIcon", "SearchIcon", "SuitcaseIcon", "UsersIcon"].map(name => [name, () => jsx.jsx("svg", {})])),
  };
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, { module: compiled, exports: compiled.exports, require: name => modules[name] });
  return renderToStaticMarkup(jsx.jsx(compiled.exports.MobileBottomNav, {}));
}

test("bottom navigation keeps wide search and four phone destinations without payment", () => {
  const html = render("/");
  const [wide, phone] = html.split("</nav>");
  for (const [nav, count] of [[wide, 5], [phone, 4]]) {
    assert.equal((nav.match(/<a /g) ?? []).length, count);
    assert.equal((nav.match(/aria-current="page"/g) ?? []).length, 1);
    assert.equal((nav.match(/data-prefetch="false"/g) ?? []).length, count);
  }
  assert.ok(wide.includes('href="/#trip-search"'));
  assert.ok(!phone.includes('href="/payment/"'));
  for (const href of ["/", "/destinations/", "/contact/", "/account/"]) {
    assert.ok(phone.includes(`href="${href}"`));
  }
});

test("nested routes highlight their tab without matching unrelated prefixes", () => {
  for (const [route, href] of [["/tours/example/", "/tours/"], ["/account/operations/", "/account/"], ["/destinations", "/destinations/"]]) {
    const anchor = render(route).match(/<a\b[^>]*>/g).find(tag => tag.includes(`href="${href}"`));
    assert.ok(anchor.includes('aria-current="page"'));
  }
  assert.ok(!render("/tours-other/").includes('aria-current="page"'));
});
