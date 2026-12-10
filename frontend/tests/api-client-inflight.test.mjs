import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/api/client.ts", import.meta.url), "utf8");
function client(fetch, browser = false, warnings = []) {
  const compiled = { exports: {} };
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    module: compiled, exports: compiled.exports, fetch, AbortSignal, structuredClone,
    console: { warn: (...args) => warnings.push(args) },
    process: { env: { API_BASE_URL: "https://api.test", INTERNAL_API_BASE_URL: "https://api.test" } },
    ...(browser ? { window: {} } : {}),
  });
  return compiled.exports;
}

function deferredFetch() {
  const requests = [];
  return {
    requests,
    fetch(url, init) {
      return new Promise((resolve, reject) => requests.push({ url, init, resolve, reject }));
    },
    respondAll(body = '{"items":[{"id":1}]}', status = 200) {
      for (const request of requests) request.resolve(new Response(body, { status }));
    },
  };
}

test("identical concurrent public reads share one fetch with independent JSON objects", async () => {
  const transport = deferredFetch();
  const api = client(transport.fetch);
  const first = api.apiGet("/tours?pageSize=100");
  const second = api.apiGet("/tours?pageSize=100", { cache: "no-store" });
  assert.equal(transport.requests.length, 1);
  transport.respondAll();
  const [a, b] = await Promise.all([first, second]);
  assert.deepEqual(a, b);
  a.items[0].id = 999;
  assert.equal(b.items[0].id, 1);
  assert.equal(transport.requests[0].init.cache, "no-store");
});

test("settled reads are never retained and a later call sees fresh prices", async () => {
  let calls = 0;
  const api = client(async () => new Response(JSON.stringify({ price: ++calls })));
  assert.equal((await api.apiGet("/tours")).price, 1);
  assert.equal((await api.apiGet("/tours")).price, 2);
});

test("rejection reaches all waiters and a subsequent call retries", async () => {
  const transport = deferredFetch();
  const warnings = [];
  const api = client(transport.fetch, false, warnings);
  const first = api.apiGet("/countries?search=do-not-log");
  const second = api.apiGet("/countries?search=do-not-log");
  const outcomes = Promise.allSettled([first, second]);
  transport.respondAll("missing", 403);
  const results = await outcomes;
  assert.ok(results.every(result => result.status === "rejected" && result.reason.status === 403));
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0][1].path, "/countries");
  assert.equal(warnings[0][1].status, 403);
  assert.ok(!JSON.stringify(warnings).includes("do-not-log"));
  const retry = api.apiGet("/countries?search=do-not-log");
  assert.equal(transport.requests.length, 2);
  transport.requests[1].resolve(new Response('{"items":[]}'));
  assert.deepEqual((await retry).items, []);
});

test("failures from private or customized reads do not emit public telemetry", async () => {
  const warnings = [];
  const api = client(async () => new Response("secret failure", { status: 403 }), false, warnings);
  await assert.rejects(api.apiGet("/account/profile?token=secret"));
  await assert.rejects(api.apiGet("/settings", { headers: { Cookie: "secret" } }));
  assert.equal(warnings.length, 0);
});

test("network failure also clears pending work instead of caching a rejection", async () => {
  const transport = deferredFetch();
  const api = client(transport.fetch);
  const pending = api.apiGet("/settings");
  const rejected = assert.rejects(pending, error => error.status === 502);
  transport.requests[0].reject(new Error("network down"));
  await rejected;
  const retry = api.apiGet("/settings");
  assert.equal(transport.requests.length, 2);
  transport.requests[1].resolve(new Response('{"ready":true}'));
  assert.equal((await retry).ready, true);
});

test("waiters share the fallback attempt while preserving the primary failure behavior", async () => {
  const requests = [];
  const compiled = { exports: {} };
  runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    module: compiled, exports: compiled.exports, AbortSignal, structuredClone,
    process: { env: { API_BASE_URL: "https://primary.test", INTERNAL_API_BASE_URL: "https://fallback.test" } },
    fetch: async (url) => {
      requests.push(url);
      if (url.startsWith("https://primary")) throw new Error("upstream unavailable");
      return new Response('{"items":[]}');
    },
  });
  const results = await Promise.all([
    compiled.exports.apiGet("/destinations?pageSize=100"),
    compiled.exports.apiGet("/destinations?pageSize=100"),
  ]);
  assert.equal(results.length, 2);
  assert.deepEqual(requests, [
    "https://primary.test/destinations?pageSize=100",
    "https://fallback.test/destinations?pageSize=100",
  ]);
});

test("work stays shareable until the response body has been read", async () => {
  let calls = 0;
  let resolveBody;
  const body = new Promise(resolve => { resolveBody = resolve; });
  const api = client(async () => {
    calls++;
    return { ok: true, status: 200, json: () => body };
  });
  const first = api.apiGet("/hotels/countries");
  await Promise.resolve();
  const second = api.apiGet("/hotels/countries");
  assert.equal(calls, 1);
  resolveBody([{ country: "Turkey" }]);
  assert.equal((await first)[0].country, "Turkey");
  assert.equal((await second)[0].country, "Turkey");
});

test("different queries and private routes never share a request", async () => {
  const transport = deferredFetch();
  const api = client(transport.fetch);
  const paths = [
    "/tours?search=one", "/tours?search=two", "/account/profile", "/account/profile",
    "/admin/tours", "/admin/tours", "/bookings", "/bookings", "/payments", "/payments",
    "/customer-passengers", "/customer-passengers", "/auth/session", "/auth/session",
    "/tours/private-offer", "/tours/private-offer",
  ];
  const promises = paths.map(path => api.apiGet(path));
  assert.equal(transport.requests.length, paths.length);
  transport.respondAll();
  await Promise.all(promises);
});

test("custom request headers, cookies, credentials, signals, and options remain independent", async () => {
  for (const init of [
    { headers: { Authorization: "Bearer test" } }, { headers: { Cookie: "session=test" } },
    { headers: {} }, { credentials: "include" }, { credentials: "omit" },
    { signal: new AbortController().signal }, { cache: "force-cache" },
    { next: { revalidate: 30 } },
  ]) {
    const transport = deferredFetch();
    const api = client(transport.fetch);
    const promises = [api.apiGet("/countries", init), api.apiGet("/countries", init)];
    assert.equal(transport.requests.length, 2);
    transport.respondAll();
    await Promise.all(promises);
  }
});

test("browser requests never use the server's coalescing policy", async () => {
  const transport = deferredFetch();
  const api = client(transport.fetch, true);
  const promises = [api.apiGet("/countries"), api.apiGet("/countries")];
  assert.equal(transport.requests.length, 2);
  transport.respondAll();
  await Promise.all(promises);
});

test("saturation bounds retained work without blocking overflow reads and sharing recovers", async () => {
  const transport = deferredFetch();
  const api = client(transport.fetch);
  const retained = Array.from({ length: 128 }, (_, index) => api.apiGet(`/tours?offset=${index}`));
  assert.equal(transport.requests.length, 128);

  // Existing keys remain shareable even when no additional keys may be retained.
  const existing = api.apiGet("/tours?offset=0");
  assert.equal(transport.requests.length, 128);
  const overflow = [api.apiGet("/tours?offset=128"), api.apiGet("/tours?offset=128")];
  assert.equal(transport.requests.length, 130);
  transport.respondAll();
  const results = await Promise.all([...retained, existing, ...overflow]);
  assert.ok(results.every(result => result.items[0].id === 1));

  // Once the retained producers settle, the formerly overflowing key shares anew.
  const fresh = [api.apiGet("/tours?offset=128"), api.apiGet("/tours?offset=128")];
  assert.equal(transport.requests.length, 131);
  transport.requests[130].resolve(new Response('{"items":[{"id":2}]}'));
  assert.ok((await Promise.all(fresh)).every(result => result.items[0].id === 2));
});
