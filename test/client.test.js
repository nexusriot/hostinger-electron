'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { HostingerClient, HError, DEFAULT_BASE, OPERATIONS, buildRequest, unwrapData, normalizeFirewallRule, primaryIPv4ID, retryAfterMS, decodeMetrics, paceDelayMS } = require('../src/hostinger-client');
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
    if (spec.throws) throw spec.throws;
    return {
      status: spec.status || 200,
      headers: { get: (name) => (spec.headers || {})[String(name).toLowerCase()] || null },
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

test('a GET never carries a body: its fields travel as bracketed query parameters', async () => {
  const op = findOperation('v2GetDomainVerificationsDIRECT');
  const built = buildRequest(op, { domains: ['example.com', 'b.example'] });
  assert.equal(built.body, undefined);
  assert.equal(built.path, '/api/v2/direct/verifications/active?domains%5B%5D=example.com&domains%5B%5D=b.example');
  assert.throws(() => buildRequest(op, {}), /missing required body field "domains"/);
  const { client, calls } = newClient({ body: { data: {} } });
  await client.request('v2GetDomainVerificationsDIRECT', { domains: ['example.com'] });
  assert.equal(calls[0].body, undefined);
  for (const o of OPERATIONS.filter((x) => x.method === 'GET' && x.body)) {
    const params = {};
    for (const p of o.params.filter((x) => x.in === 'path')) params[p.name] = 'x';
    for (const f of o.body.fields) params[f.name] = f.type === 'array' ? ['x'] : 'x';
    assert.equal(buildRequest(o, params).body, undefined, o.name + ' would send a GET body');
  }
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

test('a POST whose outcome is unknown is never repeated', async () => {
  // A purchase that answered 502 may still have gone through; sending it again
  // could charge twice.
  const failed = newClient({ status: 502, body: { message: 'bad gateway' } });
  await assert.rejects(() => failed.client.request('billingCreatePurchaseOrderV1', { payment_method_id: 1, items: [{ item_id: 'x', quantity: 1 }] }),
    (e) => e instanceof HError && e.status === 502);
  assert.equal(failed.calls.length, 1, 'a 5xx POST is sent exactly once');

  const dropped = newClient({ throws: new Error('socket hang up') });
  await assert.rejects(() => dropped.client.startVM(5), /socket hang up/);
  assert.equal(dropped.calls.length, 1, 'a POST that died mid-flight is not resent');

  const flaky = newClient([{ throws: new Error('reset') }, { body: { data: [] } }]);
  await flaky.client.request('vpsGetTemplatesV1', {});
  assert.equal(flaky.calls.length, 2, 'a GET is safe to retry');
});

test('a rate-limited request is retried whatever the verb, after Retry-After', async () => {
  const { client, calls } = newClient([{ status: 429, body: { message: 'slow' }, headers: { 'retry-after': '0' } }, { body: { data: { id: 9 } } }]);
  await client.startVM(5);
  assert.equal(calls.length, 2, '429 means the request never ran');
  assert.equal(retryAfterMS('2'), 2000);
  assert.equal(retryAfterMS('3600'), 15000, 'a long wait is capped');
  assert.equal(retryAfterMS(''), 0);
  assert.equal(retryAfterMS('garbage'), 0);
});

test('API errors carry the message, the field errors and the correlation id', async () => {
  const { client } = newClient({
    status: 422,
    body: { message: 'The name field is required.', errors: { name: ['The name field is required.'] }, correlation_id: 'c-1' },
  });
  await assert.rejects(() => client.createFirewall(''), (e) => {
    assert.equal(e.status, 422);
    assert.equal(e.correlationId, 'c-1');
    assert.deepEqual(e.errors, { name: ['The name field is required.'] });
    assert.match(e.message, /422: The name field is required\. \[name: The name field is required\.\] \(correlation_id c-1\)/);
    return true;
  });
  const header = newClient({ status: 404, body: 'gone', headers: { 'x-correlation-id': 'h-2' } });
  await assert.rejects(() => header.client.getVM(1), (e) => e.correlationId === 'h-2' && /404: gone/.test(e.message));
});

test('hand-written methods url-encode what they put in the path', async () => {
  const { client, calls } = newClient({ body: { data: [] } });
  await client.getDNSRecords('a/../../billing/v1/catalog');
  assert.equal(calls[0].url, DEFAULT_BASE + '/api/dns/v1/zones/a%2F..%2F..%2Fbilling%2Fv1%2Fcatalog');
  await client.getDockerLogs(7, 'my app');
  assert.match(calls[1].url, /\/virtual-machines\/7\/docker\/my%20app\/logs$/);
});

test('root SSH keys are managed on the virtual machine', async () => {
  const key = 'ssh-ed25519 AAAAC3Nz me@box';
  const { client, calls } = newClient({ body: { data: [{ key, type: 'ssh-ed25519', data: 'AAAAC3Nz', name: 'me@box' }] } });
  assert.deepEqual((await client.listVMSSHKeys(7)).map((k) => k.name), ['me@box']);
  await client.addVMSSHKeys(7, [' ' + key + ' ', '']);
  await client.removeVMSSHKeys(7, key);
  assert.deepEqual(calls.map((c) => c.method + ' ' + c.url.replace(DEFAULT_BASE, '')), [
    'GET /api/vps/v1/virtual-machines/7/ssh-keys', 'POST /api/vps/v1/virtual-machines/7/ssh-keys', 'DELETE /api/vps/v1/virtual-machines/7/ssh-keys']);
  assert.deepEqual(calls[1].body, { keys: [key] }, 'blank entries are dropped, keys trimmed');
  assert.deepEqual(calls[2].body, { keys: [key] });
  assert.equal(client.attachPublicKeys, undefined, 'the retired attach endpoint is gone');
});

test('metrics come from the v2 endpoint and decode its points', async () => {
  const points = [
    { timestamp: 200, cpu_usage: { avg: 12.5, min: 1, max: 47.9 }, memory: { used_avg: 500, used_max: 800, total: 2000 }, disk: { used_avg: 9000, used_max: 9100 }, bandwidth: { in: 10, out: 20, total: 30 }, uptime: 3600, cpu_limit: 100 },
    { timestamp: 100, cpu_usage: { avg: 5, min: 1, max: 9 }, memory: null, disk: null, bandwidth: null, uptime: null, cpu_limit: null },
  ];
  const { client, calls } = newClient({ body: { period: 'weekly', resolution: '1h', points } });
  const m = await client.getMetrics(7, 'weekly');
  assert.equal(calls[0].url, DEFAULT_BASE + '/api/vps/v2/virtual-machines/7/metrics?period=weekly');
  assert.equal(m.cpuPercent, 12.5, 'the newest point is the latest sample');
  assert.equal(m.ramBytes, 500);
  assert.equal(m.ramTotalBytes, 2000);
  assert.equal(m.uptimeMS, 3600000);
  assert.deepEqual(m.cpuSeries.map((p) => p.v), [5, 12.5], 'series are time-ordered');
  assert.deepEqual(m.ramSeries.map((p) => p.v), [0, 500], 'null samples do not break the series');
  await client.getMetrics(7, 'nonsense');
  assert.match(calls[1].url, /period=daily$/, 'an unknown period falls back to daily');
  assert.equal(decodeMetrics({}).samples, 0);
});

test('firewall sync uses the group-wide endpoint', async () => {
  const { client, calls } = newClient({ body: { message: 'Request accepted' } });
  await client.syncFirewall(3);
  assert.equal(calls[0].method + ' ' + calls[0].url, 'POST ' + DEFAULT_BASE + '/api/vps/v1/firewall/3/sync');
});

test('waitForJob polls until the job is final', async () => {
  const job = (status, error = null) => ({ body: { id: 'j1', operation_name: 'wordpress.core.update', status, error } });
  const { client, calls } = newClient([job('queued'), job('running'), job('succeeded')]);
  const done = await client.waitForJob('j1', { intervalMS: 1 });
  assert.equal(done.status, 'succeeded');
  assert.equal(calls.length, 3);
  assert.equal(calls[0].url, DEFAULT_BASE + '/api/hosting/v1/jobs/j1');

  const stuck = newClient(job('running'));
  const out = await stuck.client.waitForJob('j2', { intervalMS: 5, timeoutMS: 12 });
  assert.equal(out.timedOut, true, 'a job that never finishes does not hang the caller');
});

test('waitForAction polls a VPS action until it is final', async () => {
  const act = (state) => ({ body: { id: 9, name: 'restart', state } });
  const { client, calls } = newClient([act('created'), act('started'), act('success')]);
  client._sleep = async () => {};
  const end = await client.waitForAction(5, 9);
  assert.equal(end.state, 'success');
  assert.equal(calls.length, 3);
  assert.equal(calls[0].url, DEFAULT_BASE + '/api/vps/v1/virtual-machines/5/actions/9');

  const stuck = newClient(act('delayed'));
  stuck.client._sleep = async () => {};
  const out = await stuck.client.waitForAction(5, 9, { intervalMS: 10, timeoutMS: 5 });
  assert.equal(out.timedOut, true);
  assert.equal(out.state, 'delayed');
});

test('the rate-limit budget is read from the response headers', async () => {
  const { client } = newClient({ body: { data: [] }, headers: { 'x-ratelimit-limit': '90', 'x-ratelimit-remaining': '41' } });
  assert.equal(client.rateLimit, null, 'unknown before the first answer');
  await client.request('vpsGetTemplatesV1', {});
  assert.equal(client.rateLimit.limit, 90);
  assert.equal(client.rateLimit.remaining, 41);
  const plain = newClient({ body: { data: [] } });
  await plain.client.request('vpsGetTemplatesV1', {});
  assert.equal(plain.client.rateLimit, null, 'a response without the headers is not a reading');
});

test('a page walk slows down only when the budget is nearly spent', async () => {
  const now = 1000000;
  assert.equal(paceDelayMS(null, now), 0);
  assert.equal(paceDelayMS({ limit: 90, remaining: 60, at: now }, now), 0, 'plenty left: full speed');
  assert.equal(paceDelayMS({ limit: 90, remaining: 9, at: now }, now), 667, 'low: one request per 1/90 minute');
  assert.equal(paceDelayMS({ limit: 90, remaining: 0, at: now - 61000 }, now), 0, 'a stale reading is ignored');
  assert.equal(paceDelayMS({ limit: 20, remaining: 5, at: now }, now), 3000, 'small budgets keep a floor of 5 calls');

  const page = (size, first, remaining) => ({ ...pageOf(size, first), headers: { 'x-ratelimit-limit': '90', 'x-ratelimit-remaining': String(remaining) } });
  const { client } = newClient([page(100, 1, 50), page(100, 101, 4), page(3, 201, 3)]);
  const waits = [];
  client._sleep = async (ms) => { waits.push(ms); };
  assert.equal((await client.listAll('hostingListWebsitesV1')).length, 203);
  assert.deepEqual(waits, [667], 'no pause before page 2 (50 left), one before page 3 (4 left)');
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
    'listPublicKeys', 'listVMSSHKeys', 'addVMSSHKeys', 'removeVMSSHKeys', 'syncFirewall', 'listDockerProjects',
    'listSubscriptions', 'getDNSRecords', 'listDomains', 'listTemplates', 'request', 'requestRaw', 'listAll', 'waitForJob', 'waitForAction'];
  const { client } = newClient({ body: {} });
  for (const name of handwritten) {
    assert.equal(typeof client[name], 'function', 'lost hand-written method ' + name);
    assert.ok(!generated.has(name), 'generated method collides with ' + name);
  }
});
