import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const file = readFileSync(new URL("../src/app/sitemap.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(file, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

function build(apiGet, getDepartures = async () => []) {
  const result = {};
  runInNewContext(outputText, { exports: result, require: () => ({
    apiGet, getDepartures, absoluteSiteUrl: (path) => new URL(path, "https://jahanbastan.ir").href,
  }) });
  return result.default();
}

test("sitemap does not publish an initial subset if a later page fails", async () => {
  await assert.rejects(build(async (path) => {
    if (path === "/articles?pageSize=100&offset=0") {
      return {items:Array.from({length:100}, (_,i)=>({slug:"article-"+i})),total:102};
    }
    if (path === "/articles?pageSize=100&offset=100") throw new Error("unavailable");
    return { items: [], total: 0 };
  }), /unavailable/);
  await assert.rejects(build(async () => ({items:[],total:4})),/Incomplete sitemap/);
});

test("published article is discoverable in a complete sitemap", async () => {
  const entries = await build(async (path) => path.startsWith("/articles?") ?
    ({items:[{slug:"travel-guide"}], total:1}) : ({items:[], total:0}));
  assert(entries.some(entry => entry.url === "https://jahanbastan.ir/articles/travel-guide/"));
});

test("sitemap uses public departure URLs and excludes preview inventory", async () => {
  const entries = await build(async () => ({items:[],total:0}), async () => [
    {id:"public-tour",previewOnly:false},{id:"preview-package",previewOnly:true}
  ]);
  assert(entries.some(entry => entry.url.endsWith("/tours/departures/public-tour/")));
  assert(!entries.some(entry => entry.url.includes("preview-package")));
});
