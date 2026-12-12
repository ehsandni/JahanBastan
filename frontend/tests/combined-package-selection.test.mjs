import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import * as jsx from "react/jsx-runtime";
import ts from "typescript";

function harness(overrides = {}) {
  const states = [];
  let cursor = 0;
  const cache = new Map();
  const react = {
    useId: () => "rates-test",
    useState(initial) {
      const index = cursor++;
      if (!(index in states)) states[index] = initial;
      return [states[index], value => { states[index] = typeof value === "function" ? value(states[index]) : value; }];
    },
  };
  const Checkout = () => null;
  function load(file) {
    if (cache.has(file)) return cache.get(file);
    const compiled = { exports: {} };
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
    runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
      module: compiled, exports: compiled.exports,
      require(name) {
        if (name === "react") return react;
        if (name === "react/jsx-runtime") return jsx;
        if (name.endsWith(".module.css")) return { default: new Proxy({}, { get: (_, key) => String(key) }) };
        if (name === "@/components/checkout/tour-checkout-button") return { TourCheckoutButton: Checkout };
        if (name === "@/components/online-sales-provider") return { useOnlineSalesEnabled: () => true };
        if (["@/lib/currency-conversion", "@/lib/currency", "@/lib/tour-price-currency"].includes(name)) return load(`${name.slice(2)}.ts`);
        return new Proxy({}, { get: () => () => null });
      },
    });
    cache.set(file, compiled.exports);
    return compiled.exports;
  }
  const Card = load("components/content/combined-package-card.tsx").CombinedPackageCard;
  const props = {
    tourId: 1, departureId: 352, exchangeRates: { usdToIrt: 10 },
    item: {
      title: "Two stays", hotels: [], combinedDeparturePriceId: 11,
      doublePrice: "50", doubleCurrency: "USD", addFlightToDouble: true,
      singlePrice: null, childWithBedPrice: null, childWithoutBedPrice: null, infantPrice: null,
      regularFlightPrice: "100", regularFlightCurrency: "IRT",
    },
    ...overrides,
  };
  return { Checkout, props, render() { cursor = 0; return Card(props); } };
}

function find(node, predicate) {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) return node.flatMap(item => find(item, predicate));
  return [...(predicate(node) ? [node] : []), ...find(node.props?.children, predicate)];
}

test("closing mobile prices preserves passenger selection and the room plus flight total", () => {
  const h = harness();
  let tree = h.render();
  const toggle = () => find(tree, node => node.type === "button" && node.props["aria-controls"])[0];
  assert.equal(toggle().props["aria-expanded"], false);
  assert.equal(find(tree, node => node.props?.id === toggle().props["aria-controls"])[0].props["data-open"], false);
  toggle().props.onClick(); tree = h.render();
  assert.equal(toggle().props["aria-expanded"], true);
  find(tree, node => node.props?.["aria-label"] === "افزودن دوتخته")[0].props.onClick();
  tree = h.render();
  let checkout = find(tree, node => node.type === h.Checkout)[0];
  assert.equal(checkout.props.selection.roomSelection.double, 1);
  assert.equal(checkout.props.selection.priceSummary.total, 1200);
  assert.equal(find(tree, node => node.type === "output")[0].props.children, "۲");
  toggle().props.onClick(); tree = h.render();
  toggle().props.onClick(); tree = h.render();
  checkout = find(tree, node => node.type === h.Checkout)[0];
  assert.equal(checkout.props.selection.roomSelection.double, 1);
  assert.equal(checkout.props.selection.priceSummary.total, 1200);
  find(tree, node => node.props?.["aria-label"] === "کم کردن دوتخته")[0].props.onClick();
  tree = h.render();
  assert.equal(find(tree, node => node.type === h.Checkout).length, 0);
});

test("combined booking still enforces the selected departure capacity", () => {
  const h = harness({ capacityRemaining: 1 });
  let tree = h.render();
  find(tree, node => node.props?.["aria-label"] === "افزودن دوتخته")[0].props.onClick();
  tree = h.render();
  assert.equal(find(tree, node => node.type === h.Checkout)[0].props.disabled, true);
});

test("missing flight prices keep combined offers on the quotation path", () => {
  const h = harness();
  h.props.item.regularFlightPrice = null;
  let tree = h.render();
  find(tree, node => node.props?.["aria-label"] === "افزودن دوتخته")[0].props.onClick();
  tree = h.render();
  assert.equal(find(tree, node => node.type === h.Checkout).length, 0);
  assert.equal(find(tree, node => node.props?.href === "/contact/").length, 1);
});
