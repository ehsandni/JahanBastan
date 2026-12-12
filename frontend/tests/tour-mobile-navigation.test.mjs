import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import ts from "typescript";
import * as jsx from "react/jsx-runtime";

function harness() {
  let cursor = 0;
  const states = [], effects = [], frames = [], listeners = new Map(), movements = [];
  const location = new URL("https://example.test/tours/sample/?departureId=352");
  const positions = { "tour-overview": 100, "tour-dates": 1000, "tour-mobile-hotels": 2000, "tour-itinerary": 3000, "tour-documents": 3000, "tour-mobile-documents": 6000 };
  const window = {
    location, scrollY: 0, matchMedia: () => ({ matches: true }),
    history: { state: { next: true }, pushState(_state, _title, url) { location.href = new URL(url, location).href; } },
    scrollTo(options) { movements.push(options); },
    requestAnimationFrame(fn) { frames.push(fn); return frames.length; }, cancelAnimationFrame() {},
    addEventListener(name, fn) { listeners.set(name, fn); }, removeEventListener() {},
  };
  const document = {
    querySelector: () => ({ getBoundingClientRect: () => ({ height: 80 }) }),
    getElementById: id => id in positions ? { getBoundingClientRect: () => ({ top: positions[id] - window.scrollY }) } : null,
  };
  const compiled = { exports: {} };
  runInNewContext(ts.transpileModule(readFileSync(new URL("../src/components/content/tour-mobile-navigation.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, {
    module: compiled, exports: compiled.exports, document, window, Date,
    require(name) {
      if (name === "react/jsx-runtime") return jsx;
      if (name === "react") return {
        useState(value) { const i = cursor++; if (!(i in states)) states[i] = value; return [states[i], next => { states[i] = next; }]; },
        useRef: () => ({ current: null }), useMemo: fn => fn(), useCallback: fn => fn,
        useEffect: fn => effects.push(fn),
      };
      return name.endsWith(".css") ? { default: {} } : new Proxy({}, { get: () => () => null });
    },
  });
  const render = () => { cursor = 0; return compiled.exports.TourMobileNavigation({ hotels: true, flights: true, documents: true, itinerary: true }).props.children; };
  return { window, location, movements, render, mount() { effects.splice(0).forEach(fn => fn()); }, scroll(y) { window.scrollY = y; listeners.get("scroll")(); while (frames.length) frames.shift()(); } };
}

test("scrolling through the nested itinerary and documents selects their actual content boundaries", () => {
  const h = harness(); h.render(); h.mount();
  h.scroll(3500);
  assert.equal(h.render().props.children.find(a => a.props["aria-current"] === "location").props.href, "#tour-itinerary");
  h.scroll(6100);
  assert.equal(h.render().props.children.find(a => a.props["aria-current"] === "location").props.href, "#tour-documents");
  h.scroll(3500);
  assert.equal(h.render().props.children.find(a => a.props["aria-current"] === "location").props.href, "#tour-itinerary");
});

test("documents clicks scroll to the real document card and preserve the selected departure", () => {
  const h = harness();
  const link = h.render().props.children.find(a => a.props.href === "#tour-documents");
  link.props.onClick({ button: 0, preventDefault() {} });
  assert.equal(h.movements[0].top, 6000 - 80 - 49 - 16);
  assert.equal(h.location.search, "?departureId=352");
  assert.equal(h.location.hash, "#tour-documents");
});
