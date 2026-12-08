'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { OPERATIONS, findOperation } = require('../src/api-catalog');

const RENDERER = path.join(__dirname, '..', 'renderer');
const read = (f) => fs.readFileSync(path.join(RENDERER, f), 'utf8');

// The renderer is plain browser scripts, not modules. These helpers evaluate a
// file in a function scope and hand back the pieces worth unit-testing; the
// DOM-bound helpers each file borrows from renderer.js are passed in as stubs.
function loadApiUI(stubs = {}) {
  const noop = () => {};
  // A DOM stand-in: enough shape for the render helpers to build a tree.
  const node = () => ({ nodeType: 1, append() {}, classList: { toggle() {} } });
  const deps = {
    call: noop, toast: noop, h: node, table: node, kv: node, rawCard: node, modalPanel: noop,
    openForm: noop, confirmDialog: noop, tryApi: noop, renderTab: noop, crumb: noop,
    window: { api: { catalog: () => ({ ok: true, data: { specVersion: 'test', operations: OPERATIONS } }) } },
    ...stubs,
  };
  const names = Object.keys(deps);
  const factory = new Function(...names,
    read('api-ui.js') + '\nreturn { labelize, fieldsOf, formFieldFor, coerceValues, prefillFromContext, sectionParams, missingContext, contextOf, runOperation, renderSection, renderProduct, ProductState, Catalog, loadCatalog, pendingAction, followAction, SectionEditors };');
  return factory(...names.map((n) => deps[n]));
}

// runnableUI wires the engine to recording stubs so a whole "click the button,
// fill the form, call the API" round trip can be asserted without a DOM.
async function runnableUI({ formValues = {}, confirmed = true, apiResult = { ok: 1 }, api } = {}) {
  const seen = { forms: [], calls: [], toasts: [], panels: [], confirms: [], tables: [], text: [] };
  const node = () => ({ nodeType: 1, append() {}, classList: { toggle() {} } });
  const ui = loadApiUI({
    call: async () => ({ specVersion: 'test', operations: OPERATIONS }),
    openForm: async (spec) => { seen.forms.push(spec); return formValues; },
    confirmDialog: async (title, body) => { seen.confirms.push({ title, body }); return confirmed; },
    modalPanel: async (title) => { seen.panels.push(title); },
    toast: (title, body, kind) => seen.toasts.push({ title, body, kind }),
    tryApi: async (...args) => {
      seen.calls.push(args);
      return api ? api(...args) : apiResult;
    },
    // Record what the engine renders: table payloads, and any plain text it
    // puts on screen (the "select a website first" style messages).
    table: (rows, columns, opts) => { seen.tables.push({ rows, columns, opts }); return node(); },
    h: (tag, props, ...kids) => {
      for (const kid of kids.flat()) if (typeof kid === 'string') seen.text.push(kid);
      return node();
    },
  });
  await ui.loadCatalog();
  return { ui, seen };
}

// collector is a stand-in for the #view element the engine renders into.
const collector = () => ({ nodeType: 1, children: [], append(...n) { this.children.push(...n); } });

function loadProductTabs() {
  const factory = new Function('fmtTime', 'statusCell', 'fmtMoneyCents', 'fmtBytes', read('product-views.js') + '\nreturn PRODUCT_TABS;');
  return factory((v) => String(v), (v) => v, (v) => String(v), (v) => String(v));
}

const ui = loadApiUI();
const PRODUCT_TABS = loadProductTabs();

/* --------------------------------------------------------------- forms --- */

test('labelize turns API field names into readable labels', () => {
  assert.equal(ui.labelize('data_center_id'), 'Data center id');
  assert.equal(ui.labelize('virtualMachineId'), 'Virtual machine id');
  assert.equal(ui.labelize('per_page'), 'Per page');
});

test('form fields are derived from an operation signature', () => {
  const op = findOperation('vpsSetHostnameV1');
  const fields = ui.fieldsOf(op).map((f) => ui.formFieldFor(f, undefined));
  const byName = Object.fromEntries(fields.map((f) => [f.name, f]));
  assert.ok(byName.virtualMachineId.label.endsWith('*'), 'required fields are starred');
  assert.equal(byName.virtualMachineId.type, 'number');
  assert.ok(byName.hostname.help.includes('body'));
});

test('enum fields become selects, booleans checkboxes, objects JSON editors', () => {
  const sel = ui.formFieldFor({ name: 'status', type: 'string', enum: ['active', 'off'], required: true, in: 'query' });
  assert.equal(sel.type, 'select');
  assert.deepEqual(sel.options.map((o) => o.value), ['active', 'off']);

  const optionalSel = ui.formFieldFor({ name: 'status', type: 'string', enum: ['active'], required: false, in: 'query' });
  assert.equal(optionalSel.options[0].value, '', 'optional enums offer a blank choice');

  const check = ui.formFieldFor({ name: 'enabled', type: 'boolean', required: true, default: true });
  assert.equal(check.type, 'checkbox');
  assert.equal(check.value, true);

  const json = ui.formFieldFor({ name: 'zone', type: 'json', required: true, example: [{ name: '@' }] });
  assert.equal(json.type, 'textarea');
  assert.equal(json.value, JSON.stringify([{ name: '@' }], null, 2));

  const pw = ui.formFieldFor({ name: 'password', type: 'string', format: 'password', required: true });
  assert.equal(pw.type, 'password');
});

test('form values are coerced back into API types', () => {
  const op = findOperation('vpsGetActionsV1');
  assert.deepEqual(ui.coerceValues(op, { virtualMachineId: '42', page: '2' }), { virtualMachineId: 42, page: 2 });

  const create = findOperation('reachCreateANewContactV1');
  assert.deepEqual(ui.coerceValues(create, { email: 'a@b.c', name: '', tag_uuids: 'x, y ,' }),
    { email: 'a@b.c', tag_uuids: ['x', 'y'] }, 'blank optionals are dropped, arrays split on commas');

  const zone = findOperation('dnsUpdateDNSRecordsV1');
  const out = ui.coerceValues(zone, { domain: 'example.com', zone: '[{"name":"@"}]', overwrite: true });
  assert.deepEqual(out.zone, [{ name: '@' }]);
  assert.equal(out.overwrite, true);
  assert.throws(() => ui.coerceValues(zone, { domain: 'x', zone: '{oops' }), /invalid JSON/);
});

/* ------------------------------------------------------------ contexts --- */

test('section params merge the product context', () => {
  const state = ui.contextOf('Hosting');
  state.username = 'u1';
  state.domain = 'example.com';
  const params = ui.sectionParams({ needs: ['username', 'domain'] }, 'Hosting');
  assert.deepEqual(params, { username: 'u1', domain: 'example.com' });
  assert.deepEqual(ui.missingContext({ needs: ['username', 'nope'] }, 'Hosting'), ['nope']);
  delete state.username;
  assert.deepEqual(ui.missingContext({ needs: ['username'] }, 'Hosting'), ['username']);
});

test('generated forms are prefilled from the product context', () => {
  const pre = ui.prefillFromContext(findOperation('hostingListWebsiteRedirectsV1'), { username: 'u1', domain: 'd', unrelated: 'x' });
  assert.deepEqual(pre, { username: 'u1', domain: 'd' });
});

/* ------------------------------------------------------- product views --- */

test('every product tab is well formed', () => {
  const ids = new Set();
  const products = new Set(OPERATIONS.map((o) => o.product));
  for (const tab of PRODUCT_TABS) {
    assert.ok(tab.id && tab.label && tab.product, 'tab needs id/label/product');
    assert.ok(!ids.has(tab.id), 'duplicate tab id ' + tab.id);
    ids.add(tab.id);
    assert.ok(products.has(tab.product), 'unknown product ' + tab.product);
    const sectionIds = new Set();
    for (const sec of tab.sections) {
      assert.ok(sec.id && sec.label, `${tab.id}: section needs id/label`);
      assert.ok(!sectionIds.has(sec.id), `${tab.id}: duplicate section ${sec.id}`);
      sectionIds.add(sec.id);
      assert.ok(sec.list || sec.toolbarOps, `${tab.id}/${sec.id}: a section needs a list or operations`);
    }
  }
  assert.ok(!ids.has('all'), '"all" is reserved for the generated section');
  for (const tab of PRODUCT_TABS) {
    for (const sec of tab.sections) {
      assert.notEqual(sec.id, 'all', `${tab.id}: "all" is the generated section's id`);
    }
  }
});

test('every operation a tab references exists in the catalogue', () => {
  for (const tab of PRODUCT_TABS) {
    const check = (name, where) => {
      const op = findOperation(name);
      assert.ok(op, `${where}: unknown operation ${name}`);
      return op;
    };
    for (const ctx of tab.contexts || []) {
      const op = check(ctx.list, `${tab.id}/context:${ctx.id}`);
      assert.equal(op.method, 'GET', `${tab.id}/context:${ctx.id} must list with GET`);
      assert.equal(typeof ctx.value, 'function');
      assert.equal(typeof ctx.text, 'function');
    }
    for (const sec of tab.sections) {
      if (sec.list) assert.equal(check(sec.list, `${tab.id}/${sec.id}`).method, 'GET', `${tab.id}/${sec.id}: list must be a GET`);
      for (const t of sec.toolbarOps || []) check(t.op, `${tab.id}/${sec.id}/toolbar`);
      for (const r of sec.rowOps || []) {
        check(r.op, `${tab.id}/${sec.id}/row`);
        if (r.params) assert.equal(typeof r.params, 'function');
      }
    }
  }
});

test('sections only require context keys their operations accept', () => {
  for (const tab of PRODUCT_TABS) {
    for (const sec of tab.sections) {
      const ops = [sec.list, ...(sec.toolbarOps || []).map((t) => t.op), ...(sec.rowOps || []).map((r) => r.op)].filter(Boolean).map(findOperation);
      for (const need of sec.needs || []) {
        assert.ok(ops.some((o) => o.params.some((p) => p.name === need) || ((o.body && o.body.fields) || []).some((f) => f.name === need)),
          `${tab.id}/${sec.id}: needs "${need}" but no operation takes it`);
      }
    }
  }
});

test('context keys match what the downstream operations are named', () => {
  for (const tab of PRODUCT_TABS) {
    for (const ctx of tab.contexts || []) {
      for (const key of ctx.keys || []) {
        assert.ok(OPERATIONS.some((o) => o.product === tab.product && o.params.some((p) => p.name === key)),
          `${tab.id}/context:${ctx.id}: key "${key}" is not a parameter of any ${tab.product} operation`);
      }
    }
  }
});

test('the tabs reach every product in the catalogue', () => {
  const covered = new Set(PRODUCT_TABS.map((t) => t.product));
  const products = new Set(OPERATIONS.map((o) => o.product));
  for (const p of products) assert.ok(covered.has(p), 'no product tab for ' + p);
});

test('curated sections wire a solid majority of every product surface', () => {
  for (const tab of PRODUCT_TABS) {
    if (tab.bespoke) continue;   // VPS: covered by the hand-built tabs instead
    const wired = new Set();
    for (const ctx of tab.contexts || []) wired.add(findOperation(ctx.list).name);
    for (const sec of tab.sections) {
      if (sec.list) wired.add(findOperation(sec.list).name);
      for (const t of sec.toolbarOps || []) wired.add(findOperation(t.op).name);
      for (const r of sec.rowOps || []) wired.add(findOperation(r.op).name);
    }
    const total = OPERATIONS.filter((o) => o.product === tab.product).length;
    assert.ok(wired.size / total >= 0.5,
      `${tab.id}: only ${wired.size}/${total} operations have a curated control`);
  }
});

test('curated controls never call an operation the API has superseded', () => {
  for (const tab of PRODUCT_TABS) {
    const names = [...(tab.contexts || []).map((c) => c.list)];
    for (const sec of tab.sections) names.push(sec.list, ...(sec.toolbarOps || []).map((t) => t.op), ...(sec.rowOps || []).map((r) => r.op));
    for (const name of names.filter(Boolean)) {
      const op = findOperation(name);
      assert.ok(!op.replacedBy, `${tab.id}: ${name} is deprecated — wire ${op.replacedBy} instead`);
    }
  }
});

test('the bespoke VPS screens use the live VPS endpoints', () => {
  const renderer = read('renderer.js');
  for (const gone of ['attachPublicKeys', 'listVMPublicKeys']) {
    assert.ok(!renderer.includes(gone), 'renderer still calls the removed ' + gone);
  }
  for (const used of ['listVMSSHKeys', 'addVMSSHKeys', 'removeVMSSHKeys', 'syncFirewall']) {
    assert.ok(renderer.includes(`'${used}'`), 'renderer should call ' + used);
  }
});

test('the bespoke VPS tabs still own the VPS surface', () => {
  const renderer = read('renderer.js');
  for (const view of ['VIEWS.vms', 'VIEWS.firewalls', 'VIEWS.pubkeys', 'VIEWS.dashboard', 'VIEWS.console', 'VIEWS.ops']) {
    assert.ok(renderer.includes(view + ' ='), 'renderer misses ' + view);
  }
  const bespoke = PRODUCT_TABS.filter((t) => t.bespoke).map((t) => t.product);
  assert.deepEqual(bespoke, ['VPS']);
});

test('every catalogued operation is reachable from the UI', () => {
  // Curated controls cover the common paths; anything else is still one click
  // away in its product tab's "All operations" section and in the API Console.
  const withTab = new Set(PRODUCT_TABS.map((t) => t.product));
  for (const op of OPERATIONS) {
    assert.ok(withTab.has(op.product), `${op.name} has no product tab (${op.product})`);
  }
  const renderer = read('renderer.js');
  assert.ok(renderer.includes('VIEWS.console'), 'the API Console runs any operation');
  assert.ok(read('api-ui.js').includes('renderAllOperations'), 'products render their full operation list');
});


/* ------------------------------------------------------------ execution --- */

test('runOperation asks for the operation inputs, then calls it', async () => {
  const { ui, seen } = await runnableUI({ formValues: { virtualMachineId: '42', hostname: 'box.example.com' } });
  await ui.runOperation('vpsSetHostnameV1');
  assert.equal(seen.forms.length, 1);
  assert.deepEqual(seen.forms[0].fields.map((f) => f.name), ['virtualMachineId', 'hostname']);
  assert.equal(seen.forms[0].sub, 'PUT /api/vps/v1/virtual-machines/{virtualMachineId}/hostname');
  assert.deepEqual(seen.calls, [['vpsSetHostnameV1', { virtualMachineId: 42, hostname: 'box.example.com' }]]);
});

test('runOperation hides path parameters the caller already answered', async () => {
  const { ui, seen } = await runnableUI({ formValues: { hostname: 'box' } });
  await ui.runOperation('vpsSetHostnameV1', { prefill: { virtualMachineId: 42 } });
  assert.deepEqual(seen.forms[0].fields.map((f) => f.name), ['hostname'], 'the row id is not asked again');
  assert.deepEqual(seen.calls[0][1], { hostname: 'box', virtualMachineId: 42 });
});

test('runOperation never forwards context keys an operation does not declare', async () => {
  // The Hosting tab broadcasts the selected website (username + domain) to
  // every control in the section; "create website" takes a domain but knows
  // nothing about `username`, and must not receive it in its body.
  const { ui, seen } = await runnableUI({ formValues: { domain: 'new.example.com', order_id: '1' } });
  await ui.runOperation('hostingCreateWebsiteV1', { prefill: { username: 'u1', domain: 'old.example.com' } });
  assert.ok(!('username' in seen.calls[0][1]), 'the account username must not leak into the body');
  assert.equal(seen.calls[0][1].domain, 'new.example.com', 'what the form says wins over the seed');
  assert.deepEqual(seen.forms[0].fields.find((f) => f.name === 'domain').value, 'old.example.com', 'the seed pre-fills the form');
});

test('a mutating operation without inputs asks for confirmation first', async () => {
  const declined = await runnableUI({ confirmed: false });
  await declined.ui.runOperation('vpsResetHostnameV1', { prefill: { virtualMachineId: 7 } });
  assert.equal(declined.seen.confirms.length, 1);
  assert.equal(declined.seen.calls.length, 0, 'declining runs nothing');

  const accepted = await runnableUI({ confirmed: true, apiResult: null });
  await accepted.ui.runOperation('vpsResetHostnameV1', { prefill: { virtualMachineId: 7 } });
  assert.deepEqual(accepted.seen.calls, [['vpsResetHostnameV1', { virtualMachineId: 7 }]]);
  assert.equal(accepted.seen.toasts.length, 1, 'an empty response reports as a toast, not a panel');
});

test('a delete confirms even when it takes form input', async () => {
  const declined = await runnableUI({ formValues: { variant_id: 'var_1' }, confirmed: false });
  await declined.ui.runOperation('ecommerceDeleteAProductVariantV1', { prefill: { store_id: 's1', product_id: 'p1' } });
  assert.equal(declined.seen.forms.length, 1, 'the form is still shown');
  assert.equal(declined.seen.confirms.length, 1, 'and a confirmation follows it');
  assert.equal(declined.seen.calls.length, 0, 'declining runs nothing');

  const accepted = await runnableUI({ formValues: { variant_id: 'var_1' }, confirmed: true });
  await accepted.ui.runOperation('ecommerceDeleteAProductVariantV1', { prefill: { store_id: 's1', product_id: 'p1' } });
  assert.deepEqual(accepted.seen.calls[0][1], { variant_id: 'var_1', store_id: 's1', product_id: 'p1' });
  assert.match(accepted.seen.confirms[0].body, /store_id=s1/, 'the confirmation names the target');
});

test('a create with form input is not double-prompted', async () => {
  const { ui, seen } = await runnableUI({ formValues: { name: 'k', key: 'ssh-ed25519 AAA' } });
  await ui.runOperation('vpsCreatePublicKeyV1');
  assert.equal(seen.confirms.length, 0, 'submitting the form is the confirmation');
  assert.equal(seen.calls.length, 1);
});

test('an optional flag left alone is not sent', async () => {
  // PATCHing a webhook URL must not also send `enabled: false`.
  const op = findOperation('ecommerceUpdateAnEcommerceWebhookV1');
  const enabled = op.body.fields.find((f) => f.name === 'enabled');
  const field = ui.formFieldFor(enabled, undefined);
  assert.equal(field.type, 'select', 'optional booleans are tri-state');
  assert.equal(field.value, '', 'and start as "leave unchanged"');
  const base = { store_id: 's', endpoint_id: 'e', url: 'https://x.test/hook' };
  assert.ok(!('enabled' in ui.coerceValues(op, { ...base, enabled: '' })));
  assert.equal(ui.coerceValues(op, { ...base, enabled: 'false' }).enabled, false);
  assert.equal(ui.coerceValues(op, { ...base, enabled: 'true' }).enabled, true);
  assert.equal(ui.formFieldFor(enabled, false).value, 'false', 'a prefilled value is kept');
});

test('a queued operation is followed to the end of its job', async () => {
  const { ui, seen } = await runnableUI({
    formValues: { version: '8.3' },
    api: (method) => (method === 'waitForJob' ? { id: 'j1', status: 'failed', error: { message: 'boom' } } : { job_id: 'j1' }),
  });
  let refreshed = 0;
  await ui.runOperation('hostingUpdatePHPVersionV2', { prefill: { username: 'u', domain: 'd.test' }, onDone: () => { refreshed++; } });
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(seen.calls.map((c) => c[0]), ['hostingUpdatePHPVersionV2', 'waitForJob']);
  assert.deepEqual(seen.calls[1], ['waitForJob', 'j1']);
  assert.match(seen.toasts[0].body, /Queued/);
  assert.equal(seen.toasts[1].kind, 'err', 'a failed job is reported as a failure');
  assert.match(seen.toasts[1].body, /boom/);
  assert.equal(refreshed, 1, 'the list refreshes once the job has finished');
});

test('a started VPS action is followed until it is final', async () => {
  const { ui, seen } = await runnableUI({
    api: (method) => (method === 'waitForAction' ? { id: 77, name: 'restart', state: 'error' } : { id: 77, name: 'restart', state: 'created' }),
  });
  let refreshed = 0;
  await ui.runOperation('vpsRestartVirtualMachineV1', { prefill: { virtualMachineId: 5 }, onDone: () => { refreshed++; } });
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(seen.calls[1], ['waitForAction', 5, 77]);
  assert.match(seen.toasts[0].body, /action #77 \(created\)/);
  assert.equal(seen.toasts[1].kind, 'err', 'a failed action is reported as a failure');
  assert.equal(refreshed, 1, 'the screen refreshes when the action has ended, not before');
  assert.equal(seen.panels.length, 0, 'the raw action record is not shown as a result panel');
});

test('only an unfinished action record is followed', () => {
  assert.ok(ui.pendingAction({ id: 1, name: 'x', state: 'started' }));
  for (const done of ['success', 'error', 'cancelled']) assert.equal(ui.pendingAction({ id: 1, state: done }), null);
  assert.equal(ui.pendingAction({ id: 0, state: 'created' }), null, 'no id, nothing to poll');
  assert.equal(ui.pendingAction({ message: 'ok' }), null);
  assert.equal(ui.pendingAction(null), null);
});

test('a section editor replaces the generic table with the loaded rows', async () => {
  const { ui, seen } = await runnableUI({ api: () => [{ name: '@', type: 'A', ttl: 300, records: [{ content: '1.2.3.4' }] }] });
  const tab = tabById('dns');
  const sec = tab.sections.find((s) => s.id === 'zone');
  assert.equal(sec.editor, 'dnsZone');
  Object.assign(ui.contextOf('DNS'), { domain: 'example.com' });
  let got = null;
  ui.SectionEditors.dnsZone = (_view, ctx) => { got = ctx; };
  await ui.renderSection(collector(), tab, sec);
  assert.equal(got.rows.length, 1);
  assert.deepEqual(got.params, { domain: 'example.com' });
  assert.equal(seen.tables.length, 0, 'the editor owns the screen');
});

test('a cancelled form runs nothing', async () => {
  const { ui, seen } = await runnableUI({ formValues: null });
  await ui.runOperation('vpsSetHostnameV1');
  assert.equal(seen.calls.length, 0);
});

test('invalid JSON in a form is reported instead of being sent', async () => {
  const { ui, seen } = await runnableUI({ formValues: { domain: 'example.com', zone: '{oops' } });
  await ui.runOperation('dnsUpdateDNSRecordsV1');
  assert.equal(seen.calls.length, 0);
  assert.equal(seen.toasts[0].kind, 'err');
});

test('read results are shown in a panel', async () => {
  const { ui, seen } = await runnableUI({ formValues: { virtualMachineId: '1' }, apiResult: [{ id: 1 }] });
  await ui.runOperation('vpsGetActionsV1');
  assert.equal(seen.panels.length, 1);
});

test('loadCatalog indexes operations by name, operationId and product', async () => {
  const { ui } = await runnableUI();
  assert.equal(ui.Catalog.ops.length, OPERATIONS.length);
  assert.ok(ui.Catalog.byName.has('vpsGetActionsV1'));
  assert.ok(ui.Catalog.byName.has('VPS_getActionsV1'));
  assert.equal(ui.Catalog.byProduct.get('DNS').length, OPERATIONS.filter((o) => o.product === 'DNS').length);
});


/* --------------------------------------------------- descriptors vs spec --- */

const SPEC = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'spec', 'openapi.json'), 'utf8'));

function deref(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 8) return node;
  if (!node.$ref) return node;
  let cur = SPEC;
  for (const part of node.$ref.replace(/^#\//, '').split('/')) cur = cur && cur[part];
  return deref(cur, depth + 1);
}

// itemProperties resolves the fields of one record in an operation's response,
// so a descriptor's row mapper can be checked against what the API really
// sends. Returns null when the shape is not a plain collection of records.
function itemProperties(op) {
  const item = SPEC.paths[op.path] && SPEC.paths[op.path][op.method.toLowerCase()];
  let schema = deref(item && item.responses && item.responses['200']
    && item.responses['200'].content && item.responses['200'].content['application/json']
    && item.responses['200'].content['application/json'].schema);
  if (!schema) return null;
  if (schema.properties && schema.properties.data) schema = deref(schema.properties.data);
  if (!schema || schema.type !== 'array') return null;
  const record = deref(schema.items);
  return record && record.properties ? Object.keys(record.properties) : null;
}

// probeRow runs a descriptor mapper against a recording stand-in row. With
// every field undefined each branch of an `a || b` fallback is taken, so we see
// every field the mapper may read; with every field present we see only the
// preferred one.
function probeRow(fn, present) {
  const read = new Set();
  // Nested reads (`r.details.domain`) resolve against a stand-in of their own,
  // so only the top-level field is recorded — that is the one the response
  // schema can vouch for.
  const anything = new Proxy(function () {}, {
    get: (_t, k) => (k === Symbol.toPrimitive || k === 'toString' ? () => 'x' : anything),
    apply: () => anything,
  });
  const row = new Proxy({}, {
    get(_t, key) {
      if (typeof key !== 'string' || key === 'then') return undefined;
      read.add(key);
      return present ? anything : undefined;
    },
    has() { return true; },
  });
  try { fn(row); } catch { /* a mapper that needs a real row is checked elsewhere */ }
  return [...read];
}

test('row mappers read fields the API actually returns', () => {
  for (const tab of PRODUCT_TABS) {
    for (const sec of tab.sections) {
      if (!sec.list) continue;
      const fields = itemProperties(findOperation(sec.list));
      if (!fields) continue;
      const check = (fn, where) => {
        const preferred = probeRow(fn, true);
        const all = probeRow(fn, false);
        if (!all.length) return;
        assert.ok(all.some((k) => fields.includes(k)),
          `${where}: reads ${all.join('/')} but ${sec.list} returns ${fields.join(', ')}`);
        for (const k of preferred) {
          assert.ok(fields.includes(k),
            `${where}: prefers "${k}", which ${sec.list} does not return (has ${fields.join(', ')})`);
        }
      };
      for (const r of sec.rowOps || []) if (r.params) check(r.params, `${tab.id}/${sec.id}/${r.op}`);
      for (const c of sec.columns || []) {
        if (c.render) check(c.render, `${tab.id}/${sec.id}/column:${c.label}`);
        else if (c.key) {
          assert.ok(fields.includes(c.key),
            `${tab.id}/${sec.id}: column "${c.label}" reads "${c.key}", not returned by ${sec.list} (has ${fields.join(', ')})`);
        }
      }
    }
    for (const ctx of tab.contexts || []) {
      const fields = itemProperties(findOperation(ctx.list));
      if (!fields || ctx.expand) continue;
      for (const [name, fn] of [['value', ctx.value], ['text', ctx.text], ['set', ctx.set]]) {
        if (!fn) continue;
        const preferred = probeRow(fn, true);
        for (const k of preferred) {
          assert.ok(fields.includes(k),
            `${tab.id}/context:${ctx.id}/${name}: prefers "${k}", not returned by ${ctx.list} (has ${fields.join(', ')})`);
        }
      }
    }
  }
});

test('a section can always load its own list', () => {
  // Every path parameter (and required filter) of a section's list operation
  // must come from the tab context, or the screen would greet the user with a
  // "missing required parameter" error instead of data.
  for (const tab of PRODUCT_TABS) {
    for (const sec of tab.sections) {
      if (!sec.list) continue;
      const supplied = new Set([...(sec.needs || []),
        ...Object.keys(typeof sec.params === 'function' ? sec.params({}) : (sec.params || {}))]);
      for (const p of findOperation(sec.list).params) {
        if (p.in === 'path' || p.required) {
          assert.ok(supplied.has(p.name), `${tab.id}/${sec.id}: ${sec.list} needs "${p.name}", which the section never supplies`);
        }
      }
    }
  }
});

test('sections only page endpoints that answer with a collection', () => {
  // listAll unwraps `{data: [...]}`; an endpoint that wraps its array under
  // another key would silently render as an empty screen.
  for (const tab of PRODUCT_TABS) {
    for (const sec of tab.sections) {
      if (!sec.list || sec.all === false) continue;
      assert.equal(findOperation(sec.list).returns, 'collection',
        `${tab.id}/${sec.id}: ${sec.list} does not return a collection — mark the section \`all: false\``);
    }
    for (const ctx of tab.contexts || []) {
      assert.equal(findOperation(ctx.list).returns, 'collection',
        `${tab.id}/context:${ctx.id}: ${ctx.list} does not return a collection`);
    }
  }
});


/* ---------------------------------------------------------- rendering --- */

const tabById = (id) => PRODUCT_TABS.find((t) => t.id === id);

test('a section lists through the catalogue with its context applied', async () => {
  const { ui, seen } = await runnableUI({ api: () => [{ uid: 'c1', command: 'ls', time: '* * * * *' }] });
  const tab = tabById('hosting');
  const sec = tab.sections.find((s) => s.id === 'cron');
  Object.assign(ui.contextOf('Hosting'), { username: 'u1', domain: 'example.com' });
  await ui.renderSection(collector(), tab, sec);
  assert.deepEqual(seen.calls[0], ['listAll', 'hostingListAccountCronJobsV1', { username: 'u1' }]);
  assert.equal(seen.tables.length, 1);
  assert.equal(seen.tables[0].rows.length, 1);
});

test('a section with an unmet context asks for it instead of calling the API', async () => {
  const { ui, seen } = await runnableUI();
  const tab = tabById('mail');
  const sec = tab.sections.find((s) => s.id === 'mailboxes');
  delete ui.contextOf('Mail').orderId;
  await ui.renderSection(collector(), tab, sec);
  assert.equal(seen.calls.length, 0, 'no request without an order selected');
  assert.ok(seen.text.some((t) => /Select a/.test(t)), 'the screen says what to pick');
});

test('a payload that is not a list of records renders as cards, not a table', async () => {
  const { ui, seen } = await runnableUI({ api: () => ({ sales_channels: [{ id: 'sc1', type: 'custom' }] }) });
  const tab = tabById('ecommerce');
  const sec = tab.sections.find((s) => s.id === 'channels');
  Object.assign(ui.contextOf('Ecommerce'), { store_id: 's1' });
  await ui.renderSection(collector(), tab, sec);
  assert.deepEqual(seen.calls[0], ['ecommerceListSalesChannelsV1', { store_id: 's1' }], 'fetched, not paged');
  assert.ok(seen.tables.every((t) => t.rows !== undefined));
  assert.ok(!seen.tables.some((t) => Array.isArray(t.rows) && t.rows.some((r) => typeof r === 'string')));
});

test('a very long list is windowed, and says so', async () => {
  const many = Array.from({ length: 900 }, (_, i) => ({ id: i + 1, domain: `d${i}.example` }));
  const { ui, seen } = await runnableUI({ api: () => many });
  const tab = tabById('hosting');
  await ui.renderSection(collector(), tab, tab.sections.find((s) => s.id === 'websites'));
  assert.equal(seen.tables[0].rows.length, 500);
  assert.ok(seen.text.some((t) => /showing 500 of 900/.test(t)), 'the cap is stated, not silent');
});

test('the product screen offers every operation of its product', async () => {
  const { ui, seen } = await runnableUI({ api: () => [] });
  const tab = tabById('dns');
  const state = ui.contextOf('DNS');
  state._section = 'all';
  await ui.renderProduct(collector(), tab);
  const listed = seen.tables.reduce((n, t) => n + (Array.isArray(t.rows) ? t.rows.length : 0), 0);
  const total = OPERATIONS.filter((o) => o.product === 'DNS').length;
  assert.equal(listed, total, `all ${total} DNS operations are on screen`);
});

test('the product screen loads its context picker before its sections', async () => {
  const { ui, seen } = await runnableUI({ api: () => [{ domain: 'example.com' }] });
  const tab = tabById('dns');
  ui.contextOf('DNS')._section = 'zone';
  await ui.renderProduct(collector(), tab);
  assert.equal(seen.calls[0][1], 'domainsGetDomainListV1', 'the domain list comes first');
  assert.deepEqual(seen.calls[1], ['listAll', 'dnsGetDNSRecordsV1', { domain: 'example.com' }]);
  assert.equal(ui.contextOf('DNS').domain, 'example.com', 'the pick becomes the context');
});

test('the GPU screen lists instances and scopes services to the picked one', async () => {
  const inst = { id: 11, name: 'trainer', status: 'running', pool: { name: 'A100' }, pool_instance: { name: '1x' } };
  const { ui, seen } = await runnableUI({ api: () => [inst] });
  const tab = tabById('gpu');
  const instances = tab.sections.find((s) => s.id === 'instances');
  await ui.renderSection(collector(), tab, instances);
  assert.deepEqual(seen.calls[0], ['listAll', 'gpuGetInstancesV1', {}]);
  for (const r of instances.rowOps) assert.deepEqual(r.params(inst), { instanceId: 11 }, r.op + ' passes the instance id');

  Object.assign(ui.contextOf('GPU'), { instanceId: 11 });
  await ui.renderSection(collector(), tab, tab.sections.find((s) => s.id === 'services'));
  assert.deepEqual(seen.calls[1], ['listAll', 'gpuGetExposedServicesV1', { instanceId: 11 }]);
});

/* -------------------------------------------------------------- wiring --- */

test('the renderer loads the engine and the descriptors before itself', () => {
  const html = read('index.html');
  const order = ['api-ui.js', 'product-views.js', 'dns-editor.js', 'renderer.js'].map((f) => html.indexOf(f));
  assert.ok(order.every((i) => i > 0), 'every renderer script is loaded');
  assert.deepEqual(order.slice().sort((a, b) => a - b), order, 'scripts load in dependency order');
});

test('the preload bridge exposes the catalogue and the dispatcher', () => {
  const preload = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload.js'), 'utf8');
  for (const channel of ['h:call', 'api:catalog', 'config:get', 'ops:list']) {
    assert.ok(preload.includes(channel), 'preload misses channel ' + channel);
  }
  const main = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
  for (const channel of ['h:call', 'api:catalog', 'config:get', 'ops:list']) {
    assert.ok(main.includes(`ipcMain.handle('${channel}'`), 'main misses handler for ' + channel);
  }
});
