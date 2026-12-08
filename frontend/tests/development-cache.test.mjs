import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/pwa/development-cache.ts", import.meta.url), "utf8");
const worker = readFileSync(new URL("../src/pwa/development-service-worker.js", import.meta.url), "utf8");
function cleanupHarness(controller = null) {
  const removed = [], deleted = [];
  let reloads = 0;
  const registration = (scriptURL) => ({ active: { scriptURL }, unregister: async () => { removed.push(scriptURL); return true; } });
  const api = { controller, getRegistrations: async () => [registration("http://localhost:3000/sw.js"), registration("http://localhost:3000/other-app/sw.js")] };
  const compiled = { exports: {} };
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
    module: compiled, exports: compiled.exports, URL,
    navigator: { serviceWorker: api },
    window: { caches: {}, location: { origin: "http://localhost:3000", reload: () => { reloads++; api.controller = null; } } },
    caches: { keys: async () => ["jahan-bastan-pwa-old", "other-app-cache"], delete: async key => { deleted.push(key); } },
  });
  return { run: compiled.exports.clearDevelopmentPwa, removed, deleted, reloads: () => reloads };
}
test("development cleanup retires only this app's worker and cache", async () => {
  const app = cleanupHarness({ scriptURL: "http://localhost:3000/sw.js" });
  await app.run();
  assert.deepEqual(app.removed, ["http://localhost:3000/sw.js"]);
  assert.deepEqual(app.deleted, ["jahan-bastan-pwa-old"]);
  assert.equal(app.reloads(), 1);
  await app.run();
  assert.equal(app.reloads(), 1);
});
test("a fresh development tab does not reload and unrelated workers remain active", async () => {
  const app = cleanupHarness({ scriptURL: "http://localhost:3000/other-app/sw.js" });
  await app.run();
  assert.equal(app.reloads(), 0);
});
test("concurrent development mounts reload the controlled tab only once", async () => {
  const app = cleanupHarness({ scriptURL: "http://localhost:3000/sw.js" });
  await Promise.all([app.run(), app.run()]);
  assert.equal(app.reloads(), 1);
});
test("development worker updates old installations without intercepting requests", async () => {
  const handlers = {}, deleted = [], navigated = [];
  let skips = 0, unregistered = 0;
  runInNewContext(worker, {
    self: {
      addEventListener: (name, fn) => { handlers[name] = fn; },
      skipWaiting: async () => { skips++; }, registration: { unregister: async () => { unregistered++; } },
      clients: { matchAll: async () => [{ url: "http://localhost:3000/?travel_type=hotel#results", navigate: async url => navigated.push(url) }] },
    },
    caches: { keys: async () => ["jahan-bastan-pwa-old", "unrelated"], delete: async key => deleted.push(key) },
  });
  for (const phase of ["install", "activate"]) { let work; handlers[phase]({ waitUntil: promise => { work = promise; } }); await work; }
  assert.equal(skips, 1);
  assert.equal(unregistered, 1);
  assert.deepEqual(deleted, ["jahan-bastan-pwa-old"]);
  assert.deepEqual(navigated, ["http://localhost:3000/?travel_type=hotel#results"]);
  assert.equal(handlers.fetch, undefined);
});
