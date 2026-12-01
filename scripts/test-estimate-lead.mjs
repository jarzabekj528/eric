import assert from 'node:assert/strict';
import { onRequestGet, onRequestPost } from '../functions/api/lead.js';

const host = 'www.saywhencontracting.com';
const endpoint = `https://${host}/api/lead`;
const env = {
  ESTIMATE_TURNSTILE_SITE_KEY: 'test-sitekey',
  ESTIMATE_TURNSTILE_SECRET: 'test-secret',
  GHL_LOCATION_ID: 'test-location',
  GHL_FIELD_ID_ZIP: 'test-zip-field',
};
const submitted = {
  'Name': 'Sample Customer',
  'Phone': '(419) 555-0123',
  'Project Type': 'Bathroom Remodel',
  'Zip Code': '45801',
  'cf-turnstile-response': 'test-token',
};
const verified = { success: true, hostname: host, action: 'estimate_request' };
let calls = [];
let verification;
globalThis.fetch = async (url, options) => {
  const { pathname } = new URL(url);
  calls.push({ pathname, body: JSON.parse(options.body) });
  if (pathname === '/turnstile/v0/siteverify') return verification;
  if (pathname === '/contacts/upsert') return Response.json({ contact: { id: 'test-contact' } });
  if (pathname === '/contacts/test-contact/tags') return Response.json({});
  assert.fail(`Unexpected request to ${pathname}`);
};

async function submit(data = submitted, bindings = env) {
  calls = [];
  return onRequestPost({
    request: new Request(endpoint, { method: 'POST', body: new URLSearchParams(data) }),
    env: bindings,
  });
}

let response = onRequestGet({ env });
assert.deepEqual(await response.json(), { siteKey: env.ESTIMATE_TURNSTILE_SITE_KEY });
assert.equal(response.headers.get('Cache-Control'), 'no-store');
assert.equal(onRequestGet({ env: {} }).status, 503);

assert.equal((await submit({ _honey: 'filled' })).status, 200);
assert.deepEqual(calls, []);
assert.equal((await submit({ ...submitted, 'Zip Code': '123' })).status, 400);
assert.deepEqual(calls, []);
assert.equal((await submit({ ...submitted, 'cf-turnstile-response': '' })).status, 403);
assert.deepEqual(calls, []);
assert.equal((await submit(submitted, {})).status, 503);
assert.deepEqual(calls, []);

for (const result of [
  { success: false, 'error-codes': ['timeout-or-duplicate'] },
  { ...verified, action: 'booking' },
  { ...verified, hostname: 'booking.saywhencontracting.com' },
]) {
  verification = Response.json(result);
  assert.equal((await submit()).status, 403);
  assert.deepEqual(calls.map(({ pathname }) => pathname), ['/turnstile/v0/siteverify']);
}

verification = new Response(null, { status: 503 });
assert.equal((await submit()).status, 503);
assert.deepEqual(calls.map(({ pathname }) => pathname), ['/turnstile/v0/siteverify']);

verification = Response.json(verified);
response = await submit();
assert.equal(response.status, 200);
assert.deepEqual(await response.json(), { ok: true });
assert.deepEqual(calls.map(({ pathname }) => pathname), [
  '/turnstile/v0/siteverify', '/contacts/upsert', '/contacts/test-contact/tags',
]);
assert.equal(calls[0].body.response, submitted['cf-turnstile-response']);
assert.equal(calls[1].body.email, undefined);
assert.equal(calls[1].body.source, 'saywhencontracting.com — Estimate Form');
assert.deepEqual(calls[1].body.customFields, [{ id: 'test-zip-field', field_value: '45801' }]);
assert.deepEqual(calls[2].body.tags, ['website-lead']);

console.log('Estimate lead verification checks passed');
