import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {test} from 'node:test';
import ts from 'typescript';
import * as jsx from 'react/jsx-runtime';
import {renderToStaticMarkup} from 'react-dom/server';
function load(path, imports={}){const compiled={exports:{}};runInNewContext(ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module:compiled,exports:compiled.exports,require:name=>{if(!(name in imports))throw Error(name);return imports[name]}});return compiled.exports;}
const helper=load('../src/lib/visa-price.ts');
const currency=load('../src/lib/currency.ts');
const {VisaPrice}=load('../src/components/content/visa-price.tsx',{'@/lib/visa-price':helper,'@/lib/currency':currency,'react/jsx-runtime':jsx,'./visa-price.module.css':{default:{price:'price-row',part:'part',plus:'plus',amount:'amount'}}});
test('additive visa price keeps distinct currencies and unrounded amounts',()=>{const parts=helper.visaPriceParts('490','USD',[{amount:'490.25',currency:'usd'},{amount:'2000000',currency:'IRT'}]);assert.equal(parts.length,2);assert.equal(parts[0].currency,'USD');const html=renderToStaticMarkup(jsx.jsx(VisaPrice,{basePrice:'490',currency:'USD',components:parts}));assert.match(html,/۴۹۰٫۲۵/);assert.match(html,/۲٬۰۰۰٬۰۰۰/);assert.match(html,/\$/);assert.match(html,/تومان/);assert.equal((html.match(/class="plus"/g)||[]).length,1);});
test('invalid component withholds the entire price rather than showing a partial total',()=>{for(const bad of [{amount:'',currency:'USD'},{amount:'NaN',currency:'USD'},{amount:'-2',currency:'USD'},{amount:'20',currency:''}])assert.equal(helper.visaPriceParts('490','USD',[{amount:'20',currency:'USD'},bad]).length,0);});
test('single prices, zero and absent prices have explicit displays',()=>{assert.equal(helper.visaPriceParts('0','USD').length,1);assert.equal(helper.visaPriceParts(null,'USD').length,0);assert.doesNotMatch(renderToStaticMarkup(jsx.jsx(VisaPrice,{basePrice:'490',currency:'USD'})),/class="plus"/);assert.match(renderToStaticMarkup(jsx.jsx(VisaPrice,{basePrice:null,currency:'USD'})),/استعلام هزینه/);});
