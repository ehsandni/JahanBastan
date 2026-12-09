import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {test} from "node:test";
import ts from "typescript";
const compiled={exports:{}};
runInNewContext(ts.transpileModule(readFileSync(new URL('../src/lib/visa-page-title.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:compiled.exports,module:compiled});
const title=compiled.exports.visaPageTitle;
test('visa title uses the service type and country without duplicate headings',()=>{
assert.equal(title('کانادا','ویزای کانادا','ویزای توریستی کانادا'),'ویزای توریستی کانادا');
assert.equal(title('کانادا','ویزای توریستی کانادا','برای امور مهاجرتی نیست'),'ویزای توریستی کانادا');
assert.equal(title('آلمان','ویزای مهاجرتی آلمان',''),'ویزای مهاجرتی آلمان');
assert.equal(title('چین','ویزای چین','','BUSINESS'),'ویزای تجاری چین');
assert.equal(title('ژاپن','ویزای ژاپن',''),'ویزای ژاپن');
});
