'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { OPERATIONS, BY_NAME, BY_OP_ID, findOperation, operationsByProduct, SPEC_VERSION, BASE_URL } = require('../src/api-catalog');
const gen = require('../tools/gen-api');

const spec = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'spec', 'openapi.json'), 'utf8'));

function specOperationCount() {
  let n = 0;
  for (const item of Object.values(spec.paths)) {
    for (const m of Object.keys(item)) if (['get', 'post', 'put', 'patch', 'delete'].includes(m)) n++;
  }
  return n;
}

test('catalogue covers every operation in the OpenAPI document', () => {
  assert.equal(OPERATIONS.length, specOperationCount());
  const specIds = new Set();
  for (const item of Object.values(spec.paths)) {
    for (const [m, o] of Object.entries(item)) {
      if (['get', 'post', 'put', 'patch', 'delete'].includes(m)) specIds.add(o.operationId);
    }
  }
  for (const id of specIds) assert.ok(BY_OP_ID.has(id), 'missing operationId: ' + id);
});

test('generated method names are unique, plain identifiers', () => {
  const seen = new Set();
  for (const op of OPERATIONS) {
    assert.match(op.name, /^[A-Za-z][A-Za-z0-9]*$/, 'not an identifier: ' + op.name);
    assert.ok(!seen.has(op.name), 'duplicate name: ' + op.name);
    seen.add(op.name);
  }
});

test('every path placeholder has a declared path parameter', () => {
  for (const op of OPERATIONS) {
    for (const m of op.path.matchAll(/\{(\w+)\}/g)) {
      assert.ok(op.params.some((p) => p.in === 'path' && p.name === m[1] && p.required),
        `${op.name}: path placeholder {${m[1]}} has no required path parameter`);
    }
  }
});

test('operations carry the metadata the UI relies on', () => {
  for (const op of OPERATIONS) {
    assert.ok(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(op.method), op.name);
    assert.ok(op.path.startsWith('/api/'), op.name);
    assert.ok(op.product && op.group && op.tag, op.name);
    assert.ok(op.summary, op.name);
    for (const p of op.params) assert.ok(['path', 'query'].includes(p.in), `${op.name}.${p.name}`);
    if (op.body) assert.ok(Array.isArray(op.body.fields), op.name);
  }
});

test('findOperation resolves by method name and by operationId', () => {
  const op = findOperation('vpsGetActionsV1');
  assert.equal(op.opId, 'VPS_getActionsV1');
  assert.equal(findOperation('VPS_getActionsV1'), op);
  assert.equal(findOperation('nope'), null);
});

test('products group the whole catalogue', () => {
  const byProduct = operationsByProduct();
  assert.equal([...byProduct.values()].reduce((n, l) => n + l.length, 0), OPERATIONS.length);
  for (const p of ['VPS', 'Hosting', 'Domains', 'DNS', 'Mail', 'WordPress', 'Ecommerce', 'Reach', 'Billing', 'Agency Hosting', 'GPU', 'Managed Apps', 'Agent Readiness']) {
    assert.ok(byProduct.has(p), 'missing product: ' + p);
  }
});

test('catalogue constants match the spec', () => {
  assert.equal(SPEC_VERSION, spec.info.version);
  assert.equal(BASE_URL, spec.servers[0].url);
  assert.equal(BY_NAME.get('vpsGetActionsV1').path, '/api/vps/v1/virtual-machines/{virtualMachineId}/actions');
});

test('paged operations are the ones taking a page parameter', () => {
  for (const op of OPERATIONS) {
    const hasPage = op.params.some((p) => p.in === 'query' && p.name === 'page');
    assert.equal(!!op.paged, hasPage, op.name);
  }
});

test('generator output is committed and up to date', () => {
  assert.equal(fs.readFileSync(gen.CATALOG_PATH, 'utf8'), gen.catalogSource());
  assert.equal(fs.readFileSync(gen.DOC_PATH, 'utf8'), gen.docSource());
});

test('deprecated operations point at the successor the spec names', () => {
  const deprecated = OPERATIONS.filter((o) => o.deprecated);
  assert.ok(deprecated.length > 0);
  for (const op of deprecated) {
    if (!op.replacedBy) continue;
    const next = findOperation(op.replacedBy);
    assert.ok(next, `${op.name}: successor ${op.replacedBy} is not in the catalogue`);
    assert.notEqual(next.name, op.name);
    assert.ok(!next.deprecated, `${op.name}: successor ${next.name} is itself deprecated`);
  }
  assert.equal(findOperation('vpsGetMetricsV1').replacedBy, 'vpsGetMetricsV2');
  assert.equal(findOperation('hostingCreateWebsiteV1').replacedBy, 'hostingStartWebsiteSetupV1');
  assert.ok(OPERATIONS.every((o) => o.deprecated || !o.replacedBy), 'only deprecated operations carry a successor');
});

test('non-200 success codes are recorded', () => {
  assert.equal(findOperation('hostingUpdatePHPVersionV2').status, 202);
  assert.equal(findOperation('vpsGetActionsV1').status, undefined, '200 is the default and is left out');
  for (const op of OPERATIONS) if (op.status !== undefined) assert.ok([201, 202, 204].includes(op.status), `${op.name}: ${op.status}`);
});

test('the documentation states conventions the spec backs up', () => {
  const doc = fs.readFileSync(gen.DOC_PATH, 'utf8');
  for (const state of spec.components.schemas['VPS.V1.Action.ActionResource'].properties.state.enum) {
    assert.ok(doc.includes('`' + state + '`'), 'action state missing from the doc: ' + state);
  }
  assert.ok(doc.includes('## Deprecated operations'));
  assert.ok(doc.includes('"correlation_id"'));
  // Every code sample must name a real client method.
  for (const m of doc.matchAll(/client\.([A-Za-z0-9]+)\(/g)) {
    assert.ok(findOperation(m[1]) || ['request', 'requestRaw', 'listAll', 'waitForJob', 'waitForAction', 'restartVM'].includes(m[1]), 'doc sample calls unknown method ' + m[1]);
  }
  for (const op of OPERATIONS) assert.ok(doc.includes(`<code>${op.name}</code>`), 'doc has no response block for ' + op.name);
});

test('generator maps operationIds onto identifiers', () => {
  assert.equal(gen.methodName('VPS_getActionsV1'), 'vpsGetActionsV1');
  assert.equal(gen.methodName('agency-hosting_listDomainsV1'), 'agencyHostingListDomainsV1');
  assert.equal(gen.methodName('hosting_analyseFailedNode.jsBuildV1'), 'hostingAnalyseFailedNodeJsBuildV1');
  assert.equal(gen.methodName('v2_getDomainVerificationsDIRECT'), 'v2GetDomainVerificationsDIRECT');
});

test('generator classifies schema types for form building', () => {
  assert.equal(gen.schemaType({ type: 'string' }), 'string');
  assert.equal(gen.schemaType({ type: 'array', items: { type: 'string' } }), 'array');
  assert.equal(gen.schemaType({ type: 'array', items: { type: 'object' } }), 'json');
  assert.equal(gen.schemaType({ type: 'object' }), 'json');
  const f = gen.describeField('mode', { type: 'string', enum: ['a', 'b'], description: 'Mode' }, true);
  assert.deepEqual(f.enum, ['a', 'b']);
  assert.equal(f.required, true);
});

test('the documentation lists every operation and its client method', () => {
  const doc = fs.readFileSync(gen.DOC_PATH, 'utf8');
  for (const op of OPERATIONS) {
    assert.ok(doc.includes('`' + op.name + '`'), 'doc misses client method ' + op.name);
    assert.ok(doc.includes('`' + op.path + '`'), 'doc misses endpoint ' + op.path);
  }
});

test('the documented pagination summary is counted from the catalogue', () => {
  const doc = fs.readFileSync(gen.DOC_PATH, 'utf8');
  const paged = OPERATIONS.filter((o) => o.paged);
  const fixed = paged.filter((o) => !o.params.some((p) => p.in === 'query' && p.name === 'per_page'));
  assert.ok(doc.includes('**Pagination** | ' + paged.length + ' operations take a `page` parameter'),
    'the doc does not state the catalogue\'s paged operation count (' + paged.length + ')');
  assert.ok(doc.includes('the other ' + fixed.length + ' use a fixed page size'),
    'the doc does not state how many paged operations ignore per_page (' + fixed.length + ')');
});
