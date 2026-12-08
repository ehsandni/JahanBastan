import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/backend-gateway/[...path]/route.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const origin = "http://127.0.0.1:18081/api/v1";
test("only an explicitly marked mobile hotel list in development uses the preview", async () => {
  for (const [environment, method, path, marker] of [
    ["development", "GET", "hotels", "1"],
    ["production", "GET", "hotels", "1"], ["test", "GET", "hotels", "1"],
    ["development", "POST", "hotels", "1"], ["development", "GET", "hotels/a", "1"],
    ["development", "GET", "account/me", "1"], ["development", "GET", "hotels", null],
  ]) {
    const compiled = { exports: {} }; const urls = [];
    runInNewContext(code, { exports: compiled.exports, module: compiled, URL, Headers, Response,
      process: { env: { NODE_ENV: environment, MOBILE_HOTEL_CATALOG_API_BASE_URL: origin, API_BASE_URL: "https://public.example/api/v1" } },
      fetch: async url => { urls.push(url.toString()); return Response.json({ items: [] }); },
    });
    const headers = new Headers(); if (marker) headers.set("x-mobile-hotel-catalog", marker);
    const request = { method, headers, nextUrl: { search: "?pageSize=100" }, arrayBuffer: async () => new ArrayBuffer(0) };
    await compiled.exports[method](request, { params: Promise.resolve({ path: path.split("/") }) });
    const expected = environment === "development" && method === "GET" && path === "hotels" && marker === "1";
    assert.ok(urls[0].startsWith(expected ? origin : "https://public.example/api/v1"));
  }
});
