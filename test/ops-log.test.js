'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { OpsLog, isMutation, summarize, describeCall } = require('../src/ops-log');

test('mutations are decided by the HTTP verb of the catalogued operation', () => {
  assert.equal(isMutation('vpsGetActionsV1'), false);
  assert.equal(isMutation('vpsSetHostnameV1'), true);
  assert.equal(isMutation('hostingDeleteWebsiteV1'), true);
  assert.equal(isMutation('VPS_getActionsV1'), false, 'operationIds resolve too');
});

test('hand-written convenience methods fall back to their naming convention', () => {
  assert.equal(isMutation('listVMs'), false);
  assert.equal(isMutation('getSnapshot'), false);
  assert.equal(isMutation('createSnapshot'), true);
  assert.equal(isMutation('deleteFirewall'), true);
});

test('a call is summarised without leaking credentials', () => {
  assert.equal(summarize(42), '42');
  assert.equal(summarize({ virtualMachineId: 7, hostname: 'box' }), 'virtualMachineId=7 hostname=box');
  assert.equal(summarize({ password: 'hunter2' }), 'password=•••');
  assert.equal(summarize({ token: 'abc', api_key: 'x' }), 'token=••• api_key=•••');
  assert.equal(summarize({ zone: [{ name: '@' }], domain: 'example.com' }), 'domain=example.com', 'nested values are skipped');
  assert.equal(summarize(undefined), '');
});

test('generic dispatchers are logged as the operation they ran', () => {
  assert.deepEqual(describeCall('request', ['vpsSetHostnameV1', { virtualMachineId: 3 }]),
    { name: 'vpsSetHostnameV1', target: 'virtualMachineId=3' });
  assert.deepEqual(describeCall('listAll', ['hostingListWebsitesV1', { page: 1 }]),
    { name: 'hostingListWebsitesV1', target: 'page=1' });
  assert.deepEqual(describeCall('startVM', [1268054]), { name: 'startVM', target: '1268054' });
});

test('only mutations are recorded, newest first, capped', () => {
  const log = new OpsLog(3);
  assert.equal(log.record('listAll', ['hostingListWebsitesV1', {}], 'ok'), null, 'reads are not recorded');
  assert.equal(log.record('vpsGetActionsV1', [{ virtualMachineId: 1 }], 'ok'), null);
  for (const id of [1, 2, 3, 4]) log.record('vpsSetHostnameV1', [{ virtualMachineId: id, hostname: 'h' + id }], 'ok');
  const rows = log.list();
  assert.equal(rows.length, 3, 'the log is capped');
  assert.equal(rows[0].target, 'virtualMachineId=4 hostname=h4', 'newest first');
  assert.equal(rows[0].kind, 'vpsSetHostnameV1');
  assert.equal(rows[0].result, 'ok');
  assert.ok(Date.parse(rows[0].ts) > 0);
});

test('failures are recorded with their message', () => {
  const log = new OpsLog();
  log.record('request', ['hostingDeleteWebsiteV1', { domain: 'example.com' }], 'ERROR: api => 404');
  assert.deepEqual(log.list()[0].kind, 'hostingDeleteWebsiteV1');
  assert.match(log.list()[0].result, /404/);
});

test('list() hands back a copy', () => {
  const log = new OpsLog();
  log.record('createSnapshot', [7], 'ok');
  log.list().length = 0;
  assert.equal(log.list().length, 1);
});
