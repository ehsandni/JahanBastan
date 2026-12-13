import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as jsx from 'react/jsx-runtime';

function harness(sessionStatus, postStatus = 201, fields = {}) {
  const updates = [], calls = [];
  const compiled = { exports: {} };
  const modules = {
    react: { useState: () => [false, value => updates.push(value)], useRef: () => ({ current: null }), useSyncExternalStore: () => false },
    'react/jsx-runtime': jsx,
    '@/components/lazy-account-form': { AccountForm: () => null },
    '@/components/search/jalali-date-range-input': { JalaliDateRangeInput: () => null },
    '@/lib/api/client': { PUBLIC_API_BASE_URL: '/api' },
    '@/lib/customer-session': { readCustomerSession: async () => ({ status: sessionStatus, ok: sessionStatus === 200, json: async () => ({ fullName: 'Test Customer' }) }), invalidateCustomerSession() {} },
    './site-icons': { PhoneIcon: () => null },
    './tour-follow-up-mobile-fields': { TourFollowUpMobileFields: () => null },
    './footer-newsletter.module.css': { default: {} },
  };
  const source = readFileSync(new URL('../src/components/layout/footer-newsletter.tsx', import.meta.url), 'utf8');
  runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    module: compiled, exports: compiled.exports, require: name => modules[name],
    FormData: class { get(name) { return { phone: '09120000000', origin: 'Tehran', destination: 'Istanbul', departureFrom: '2027-01-01', departureTo: '2027-01-07', budget: '25000000', ...fields }[name]; } },
    fetch: async (url, options) => { calls.push({ url, body: JSON.parse(options.body) }); return { status: postStatus, ok: postStatus === 201 }; },
  });
  function findForm(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'form') return node;
    for (const child of [node.props?.children].flat(Infinity)) { const found = findForm(child); if (found) return found; }
  }
  const form = findForm(compiled.exports.FooterNewsletter({}));
  return { updates, calls, submit: async () => { form.props.onSubmit({ preventDefault() {}, currentTarget: {} }); await new Promise(resolve => setImmediate(resolve)); } };
}

test('tour follow-up waits for authentication without creating a lead', async () => {
  const h = harness(401); await h.submit(); assert.equal(h.calls.length, 0); assert.ok(h.updates.includes(true));
});
test('tour follow-up submits selected route, dates and budget and only confirms success', async () => {
  const h = harness(200); await h.submit(); assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].url, '/api/account/leads'); assert.equal(h.calls[0].body.expectedAmount, 25000000);
  assert.ok(h.calls[0].body.details.includes('2027-01-07')); assert.ok(h.calls[0].body.details.includes('Istanbul'));
  assert.ok(h.updates.some(value => typeof value === 'string' && value.includes('درخواست شما ثبت شد')));
  const failed = harness(200, 500); await failed.submit();
  assert.ok(!failed.updates.some(value => typeof value === 'string' && value.includes('درخواست شما ثبت شد')));
});

test('follow-up validates missing selections before authentication or creating a lead', async () => {
  for (const fields of [{ origin: '' }, { destination: '' }, { departureFrom: '' }]) {
    const h = harness(200, 201, fields); await h.submit();
    assert.equal(h.calls.length, 0);
    assert.ok(h.updates.some(value => typeof value === 'string' && value.includes('انتخاب کنید')));
  }
});

test('optional budget remains unset and selected dates and route reach the request', async () => {
  const h = harness(200, 201, { budget: '', origin: 'تهران', destination: 'آنتالیا' }); await h.submit();
  assert.equal(h.calls[0].body.expectedAmount, null);
  assert.ok(h.calls[0].body.details.includes('تهران'));
  assert.ok(h.calls[0].body.details.includes('آنتالیا'));
  assert.ok(h.calls[0].body.details.includes('2027-01-01'));
});
