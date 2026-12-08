'use strict';

/* ============================ DOM + utils ============================ */
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list') { try { e[k] = v; } catch { e.setAttribute(k, v); } }
    else e.setAttribute(k, v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return e;
}
const $ = (s) => document.querySelector(s);
function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }

let busyCount = 0;
function setBusy(on) { busyCount += on ? 1 : -1; if (busyCount < 0) busyCount = 0; $('#busy').classList.toggle('hidden', busyCount === 0); }

// The main process reports the API's rate-limit budget with every reply; the
// top bar shows the latest reading so a heavy session sees a 429 coming.
function noteRate(res) {
  const r = res && res.rate;
  const el = $('#rate');
  if (!el || !r || !(r.limit > 0)) return;
  const left = Math.max(0, r.remaining);
  el.textContent = `API ${left}/${r.limit}`;
  el.className = 'rate ' + (left <= Math.max(5, Math.floor(r.limit / 10)) ? 'low' : (left <= r.limit / 3 ? 'warn' : 'ok'));
  el.title = `${left} of ${r.limit} requests left this minute, as of ${new Date(r.at).toLocaleTimeString()}. `
    + (el.className.endsWith('low') ? 'Long lists are being paced to stay under the limit.' : 'The budget refills every minute.');
}

async function apiCall(method, ...args) {
  setBusy(true);
  try {
    const res = await window.api.call(method, ...args);
    noteRate(res);
    if (!res || res.ok === false) { const msg = (res && res.error) || 'request failed'; toast('Error', msg, 'err'); throw new Error(msg); }
    return res.data;
  } finally { setBusy(false); }
}
async function tryApi(method, ...args) { try { return await apiCall(method, ...args); } catch { return undefined; } }

// quietApi is tryApi without the error toast: the dashboard asks every product
// for a count, and a token that simply has no Reach or ecommerce plan answers
// 403/404 for those — expected, not worth six red toasts on every visit.
async function quietApi(method, ...args) {
  setBusy(true);
  try {
    const res = await window.api.call(method, ...args);
    noteRate(res);
    return res && res.ok !== false ? res.data : undefined;
  } catch { return undefined; } finally { setBusy(false); }
}
async function call(promise) {
  setBusy(true);
  try { const res = await promise; if (!res || res.ok === false) { toast('Error', (res && res.error) || 'failed', 'err'); throw new Error('failed'); } return res.data; }
  finally { setBusy(false); }
}

function toast(title, body, kind = '') {
  const node = h('div', { class: 'toast ' + kind }, h('div', { class: 't-title' }, title), body ? h('div', { class: 't-body' }, body) : null);
  $('#toast-root').append(node);
  setTimeout(() => { node.style.opacity = '0'; setTimeout(() => node.remove(), 250); }, kind === 'err' ? 6000 : 3200);
}

// closeModal removes one dialog — the given one, or the topmost. Panels stack
// (a result table can open a row detail), so closing one must not wipe the
// dialog underneath it.
function closeModal(node) {
  const root = $('#modal-root');
  const target = node && node.parentNode === root ? node : root.lastElementChild;
  if (target) target.remove();
}
function confirmDialog(title, body, { okLabel = 'Confirm', danger = true } = {}) {
  return new Promise((resolve) => {
    const done = (v) => { closeModal(backdrop); resolve(v); };
    const backdrop = h('div', { class: 'modal-backdrop', onclick: (e) => { if (e.target.classList.contains('modal-backdrop')) done(false); } },
      h('div', { class: 'modal' },
        h('div', { class: 'modal-head' }, title),
        body ? h('div', { class: 'modal-body' }, h('div', {}, body)) : null,
        h('div', { class: 'modal-foot' },
          h('button', { class: 'ghost', onclick: () => done(false) }, 'Cancel'),
          h('button', { class: danger ? 'danger' : 'primary', onclick: () => done(true) }, okLabel))));
    $('#modal-root').append(backdrop);
  });
}

function openForm({ title, sub, fields, submitLabel = 'Save', wide = false }) {
  return new Promise((resolve) => {
    const inputs = {};
    let backdrop = null;
    const done = (v) => { closeModal(backdrop); resolve(v); };
    const body = h('div', { class: 'modal-body' });
    for (const f of fields) {
      let input;
      if (f.type === 'textarea') { input = h('textarea', { class: 'mono', rows: f.rows || 3, placeholder: f.placeholder || '' }); input.value = f.value || ''; }
      else if (f.type === 'checkbox') { input = h('input', { type: 'checkbox' }); input.checked = !!f.value; }
      else if (f.type === 'select') { input = h('select', {}, ...(f.options || []).map((o) => h('option', { value: o.value, selected: o.value === f.value }, o.label))); }
      else if (f.type === 'checklist') {
        const set = new Set((f.value || []).map(String));
        input = h('div', { class: 'picker' });
        for (const o of (f.options || [])) {
          const cb = h('input', { type: 'checkbox' }); cb.checked = set.has(String(o.value));
          cb.addEventListener('change', () => { cb.checked ? set.add(String(o.value)) : set.delete(String(o.value)); });
          input.append(h('label', { class: 'pick' }, cb, h('span', {}, o.label)));
        }
        input._checklistSet = set;
      } else { input = h('input', { type: f.type || 'text', class: f.mono ? 'mono' : '', placeholder: f.placeholder || '' }); input.value = f.value != null ? f.value : ''; }
      inputs[f.name] = input;
      body.append(f.type === 'checkbox'
        ? h('div', { class: 'field' }, h('div', { class: 'checkrow' }, input, h('label', {}, f.label)), f.help && h('div', { class: 'help' }, f.help))
        : h('div', { class: 'field' }, h('label', {}, f.label), input, f.help && h('div', { class: 'help' }, f.help)));
    }
    const collect = () => {
      const out = {};
      for (const f of fields) {
        const i = inputs[f.name];
        if (f.type === 'checkbox') out[f.name] = i.checked;
        else if (f.type === 'number') out[f.name] = i.value.trim() === '' ? null : Number(i.value);
        else if (f.type === 'checklist') out[f.name] = (f.options || []).filter((o) => i._checklistSet.has(String(o.value))).map((o) => o.value);
        else out[f.name] = i.value;
      }
      return out;
    };
    const submit = () => done(collect());
    body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA' && e.target.type !== 'checkbox') { e.preventDefault(); submit(); } });
    backdrop = h('div', { class: 'modal-backdrop', onclick: (e) => { if (e.target.classList.contains('modal-backdrop')) done(null); } },
      h('div', { class: 'modal' + (wide ? ' wide' : '') },
        h('div', { class: 'modal-head' }, title, sub && h('span', { class: 'sub' }, sub)),
        body,
        h('div', { class: 'modal-foot' },
          h('button', { class: 'ghost', onclick: () => done(null) }, 'Cancel'),
          h('button', { class: 'primary', onclick: submit }, submitLabel))));
    $('#modal-root').append(backdrop);
    const first = body.querySelector('input,textarea,select'); if (first) first.focus();
  });
}

function modalPanel(title, contentNode, { wide = true } = {}) {
  return new Promise((resolve) => {
    const done = () => { closeModal(backdrop); resolve(); };
    const backdrop = h('div', { class: 'modal-backdrop', onclick: (e) => { if (e.target.classList.contains('modal-backdrop')) done(); } },
      h('div', { class: 'modal' + (wide ? ' wide' : '') },
        h('div', { class: 'modal-head' }, title),
        h('div', { class: 'modal-body' }, contentNode),
        h('div', { class: 'modal-foot' }, h('button', { class: 'primary', onclick: done }, 'Close'))));
    $('#modal-root').append(backdrop);
  });
}

/* ============================ table ============================ */
function table(rows, columns, { onRow, empty = 'No items.' } = {}) {
  if (!rows || rows.length === 0) return h('div', { class: 'empty' }, empty);
  const thead = h('thead', {}, h('tr', {}, ...columns.map((c) => h('th', { class: c.cls }, c.label))));
  const tbody = h('tbody', {});
  for (const row of rows) {
    const tr = h('tr', { class: onRow ? 'selectable' : '' });
    for (const c of columns) {
      const val = c.render ? c.render(row) : row[c.key];
      const td = h('td', { class: c.cls });
      if (val && val.nodeType) td.append(val); else td.textContent = val == null ? '' : String(val);
      tr.append(td);
    }
    if (onRow) tr.addEventListener('click', (e) => { if (e.target.tagName !== 'BUTTON') onRow(row); });
    tbody.append(tr);
  }
  return h('div', { class: 'table-wrap' }, h('table', {}, thead, tbody));
}
function statusCell(s) { const v = (s || '').toLowerCase(); return h('span', { class: 'status ' + v }, s || '—'); }
function fmtTime(s) { if (!s) return '—'; return String(s).replace('T', ' ').slice(0, 19); }
function fmtBytes(n) { n = Number(n) || 0; if (!n) return '—'; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; } return n.toFixed(1) + ' ' + u[i]; }
function fmtMB(mb) { mb = Number(mb) || 0; if (!mb) return '—'; return mb >= 1024 ? (mb / 1024).toFixed(mb % 1024 ? 1 : 0) + ' GB' : mb + ' MB'; }
function fmtMoneyCents(c, cur) { return ((Number(c) || 0) / 100).toFixed(2) + (cur ? ' ' + cur : ''); }
function kv(k, v) { return h('div', { style: 'display:contents' }, h('dt', {}, k), h('dd', {}, v == null || v === '' ? '—' : (v.nodeType ? v : String(v)))); }
function rawCard(raw) {
  if (!raw || !Object.keys(raw).length) return null;
  const pre = h('pre', { class: 'rawjson hidden' }, JSON.stringify(raw, null, 2));
  return h('div', { class: 'card' }, h('h3', {}, 'Raw'), h('span', { class: 'back-link', onclick: () => pre.classList.toggle('hidden') }, 'toggle raw API fields'), pre);
}
function mergeRow(row, fetched) {
  const out = { ...(fetched || {}) };
  for (const [k, v] of Object.entries(row || {})) {
    if (v == null || v === '' || v === 0) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    out[k] = v;
  }
  if (fetched && fetched.raw && Object.keys(fetched.raw).length) out.raw = fetched.raw;
  else if (row && row.raw) out.raw = row.raw;
  return out;
}

function infoCard(title, pairs) { const dl = h('dl', { class: 'kv' }); for (const [k, v] of pairs) dl.append(kv(k, v)); return h('div', { class: 'card' }, h('h3', {}, title), dl); }
function actionsCard(title, buttons) { return h('div', { class: 'card' }, h('h3', {}, title), h('div', { class: 'action-grid' }, ...buttons.filter(Boolean))); }
function btn(label, onclick, cls = 'sm') { return h('button', { class: cls, onclick }, label); }
// action builds a click handler for one API call. `after` runs as soon as the
// call is accepted. When the call starts a VPS action (`vm` names the machine)
// the action is followed to its end and `done` runs then — that is the moment
// the VM has actually changed.
function action(method, args, { confirm, okMsg, after, vm, done } = {}) {
  return async () => {
    if (confirm && !(await confirmDialog(confirm.title, confirm.body))) return;
    settle(await tryApi(method, ...args), { okMsg, after, vm, done });
  };
}
// settle reports the outcome of a call that may have started a VPS action.
// Returns false when the call itself failed (tryApi already said why).
function settle(res, { okMsg, body, after, vm, done } = {}) {
  if (res === undefined) return false;
  const act = vm !== undefined ? pendingAction(res) : null;
  if (act) followAction(okMsg || 'Action', vm, act, done);
  else { toast(okMsg || 'Done', body || null, 'ok'); if (done) done(); }
  if (after) after();
  return true;
}

/* ============================ app shell ============================ */
const App = { cfg: null, tab: 'dashboard', detail: null };
// The VPS tabs are hand-built (they carry the metrics charts, SSH helper and
// action polling); every other product tab is generated from PRODUCT_TABS by
// the catalogue-driven engine in api-ui.js.
const TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: '◧' },
  { id: 'vms', label: 'Virtual Machines', icon: '🖥' },
  { id: 'firewalls', label: 'Firewalls', icon: '🛡' },
  { id: 'pubkeys', label: 'Public Keys', icon: '🔑' },
  ...PRODUCT_TABS.map((t) => ({ id: t.id, label: t.label, icon: t.icon })),
  { id: 'console', label: 'API Console', icon: '⌨' },
  { id: 'ops', label: 'Ops log', icon: '📜' },
];
function renderSidebar() {
  const ul = clear($('#tablist'));
  for (const t of TABS) ul.append(h('li', { class: t.id === App.tab ? 'active' : '', onclick: () => switchTab(t.id) }, h('span', {}, t.icon), h('span', {}, t.label)));
}
function crumb(main, sub) { const c = clear($('#crumb')); c.append(h('span', {}, main)); if (sub) c.append(h('span', { class: 'sub' }, '— ' + sub)); }
function switchTab(id) { App.tab = id; renderSidebar(); renderTab(); }
function backLink(toTab) { return h('div', { class: 'back-link', onclick: () => switchTab(toTab) }, '← back'); }

const VIEWS = {};
for (const tab of PRODUCT_TABS) VIEWS[tab.id] = (view) => renderProduct(view, tab);

// Renders are asynchronous, and a second one can start (tab click, Ctrl+R, a
// mutation's refresh) while the first is still awaiting the API. Each render
// builds into its own detached node and only swaps it in if it is still the
// newest, so a slow render can never interleave its rows with a newer one.
let renderToken = 0;
async function renderTab() {
  const token = ++renderToken;
  App.detail = null;
  const stage = h('section', {});
  if (!App.cfg.tokenSet) stage.append(tokenBanner());
  const fn = VIEWS[App.tab];
  if (fn) { try { await fn(stage); } catch (e) { stage.append(h('div', { class: 'empty' }, 'Failed: ' + e.message)); } }
  if (token !== renderToken) return;
  const view = clear($('#view'));
  while (stage.firstChild) view.append(stage.firstChild);
}
function tokenBanner() {
  return h('div', { class: 'banner' }, 'No Hostinger API token configured. ',
    h('a', { onclick: openSettings }, 'Open Settings'), ' to add one (or set HOSTINGER_TOKEN).');
}

/* ============================ DASHBOARD ============================ */
VIEWS.dashboard = async function (view) {
  crumb('Dashboard', `Hostinger API ${Catalog.specVersion} · ${Catalog.ops.length} operations`);
  const [vms, fws, keys, subs, sites, domains, wp, mail, stores] = await Promise.all([
    quietApi('listVMs'), quietApi('listFirewalls'), quietApi('listPublicKeys'), quietApi('listSubscriptions'),
    quietApi('listAll', 'hostingListWebsitesV1'), quietApi('listAll', 'domainsGetDomainListV1'),
    quietApi('listAll', 'hostingListWordPressInstallationsV1'), quietApi('listAll', 'mailListOrdersV1'),
    quietApi('listAll', 'ecommerceGetStoresV1'),
  ]);
  const n = (a) => (Array.isArray(a) ? a.length : '—');
  const running = Array.isArray(vms) ? vms.filter((v) => v.state === 'running').length : '—';
  const jump = (tab, label) => h('span', { class: 'back-link', onclick: () => switchTab(tab) }, label);
  view.append(h('div', { class: 'detail' },
    infoCard('VPS', [
      ['Virtual machines', n(vms)], ['Running', running], ['Firewall groups', n(fws)], ['Public keys', n(keys)]]),
    infoCard('Web', [
      ['Websites', n(sites)], ['WordPress installations', n(wp)], ['Domains', n(domains)],
      ['Email orders', n(mail)], ['Stores', n(stores)]]),
    infoCard('Account', [['Subscriptions', n(subs)], ['API surface', `${Catalog.ops.length} operations across ${Catalog.byProduct.size} products`]]),
    h('div', { class: 'card' }, h('h3', {}, 'Jump to'),
      h('div', { class: 'action-grid' },
        ...PRODUCT_TABS.map((t) => btn(t.label, () => switchTab(t.id))),
        btn('API Console', () => switchTab('console'))))));
};

/* ============================ API CONSOLE ============================ */
const ConsoleState = { q: '', product: '', method: '' };

VIEWS.console = async function (view) {
  crumb('API Console', `every documented operation · spec ${Catalog.specVersion}`);
  const products = [...Catalog.byProduct.keys()].sort();
  const list = h('div', {});

  const draw = () => {
    clear(list);
    const q = ConsoleState.q.trim().toLowerCase();
    const rows = Catalog.ops.filter((o) => {
      if (ConsoleState.product && o.product !== ConsoleState.product) return false;
      if (ConsoleState.method && o.method !== ConsoleState.method) return false;
      if (!q) return true;
      return (o.name + ' ' + o.opId + ' ' + o.path + ' ' + o.summary + ' ' + o.tag).toLowerCase().includes(q);
    });
    list.append(table(rows, [
      { label: 'Verb', cls: 'mono', render: (o) => h('span', { class: 'verb ' + o.method.toLowerCase() }, o.method) },
      { key: 'tag', label: 'Product' },
      { label: 'Operation', render: (o) => h('div', {}, h('div', {}, o.summary + deprecationNote(o)), h('div', { class: 'help mono' }, o.name)) },
      { label: 'Endpoint', cls: 'mono', render: (o) => pathCell(o.path) },
      { label: '', cls: 'actions', render: (o) => h('div', { class: 'action-grid' },
        h('button', { class: o.method === 'DELETE' ? 'sm danger' : 'sm', onclick: () => runOperation(o.name) }, 'Run'),
        h('button', { class: 'sm', onclick: () => modalPanel(o.summary, operationDocNode(o)) }, 'Docs')) },
    ], { empty: 'No operation matches that filter.' }));
    list.append(h('div', { class: 'toolbar' }, h('span', { class: 'hint' }, `${rows.length} of ${Catalog.ops.length} operations`)));
  };

  const search = h('input', { type: 'search', placeholder: 'Search name, path, summary…', value: ConsoleState.q });
  search.addEventListener('input', () => { ConsoleState.q = search.value; draw(); });
  const prodSel = h('select', { onchange: () => { ConsoleState.product = prodSel.value; draw(); } },
    h('option', { value: '' }, 'All products'), ...products.map((p) => h('option', { value: p, selected: p === ConsoleState.product }, p)));
  const methSel = h('select', { onchange: () => { ConsoleState.method = methSel.value; draw(); } },
    h('option', { value: '' }, 'All verbs'), ...['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => h('option', { value: m, selected: m === ConsoleState.method }, m)));

  view.append(h('div', { class: 'toolbar' }, search, prodSel, methSel, h('span', { class: 'spacer' }),
    h('span', { class: 'hint' }, 'Runs against your real account — read-only verbs are safe to explore.')));
  view.append(list);
  draw();
};

// operationDocNode renders the catalogue entry for one operation: what it does,
// what it takes, and the exact call the client will make.
function operationDocNode(o) {
  const params = o.params.filter((p) => p.in === 'path' || p.in === 'query');
  const body = (o.body && o.body.fields) || [];
  const rows = [...params.map((p) => ({ ...p, where: p.in })), ...body.map((f) => ({ ...f, where: 'body' }))];
  return h('div', { class: 'detail' },
    infoCard(o.summary, [
      ['Endpoint', `${o.method} ${o.path}`], ['Client method', o.name], ['operationId', o.opId],
      ['Product', o.tag], ['Returns', `${o.status || 200} · ${o.returns}`], ['Paginated', o.paged ? 'yes (page)' : 'no'],
      ['Deprecated', o.deprecated ? (o.replacedBy ? 'yes — use ' + o.replacedBy : 'yes') : 'no'], ['Description', o.description || '—']]),
    h('div', { class: 'card' }, h('h3', {}, 'Parameters'),
      table(rows, [
        { key: 'name', label: 'Name', cls: 'mono' }, { key: 'where', label: 'In' }, { key: 'type', label: 'Type' },
        { label: 'Required', render: (f) => (f.required ? 'yes' : '—') },
        { label: 'Notes', render: (f) => [f.description, f.enum ? 'one of: ' + f.enum.join(', ') : ''].filter(Boolean).join(' — ') },
      ], { empty: 'Takes no parameters.' })),
    h('div', { class: 'card' }, h('h3', {}, 'Call'),
      h('pre', { class: 'rawjson' }, `await window.api.call('${o.name}', ${JSON.stringify(exampleCall(o), null, 2)});`)));
}

function exampleCall(o) {
  const out = {};
  for (const f of [...o.params, ...((o.body && o.body.fields) || [])]) {
    if (!f.required) continue;
    out[f.name] = f.example !== undefined ? f.example : (f.type === 'integer' || f.type === 'number' ? 0 : '');
  }
  return out;
}

/* ============================ VIRTUAL MACHINES ============================ */
VIEWS.vms = (view) => {
  crumb('Virtual Machines');
  return apiCall('listVMs').then((rows) => {
    view.append(h('div', { class: 'toolbar' }, h('span', { class: 'hint' }, 'Click a VM for details, power & lifecycle actions')));
    view.append(table(rows, [
      { key: 'id', label: 'ID', cls: 'mono' },
      { key: 'hostname', label: 'Hostname' },
      { label: 'State', render: (r) => statusCell(r.state) },
      { key: 'ip', label: 'IPv4', cls: 'mono' },
      { key: 'plan', label: 'Plan' },
      { label: 'vCPU', cls: 'num', render: (r) => r.vcpu || '—' },
      { label: 'RAM', cls: 'num', render: (r) => fmtMB(r.ramMB) },
      { label: 'Region', render: (r) => r.region || r.dataCenterID || '—' },
    ], { onRow: (r) => vmDetails(r.id, r), empty: 'No virtual machines.' }));
  });
};

async function vmDetails(id, row) {
  const token = ++renderToken;
  const v = mergeRow(row, await apiCall('getVM', id));
  if (token !== renderToken) return;   // the user moved on while this was loading
  const view = clear($('#view')); crumb('VM', id);
  App.detail = 'vm:' + id;
  // An action can finish minutes later; only redraw if this VM is still on screen.
  const refresh = () => { if (App.detail === 'vm:' + id) vmDetails(id, row); };
  const ptrID = (v.ipv4 && v.ipv4[0] && v.ipv4[0].id) || 0;

  view.append(backLink('vms'),
    h('div', { class: 'detail' },
      infoCard(v.hostname || ('VM ' + id), [
        ['ID', v.id], ['State', statusCell(v.state)], ['IPv4', (v.ipv4 || []).map((x) => x.address).join(', ') || v.ip],
        ['IPv6', (v.ipv6 || []).map((x) => x.address).join(', ')], ['Plan', v.plan],
        ['vCPU', v.vcpu], ['RAM', fmtMB(v.ramMB)], ['Disk', fmtMB(v.diskMB)], ['Bandwidth', fmtMB(v.bandwidthMB)],
        ['Template', v.template || v.templateID], ['Region', v.region || v.dataCenterID],
        ['Nameservers', [v.ns1, v.ns2].filter(Boolean).join(', ')], ['Created', fmtTime(v.createdAt)]]),
      actionsCard('Power', [
        btn('Start', action('startVM', [id], { vm: id, okMsg: 'Starting', done: refresh })),
        btn('Stop', action('stopVM', [id], { vm: id, confirm: { title: 'Stop VM?', body: id }, okMsg: 'Stopping', done: refresh })),
        btn('Restart', action('restartVM', [id], { vm: id, confirm: { title: 'Restart VM?', body: id }, okMsg: 'Restarting', done: refresh })),
        btn('Start recovery', async () => { const f = await openForm({ title: 'Start recovery mode', sub: id, submitLabel: 'Start', fields: [{ name: 'pw', label: 'Temporary root password', type: 'password' }] }); if (f) settle(await tryApi('startRecovery', id, f.pw), { okMsg: 'Start recovery', vm: id, done: refresh }); }),
        btn('Stop recovery', action('stopRecovery', [id], { vm: id, okMsg: 'Leaving recovery', done: refresh })),
      ]),
      actionsCard('Manage', [
        btn('Set hostname', async () => { const f = await openForm({ title: 'Set hostname', fields: [{ name: 'h', label: 'Hostname', value: v.hostname }] }); if (f) settle(await tryApi('setHostname', id, f.h), { okMsg: 'Set hostname', vm: id, done: refresh }); }),
        btn('Reset hostname', action('resetHostname', [id], { vm: id, confirm: { title: 'Reset hostname?', body: id }, okMsg: 'Hostname reset', done: refresh })),
        btn('Set root password', async () => { const f = await openForm({ title: 'Set root password', fields: [{ name: 'p', label: 'New root password', type: 'password' }] }); if (f) settle(await tryApi('setRootPassword', id, f.p), { okMsg: 'Set root password', vm: id }); }),
        btn('Nameservers', async () => { const f = await openForm({ title: 'Update nameservers', submitLabel: 'Save', fields: [{ name: 'ns1', label: 'NS1', value: v.ns1 }, { name: 'ns2', label: 'NS2', value: v.ns2 }, { name: 'ns3', label: 'NS3 (optional)' }] }); if (f) settle(await tryApi('updateNameservers', id, f.ns1, f.ns2, f.ns3), { okMsg: 'Update nameservers', vm: id, done: refresh }); }),
        btn('Set PTR', async () => { if (!ptrID) { toast('No IPv4 address ID', null); return; } const f = await openForm({ title: 'Set reverse DNS (PTR)', sub: (v.ipv4[0] && v.ipv4[0].address) || '', fields: [{ name: 'domain', label: 'Domain' }] }); if (f && (await tryApi('setPTR', id, ptrID, f.domain)) !== undefined) toast('PTR set', null, 'ok'); }),
        btn('Delete PTR', async () => { if (!ptrID) { toast('No IPv4 address ID', null); return; } if (!(await confirmDialog('Delete PTR?', (v.ipv4[0] && v.ipv4[0].address) || ''))) return; if ((await tryApi('deletePTR', id, ptrID)) !== undefined) toast('PTR deleted', null, 'ok'); }),
        btn('Recreate OS', () => recreateModal(id, refresh)),
      ]),
      actionsCard('Data', [
        btn('Snapshot', () => snapshotModal(id)),
        btn('Backups', () => backupsModal(id)),
        btn('Metrics', () => metricsModal(id, v.hostname)),
        btn('SSH keys', () => vmKeysModal(id)),
        btn('Docker', () => dockerModal(id, v.hostname)),
        btn('Actions log', async () => { const rows = (await tryApi('listActions', id)) || []; modalPanel('Actions — ' + id, table(rows, [{ key: 'id', label: 'ID', cls: 'mono' }, { key: 'name', label: 'Name' }, { label: 'State', render: (r) => statusCell(r.state) }, { label: 'Created', cls: 'mono', render: (r) => fmtTime(r.createdAt) }, { label: 'Updated', cls: 'mono', render: (r) => fmtTime(r.updatedAt) }], { empty: 'No actions.' })); }),
        sshButton(id, v.ip),
      ]),
      rawCard(v.raw)));
}

function sshButton(vmID, host) {
  return btn('Copy SSH cmd', async () => {
    if (!host) { toast('No IP/host', null); return; }
    const cmd = await call(window.api.ssh.command(vmID, host));
    window.api.util.copy(cmd); toast('Copied SSH command', cmd, 'ok');
  });
}

async function recreateModal(id, after) {
  const tpls = (await tryApi('listTemplates')) || [];
  const f = await openForm({ title: 'Recreate VM (reinstall OS)', sub: id + ' — DESTROYS all data', submitLabel: 'Recreate',
    fields: [
      { name: 'tpl', label: 'OS template', type: tpls.length ? 'select' : 'number', options: tpls.map((t) => ({ value: String(t.id), label: `${t.name} (${t.id})` })) },
      { name: 'pw', label: 'Root password (optional)', type: 'password' },
      { name: 'keys', label: 'Root SSH keys (optional, one per line)', type: 'textarea', rows: 3, placeholder: 'ssh-ed25519 AAAA… user@host' },
    ] });
  if (!f) return;
  if (!(await confirmDialog('Recreate VM?', 'ALL data on ' + id + ' will be lost.'))) return;
  settle(await tryApi('recreateVM', id, Number(f.tpl), f.pw, splitLines(f.keys)), { okMsg: 'Recreate VM', vm: id, done: after });
}

async function snapshotModal(id) {
  const snap = await tryApi('getSnapshot', id); // null if none
  const body = h('div', {});
  if (snap && snap.id) {
    body.append(infoCard('Current snapshot', [['ID', snap.id], ['Created', fmtTime(snap.createdAt)], ['Expires', fmtTime(snap.expiresAt)], ['Restore (s)', snap.restoreSeconds]]),
      h('div', { class: 'toolbar' },
        btn('Restore', action('restoreSnapshot', [id], { vm: id, confirm: { title: 'Restore snapshot?', body: 'Reverts the VM to this snapshot.' }, okMsg: 'Restoring', after: closeModal })),
        btn('Delete', async () => { if (!(await confirmDialog('Delete snapshot?', id))) return; if ((await tryApi('deleteSnapshot', id)) !== undefined) { toast('Deleted', null, 'ok'); closeModal(); } }, 'sm danger'),
        btn('Recreate (overwrite)', action('createSnapshot', [id], { vm: id, confirm: { title: 'Overwrite snapshot?', body: 'Replaces the existing snapshot.' }, okMsg: 'Snapshot started', after: closeModal }))));
  } else {
    body.append(h('div', { class: 'empty' }, 'No snapshot exists for this VM.'),
      h('div', { class: 'toolbar' }, h('button', { class: 'primary', onclick: action('createSnapshot', [id], { vm: id, okMsg: 'Snapshot started', after: closeModal }) }, '+ Create snapshot')));
  }
  modalPanel('Snapshot — ' + id, body);
}

async function backupsModal(id) {
  const rows = (await tryApi('listBackups', id)) || [];
  modalPanel('Backups — ' + id, table(rows, [
    { key: 'id', label: 'ID', cls: 'mono' },
    { label: 'Size', cls: 'num', render: (r) => fmtBytes((r.sizeKB || 0) * 1024) },
    { key: 'location', label: 'Location' },
    { label: 'Created', cls: 'mono', render: (r) => fmtTime(r.createdAt) },
    { label: '', cls: 'actions', render: (r) => btn('Restore', action('restoreBackup', [id, r.id], { vm: id, confirm: { title: 'Restore backup?', body: 'Overwrites current VM state with backup #' + r.id }, okMsg: 'Restoring', after: closeModal })) },
  ], { empty: 'No backups.' }));
}

const METRIC_PERIODS = [['daily', 'Last 24 h'], ['weekly', 'Last 7 days'], ['monthly', 'Last 30 days'], ['6months', 'Last 6 months']];

// sparkline draws one metric series as an inline SVG polyline.
function sparkline(series) {
  const pts = (series || []).filter((p) => Number.isFinite(p.v));
  if (pts.length < 2) return h('span', { class: 'hint' }, 'not enough samples');
  const W = 260, H = 36;
  const max = Math.max(...pts.map((p) => p.v)), min = Math.min(...pts.map((p) => p.v));
  const span = max - min || 1;
  const d = pts.map((p, i) => `${((i / (pts.length - 1)) * W).toFixed(1)},${(H - 2 - ((p.v - min) / span) * (H - 4)).toFixed(1)}`).join(' ');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H);
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  line.setAttribute('points', d); line.setAttribute('fill', 'none'); line.setAttribute('stroke', 'currentColor'); line.setAttribute('stroke-width', '1.5');
  svg.append(line);
  return svg;
}

async function metricsModal(id, host) {
  const body = h('div', {});
  const load = async (period) => {
    clear(body).append(h('div', { class: 'toolbar' }, h('div', { class: 'seg' },
      ...METRIC_PERIODS.map(([p, label]) => h('button', { class: p === period ? 'on' : '', onclick: () => load(p) }, label)))));
    const m = await tryApi('getMetrics', id, period);
    if (!m || !m.samples) { body.append(h('div', { class: 'empty' }, 'No metrics for this period.')); return; }
    body.append(
      infoCard(`Latest sample · ${m.resolution || '—'} resolution · ${m.samples} points`, [
        ['CPU', `${(m.cpuPercent || 0).toFixed(1)} % avg · ${(m.cpuMaxPercent || 0).toFixed(1)} % peak`],
        ['CPU throttled', (m.cpuThrottledPercent || 0).toFixed(1) + ' %'],
        ['RAM', fmtBytes(m.ramBytes) + (m.ramTotalBytes ? ' of ' + fmtBytes(m.ramTotalBytes) : '')], ['Disk', fmtBytes(m.diskBytes)],
        ['Incoming', fmtBytes(m.incomingBytes)], ['Outgoing', fmtBytes(m.outgoingBytes)],
        ['Uptime', m.uptimeMS ? (m.uptimeMS / 3600000).toFixed(1) + ' h' : '—'], ['Sample at', fmtTime(m.lastSampleAt)]]),
      infoCard('Trend', [
        ['CPU', sparkline(m.cpuSeries)], ['RAM', sparkline(m.ramSeries)], ['Disk', sparkline(m.diskSeries)],
        ['Net in', sparkline(m.netInSeries)], ['Net out', sparkline(m.netOutSeries)]]));
  };
  modalPanel('Metrics — ' + (host || id), body);
  await load('daily');
}

const splitLines = (text) => String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

// Root SSH keys live on the VM itself (the account-level key store and its
// "attach" call were retired by the API).
async function vmKeysModal(id) {
  const keys = (await tryApi('listVMSSHKeys', id)) || [];
  const reopen = () => { closeModal(); vmKeysModal(id); };
  const body = h('div', {},
    h('div', { class: 'toolbar' },
      h('button', { class: 'primary', onclick: async () => {
        const stored = (await quietApi('listPublicKeys')) || [];
        const fields = [{ name: 'keys', label: 'Public keys (OpenSSH format, one per line)', type: 'textarea', rows: 4, placeholder: 'ssh-ed25519 AAAA… user@host' }];
        if (stored.length) fields.push({ name: 'stored', label: 'Or pick from the account key store', type: 'checklist', value: [], options: stored.map((k) => ({ value: k.id, label: `${k.name} (${k.id})` })) });
        const f = await openForm({ title: 'Add root SSH keys', sub: 'VM ' + id, wide: true, submitLabel: 'Add', fields });
        if (!f) return;
        const picked = new Set((f.stored || []).map(String));
        const add = [...splitLines(f.keys), ...stored.filter((k) => picked.has(String(k.id))).map((k) => k.key)].filter(Boolean);
        if (!add.length) { toast('Nothing to add', 'Paste at least one public key.'); return; }
        if ((await tryApi('addVMSSHKeys', id, add)) !== undefined) { toast('SSH keys added', null, 'ok'); reopen(); }
      } }, '+ Add keys')),
    table(keys, [
      { key: 'name', label: 'Name' }, { key: 'type', label: 'Type', cls: 'mono' },
      { label: 'Key', cls: 'mono', render: (k) => (k.key || '').slice(0, 56) + ((k.key || '').length > 56 ? '…' : '') },
      { label: '', cls: 'actions', render: (k) => btn('Remove', async () => {
        if (!(await confirmDialog('Remove SSH key?', k.name || k.key.slice(0, 60)))) return;
        if ((await tryApi('removeVMSSHKeys', id, [k.key])) !== undefined) { toast('SSH key removed', null, 'ok'); reopen(); }
      }, 'sm danger') },
    ], { empty: 'No root SSH keys on this VM.' }));
  modalPanel('Root SSH keys — VM ' + id, body);
}

async function dockerModal(id, host) {
  const rows = (await tryApi('listDockerProjects', id)) || [];
  const body = h('div', {}, table(rows, [
    { key: 'name', label: 'Project' },
    { label: 'State', render: (r) => statusCell(r.state) },
    { key: 'services', label: 'Services', cls: 'num' },
    { label: '', cls: 'actions', render: (r) => h('span', {},
      btn('Start', action('startDockerProject', [id, r.name], { vm: id, okMsg: 'Starting', after: () => { closeModal(); dockerModal(id, host); } })),
      btn('Stop', action('stopDockerProject', [id, r.name], { vm: id, okMsg: 'Stopping', after: () => { closeModal(); dockerModal(id, host); } })),
      btn('Restart', action('restartDockerProject', [id, r.name], { vm: id, okMsg: 'Restarting' })),
      btn('Update', action('updateDockerProject', [id, r.name], { vm: id, okMsg: 'Updating' })),
      btn('Containers', async () => { const cs = (await tryApi('listDockerContainers', id, r.name)) || []; modalPanel('Containers — ' + r.name, table(cs, [{ key: 'name', label: 'Name' }, { key: 'image', label: 'Image', cls: 'mono' }, { label: 'State', render: (x) => statusCell(x.state) }, { key: 'status', label: 'Status' }, { label: 'Ports', cls: 'mono', render: (x) => (x.ports || []).join(', ') }], { empty: 'No containers.' })); }),
      btn('Logs', async () => { const lines = (await tryApi('getDockerLogs', id, r.name)) || []; modalPanel('Logs — ' + r.name, h('pre', { class: 'rawjson' }, lines.join('\n') || '(empty)')); }),
      btn('Down', action('downDockerProject', [id, r.name], { vm: id, confirm: { title: 'Bring project down?', body: r.name }, okMsg: 'Down', after: () => { closeModal(); dockerModal(id, host); } }), 'sm danger')) },
  ], { empty: 'No Docker projects on this VM.' }));
  modalPanel('Docker — ' + (host || id), body);
}

/* ============================ FIREWALLS ============================ */
VIEWS.firewalls = async function (view) {
  crumb('Firewalls');
  view.append(h('div', { class: 'toolbar' }, h('button', { class: 'primary', onclick: async () => {
    const f = await openForm({ title: 'Create firewall group', submitLabel: 'Create', fields: [{ name: 'name', label: 'Name', placeholder: 'web-fw' }] });
    if (f && (await tryApi('createFirewall', f.name)) !== undefined) { toast('Firewall created', f.name, 'ok'); renderTab(); }
  } }, '+ Create firewall')));
  const rows = await apiCall('listFirewalls');
  view.append(table(rows, [
    { key: 'id', label: 'ID', cls: 'mono' }, { key: 'name', label: 'Name' },
    { label: 'Synced', render: (r) => (r.isSynced ? 'yes' : 'no') }, { label: 'Rules', cls: 'num', render: (r) => (r.rules || []).length },
  ], { onRow: (r) => firewallDetails(r.id), empty: 'No firewall groups.' }));
};
async function firewallDetails(id) {
  const token = ++renderToken;
  const g = await apiCall('getFirewall', id);
  if (token !== renderToken) return;
  const view = clear($('#view')); crumb('Firewalls', id);
  App.detail = 'fw:' + id;
  const refresh = () => { if (App.detail === 'fw:' + id) firewallDetails(id); };
  view.append(backLink('firewalls'),
    h('div', { class: 'detail' },
      infoCard(g.name || ('Firewall ' + id), [['ID', g.id], ['Synced', g.isSynced ? 'yes' : 'no'], ['Created', fmtTime(g.createdAt)]]),
      h('div', { class: 'card' }, h('h3', {}, 'Rules'),
        table(g.rules || [], [
          { key: 'protocol', label: 'Proto' }, { key: 'port', label: 'Port', cls: 'mono' }, { key: 'source', label: 'Source' },
          { key: 'sourceDetail', label: 'Source detail', cls: 'mono' }, { key: 'action', label: 'Action' },
          { label: '', cls: 'actions', render: (r) => btn('Delete', async () => { if (!(await confirmDialog('Delete rule?', `${r.protocol} ${r.port}`))) return; if ((await tryApi('deleteFirewallRule', id, r.id)) !== undefined) { toast('Deleted', null, 'ok'); refresh(); } }, 'sm danger') },
        ], { empty: 'No rules.' })),
      actionsCard('Manage', [
        btn('Add rule', async () => {
          const f = await openForm({ title: 'Add firewall rule', wide: true, submitLabel: 'Add', fields: [
            { name: 'protocol', label: 'Protocol', type: 'select', options: ['TCP', 'UDP', 'ICMP', 'GRE', 'ESP', 'AH'].map((p) => ({ value: p, label: p })) },
            { name: 'port', label: 'Port', placeholder: '22 / 80-443 / any' },
            { name: 'source', label: 'Source', type: 'select', options: [{ value: 'any', label: 'anywhere (any)' }, { value: 'custom', label: 'custom CIDR' }] },
            { name: 'detail', label: 'Source detail (CIDR, if custom)', placeholder: '203.0.113.0/24' },
          ] });
          if (!f) return;
          if ((await tryApi('createFirewallRule', id, f.protocol, f.port, f.source, f.detail)) !== undefined) { toast('Rule added', null, 'ok'); refresh(); }
        }),
        btn('Attach to VM', async () => { const vms = (await tryApi('listVMs')) || []; const f = await openForm({ title: 'Attach firewall to VM', fields: [{ name: 'vm', label: 'VM', type: 'select', options: vms.map((v) => ({ value: v.id, label: `${v.hostname} (${v.id})` })) }] }); if (f) settle(await tryApi('attachFirewall', id, f.vm), { okMsg: 'Attach firewall', vm: f.vm, done: refresh }); }),
        btn('Detach from VM', async () => { const vms = (await tryApi('listVMs')) || []; const f = await openForm({ title: 'Detach firewall from VM', fields: [{ name: 'vm', label: 'VM', type: 'select', options: vms.map((v) => ({ value: v.id, label: `${v.hostname} (${v.id})` })) }] }); if (f) settle(await tryApi('detachFirewall', id, f.vm), { okMsg: 'Detach firewall', vm: f.vm, done: refresh }); }),
        btn('Sync to VMs', action('syncFirewall', [id], { confirm: { title: 'Sync firewall?', body: 'Re-applies these rules to every VM this group is assigned to.' }, okMsg: 'Sync requested', after: refresh })),
        btn('Delete firewall', async () => { if (!(await confirmDialog('Delete firewall?', g.name))) return; if ((await tryApi('deleteFirewall', id)) !== undefined) { toast('Deleted', g.name, 'ok'); switchTab('firewalls'); } }, 'sm danger'),
      ]),
      rawCard(g.raw)));
}

/* ============================ PUBLIC KEYS ============================ */
VIEWS.pubkeys = async function (view) {
  crumb('Public Keys');
  view.append(h('div', { class: 'toolbar' }, h('button', { class: 'primary', onclick: async () => {
    const f = await openForm({ title: 'Add public key', wide: true, submitLabel: 'Add', fields: [{ name: 'name', label: 'Name', placeholder: 'my-laptop' }, { name: 'key', label: 'Public key', type: 'textarea', rows: 4, placeholder: 'ssh-ed25519 AAAA… user@host' }] });
    if (f && (await tryApi('createPublicKey', f.name, f.key)) !== undefined) { toast('Key added', f.name, 'ok'); renderTab(); }
  } }, '+ Add public key'),
  h('span', { class: 'hint' }, 'Account-level key store — deprecated by the API. Root keys are now managed per VM: Virtual Machines → a VM → SSH keys.')));
  const rows = await apiCall('listPublicKeys');
  view.append(table(rows, [
    { key: 'id', label: 'ID', cls: 'mono' }, { key: 'name', label: 'Name' },
    { label: 'Key', cls: 'mono', render: (r) => (r.key || '').slice(0, 48) + ((r.key || '').length > 48 ? '…' : '') },
    { label: '', cls: 'actions', render: (r) => btn('Delete', async () => { if (!(await confirmDialog('Delete key?', r.name))) return; if ((await tryApi('deletePublicKey', r.id)) !== undefined) { toast('Deleted', r.name, 'ok'); renderTab(); } }, 'sm danger') },
  ], { empty: 'No public keys.' }));
};

/* ============================ OPS LOG ============================ */
VIEWS.ops = async function (view) {
  crumb('Ops log', 'session-local · last 200');
  const rows = await call(window.api.ops.list());
  view.append(table(rows, [
    { label: 'Time', cls: 'mono', render: (r) => new Date(r.ts).toLocaleTimeString() },
    { key: 'kind', label: 'Action', cls: 'mono' }, { key: 'target', label: 'Target', cls: 'mono' },
    { label: 'Result', render: (r) => r.result === 'ok' ? h('span', { class: 'status active' }, 'ok') : h('span', { class: 'status errored' }, r.result) },
  ], { empty: 'No actions yet this session.' }));
};

/* ============================ Settings ============================ */
async function openSettings() {
  const c = App.cfg;
  const f = await openForm({
    title: 'Settings', sub: c.loadedFrom ? ('config: ' + c.writePath) : ('will write to ' + c.writePath), wide: true, submitLabel: 'Save',
    fields: [
      { name: 'token', label: 'Hostinger API token', type: 'password', mono: true, placeholder: c.tokenSet ? '•••••• (set — blank to keep)' : 'Bearer token', help: c.tokenFromEnv ? 'Currently overridden by HOSTINGER_TOKEN.' : 'From hPanel → Account → API. Stored locally.' },
      { name: 'base', label: 'API base URL', value: c.baseURL, help: c.baseFromEnv ? 'Overridden by HOSTINGER_API_BASE_URL.' : '' },
      { name: 'ssh_user', label: 'Default SSH user', value: c.ssh.user || 'root' },
      { name: 'ssh_port', label: 'Default SSH port', type: 'number', value: c.ssh.port || 22 },
      { name: 'ssh_id', label: 'SSH identity file', value: c.ssh.identity_file || '' },
    ],
  });
  if (!f) return;
  const partial = { api: { base_url: f.base }, ssh: { user: f.ssh_user, port: Number(f.ssh_port) || 22, identity_file: f.ssh_id } };
  if (f.token && f.token.trim()) partial.api.token = f.token.trim();
  App.cfg = await call(window.api.config.save(partial));
  toast('Settings saved', null, 'ok');
  renderTab();
}

/* ============================ boot ============================ */
async function boot() {
  App.cfg = await call(window.api.config.get());
  try {
    await loadCatalog();
  } catch (e) {
    // Without the catalogue the product tabs cannot build their forms; keep the
    // VPS screens usable rather than leaving a blank window.
    toast('API catalogue unavailable', e.message, 'err');
  }
  renderSidebar();
  await renderTab();
  $('#btn-refresh').addEventListener('click', () => renderTab());
  $('#btn-settings').addEventListener('click', openSettings);
  window.api.on('refresh', () => renderTab());
  window.api.on('open-settings', openSettings);
}
boot();
