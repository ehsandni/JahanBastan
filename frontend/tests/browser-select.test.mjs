import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as React from "react";
import * as jsx from "react/jsx-runtime";

const css = new Proxy({}, { get: (_, key) => key });
const root = new URL("../src/", import.meta.url);
function load(file, modules = {}, globals = {}) {
  const compiled = { exports: {} };
  runInNewContext(ts.transpileModule(readFileSync(new URL(file, root), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText, { module: compiled, exports: compiled.exports, require: name => name === "react/jsx-runtime" ? jsx : name.endsWith(".css") ? { default: css } : modules[name], queueMicrotask, setTimeout, clearTimeout, Event, ...globals });
  return compiled.exports;
}
function nodes(node, predicate) {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(item => nodes(item, predicate));
  return [...(predicate(node) ? [node] : []), ...nodes(node.props?.children, predicate)];
}
function textContent(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node !== "object") return String(node);
  return Array.isArray(node) ? node.map(textContent).join("") : textContent(node.props?.children);
}
const model = load("lib/select-options.ts", { react: React });
const option = (value, label, disabled = false) => jsx.jsx("option", { value, disabled, children: label });

test("option conversion keeps implicit text values, zero, groups, disabled items and fragments", () => {
  const choices = model.selectChoices(jsx.jsxs(React.Fragment, { children: [
    option("", "انتخاب کنید"), option(0, ["۰", " ستاره"]), jsx.jsx("option", { children: "تهران" }),
    jsx.jsx("optgroup", { label: "هتل‌ها", disabled: true, children: option("royal", "رویال") }),
  ] }));
  assert.equal(choices[1].value, "0"); assert.equal(choices[1].label, "۰ ستاره");
  assert.equal(choices[2].value, "تهران"); assert.equal(choices[3].group, "هتل‌ها"); assert.equal(choices[3].disabled, true);
});
for (const [left, right] of [["كیش", "کیش"], ["كيش", "کیش"], ["۱۴۰۵", "1405"], ["١٢٣", "123"], [" VIP ", "vip"]]) {
  test(`search accepts keyboard variants: ${left}`, () => assert.equal(model.normalizeSelectText(left), model.normalizeSelectText(right)));
}
test("keyboard movement skips disabled options and handles empty/disabled lists", () => {
  const items = model.selectChoices([option("a", "اول"), option("b", "دوم", true), option("c", "سوم")]);
  assert.equal(model.nextSelectIndex(items, 0, "ArrowDown"), 2);
  assert.equal(model.nextSelectIndex(items, 2, "ArrowUp"), 0);
  assert.equal(model.nextSelectIndex(items, 2, "Home"), 0);
  assert.equal(model.nextSelectIndex(items, 0, "End"), 2);
  assert.equal(model.nextSelectIndex([], 0, "ArrowDown"), -1);
  assert.equal(model.nextSelectIndex([{ disabled: true }], 0, "Home"), -1);
});
for (const [label, name, values, expected] of [
  ["وضعیت تأهل", "marital", ["مجرد", "متأهل"], "short"],
  ["مرتب‌سازی بلیت‌ها", "sort", ["پیشنهادی", "ارزان‌ترین"], "sort"],
  ["واحد پول", "currency", ["IRT", "USD", "EUR"], "currency"],
  ["تعداد ستاره", "starRating", ["1", "2", "3", "4", "5"], "rating"],
  ["تاریخ تولد، ماه", "", Array.from({ length: 12 }, (_, i) => String(i + 1)), "month"],
  ["تاریخ تولد، سال", "", ["1400", "1401", "1402"], "numeric"],
  ["هتل و ترکیب اتاق", "room-code-1", ["Royal · اتاق دو تخته · ۲ بزرگسال · ۱۰۰ دلار"], "catalog"],
]) test(`content determines the mobile picker layout: ${label}`, () => {
  const choices = values.map(value => ({ value, label: value, disabled: false }));
  assert.equal(model.selectPresentation(label, name, choices).kind, expected);
});
test("counts exclude empty and disabled rows; month/day grids avoid redundant search", () => {
  const months = model.selectChoices([option("", "ماه"), ...Array.from({ length: 12 }, (_, i) => option(i + 1, String(i + 1))), option(13, "غیرفعال", true)]);
  const result = model.selectPresentation("ماه", "", months, true);
  assert.equal(result.count, 12); assert.equal(result.searchable, false);
});
test("only a real empty option can clear a selection, while sort resets to its defined default", () => {
  const h = harness({ ...basic, children: [option("", "همه شهرها"), ...basic.children] });
  let tree = h.render();
  const native = { value: "tehran", matches: () => false, dispatchEvent() { nodes(tree, node => node.type === "select")[0].props.onChange({ currentTarget: native }); } };
  h.refs[0].current = native;
  nodes(tree, n => n.type === "button" && textContent(n) === "پاک کردن انتخاب")[0].props.onClick();
  tree = h.render(); assert.equal(native.value, "");
  assert.equal(nodes(tree, n => n.props.role === "combobox")[0].props.children[0].props.children, "همه شهرها");
});

const validationOwners = new WeakMap();
function harness(initial = {}, phone = true) {
  const states = [], refs = [], effects = []; let stateCursor = 0, refCursor = 0, props = initial;
  const react = { ...React, useId: () => "test", useMemo: fn => fn(), useSyncExternalStore: () => phone,
    useState(initialValue) { const i = stateCursor++; if (!(i in states)) states[i] = initialValue; return [states[i], value => states[i] = typeof value === "function" ? value(states[i]) : value]; },
    useRef(initialValue) { const i = refCursor++; refs[i] ||= { current: initialValue }; return refs[i]; },
    useEffect: fn => effects.push(fn),
  };
  const { BrowserSelect } = load("components/ui/browser-select.tsx", {
    react, "react-dom": { createPortal: node => node }, "@/lib/select-options": model,
    "@/components/layout/site-icons": new Proxy({}, { get: () => () => null }),
  }, { document: { body: {} }, WeakMap: function () { return validationOwners; } });
  const render = update => { props = { ...props, ...update }; stateCursor = 0; refCursor = 0; effects.length = 0; return BrowserSelect(props); };
  return { render, refs, effects };
}
const basic = { id: "choice", name: "city", "aria-label": "شهر", defaultValue: "tehran", children: [option("tehran", "تهران"), option("kish", "کیش"), option("disabled", "غیرفعال", true)] };
test("desktop retains a native select with its original attributes and children", () => {
  const tree = harness({ ...basic, required: true, className: "original" }, false).render();
  assert.equal(tree.type, "select"); assert.equal(tree.props.id, "choice"); assert.equal(tree.props.name, "city");
  assert.equal(tree.props.required, true); assert.ok(tree.props.className.startsWith("original"));
  assert.equal(tree.props.children, basic.children); assert.notEqual(tree.props['aria-hidden'], true);
});
test("mobile renders one named native form field and a custom accessible trigger", () => {
  const tree = harness(basic).render();
  assert.equal(nodes(tree, n => n.props.name === "city").length, 1);
  const native = nodes(tree, n => n.type === "select")[0], trigger = nodes(tree, n => n.props.role === "combobox")[0];
  assert.equal(native.props['aria-hidden'], true); assert.equal(native.props.tabIndex, -1);
  assert.equal(native.props.id, "choice-native"); assert.equal(trigger.props.id, "choice");
  assert.equal(trigger.props['aria-haspopup'], "dialog"); assert.equal(trigger.props['aria-label'], "شهر");
});
test("choosing a mobile option emits a native change and preserves its HTMLSelectElement/form", () => {
  const received = [], h = harness({ ...basic, onChange: event => received.push([event.currentTarget, event.target.value]) });
  let tree = h.render();
  const native = { value: "tehran", form: { marker: "original form" }, matches: () => false, dispatchEvent(event) {
    assert.equal(event.type, "change"); assert.equal(event.bubbles, true);
    nodes(tree, n => n.type === "select")[0].props.onChange({ currentTarget: native, target: native });
  } };
  h.refs[0].current = native;
  nodes(tree, n => n.props.role === "combobox")[0].props.onClick({ preventDefault() {} }); tree = h.render();
  nodes(tree, n => n.props.role === "option" && textContent(n) === "کیش")[0].props.onClick(); tree = h.render();
  assert.equal(native.value, "kish"); assert.equal(received[0][0], native); assert.equal(received[0][1], "kish");
  assert.equal(nodes(tree, n => n.props.role === "combobox")[0].props['aria-expanded'], false);
  assert.equal(textContent(nodes(tree, n => n.props.role === "option" && n.props['aria-selected'])[0]), "کیش");
});
test("re-selecting the same item does not fire save/change handlers", () => {
  const h = harness(basic); let tree = h.render(); let changes = 0;
  h.refs[0].current = { value: "tehran", matches: () => false, dispatchEvent: () => changes++ };
  nodes(tree, n => n.props.role === "option")[0].props.onClick(); assert.equal(changes, 0);
});
test("form reset waits for the native default action before restoring the custom label", async () => {
  const h = harness(basic), listeners = {};
  let tree = h.render();
  const native = { value: "tehran", form: { addEventListener: (name, fn) => listeners[name] = fn, removeEventListener() {} } };
  h.refs[0].current = native;
  h.effects[3]();
  native.value = "kish"; nodes(tree, n => n.type === "select")[0].props.onChange({ currentTarget: native }); tree = h.render();
  listeners.reset({ defaultPrevented: false });
  await Promise.resolve();
  native.value = "tehran"; // The browser's default reset follows the event.
  await new Promise(resolve => setTimeout(resolve, 5));
  tree = h.render();
  assert.equal(nodes(tree, n => n.props.role === "combobox")[0].props.children[0].props.children, "تهران");
});
test("disabled choices and a disabled containing fieldset cannot dispatch a change", () => {
  const h = harness(basic); let tree = h.render(); let changes = 0;
  h.refs[0].current = { value: "tehran", matches: () => false, dispatchEvent: () => changes++ };
  nodes(tree, n => n.props.role === "option")[2].props.onClick();
  h.refs[0].current.matches = () => true;
  nodes(tree, n => n.props.role === "option")[1].props.onClick();
  assert.equal(changes, 0);
});
test("required fields suppress browser validation popups and open only the first invalid picker", async () => {
  const a = harness({ ...basic, required: true }), b = harness({ ...basic, required: true });
  const form = {}, event = { currentTarget: { form }, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
  nodes(a.render(), n => n.type === "select")[0].props.onInvalid(event);
  assert.equal(event.defaultPrevented, true);
  await Promise.resolve(); // Native validation may checkpoint microtasks between fields.
  event.defaultPrevented = false; nodes(b.render(), n => n.type === "select")[0].props.onInvalid(event);
  assert.equal(nodes(a.render(), n => n.props.role === "combobox")[0].props['aria-expanded'], true);
  assert.equal(nodes(b.render(), n => n.props.role === "combobox")[0].props['aria-expanded'], false);
  await Promise.resolve();
});
test("long menus filter without losing full labels and explain empty searches", () => {
  const h = harness({ ...basic, children: Array.from({ length: 20 }, (_, i) => option(i, `${i} ـ عنوان بلند`)) });
  let tree = h.render();
  nodes(tree, n => n.type === "input" && n.props.type === "search")[0].props.onChange({ target: { value: "۱۹" } }); tree = h.render();
  assert.equal(nodes(tree, n => n.props.role === "option").length, 1);
  assert.equal(textContent(nodes(tree, n => n.props.role === "option")[0]), "19 ـ عنوان بلند");
  nodes(tree, n => n.type === "input" && n.props.type === "search")[0].props.onChange({ target: { value: "بدون نتیجه" } }); tree = h.render();
  assert.equal(nodes(tree, n => n.props.role === "option").length, 0);
  assert.ok(nodes(tree, n => n.props.role === "status").length);
});

test("only public native dropdowns use the mobile adapter; admin and existing custom pickers remain independent", () => {
  function walk(dir) { return readdirSync(dir, { withFileTypes: true }).flatMap(item => item.isDirectory() ? walk(new URL(`${item.name}/`, dir)) : item.name.endsWith(".tsx") ? [new URL(item.name, dir)] : []); }
  let adapted = 0;
  for (const file of walk(root)) {
    const admin = file.pathname.includes("/components/admin/") || file.pathname.includes("/(admin)/");
    const source = ts.createSourceFile(file.pathname, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    function visit(node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(source);
        if (tag === "BrowserSelect") { assert.equal(admin, false, file.pathname); adapted++; }
        if (tag === "select") assert.ok(admin || file.pathname.endsWith("/ui/browser-select.tsx"), file.pathname);
        if (tag === "input" && node.attributes.properties.some(attr => attr.name?.getText(source) === "list")) assert.ok(admin, file.pathname);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  assert.ok(adapted > 0);
  for (const name of ["components/ui/site-select.tsx", "components/content/mobile-hotel-filter-picker.tsx"]) {
    assert.doesNotMatch(readFileSync(new URL(name, root), "utf8"), /BrowserSelect|selectPresentation/);
  }
});
