import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

const source = readFileSync(new URL("../src/components/content/destination-section-navigation.tsx", import.meta.url), "utf8");
const bounds = { exports: {} };
runInNewContext(ts.transpileModule(readFileSync(new URL("../src/lib/section-navigation-bounds.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { module: bounds, exports: bounds.exports });
function harness({ mobile = true, reduced = false, hash = "" } = {}) {
  const states = [], refs = [], effects = [], frames = [], listeners = new Map(), movements = [];
  let stateIndex = 0, refIndex = 0;
  const location = new URL(`https://example.test/destinations/izmir/?preview=1${hash}`);
  const historyState = { next: "keep-me" };
  const window = {
    location, scrollY: 0,
    history: { state: historyState, replaceState(state, _title, url) { assert.equal(state, historyState); location.href = new URL(url, location).href; } },
    matchMedia: query => ({ matches: query.includes("reduced-motion") ? reduced : mobile, addEventListener() {}, removeEventListener() {} }),
    scrollTo(options) { movements.push(options); window.scrollY = options.top; },
    requestAnimationFrame(callback) { frames.push(callback); return frames.length; },
    cancelAnimationFrame() {},
    addEventListener(name, callback) { listeners.set(name, callback); },
    removeEventListener(name) { listeners.delete(name); },
  };
  const ids = ["destination-introduction", "destination-attractions", "destination-travel-tips", "related-hotels-title", "page-comments"];
  const document = {
    querySelector: () => ({ getBoundingClientRect: () => ({ height: 80 }) }),
    getElementById: id => ids.includes(id) ? { getBoundingClientRect: () => ({ top: 1000 + ids.indexOf(id) * 1000 - window.scrollY }) } : null,
  };
  const compiled = { exports: {} };
  const modules = {
    "@/lib/section-navigation-bounds": bounds.exports,
    "react/jsx-runtime": jsx,
    react: {
      useState(initial) { const i = stateIndex++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = value; }]; },
      useRef(initial) { return refs[refIndex++] ??= { current: initial }; },
      useEffect(callback) { effects.push(callback); },
      useCallback: callback => callback,
    },
    "@/components/layout/site-icons": Object.fromEntries(["BookIcon", "ChatIcon", "CompassIcon", "HotelIcon", "LocationIcon"].map(name => [name, () => null])),
    "./destination-section-navigation.module.css": { default: { root: "root", navigation: "navigation" } },
  };
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    exports: compiled.exports, module: compiled, require: name => modules[name], document, window, Date,
  });
  function render() {
    stateIndex = 0; refIndex = 0;
    const tree = compiled.exports.DestinationSectionNavigation();
    tree.props.ref.current = {
      getBoundingClientRect: () => ({ top: 900 - window.scrollY }),
      parentElement: { getBoundingClientRect: () => ({ bottom: 5000 - window.scrollY }), querySelector: () => null },
    };
    tree.props.children.props.ref.current = { offsetHeight: 49, querySelector: () => null };
    return tree.props.children;
  }
  const flush = () => { while (frames.length) frames.shift()(); };
  const mount = () => { const cleanups = effects.slice(0, 2).map(effect => effect()); flush(); return () => cleanups.forEach(cleanup => cleanup?.()); };
  return { render, mount, flush, window, location, listeners, movements };
}

test("destination anchor preserves query and Next history, offsets sticky chrome and honors reduced motion", () => {
  const h = harness({ reduced: true });
  const nav = h.render();
  let prevented = false;
  nav.props.children[1].props.onClick({ button: 0, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(h.location.search, "?preview=1");
  assert.equal(h.location.hash, "#destination-attractions");
  assert.equal(h.movements[0].top, 2000 - 80 - 49 - 16);
  assert.equal(h.movements[0].behavior, "instant");
  assert.equal(h.render().props.children[1].props["aria-current"], "location");
});

test("manual scrolling updates the current section and pins the row without changing history", () => {
  const h = harness();
  h.render();
  const cleanup = h.mount();
  h.window.scrollY = 3900;
  h.listeners.get("scroll")(); h.flush();
  const nav = h.render();
  assert.equal(nav.props["data-pinned"], true);
  assert.equal(nav.props.children.find(link => link.props.href === "#related-hotels-title").props["aria-current"], "location");
  assert.equal(h.location.hash, "");
  cleanup();
  assert.equal(h.listeners.size, 0);
});

test("deep links initialize the requested mobile section while desktop never scrolls or pins", () => {
  for (const mobile of [true, false]) {
    const h = harness({ mobile, hash: "#related-hotels-title" });
    h.render(); h.mount();
    assert.equal(h.movements.length, mobile ? 1 : 0);
    assert.equal(h.render().props["data-pinned"], mobile ? true : undefined);
  }
});

test("modified anchor clicks retain native browser link behavior", () => {
  const h = harness();
  const nav = h.render();
  nav.props.children[2].props.onClick({ button: 0, ctrlKey: true, preventDefault() { assert.fail("Modified link must remain native"); } });
  assert.equal(h.movements.length, 0);
  assert.equal(h.location.hash, "");
});

test("the destination nav disappears at comments and returns on reverse scrolling", () => {
  const h = harness(); h.render(); h.mount();
  for (const [scrollY, pinned] of [[4500, true], [4871, undefined], [5200, undefined], [4500, true], [0, undefined]]) {
    h.window.scrollY = scrollY;
    h.listeners.get("scroll")(); h.flush();
    assert.equal(h.render().props["data-pinned"], pinned);
  }
  assert.equal(h.location.hash, "");
});
