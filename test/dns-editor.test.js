'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

// dns-editor.js is a browser script; evaluate it with stubs for the DOM helpers
// it borrows and hand back the pure logic plus the registered editor.
function load(stubs = {}) {
  const deps = { SectionEditors: {}, h: () => ({}), table: () => ({}), btn: () => ({}), clear: (n) => n, toast: () => {},
    openForm: async () => null, confirmDialog: async () => true, tryApi: async () => ({}), ...stubs };
  const names = Object.keys(deps);
  const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'dns-editor.js'), 'utf8');
  const api = new Function(...names, src + '\nreturn { zoneToRows, rowStatus, recordSets, planZoneChanges, checkContent, checkRecord, applyRecord, DNS_TYPES, DnsDrafts };')(...names.map((n) => deps[n]));
  return { ...api, SectionEditors: deps.SectionEditors };
}

const dns = load();
const ZONE = [
  { name: '@', type: 'A', ttl: 300, records: [{ content: '203.0.113.10', is_disabled: false }, { content: '203.0.113.11', is_disabled: true }] },
  { name: 'www', type: 'CNAME', ttl: 14400, records: [{ content: 'example.com.' }] },
  { name: '@', type: 'MX', ttl: 14400, records: [{ content: '10 mail.example.com.' }] },
];

test('a zone flattens to one row per value and back to the same record sets', () => {
  const rows = dns.zoneToRows(ZONE);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows.map((r) => r.disabled), [false, true, false, false]);
  assert.ok(rows.every((r) => dns.rowStatus(r) === ''));
  assert.deepEqual(dns.planZoneChanges(rows), { update: [], remove: [], removeFirst: [], count: 0 }, 'an untouched zone sends nothing');
  assert.deepEqual([...dns.recordSets(rows).values()][0], { name: '@', type: 'A', ttl: 300, records: [{ content: '203.0.113.10' }, { content: '203.0.113.11' }] });
  assert.deepEqual(dns.zoneToRows(null), []);
});

test('editing one value rewrites its whole record set, and only that one', () => {
  const rows = dns.zoneToRows(ZONE);
  dns.applyRecord(rows, rows[0], { name: '@', type: 'A', ttl: 300, content: '203.0.113.99' });
  assert.equal(dns.rowStatus(rows[0]), 'changed');
  const plan = dns.planZoneChanges(rows);
  assert.equal(plan.count, 1);
  assert.deepEqual(plan.update, [{ name: '@', type: 'A', ttl: 300, records: [{ content: '203.0.113.99' }, { content: '203.0.113.11' }] }],
    'the sibling value is sent too — overwrite replaces the set');
  assert.deepEqual(plan.remove, []);
});

test('a TTL change applies to every value of the record set', () => {
  const rows = dns.zoneToRows(ZONE);
  dns.applyRecord(rows, rows[1], { name: '@', type: 'A', ttl: 60, content: '203.0.113.11' });
  assert.deepEqual(rows.filter((r) => r.type === 'A').map((r) => r.ttl), [60, 60]);
  assert.equal(rows.find((r) => r.type === 'MX').ttl, 14400, 'other sets are untouched');
  assert.equal(dns.planZoneChanges(rows).update[0].ttl, 60);
});

test('deleting one of several values updates the set; deleting the last removes it', () => {
  const rows = dns.zoneToRows(ZONE);
  rows[0].deleted = true;
  let plan = dns.planZoneChanges(rows);
  assert.deepEqual(plan.update, [{ name: '@', type: 'A', ttl: 300, records: [{ content: '203.0.113.11' }] }]);
  assert.deepEqual(plan.remove, []);
  rows[1].deleted = true;
  plan = dns.planZoneChanges(rows);
  assert.deepEqual(plan.update, []);
  assert.deepEqual(plan.remove, [{ name: '@', type: 'A' }]);
  rows[0].deleted = rows[1].deleted = false;
  assert.equal(dns.planZoneChanges(rows).count, 0, 'undo restores a clean plan');
});

test('a name changing type has its old set removed before the new one is written', () => {
  const rows = dns.zoneToRows(ZONE);
  const www = rows.find((r) => r.name === 'www');
  dns.applyRecord(rows, www, { name: 'www', type: 'A', ttl: 300, content: '203.0.113.20' });
  const plan = dns.planZoneChanges(rows);
  assert.deepEqual(plan.removeFirst, [{ name: 'www', type: 'CNAME' }]);
  // Unrelated types under one name do not conflict, so nothing jumps the queue.
  const other = dns.zoneToRows(ZONE);
  other.find((r) => r.type === 'MX').deleted = true;
  dns.applyRecord(other, other[0], { name: '@', type: 'A', ttl: 300, content: '203.0.113.77' });
  assert.deepEqual(dns.planZoneChanges(other).removeFirst, []);
  assert.deepEqual(plan.remove, []);
  assert.deepEqual(plan.update, [{ name: 'www', type: 'A', ttl: 300, records: [{ content: '203.0.113.20' }] }]);
  assert.equal(plan.count, 2);
});

test('a new record is planned as an addition to its set', () => {
  const rows = dns.zoneToRows(ZONE);
  const row = dns.applyRecord(rows, { uid: 99, disabled: false, deleted: false, orig: null }, { name: 'api', type: 'AAAA', ttl: 600, content: '2001:db8::1' });
  rows.push(row);
  assert.equal(dns.rowStatus(row), 'new');
  assert.deepEqual(dns.planZoneChanges(rows).update, [{ name: 'api', type: 'AAAA', ttl: 600, records: [{ content: '2001:db8::1' }] }]);
});

test('record content is checked per type', () => {
  const ok = [['A', '203.0.113.10'], ['AAAA', '2001:db8::1'], ['AAAA', '::1'], ['AAAA', '::ffff:192.0.2.1'], ['CNAME', 'target.example.com.'],
    ['NS', 'ns1.dns-parking.com'], ['MX', '10 mail.example.com.'], ['TXT', '"v=spf1 include:_spf.example.com ~all"'],
    ['SRV', '10 5 5060 sip.example.com.'], ['CAA', '0 issue "letsencrypt.org"'], ['ALIAS', 'app.example.net']];
  for (const [type, content] of ok) assert.equal(dns.checkContent(type, content), '', `${type} ${content} should pass`);
  const bad = [['A', '203.0.113.256'], ['A', 'example.com'], ['A', '1.2.3'], ['AAAA', '203.0.113.10'], ['AAAA', '2001:db8:::1'], ['AAAA', '1:2:3'],
    ['CNAME', 'not a host'], ['CNAME', '@'], ['MX', 'mail.example.com'], ['MX', '70000 mail.example.com'], ['SRV', '10 5 sip.example.com'],
    ['CAA', 'issue letsencrypt.org'], ['TXT', '   ']];
  for (const [type, content] of bad) assert.notEqual(dns.checkContent(type, content), '', `${type} ${content} should be refused`);
});

test('a record is checked against the rest of the zone', () => {
  const rows = dns.zoneToRows(ZONE);
  const rec = (over) => ({ name: 'shop', type: 'A', ttl: 300, content: '203.0.113.30', ...over });
  assert.equal(dns.checkRecord(rec(), rows), '');
  assert.match(dns.checkRecord(rec({ name: '' }), rows), /Name is required/);
  assert.match(dns.checkRecord(rec({ name: 'bad name' }), rows), /Name may only/);
  assert.match(dns.checkRecord(rec({ ttl: 0 }), rows), /TTL/);
  assert.match(dns.checkRecord(rec({ ttl: 1.5 }), rows), /TTL/);
  assert.match(dns.checkRecord(rec({ type: 'PTR' }), rows), /Unknown record type/);
  assert.match(dns.checkRecord(rec({ name: '@', content: '203.0.113.10' }), rows), /already exists/);
  assert.match(dns.checkRecord(rec({ name: 'www' }), rows), /is a CNAME/);
  assert.match(dns.checkRecord(rec({ name: '@', type: 'CNAME', content: 'x.example.com' }), rows), /cannot share its name/);
  assert.equal(dns.checkRecord(rec({ name: '*.dev' }), rows), '', 'wildcards are allowed');
  assert.equal(dns.checkRecord(rec({ name: '_dmarc', type: 'TXT', content: 'v=DMARC1; p=none' }), rows), '', 'underscore labels are allowed');
  // A record marked for deletion no longer blocks its replacement.
  rows.find((r) => r.name === 'www').deleted = true;
  assert.equal(dns.checkRecord(rec({ name: 'www' }), rows), '');
});

// drive renders the editor with recording stubs and returns the buttons it drew.
async function drive(zone, { validateFails = false, confirmed = true } = {}) {
  const calls = []; const buttons = []; const toasts = [];
  const mk = (tag, props, kids) => ({ tag, props: props || {}, text: kids.flat().filter((k) => typeof k === 'string').join(''), append() {} });
  const env = load({
    h: (tag, props, ...kids) => { const n = mk(tag, props, kids); if (tag === 'button') buttons.push(n); return n; },
    btn: (label, onclick) => { const n = { tag: 'button', props: { onclick }, text: label }; buttons.push(n); return n; },
    table: (rows, cols) => { for (const r of rows) for (const c of cols) if (c.render) c.render(r); return {}; },
    confirmDialog: async () => confirmed,
    toast: (title, body, kind) => toasts.push({ title, body, kind }),
    tryApi: async (name, params) => { calls.push([name, params]); return name === 'dnsValidateDNSRecordsV1' && validateFails ? undefined : {}; },
  });
  let refreshed = 0;
  const render = () => { buttons.length = 0; return env.SectionEditors.dnsZone({ append() {} }, { rows: zone, params: { domain: 'example.com' }, refresh: () => { refreshed++; } }); };
  await render();
  const click = (label) => buttons.filter((b) => b.text.startsWith(label)).pop().props.onclick();
  return { env, calls, buttons, toasts, click, render, refreshed: () => refreshed };
}

test('saving validates, then writes, then deletes — and only what changed', async () => {
  const ui = await drive(ZONE);
  assert.ok(ui.buttons.some((b) => b.text === 'No changes' && b.props.disabled), 'nothing to save on a clean zone');
  const draft = ui.env.zoneToRows(ZONE);
  draft.find((r) => r.type === 'MX').deleted = true;
  ui.env.applyRecord(draft, draft[0], { name: '@', type: 'A', ttl: 300, content: '203.0.113.50' });
  ui.env.DnsDrafts.set('example.com', draft);
  await ui.render();
  await ui.click('Save 2 change(s)');
  assert.deepEqual(ui.calls.map((c) => c[0]), ['dnsValidateDNSRecordsV1', 'dnsUpdateDNSRecordsV1', 'dnsDeleteDNSRecordsV1']);
  assert.deepEqual(ui.calls[0][1], ui.calls[1][1], 'exactly what was validated is what gets written');
  assert.equal(ui.calls[1][1].overwrite, true);
  assert.deepEqual(ui.calls[1][1].zone.map((s) => `${s.name} ${s.type}`), ['@ A']);
  assert.deepEqual(ui.calls[2][1], { domain: 'example.com', filters: [{ name: '@', type: 'MX' }] });
  assert.equal(ui.env.DnsDrafts.has('example.com'), false, 'the draft is cleared once saved');
  assert.equal(ui.refreshed(), 1);
});

test('a zone the API refuses to validate is not written, and the edits are kept', async () => {
  const ui = await drive(ZONE, { validateFails: true });
  const draft = ui.env.zoneToRows(ZONE);
  ui.env.applyRecord(draft, draft[0], { name: '@', type: 'A', ttl: 300, content: '203.0.113.50' });
  ui.env.DnsDrafts.set('example.com', draft);
  await ui.render();
  await ui.click('Save 1 change(s)');
  assert.deepEqual(ui.calls.map((c) => c[0]), ['dnsValidateDNSRecordsV1'], 'no write after a failed validation');
  assert.equal(ui.env.DnsDrafts.has('example.com'), true, 'the draft survives so it can be corrected');
});

test('declining the save confirmation sends nothing; discard drops the draft', async () => {
  const ui = await drive(ZONE, { confirmed: false });
  const draft = ui.env.zoneToRows(ZONE);
  draft[0].deleted = true;
  ui.env.DnsDrafts.set('example.com', draft);
  await ui.render();
  await ui.click('Save 1 change(s)');
  assert.equal(ui.calls.length, 0);
  await ui.click('Discard');
  assert.equal(ui.env.DnsDrafts.has('example.com'), false);
});
