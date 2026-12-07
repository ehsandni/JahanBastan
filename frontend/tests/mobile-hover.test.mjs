import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import postcss from "postcss";

const require = createRequire(import.meta.url);
const mobileHover = require("../scripts/mobile-hover.cjs");

test("PostCSS discovers and executes the hover plugin factory", async () => {
  assert.equal(mobileHover.postcss, true);
  const { css } = await postcss([mobileHover]).process(".card:hover { color: red }", { from: undefined });
  assert.match(css, /min-width: 640px/);
  assert.match(css, /\.card:not\(\*\)/);
});

test("mobile keeps focus and press feedback while desktop retains original hover selectors", async () => {
  const input = ".card:hover, .card:focus-visible { color: red } .card:active { color: blue }";
  const { root } = await postcss([mobileHover]).process(input, { from: undefined });
  const [mobile, desktop, active] = root.nodes;
  assert.equal(mobile.params, "(width < 640px)");
  assert.equal(mobile.first.selector, ".card:not(*), .card:focus-visible");
  assert.equal(desktop.params, "(min-width: 640px)");
  assert.equal(desktop.first.selector, ".card:hover, .card:focus-visible");
  assert.equal(active.selector, ".card:active");
});

test("covers Tailwind group/peer hover, nested CSS and hover-dependent parents", async () => {
  const input = String.raw`.group-hover\:scale-105:is(:where(.group):hover *) { scale: 1.05 }
    .peer:hover ~ .item { color: red }
    .card { &:hover { transform: translateY(-2px) } }
    .parent:has(.child:hover) { color: red }`;
  const { root } = await postcss([mobileHover]).process(input, { from: undefined });
  let count = 0;
  root.walkRules(rule => {
    if (!/(?<!\\):hover\b/.test(rule.selector)) return;
    count++;
    let node = rule.parent;
    while (node && !(node.type === "atrule" && node.params === "(min-width: 640px)")) node = node.parent;
    assert.ok(node, rule.selector);
  });
  assert.equal(count, 4);
});
