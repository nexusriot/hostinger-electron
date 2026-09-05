'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { HostingerClient, HError, DEFAULT_BASE, OPERATIONS, buildRequest, unwrapData, normalizeFirewallRule, primaryIPv4ID } = require('../src/hostinger-client');
const { findOperation } = require('../src/api-catalog');

// newClient wires a client to a scripted fetch: `replies` is consumed one entry
// per request, and every request is recorded for assertions.
function newClient(replies, { token = 'tok', base = '' } = {}) {
  const calls = [];
  const queue = Array.isArray(replies) ? replies.slice() : [replies];
  global.fetch = async (url, opts) => {
    calls.push({ url, method: opts.method, headers: opts.headers, body: opts.body ? JSON.parse(opts.body) : undefined });
    const r = queue.length > 1 ? queue.shift() : queue[0];
    const spec = typeof r === 'function' ? r(calls.length) : r;
    return {
      status: spec.status || 200,
      text: async () => (spec.body === undefined ? '' : (typeof spec.body === 'string' ? spec.body : JSON.stringify(spec.body))),
    };
  };
  const client = new HostingerClient({ tokenProvider: () => token, baseURLProvider: () => base });
  return { client, calls };
}

test('every catalogued operation is installed as a client method', () => {
  const { client } = newClient({ body: {} });
  for (const op of OPERATIONS) assert.equal(typeof client[op.name], 'function', 'missing method ' + op.name);
});

test('buildRequest substitutes path parameters and appends the query string', () => {
  const { path, body } = buildRequest(findOperation('vpsGetActionsV1'), { virtualMachineId: 42, page: 2 });
  assert.equal(path, '/api/vps/v1/virtual-machines/42/actions?page=2');
  assert.equal(body, undefined);
});

test('buildRequest url-encodes path parameters', () => {
  const { path } = buildRequest(findOperation('dnsGetDNSRecordsV1'), { domain: 'ex ample.com' });
  assert.equal(path, '/api/dns/v1/zones/ex%20ample.com');
});

test('buildRequest drops blank optional query parameters', () => {
  const { path } = buildRequest(findOperation('hostingListWebsitesV1'), { page: 1, username: '', domain: null, website_types: 'wordpress' });
  assert.equal(path, '/api/hosting/v1/websites?page=1&website_types=wordpress');
});

test('array query parameters follow the spec serialisation', () => {
  // website_types is `explode: false` — one comma-separated value.
  const flat = buildRequest(findOperation('hostingListWebsitesV1'), { website_types: ['wordpress', 'nodejs'] });
  assert.equal(flat.path, '/api/hosting/v1/websites?website_types=wordpress%2Cnodejs');
  // statuses has no explode override — the parameter repeats.
  const repeated = buildRequest(findOperation('mailListOrdersV1'), { status: ['active', 'suspended'] });
  assert.equal(repeated.path, '/api/mail/v1/orders?status=active&status=suspended');
  assert.equal(buildRequest(findOperation('hostingListWebsitesV1'), { website_types: [] }).path, '/api/hosting/v1/websites');
});

test('buildRequest routes flat params into the body', () => {
  const { path, body } = buildRequest(findOperation('reachCreateANewContactV1'), { email: 'a@b.c', name: 'A', tag_uuids: ['x'] });
  assert.equal(path, '/api/reach/v1/contacts');
  assert.deepEqual(body, { email: 'a@b.c', name: 'A', tag_uuids: ['x'] });
});

test('buildRequest accepts the structured {path, query, body} shape', () => {
  const op = findOperation('mailCreateMailboxV1');
  const { path, body } = buildRequest(op, { path: { orderId: 'OR1' }, body: { local_part: 'hello', password: 'pw' } });
  assert.equal(path, '/api/mail/v1/orders/OR1/mailboxes');
  assert.deepEqual(body, { local_part: 'hello', password: 'pw' });
});

test('buildRequest passes through body fields the spec does not know yet', () => {
  const { body } = buildRequest(findOperation('reachCreateANewContactV1'), { email: 'a@b.c', brand_new_field: 7 });
  assert.deepEqual(body, { email: 'a@b.c', brand_new_field: 7 });
});

test('buildRequest refuses a missing required path parameter', () => {
  assert.throws(() => buildRequest(findOperation('vpsGetActionsV1'), {}), /missing required path parameter "virtualMachineId"/);
});

test('buildRequest refuses a missing required body field', () => {
  assert.throws(() => buildRequest(findOperation('reachCreateANewContactV1'), { name: 'A' }), /missing required body field "email"/);
});

test('request() unwraps the data envelope, requestRaw() does not', async () => {
  const { client, calls } = newClient({ body: { data: [{ id: 1 }], meta: { total: 1 } } });
  assert.deepEqual(await client.request('hostingListWebsitesV1', {}), [{ id: 1 }]);
  assert.deepEqual(await client.requestRaw('hostingListWebsitesV1', {}), { data: [{ id: 1 }], meta: { total: 1 } });
  assert.equal(calls[0].url, DEFAULT_BASE + '/api/hosting/v1/websites');
  assert.equal(calls[0].headers.Authorization, 'Bearer tok');
});

test('request() resolves an operation by its OpenAPI operationId too', async () => {
  const { client, calls } = newClient({ body: { data: {} } });
  await client.request('VPS_getActionsV1', { virtualMachineId: 7 });
  assert.match(calls[0].url, /\/virtual-machines\/7\/actions$/);
});

test('generated methods take one flat params object', async () => {
  const { client, calls } = newClient({ body: { data: { id: 1 } } });
  await client.vpsSetHostnameV1({ virtualMachineId: 9, hostname: 'box.example.com' });
  assert.equal(calls[0].method, 'PUT');
  assert.match(calls[0].url, /\/virtual-machines\/9\/hostname$/);
  assert.deepEqual(calls[0].body, { hostname: 'box.example.com' });
  assert.equal(calls[0].headers['Content-Type'], 'application/json');
});

test('unknown operations fail before any request is made', async () => {
  const { client, calls } = newClient({ body: {} });
  await assert.rejects(() => client.request('nopeV1', {}), /unknown API operation/);
  assert.equal(calls.length, 0);
});

// pageOf builds a realistic page: `size` records whose ids continue from
// `firstId`, so no two pages of a run ever look alike.
const pageOf = (size, firstId, meta) => {
  const data = Array.from({ length: size }, (_, i) => ({ id: firstId + i }));
  return { body: meta ? { data, meta } : { data } };
};

test('listAll walks pages until a short one', async () => {
  const { client, calls } = newClient([pageOf(100, 1), pageOf(100, 101), pageOf(3, 201)]);
  const rows = await client.listAll('hostingListWebsitesV1');
  assert.equal(rows.length, 203);
  assert.equal(new Set(rows.map((r) => r.id)).size, 203, 'no page is collected twice');
  assert.equal(calls.length, 3);
  assert.match(calls[0].url, /page=1&per_page=100/);
  assert.match(calls[2].url, /page=3&per_page=100/);
});

test('listAll does not assume a page size', async () => {
  // vpsGetActionsV1 has no per_page parameter, so the server picks the size.
  // A 15-per-page collection must still be walked to the end.
  const { client, calls } = newClient([pageOf(15, 1), pageOf(15, 16), pageOf(4, 31)]);
  const rows = await client.listAll('vpsGetActionsV1', { virtualMachineId: 1 });
  assert.equal(rows.length, 34, 'a 15-item page is not mistaken for the last page');
  assert.equal(calls.length, 3);
});

test('listAll follows the pagination meta when the API sends it', async () => {
  const meta = (page) => ({ current_page: page, per_page: 25, total: 60 });
  const { client, calls } = newClient([pageOf(25, 1, meta(1)), pageOf(25, 26, meta(2)), pageOf(10, 51, meta(3))]);
  const rows = await client.listAll('hostingListWebsitesV1');
  assert.equal(rows.length, 60);
  assert.equal(calls.length, 3, 'the walk stops once meta.total is reached');
});

test('listAll copes with a server that clamps per_page', async () => {
  // We ask for 100; the API answers with 50 and says so in meta.
  const meta = { per_page: 50, total: 120 };
  const { client } = newClient([pageOf(50, 1, meta), pageOf(50, 51, meta), pageOf(20, 101, meta)]);
  assert.equal((await client.listAll('hostingListWebsitesV1')).length, 120);
});

test('listAll stops when an endpoint ignores the page parameter', async () => {
  // Same page over and over: collect it once instead of looping to the cap.
  const { client, calls } = newClient(pageOf(25, 1));
  const rows = await client.listAll('vpsGetActionsV1', { virtualMachineId: 1 });
  assert.equal(rows.length, 25, 'the repeated page is not concatenated again');
  assert.equal(calls.length, 2, 'one repeat is enough to detect it');
});

test('the hand-written list helpers page the same way', async () => {
  const vm = (id) => ({ id, hostname: 'vm' + id, state: 'running' });
  const { client, calls } = newClient([
    { body: { data: Array.from({ length: 25 }, (_, i) => vm(i + 1)) } },
    { body: { data: [vm(26)] } },
  ]);
  const vms = await client.listVMs();
  assert.equal(vms.length, 26, 'listVMs must not stop at the first 25-item page');
  assert.equal(calls.length, 2);
  assert.match(calls[1].url, /page=2/);
});

test('listAll issues a single request for a non-paginated operation', async () => {
  const { client, calls } = newClient({ body: { data: [{ id: 'a' }, { id: 'b' }] } });
  const rows = await client.listAll('domainsGetDomainListV1');
  assert.equal(rows.length, 2);
  assert.equal(calls.length, 1);
});

test('listAll keeps the caller filters on every page', async () => {
  const { client, calls } = newClient({ body: { data: [] } });
  await client.listAll('hostingListWebsitesV1', { website_types: 'wordpress' });
  assert.match(calls[0].url, /website_types=wordpress/);
});

test('transient 429 and 5xx are retried, other 4xx are not', async () => {
  let n = 0;
  const { client, calls } = newClient(() => {
    n++;
    if (n === 1) return { status: 429, body: 'slow down' };
    if (n === 2) return { status: 503, body: 'later' };
    return { status: 200, body: { data: { ok: true } } };
  });
  assert.deepEqual(await client.request('vpsGetTemplatesV1', {}), { ok: true });
  assert.equal(calls.length, 3);

  const bad = newClient({ status: 404, body: 'nope' });
  await assert.rejects(() => bad.client.request('vpsGetTemplatesV1', {}), (e) => e instanceof HError && e.status === 404);
  assert.equal(bad.calls.length, 1);
});

test('an empty token fails before the request', async () => {
  const { client, calls } = newClient({ body: {} }, { token: '  ' });
  await assert.rejects(() => client.request('vpsGetTemplatesV1', {}), /token is empty/);
  assert.equal(calls.length, 0);
});

test('the base URL is configurable and trailing slashes are trimmed', async () => {
  const { client, calls } = newClient({ body: {} }, { base: 'https://api.example.test/' });
  await client.request('vpsGetTemplatesV1', {});
  assert.equal(calls[0].url, 'https://api.example.test/api/vps/v1/templates');
});

test('unwrapData only unwraps object/array envelopes', () => {
  assert.deepEqual(unwrapData({ data: [1, 2] }), [1, 2]);
  assert.deepEqual(unwrapData({ data: { a: 1 } }), { a: 1 });
  assert.deepEqual(unwrapData({ data: 'plain' }), { data: 'plain' });
  assert.equal(unwrapData(null), null);
});

test('the hand-written VPS conveniences still decode loose shapes', async () => {
  const { client } = newClient([
    { body: { data: [{ id: 5, hostname: 'box', state: 'running', memory: 4096, ipv4: [{ id: 3, address: '1.2.3.4' }] }] } },
    { body: { data: [] } },
  ]);
  const vms = await client.listVMs();
  assert.equal(vms.length, 1);
  assert.equal(vms[0].ip, '1.2.3.4');
  assert.equal(vms[0].ramMB, 4096);
  assert.equal(primaryIPv4ID(vms[0]), 3);
});

test('the snapshot convenience turns a 404 into "no snapshot"', async () => {
  const { client } = newClient({ status: 404, body: 'not found' });
  assert.equal(await client.getSnapshot(1), null);
});

test('firewall rule values are normalised onto the API enums', () => {
  assert.deepEqual(normalizeFirewallRule('tcp', 'anywhere'), ['TCP', 'any']);
  assert.deepEqual(normalizeFirewallRule('postgres', '10.0.0.0/8'), ['PostgreSQL', 'custom']);
  assert.deepEqual(normalizeFirewallRule('', ''), ['any', 'any']);
});

test('generated names never shadow a hand-written convenience method', () => {
  const generated = new Set(OPERATIONS.map((o) => o.name));
  const handwritten = ['listVMs', 'getVM', 'startVM', 'getSnapshot', 'listBackups', 'getMetrics', 'listFirewalls',
    'listPublicKeys', 'listDockerProjects', 'listSubscriptions', 'getDNSRecords', 'listDomains', 'listTemplates',
    'request', 'requestRaw', 'listAll'];
  const { client } = newClient({ body: {} });
  for (const name of handwritten) {
    assert.equal(typeof client[name], 'function', 'lost hand-written method ' + name);
    assert.ok(!generated.has(name), 'generated method collides with ' + name);
  }
});
