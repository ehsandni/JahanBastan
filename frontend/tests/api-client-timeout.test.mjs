import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/api/client.ts", import.meta.url), "utf8");
function client(fetch, development = false) {
  const compiled = { exports: {} };
  const durations = [];
  const timers = [];
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    module: compiled, exports: compiled.exports, process: { env: { API_BASE_URL: "https://primary.test", INTERNAL_API_BASE_URL: "https://fallback.test", NODE_ENV: development ? "development" : "production" } }, fetch, structuredClone, setTimeout,
    AbortSignal: {
      timeout(ms) {
        durations.push(ms);
        const controller = new AbortController();
        timers.push(setTimeout(() => controller.abort(new DOMException("Timed out", "TimeoutError")), 15));
        return controller.signal;
      },
      any: AbortSignal.any.bind(AbortSignal),
    },
  });
  return { ...compiled.exports, durations, cleanup: () => timers.forEach(clearTimeout) };
}

test("a stalled upstream falls back with a bounded attempt and preserves fresh requests", async () => {
  const calls = [];
  const api = client((url, init) => {
    calls.push({ url, init });
    if (url.startsWith("https://primary")) return new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true }));
    return Promise.resolve(new Response('{"items":[]}'));
  });
  try {
    assert.equal((await api.apiGet("/tours")).items.length, 0);
    assert.equal(calls.length, 2);
    assert.ok(calls.every(({ init }) => init.cache === "no-store"));
    assert.deepEqual(api.durations, [4000, 4000]);
  } finally { api.cleanup(); }
});

test("caller cancellation never retries the cancelled request", async () => {
  const controller = new AbortController();
  let calls = 0;
  const api = client(async () => { calls++; controller.abort(); throw controller.signal.reason; });
  try {
    await assert.rejects(api.apiGet("/tours", { signal: controller.signal }), { name: "AbortError" });
    assert.equal(calls, 1);
  } finally { api.cleanup(); }
});

test("valid authorization and not-found responses are not retried", async () => {
  for (const status of [401, 403, 404]) {
    let calls = 0;
    const api = client(async () => { calls++; return new Response("missing", { status }); });
    try {
      await assert.rejects(api.apiGet("/tours"), error => error.status === status);
      assert.equal(calls, 1);
    } finally { api.cleanup(); }
  }
});

test("a stalled response body also falls back instead of hanging the page", async () => {
  const api = client(async (url, init) => url.startsWith("https://primary")
    ? { ok: true, status: 200, json: () => new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true })) }
    : new Response('{"ready":true}'));
  try { assert.equal((await api.apiGet("/settings")).ready, true); }
  finally { api.cleanup(); }
});

test("development reads recover after a temporary tunnel outage without caching", async () => {
  let calls = 0;
  const api = client(async (_url, init) => {
    assert.equal(init.cache, "no-store");
    if (++calls <= 2) throw new TypeError("Connection reset");
    return new Response('{"recovered":true}');
  }, true);
  try {
    assert.equal((await api.apiGet("/tours")).recovered, true);
    assert.equal(calls, 3);
    assert.deepEqual(api.durations, [12000, 12000, 12000]);
  } finally { api.cleanup(); }
});

test("development still preserves genuine 404 and authorization responses", async () => {
  for (const status of [401, 403, 404]) {
    let calls = 0;
    const api = client(async () => { calls++; return new Response("missing", { status }); }, true);
    try {
      await assert.rejects(api.apiGet("/tours"), error => error.status === status);
      assert.equal(calls, 1);
    } finally { api.cleanup(); }
  }
});
