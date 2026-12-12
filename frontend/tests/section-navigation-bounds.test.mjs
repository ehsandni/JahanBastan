import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import ts from "typescript";

const compiled = { exports: {} };
runInNewContext(ts.transpileModule(readFileSync(new URL("../src/lib/section-navigation-bounds.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { module: compiled, exports: compiled.exports });
const { isSectionNavigationPinned } = compiled.exports;
function root(start, end, next) {
  return {
    getBoundingClientRect: () => ({ top: start }),
    parentElement: {
      getBoundingClientRect: () => ({ bottom: end }),
      querySelector: () => next === undefined ? null : { getBoundingClientRect: () => ({ top: next }) },
    },
  };
}

test("the nav stays pinned only between its start and the end of its content", () => {
  assert.equal(isSectionNavigationPinned(root(81, 1000), 80, 49), false);
  assert.equal(isSectionNavigationPinned(root(80, 1000), 80, 49), true);
  assert.equal(isSectionNavigationPinned(root(-1000, 130), 80, 49), true);
  assert.equal(isSectionNavigationPinned(root(-1000, 129), 80, 49), false);
  assert.equal(isSectionNavigationPinned(root(-1000, -100), 80, 49), false);
});

test("inline FAQ or comments end the scope before the parent container ends", () => {
  assert.equal(isSectionNavigationPinned(root(-1000, 900, 200), 80, 52), true);
  assert.equal(isSectionNavigationPinned(root(-1000, 900, 132), 80, 52), false);
  assert.equal(isSectionNavigationPinned(root(-1000, 120, 200), 80, 52), false);
});

test("the real nav height is respected and missing scopes never float", () => {
  assert.equal(isSectionNavigationPinned(root(0, 140), 80, 52), true);
  assert.equal(isSectionNavigationPinned(root(0, 140), 80, 72), false);
  assert.equal(isSectionNavigationPinned(null, 80, 49), false);
  assert.equal(isSectionNavigationPinned({ parentElement: null }, 80, 49), false);
});
