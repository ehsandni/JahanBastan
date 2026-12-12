import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/backend-gateway/[...path]/route.ts", import.meta.url), "utf8");
function gateway() {
  const compiled = { exports: {} };
  const calls = [];
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    module: compiled, exports: compiled.exports, Headers, Response, URL, encodeURIComponent,
    process: { env: { API_BASE_URL: "http://127.0.0.1:18000/api/v1", INTERNAL_API_BASE_URL: "http://127.0.0.1:18000/api/v1" } },
    fetch: async (url, init) => {
      calls.push({ url, init });
      return new Response("{}", { status: 200, headers: { "set-cookie": "session=test; Path=/; HttpOnly; Secure; SameSite=Lax" } });
    },
  });
  return { ...compiled.exports, calls };
}
function request(origin, extra = {}) {
  const headers = new Headers({ host: "localhost:3100", "content-type": "application/json", ...extra });
  if (origin !== null) headers.set("origin", origin);
  return { method: "POST", headers, nextUrl: new URL("http://localhost:3100/backend-gateway/account/sms/request"), arrayBuffer: async () => new TextEncoder().encode("{}").buffer };
}
const context = { params: Promise.resolve({ path: ["account", "sms", "request"] }) };

test("validated same-origin writes use the backend proxy contract and preserve cookie protections", async () => {
  const api = gateway();
  const result = await api.POST(request("http://localhost:3100"), context);
  assert.equal(result.status, 200);
  assert.equal(api.calls[0].init.headers.get("origin"), "http://localhost:3100");
  assert.equal(api.calls[0].init.headers.get("x-requested-with"), "XMLHttpRequest");
  assert.equal(api.calls[0].init.headers.get("sec-fetch-site"), "same-origin");
  assert.match(result.headers.get("set-cookie"), /HttpOnly; Secure; SameSite=Lax/);
  assert.equal(result.headers.get("cache-control"), "no-store");
});

test("foreign origins cannot reach the upstream even with forged proxy headers", async () => {
  for (const origin of ["https://evil.example", "http://localhost:9999", "not-a-url"]) {
    const api = gateway();
    const result = await api.POST(request(origin, { "x-requested-with": "XMLHttpRequest", "sec-fetch-site": "same-origin" }), context);
    assert.equal(result.status, 403);
    assert.equal(api.calls.length, 0);
  }
});

test("missing-Origin requests cannot acquire proxy trust by supplying their own headers", async () => {
  const api = gateway();
  await api.POST(request(null, { "x-requested-with": "XMLHttpRequest", "sec-fetch-site": "same-origin" }), context);
  assert.equal(api.calls[0].init.headers.get("x-requested-with"), null);
  assert.equal(api.calls[0].init.headers.get("sec-fetch-site"), null);
});
