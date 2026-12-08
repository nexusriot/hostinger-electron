'use strict';

/* ============================================================================
 * Catalogue-driven UI engine.
 *
 * Every documented Hostinger operation is described in
 * src/api-catalog.js (generated from the OpenAPI document). The main process
 * hands that catalogue to the renderer at boot, and this file turns it into UI:
 * forms are built from an operation's parameters and body fields, results are
 * rendered as tables or key/value cards, and any operation a curated section
 * does not cover is still reachable — with the same generated form — from its
 * product's "All operations" section and from the API Console tab.
 * ==========================================================================*/

const Catalog = { specVersion: '', ops: [], byName: new Map(), byProduct: new Map() };

async function loadCatalog() {
  const data = await call(window.api.catalog());
  Catalog.specVersion = data.specVersion;
  Catalog.ops = data.operations;
  Catalog.byName = new Map();
  Catalog.byProduct = new Map();
  for (const op of Catalog.ops) {
    Catalog.byName.set(op.name, op);
    Catalog.byName.set(op.opId, op);
    if (!Catalog.byProduct.has(op.product)) Catalog.byProduct.set(op.product, []);
    Catalog.byProduct.get(op.product).push(op);
  }
  return Catalog;
}

function op(name) {
  const found = Catalog.byName.get(name);
  if (!found) throw new Error('unknown operation: ' + name);
  return found;
}
function opsOfProduct(product) { return Catalog.byProduct.get(product) || []; }

// describeTarget names what an operation is about to act on, so a confirmation
// says "domain=example.com" rather than just repeating the endpoint.
function describeTarget(o, values) {
  const named = o.params
    .filter((p) => p.in === 'path' && values[p.name] !== undefined && values[p.name] !== '')
    .map((p) => `${p.name}=${values[p.name]}`);
  return named.join(' · ');
}

/* ---------------------------------------------------------------- forms --- */

// labelize turns an API field name into a human label: `data_center_id` →
// `Data center id`, `virtualMachineId` → `Virtual machine id`.
function labelize(name) {
  const spaced = String(name).replace(/[_-]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim().toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function fieldsOf(o) {
  return [...o.params, ...((o.body && o.body.fields) || [])];
}

// formFieldFor maps one catalogue field onto an openForm() field descriptor.
function formFieldFor(f, value) {
  const where = f.in ? f.in : 'body';
  const notes = [f.description, `${where} · ${f.type}`].filter(Boolean).join(' — ');
  const base = { name: f.name, label: labelize(f.name) + (f.required ? ' *' : ''), help: notes };
  if (f.enum) {
    const opts = f.enum.map((e) => ({ value: String(e), label: String(e) }));
    // A list-typed parameter with an enum (`website_types`, `states`, …) takes
    // any number of values, so it gets a checklist rather than a single choice.
    if (f.type === 'array') {
      const picked = Array.isArray(value) ? value.map(String) : (value ? [String(value)] : []);
      return { ...base, type: 'checklist', options: opts, value: picked, help: notes + ' — pick any' };
    }
    if (!f.required) opts.unshift({ value: '', label: '—' });
    return { ...base, type: 'select', options: opts, value: value !== undefined ? String(value) : (f.default !== undefined ? String(f.default) : opts[0].value) };
  }
  if (f.type === 'boolean') {
    // An optional flag has three states: leave it alone, true, false. A plain
    // checkbox would send `false` for every flag the user never touched, and on
    // a PATCH that silently switches things off.
    if (!f.required && f.default === undefined) {
      const picked = value === true || value === 'true' ? 'true' : (value === false || value === 'false' ? 'false' : '');
      return { ...base, type: 'select', value: picked, options: [{ value: '', label: '— leave unchanged —' }, { value: 'true', label: 'yes' }, { value: 'false', label: 'no' }] };
    }
    return { ...base, type: 'checkbox', value: value !== undefined ? !!value : !!f.default };
  }
  if (f.type === 'integer' || f.type === 'number') return { ...base, type: 'number', value: value !== undefined ? value : (f.default !== undefined ? f.default : ''), placeholder: f.example != null ? String(f.example) : '' };
  if (f.type === 'json') {
    const seed = value !== undefined ? value : f.example;
    return { ...base, type: 'textarea', rows: 7, mono: true, help: notes + ' — JSON', value: seed !== undefined ? JSON.stringify(seed, null, 2) : '' };
  }
  if (f.type === 'array') {
    const seed = Array.isArray(value) ? value.join(', ') : (Array.isArray(f.example) ? f.example.join(', ') : '');
    return { ...base, help: notes + ' — comma-separated', value: seed, placeholder: 'a, b, c' };
  }
  if (f.format === 'password') return { ...base, type: 'password', value: value !== undefined ? value : '' };
  return { ...base, value: value !== undefined ? value : '', placeholder: f.example != null && typeof f.example !== 'object' ? String(f.example) : '' };
}

// coerceValues turns the strings a form returns back into the JSON types the
// API expects, dropping optional blanks so they are never sent as empty.
function coerceValues(o, raw) {
  const out = {};
  for (const f of fieldsOf(o)) {
    const v = raw[f.name];
    if (v === undefined) continue;
    if (f.type === 'boolean') {
      if (v === '' || v === null) continue;            // tri-state: left unchanged
      out[f.name] = v === 'false' ? false : !!v;
      continue;
    }
    if (v === null || v === '' || (Array.isArray(v) && !v.length && !f.required)) { if (f.required && !Array.isArray(v)) out[f.name] = v; continue; }
    if (f.type === 'integer' || f.type === 'number') { out[f.name] = Number(v); continue; }
    if (f.type === 'json') {
      try { out[f.name] = JSON.parse(v); }
      catch (e) { throw new Error(`${f.name}: invalid JSON — ${e.message}`); }
      continue;
    }
    if (f.type === 'array') {
      const items = Array.isArray(v) ? v.map(String) : String(v).split(',');
      const cleaned = items.map((x) => x.trim()).filter(Boolean);
      if (cleaned.length || f.required) out[f.name] = cleaned;
      continue;
    }
    out[f.name] = v;
  }
  return out;
}

/* -------------------------------------------------------------- results --- */

const SCALAR = (v) => v == null || ['string', 'number', 'boolean'].includes(typeof v);

// resultNode renders an arbitrary API payload: arrays become tables of their
// scalar columns, objects become key/value cards, everything keeps a raw JSON
// escape hatch.
function resultNode(data) {
  if (data == null) return h('div', { class: 'empty' }, 'No content (the API answered with an empty body).');
  if (Array.isArray(data)) {
    if (!data.length) return h('div', { class: 'empty' }, 'Empty list.');
    if (!data.every((r) => r && typeof r === 'object')) return h('pre', { class: 'rawjson' }, JSON.stringify(data, null, 2));
    const keys = [];
    for (const row of data) for (const [k, v] of Object.entries(row)) if (SCALAR(v) && !keys.includes(k)) keys.push(k);
    const cols = keys.slice(0, 9).map((k) => ({ key: k, label: labelize(k), cls: /id$|_at$|uuid/i.test(k) ? 'mono' : '' }));
    if (!cols.length) return h('pre', { class: 'rawjson' }, JSON.stringify(data, null, 2));
    return h('div', {}, table(data, cols, { onRow: (r) => modalPanel('Item', resultNode(r)) }), rawCard(data.length <= 200 ? { items: data } : { items: data.slice(0, 200) }));
  }
  if (typeof data === 'object') {
    const dl = h('dl', { class: 'kv' });
    let shown = 0;
    for (const [k, v] of Object.entries(data)) {
      if (SCALAR(v)) { dl.append(kv(labelize(k), v == null ? '—' : String(v))); shown++; }
      else if (Array.isArray(v) && v.every(SCALAR)) { dl.append(kv(labelize(k), v.join(', ') || '—')); shown++; }
    }
    const parts = [];
    if (shown) parts.push(h('div', { class: 'card' }, h('h3', {}, 'Fields'), dl));
    for (const [k, v] of Object.entries(data)) {
      if (Array.isArray(v) && v.length && v.every((r) => r && typeof r === 'object')) {
        parts.push(h('div', { class: 'card' }, h('h3', {}, labelize(k)), resultNode(v)));
      }
    }
    parts.push(rawCard(data));
    return h('div', { class: 'detail' }, ...parts.filter(Boolean));
  }
  return h('pre', { class: 'rawjson' }, String(data));
}

/* ------------------------------------------------------------ execution --- */

// runOperation opens the generated form for an operation (when it takes any
// input), runs it, and reports the result. `prefill` seeds fields by name —
// that is how a row's ids flow into the form of a row action.
async function runOperation(name, { prefill = {}, title, confirm, showResult, onDone, submitLabel } = {}) {
  const o = op(name);
  const fields = fieldsOf(o);
  // Only seed values this operation actually declares: a section's context
  // (selected website, order, store…) is broadcast to every control it owns,
  // and an operation that does not take those keys must not receive them.
  const seed = {};
  for (const f of fields) if (prefill[f.name] !== undefined) seed[f.name] = prefill[f.name];
  prefill = seed;
  const hidden = new Set();
  // Fields already answered by the caller and not worth re-asking: path
  // parameters that came from the clicked row.
  for (const f of fields) if (prefill[f.name] !== undefined && f.in === 'path') hidden.add(f.name);
  const asked = fields.filter((f) => !hidden.has(f.name));
  const mutating = o.method !== 'GET';
  const heading = title || o.summary;
  const sub = `${o.method} ${o.path}`;

  let values = {};
  if (asked.length) {
    const raw = await openForm({
      title: heading, sub, wide: true,
      submitLabel: submitLabel || (mutating ? 'Run' : 'Fetch'),
      fields: asked.map((f) => formFieldFor(f, prefill[f.name])),
    });
    if (!raw) return undefined;
    try { values = coerceValues(o, raw); }
    catch (e) { toast('Invalid input', e.message, 'err'); return undefined; }
  }
  for (const [k, v] of Object.entries(prefill)) if (values[k] === undefined) values[k] = v;

  // Deletes always confirm — filling in a form is not the same as agreeing to
  // destroy something. Other mutations confirm only when they take no input,
  // where the click itself would otherwise be the whole interaction.
  const needsConfirm = confirm !== false && (o.method === 'DELETE' || (mutating && !asked.length));
  if (needsConfirm && !(await confirmDialog(heading, confirm || describeTarget(o, values) || sub))) return undefined;

  const data = await tryApi(name, values);
  if (data === undefined) return undefined;
  // 202 Accepted with a job_id: the work is only queued. Follow the job in the
  // background and report how it ended, instead of calling the click "done".
  if (data && typeof data === 'object' && typeof data.job_id === 'string' && data.job_id) {
    toast(heading, `Queued — job ${data.job_id}`, 'ok');
    followJob(heading, data.job_id, onDone);
    return data;
  }
  // A VPS mutation answers with an action that is still running: same idea.
  const vmId = values.virtualMachineId;
  if (o.product === 'VPS' && vmId !== undefined && pendingAction(data)) {
    followAction(heading, vmId, data, onDone);
    return data;
  }
  if (showResult !== false && (o.method === 'GET' || (data && typeof data === 'object' && Object.keys(data).length))) {
    await modalPanel(heading, resultNode(data));
  } else {
    toast(heading, 'Done', 'ok');
  }
  if (onDone) await onDone(data);
  return data;
}

// followJob waits for a queued hosting job and reports its outcome. It never
// blocks the UI: the list refreshes once the job has actually finished.
async function followJob(heading, jobId, onDone) {
  const job = await tryApi('waitForJob', jobId);
  if (!job) return;
  if (job.status === 'succeeded') toast(heading, 'Completed', 'ok');
  else if (job.status === 'failed') toast(heading, 'Failed: ' + ((job.error && job.error.message) || 'no reason given'), 'err');
  else toast(heading, `Still ${job.status || 'running'} — check job ${jobId} later`, '');
  if (onDone) await onDone(job);
}

const ACTION_FINAL = ['success', 'error', 'cancelled'];

// pendingAction recognises a VPS action record that has not finished yet.
function pendingAction(data) {
  const ok = data && typeof data === 'object' && Number.isInteger(data.id) && data.id > 0
    && typeof data.state === 'string' && data.state && !ACTION_FINAL.includes(data.state);
  return ok ? data : null;
}

// followAction announces a started VPS action, waits for it in the background
// and reports how it ended. `onDone` runs once the action is final — that is
// when the VM's state has really changed and a refresh shows something new.
async function followAction(heading, vmId, action, onDone) {
  toast(heading, `Started — action #${action.id} (${action.state})`, 'ok');
  const end = await tryApi('waitForAction', vmId, action.id);
  if (!end) return;
  if (end.timedOut) toast(heading, `Still ${end.state || 'running'} — see the VM's actions log`, '');
  else if (end.state === 'success') toast(heading, 'Completed', 'ok');
  else toast(heading, end.state === 'cancelled' ? 'Cancelled' : 'Failed — see the VM\'s actions log', 'err');
  if (onDone) await onDone(end);
}

// deprecationNote says what to call instead of a deprecated operation.
function deprecationNote(o) {
  if (!o.deprecated) return '';
  return o.replacedBy ? ` (deprecated — use ${o.replacedBy})` : ' (deprecated)';
}

/* ------------------------------------------------------- product screens --- */

// Section descriptors (see product-views.js) are deliberately small:
//   { id, label, list, all, params, needs, columns, detail, detailTitle,
//     toolbarOps, rowOps, note, empty }
// Anything they don't spell out — forms, validation, result rendering — comes
// from the catalogue.

// SectionEditors lets a section replace the generic table with a purpose-built
// screen: `{ editor: 'dnsZone' }` in a descriptor hands the loaded rows to
// SectionEditors.dnsZone(view, { tab, sec, rows, params, refresh }). Editors
// register themselves (see dns-editor.js); without one the table is used.
const SectionEditors = {};

const ProductState = {};   // per-product context values, e.g. { Hosting: {websiteId: 42} }
const MAX_TABLE_ROWS = 500;

function contextOf(product) { return ProductState[product] || (ProductState[product] = {}); }

function sectionParams(sec, product) {
  const ctx = contextOf(product);
  const base = typeof sec.params === 'function' ? sec.params(ctx) : { ...(sec.params || {}) };
  for (const k of sec.needs || []) if (ctx[k] !== undefined) base[k] = ctx[k];
  return base;
}

function missingContext(sec, product) {
  const ctx = contextOf(product);
  return (sec.needs || []).filter((k) => ctx[k] === undefined || ctx[k] === '');
}

async function renderProduct(view, tab) {
  crumb(tab.label, tab.sub || `${opsOfProduct(tab.product).length} API operations`);
  const state = contextOf(tab.product);
  // `all` is a real section — the generated one — not an unknown id to reset.
  const known = state._section === 'all' || tab.sections.some((s) => s.id === state._section);
  if (!known) state._section = (tab.sections[0] && tab.sections[0].id) || 'all';

  const bar = h('div', { class: 'toolbar' });
  const seg = h('div', { class: 'seg' });
  for (const s of tab.sections) {
    seg.append(h('button', { class: s.id === state._section ? 'on' : '', onclick: () => { state._section = s.id; renderTab(); } }, s.label));
  }
  seg.append(h('button', { class: state._section === 'all' ? 'on' : '', onclick: () => { state._section = 'all'; renderTab(); } }, 'All operations'));
  bar.append(seg, h('span', { class: 'spacer' }));

  for (const c of tab.contexts || []) bar.append(await contextPicker(tab.product, c));
  view.append(bar);

  if (state._section === 'all') { await renderAllOperations(view, tab); return; }
  const sec = tab.sections.find((s) => s.id === state._section);
  await renderSection(view, tab, sec);
}

// contextPicker renders the parent-resource selector nested sections need (a
// website for hosting sections, an order for mail sections, a store for
// ecommerce…). Selecting a row merges its `set()` keys into the product's
// context, and every section and generated form downstream reads them.
async function contextPicker(product, c) {
  const state = contextOf(product);
  const params = typeof c.params === 'function' ? c.params(state) : (c.params || {});
  // A nested picker (mailboxes of an order) can only load once its parent has a
  // value; asking early would only produce a "missing path parameter" error.
  const ready = op(c.list).params.every((p) => p.in !== 'path' || (params[p.name] !== undefined && params[p.name] !== ''));
  let rows = ready ? ((await tryApi(c.all === false ? 'request' : 'listAll', c.list, params)) || []) : [];
  if (!Array.isArray(rows)) rows = [];
  if (c.expand) rows = rows.flatMap((r) => c.expand(r) || []);
  const options = rows.map((r) => ({ value: String(c.value(r)), label: String(c.text(r) || c.value(r)), row: r }));

  const apply = (value) => {
    const chosen = options.find((o) => o.value === String(value));
    state['_ctx_' + c.id] = value;
    const set = chosen ? (c.set ? c.set(chosen.row) : { [c.key]: c.numeric ? Number(value) : value }) : {};
    for (const k of c.keys || Object.keys(set)) delete state[k];
    for (const [k, v] of Object.entries(set)) if (v !== undefined && v !== null) state[k] = v;
  };
  const current = state['_ctx_' + c.id];
  if ((current === undefined || !options.some((o) => o.value === String(current))) && options.length) apply(options[0].value);
  else if (!options.length) for (const k of c.keys || []) delete state[k];

  const sel = h('select', { onchange: () => { apply(sel.value); renderTab(); } },
    ...(options.length ? [] : [h('option', { value: '' }, '— none —')]),
    ...options.map((o) => h('option', { value: o.value, selected: String(state['_ctx_' + c.id]) === o.value }, o.label)));
  return h('label', { class: 'ctx' }, h('span', {}, c.label), sel);
}

async function renderSection(view, tab, sec) {
  const missing = missingContext(sec, tab.product);
  if (missing.length) {
    view.append(h('div', { class: 'empty' }, `Select a ${missing.map(labelize).join(' and ')} above first.`));
    return;
  }
  const params = sectionParams(sec, tab.product);
  const refresh = () => renderTab();

  if (sec.toolbarOps && sec.toolbarOps.length) {
    const tb = h('div', { class: 'toolbar' });
    for (const t of sec.toolbarOps) {
      tb.append(h('button', { class: t.primary ? 'primary' : 'sm', title: `${op(t.op).method} ${op(t.op).path}`, onclick: () => runOperation(t.op, { prefill: { ...params, ...(t.prefill || {}) }, showResult: t.showResult, confirm: t.confirm, onDone: refresh }) }, t.label || op(t.op).summary));
    }
    view.append(tb);
  }

  if (sec.note) view.append(h('div', { class: 'toolbar' }, h('span', { class: 'hint' }, sec.note)));

  if (!sec.list) { if (!sec.toolbarOps) view.append(h('div', { class: 'empty' }, 'Use the operations above.')); return; }

  const listOp = op(sec.list);
  const rows = sec.all === false
    ? await tryApi(sec.list, params)
    : await tryApi('listAll', sec.list, params);
  if (rows === undefined) return;

  // Only a list of records makes a table. Some endpoints answer with an object
  // that wraps its arrays (`{sales_channels: [...]}`) or with a list of bare
  // strings; those render as cards instead of a table of character indices.
  if (!Array.isArray(rows) || !rows.every((r) => r && typeof r === 'object' && !Array.isArray(r))) {
    view.append(resultNode(rows));
    return;
  }

  if (sec.editor && SectionEditors[sec.editor]) {
    await SectionEditors[sec.editor](view, { tab, sec, rows, params, refresh });
    return;
  }

  const columns = (sec.columns || defaultColumns(rows)).slice();
  if (sec.rowOps && sec.rowOps.length) {
    columns.push({
      label: '', cls: 'actions', render: (r) => h('div', { class: 'action-grid' }, ...sec.rowOps.map((ra) => h('button', {
        class: ra.danger ? 'sm danger' : 'sm',
        title: `${op(ra.op).method} ${op(ra.op).path}`,
        onclick: (e) => { e.stopPropagation(); runOperation(ra.op, { prefill: { ...params, ...(ra.params ? ra.params(r) : {}) }, showResult: ra.showResult, confirm: ra.confirm, onDone: refresh }); },
      }, ra.label || op(ra.op).summary))),
    });
  }
  // A big account can hold thousands of records; rendering them all at once
  // locks the window up. Show a window of them and say so — never quietly.
  const shown = rows.length > MAX_TABLE_ROWS ? rows.slice(0, MAX_TABLE_ROWS) : rows;
  view.append(table(shown, columns, {
    empty: sec.empty || 'Nothing here yet.',
    onRow: sec.detail ? (r) => modalPanel(sec.detailTitle ? sec.detailTitle(r) : 'Details', resultNode(r)) : undefined,
  }));
  const count = shown.length < rows.length
    ? `showing ${shown.length} of ${rows.length} item(s) — narrow the list with the operation's filters`
    : `${rows.length} item(s)`;
  view.append(h('div', { class: 'toolbar' }, h('span', { class: 'hint' }, `${count} · ${listOp.method} ${listOp.path}`)));
}

// defaultColumns picks readable columns off whatever the API returned when a
// section does not spell them out.
function defaultColumns(rows) {
  const keys = [];
  for (const row of rows) for (const [k, v] of Object.entries(row || {})) if (SCALAR(v) && !keys.includes(k)) keys.push(k);
  return keys.slice(0, 8).map((k) => ({ key: k, label: labelize(k), cls: /id$|uuid|_at$/i.test(k) ? 'mono' : '' }));
}

// renderAllOperations guarantees full reach: every operation of the product,
// grouped by its API tag, each with the generated form. Operations a curated
// section already wires are marked so the list reads as a coverage map.
async function renderAllOperations(view, tab) {
  const wired = new Set();
  for (const s of tab.sections || []) {
    if (s.list) wired.add(s.list);
    for (const t of s.toolbarOps || []) wired.add(t.op);
    for (const r of s.rowOps || []) wired.add(r.op);
  }
  for (const c of tab.contexts || []) wired.add(c.list);

  const ctx = contextOf(tab.product);
  const groups = new Map();
  for (const o of opsOfProduct(tab.product)) {
    if (!groups.has(o.group)) groups.set(o.group, []);
    groups.get(o.group).push(o);
  }
  const grid = h('div', { class: 'detail' });
  for (const [group, list] of groups) {
    const rows = list.map((o) => ({
      op: o,
      method: o.method,
      summary: o.summary + deprecationNote(o),
      path: o.path,
      wired: wired.has(o.name) ? 'in UI' : '',
    }));
    grid.append(h('div', { class: 'card' }, h('h3', {}, `${tab.product} · ${group} — ${list.length}`),
      table(rows, [
        { label: 'Verb', cls: 'mono', render: (r) => h('span', { class: 'verb ' + r.method.toLowerCase() }, r.method) },
        { key: 'summary', label: 'Operation' },
        { label: 'Endpoint', cls: 'mono', render: (r) => pathCell(r.path) },
        { label: '', render: (r) => (r.wired ? h('span', { class: 'tag' }, r.wired) : '') },
        { label: '', cls: 'actions', render: (r) => h('button', { class: r.method === 'GET' ? 'sm' : (r.method === 'DELETE' ? 'sm danger' : 'sm'), onclick: () => runOperation(r.op.name, { prefill: prefillFromContext(r.op, ctx) }) }, 'Run') },
      ])));
  }
  view.append(grid);
}

// pathCell keeps a long endpoint from pushing the action buttons off-screen;
// the full path stays available as a tooltip.
function pathCell(path) { return h('span', { class: 'trunc', title: path }, path); }

// prefillFromContext seeds a generated form from whatever the product tab
// already knows (selected website, domain, VM, …).
function prefillFromContext(o, ctx) {
  const pre = {};
  for (const f of fieldsOf(o)) if (ctx[f.name] !== undefined && ctx[f.name] !== '') pre[f.name] = ctx[f.name];
  return pre;
}
