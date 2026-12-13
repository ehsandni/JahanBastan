import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { webcrypto } from "node:crypto";
import { NextRequest, NextResponse } from "next/server.js";
import ts from "typescript";

function load(file, imports = {}) {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const result = {};
  runInNewContext(outputText, { exports: result, require: name => imports[name], process, URL, Headers, Buffer, crypto: webcrypto });
  return result;
}

const analytics = load("../src/lib/analytics.ts");
const { proxy } = load("../src/proxy.ts", {
  "next/server": { NextResponse },
  "./lib/analytics": analytics,
  "./lib/nora-api-proxy": { NORA_API_PREFIX: "/api/v1/integration/nora/v1" },
});

test("only public GET pages request immediate streaming through nginx", () => {
  for (const [path, method, value] of [
    ["/hotels/?country=Turkey", "GET", "no"], ["/", "GET", "no"],
    ["/hotels/", "POST", null], ["/backend-gateway/hotels", "GET", null],
    ["/account/", "GET", null], ["/services/flights/checkout/", "GET", null],
  ]) {
    const response = proxy(new NextRequest("https://jahanbastan.ir" + path, { method }));
    assert.equal(response.headers.get("x-accel-buffering"), value);
    assert.ok(response.headers.has("content-security-policy"));
  }
});

test("GA4 network permissions follow the public page policy", () => {
  const pages = [
    ["/", true], ["/tours/europe/", true], ["/account/", false], ["/admin/", false],
    ["/services/flights/checkout/", false], ["/tours/reservation/", false], ["/tours/resume/", false],
  ];
  for (const [pathname, allowed] of pages) {
    const url = "https://jahanbastan.ir" + pathname;
    const csp = proxy(new NextRequest(url)).headers.get("Content-Security-Policy");
    assert.ok(csp);
    assert.equal(Boolean(analytics.analyticsPageUrl(url)), allowed);
    const directives = csp.split("; ").map(directive => directive.split(" "));
    for (const name of ["connect-src", "img-src"]) {
      const sources = directives.find(([directive]) => directive === name);
      assert.equal(sources.includes("https://*.google-analytics.com"), allowed, pathname + " " + name);
      assert.equal(sources.includes("https://www.googletagmanager.com"), allowed, pathname + " " + name);
    }
    assert.ok(directives.find(([directive]) => directive === "script-src").includes("'strict-dynamic'"));
  }
});
