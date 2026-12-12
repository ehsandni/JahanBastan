import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import * as react from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const source = readFileSync(new URL("../src/components/mobile-inquiry-action.tsx", import.meta.url), "utf8");
function load({ mobile = true, phone = "۰۲۱ ۷۲۰۷ ۵۰۰۰", realContext = false } = {}) {
  const calls = [];
  const compiled = { exports: {} };
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, {
    module: compiled, exports: compiled.exports,
    require(name) {
      if (name === "react") return realContext ? react : { ...react, useContext: () => phone };
      if (name === "react/jsx-runtime") return jsx;
      if (name.endsWith(".module.css")) return { default: { inquiry: "mobile-call", desktop: "desktop-checkout" } };
      throw new Error(name);
    },
    window: {
      matchMedia(query) { assert.equal(query, "(max-width: 639px)"); return { matches: mobile }; },
      location: { assign: href => calls.push(href) },
    },
  });
  return { ...compiled.exports, calls };
}

test("the public settings phone is displayed and normalized for the dialer", () => {
  const h = load({ realContext: true });
  const html = renderToStaticMarkup(jsx.jsx(h.MobileInquiryProvider, {
    phone: "۰۲۱ ۷۲۰۷ ۵۰۰۰",
    children: jsx.jsx(h.MobileInquiryAction, {
      label: "تماس برای استعلام تور و هتل",
      description: "بر اساس مسافران انتخاب‌شده",
      children: jsx.jsx("button", { type: "button", children: "خرید" }),
    }),
  }));
  assert.ok(html.includes('href="tel:02172075000"'));
  assert.ok(html.includes('dir="ltr">۰۲۱ ۷۲۰۷ ۵۰۰۰'));
  assert.ok(html.includes("تماس برای استعلام تور و هتل"));
  assert.ok(html.includes("بر اساس مسافران انتخاب‌شده"));
  assert.ok(html.includes('class=" desktop-checkout">خرید</button>'));
  assert.equal(h.inquiryPhoneNumber("+۹۸ (٢١) ۷۲۰۷-5000"), "+982172075000");
});

test("mobile activation of the original control cannot create a purchase or change the selection", () => {
  const h = load();
  const selection = { single: 1, child: 2 };
  let purchased = 0, prevented = 0;
  const tree = h.MobileInquiryAction({
    label: "تماس برای استعلام تور و هتل",
    children: jsx.jsx("button", { onClick: () => { purchased++; selection.single = 0; } }),
  });
  const [call, original] = tree.props.children;
  assert.equal(call.props.href, "tel:02172075000");
  original.props.onClick({ preventDefault: () => prevented++ });
  assert.equal(prevented, 1);
  assert.equal(purchased, 0);
  assert.deepEqual(selection, { single: 1, child: 2 });
  assert.deepEqual(h.calls, ["tel:02172075000"]);
});

test("desktop retains the original checkout control and handler", () => {
  const h = load({ mobile: false });
  let purchased = 0;
  const tree = h.MobileInquiryAction({
    label: "تماس برای استعلام پرواز",
    children: jsx.jsx("button", { className: "original", disabled: false, onClick: () => purchased++ }),
  });
  const original = tree.props.children[1];
  assert.equal(original.props.className, "original desktop-checkout");
  assert.equal(original.props.disabled, false);
  original.props.onClick({ preventDefault: () => assert.fail("desktop action was blocked") });
  assert.equal(purchased, 1);
  assert.deepEqual(h.calls, []);
});

test("implicit mobile form submission redirects before any payment request", () => {
  const h = load();
  assert.equal(h.useMobileInquiryRedirect()(), true);
  assert.deepEqual(h.calls, ["tel:02172075000"]);
  const desktop = load({ mobile: false });
  assert.equal(desktop.useMobileInquiryRedirect()(), false);
  assert.deepEqual(desktop.calls, []);
});

test("missing phone configuration never generates an invalid dialer URL or falls through to purchase", () => {
  const h = load({ phone: "" });
  const tree = h.MobileInquiryAction({ label: "تماس برای استعلام", children: jsx.jsx("button", {}) });
  assert.equal(tree.props.children[0].props.href, undefined);
  assert.equal(tree.props.children[0].props["aria-disabled"], true);
  assert.equal(h.useMobileInquiryRedirect()(), true);
  assert.deepEqual(h.calls, []);
});
