'use strict';

/* ============================================================================
 * DNS zone editor.
 *
 * The API speaks in record sets: one entry per name + type, holding a TTL and
 * a list of values. This screen shows one row per value, lets rows be added,
 * edited and deleted locally, and only talks to the API on "Save":
 *
 *   1. every changed record set is checked here (checkRecord),
 *   2. then by the API's validate endpoint,
 *   3. then written with `overwrite: true` — which replaces exactly the record
 *      sets sent, not the zone — and emptied sets are deleted by name + type.
 *
 * Nothing is sent while editing, so a half-finished change never reaches DNS.
 * The pure helpers at the top carry the logic and are unit-tested; the render
 * code at the bottom only draws them.
 * ==========================================================================*/

const DNS_TYPES = ['A', 'AAAA', 'CNAME', 'ALIAS', 'MX', 'TXT', 'NS', 'SRV', 'CAA', 'SOA'];
const DNS_DEFAULT_TTL = 14400;

const dnsKey = (r) => `${String(r.name).trim().toLowerCase()}|${String(r.type).toUpperCase()}`;

// zoneToRows flattens the API zone (`[{name,type,ttl,records:[{content,is_disabled}]}]`)
// into one editable row per value. `orig` remembers what the server has, so a
// row can tell whether it is new, changed or untouched.
function zoneToRows(zone) {
  const rows = [];
  let uid = 0;
  for (const set of Array.isArray(zone) ? zone : []) {
    if (!set || typeof set !== 'object') continue;
    for (const rec of Array.isArray(set.records) ? set.records : []) {
      const v = { name: String(set.name || ''), type: String(set.type || '').toUpperCase(), ttl: Number(set.ttl) || 0, content: String((rec && rec.content) || '') };
      rows.push({ uid: ++uid, ...v, disabled: !!(rec && rec.is_disabled), deleted: false, orig: { ...v } });
    }
  }
  return rows;
}

// rowStatus: '' (as on the server), 'new', 'changed' or 'deleted'.
function rowStatus(r) {
  if (r.deleted) return 'deleted';
  if (!r.orig) return 'new';
  const o = r.orig;
  return o.name !== r.name || o.type !== r.type || o.ttl !== r.ttl || o.content !== r.content ? 'changed' : '';
}

// recordSets groups rows into the API's shape, keyed by name + type.
function recordSets(rows) {
  const sets = new Map();
  for (const r of rows) {
    const key = dnsKey(r);
    if (!sets.has(key)) sets.set(key, { name: r.name.trim(), type: r.type.toUpperCase(), ttl: r.ttl, records: [] });
    sets.get(key).records.push({ content: r.content });
  }
  return sets;
}

// planZoneChanges compares the server's zone with the edited one and returns
// what to send: `update` (record sets to write with overwrite), `remove`
// (name + type filters to delete) and `removeFirst` — the removals that must
// happen before the update because the same name is being given another type
// to or from CNAME (an A record becoming a CNAME would otherwise be rejected
// as a conflict).
function planZoneChanges(rows) {
  const before = recordSets(rows.filter((r) => r.orig).map((r) => r.orig));
  const after = recordSets(rows.filter((r) => !r.deleted));
  const same = (a, b) => a.ttl === b.ttl && a.records.length === b.records.length
    && a.records.map((x) => x.content).sort().join('\n') === b.records.map((x) => x.content).sort().join('\n');
  const update = [];
  const removed = [];
  for (const [key, set] of after) if (!before.has(key) || !same(before.get(key), set)) update.push(set);
  for (const [key, set] of before) if (!after.has(key)) removed.push({ name: set.name, type: set.type });
  // Only a CNAME is exclusive: the conflict arises when a name loses its CNAME
  // and gains other records, or gains a CNAME and loses the rest.
  const written = new Map();
  for (const s of update) written.set(s.name.toLowerCase(), (written.get(s.name.toLowerCase()) || []).concat(s.type));
  const blocks = (f) => {
    const types = written.get(f.name.toLowerCase());
    return !!types && (f.type === 'CNAME' || types.includes('CNAME'));
  };
  const removeFirst = removed.filter(blocks);
  const remove = removed.filter((f) => !blocks(f));
  return { update, remove, removeFirst, count: update.length + removed.length };
}

const DNS_HOST = /^(\*\.)?([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?)(\.[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?)*\.?$/i;
const isHost = (v) => v === '@' || (v.length <= 254 && DNS_HOST.test(v));
const isIPv4 = (v) => /^(\d{1,3})(\.\d{1,3}){3}$/.test(v) && v.split('.').every((o) => Number(o) <= 255 && String(Number(o)) === o);
function isIPv6(v) {
  if (!/^[0-9a-f:.]+$/i.test(v) || !v.includes(':') || (v.match(/::/g) || []).length > 1 || v.includes(':::')) return false;
  const tail = v.slice(v.lastIndexOf(':') + 1);
  const groups = v.split(':');
  const v4 = tail.includes('.');
  if (v4 && !isIPv4(tail)) return false;
  const hex = v4 ? groups.slice(0, -1) : groups;
  if (!hex.every((g) => g === '' || /^[0-9a-f]{1,4}$/i.test(g))) return false;
  const count = hex.filter((g) => g !== '').length + (v4 ? 2 : 0);
  return v.includes('::') ? count < 8 : count === 8;
}
const isUint = (v, max) => /^\d+$/.test(v) && Number(v) <= max;

// checkContent validates a value against its record type. Returns '' when it
// looks right, otherwise a sentence saying what is expected.
function checkContent(type, content) {
  const v = String(content || '').trim();
  if (!v) return 'Content is required.';
  const parts = v.split(/\s+/);
  switch (type) {
    case 'A': return isIPv4(v) ? '' : 'An A record needs an IPv4 address, e.g. 203.0.113.10.';
    case 'AAAA': return isIPv6(v) ? '' : 'An AAAA record needs an IPv6 address, e.g. 2001:db8::1.';
    case 'CNAME': case 'ALIAS': case 'NS':
      return isHost(v) && v !== '@' ? '' : `A ${type} record needs a host name, e.g. target.example.com.`;
    case 'MX':
      return parts.length === 2 && isUint(parts[0], 65535) && isHost(parts[1]) ? '' : 'An MX record is "priority host", e.g. 10 mail.example.com.';
    case 'SRV':
      return parts.length === 4 && parts.slice(0, 3).every((p) => isUint(p, 65535)) && (parts[3] === '.' || isHost(parts[3]))
        ? '' : 'An SRV record is "priority weight port target", e.g. 10 5 5060 sip.example.com.';
    case 'CAA':
      return /^\d{1,3}\s+(issue|issuewild|iodef)\s+\S.*$/i.test(v) && Number(parts[0]) <= 255
        ? '' : 'A CAA record is "flag tag value", e.g. 0 issue "letsencrypt.org".';
    default: return '';   // TXT, SOA: free-form
  }
}

// checkRecord validates one edited row against the rest of the zone. `rows`
// are the other live rows (the row being edited excluded).
function checkRecord(rec, rows) {
  const name = String(rec.name || '').trim();
  const type = String(rec.type || '').toUpperCase();
  if (!name) return 'Name is required — use @ for the domain itself.';
  if (name !== '@' && name !== '*' && !DNS_HOST.test(name)) return 'Name may only hold letters, digits, hyphens, underscores and dots (or @ / *).';
  if (!DNS_TYPES.includes(type)) return 'Unknown record type: ' + type;
  if (!Number.isInteger(rec.ttl) || rec.ttl < 1 || rec.ttl > 2147483647) return 'TTL must be a whole number of seconds (1 or more).';
  const bad = checkContent(type, rec.content);
  if (bad) return bad;
  const content = String(rec.content).trim();
  const live = (rows || []).filter((r) => !r.deleted);
  const sameName = live.filter((r) => r.name.trim().toLowerCase() === name.toLowerCase());
  if (sameName.some((r) => r.type === type && r.content.trim() === content)) return 'This exact record already exists.';
  if (type === 'CNAME' && sameName.length) return `"${name}" already has ${sameName[0].type} records — a CNAME cannot share its name with anything else.`;
  if (type !== 'CNAME' && sameName.some((r) => r.type === 'CNAME')) return `"${name}" is a CNAME — remove it before adding other records under that name.`;
  if (type === 'SOA' && live.some((r) => r.type === 'SOA')) return 'A zone has exactly one SOA record.';
  return '';
}

// applyRecord writes an edited row back and keeps its record set consistent:
// the API stores one TTL per name + type, so siblings take the new TTL too.
function applyRecord(rows, row, rec) {
  Object.assign(row, { name: rec.name.trim(), type: rec.type.toUpperCase(), ttl: rec.ttl, content: String(rec.content).trim() });
  for (const r of rows) if (r !== row && !r.deleted && dnsKey(r) === dnsKey(row)) r.ttl = row.ttl;
  return row;
}

/* ------------------------------------------------------------- rendering --- */

const DnsDrafts = new Map();   // domain -> edited rows that have not been saved

async function dnsRecordForm(title, rec, others) {
  let draft = rec;
  for (;;) {
    const f = await openForm({
      title, wide: true, submitLabel: 'OK',
      fields: [
        { name: 'name', label: 'Name *', value: draft.name, placeholder: '@ for the domain itself, or www', help: 'Relative to the domain: @, www, mail, *.dev' },
        { name: 'type', label: 'Type *', type: 'select', value: draft.type, options: DNS_TYPES.map((t) => ({ value: t, label: t })) },
        { name: 'ttl', label: 'TTL (seconds) *', type: 'number', value: draft.ttl, help: 'One TTL per name + type — every value of that record set shares it.' },
        { name: 'content', label: 'Content *', value: draft.content, mono: true, placeholder: '203.0.113.10 · target.example.com. · 10 mail.example.com · "v=spf1 …"' },
      ],
    });
    if (!f) return null;
    draft = { name: String(f.name || ''), type: f.type, ttl: Number(f.ttl), content: String(f.content || '') };
    const problem = checkRecord(draft, others);
    if (!problem) return draft;
    toast('Check the record', problem, 'err');   // and ask again, keeping what was typed
  }
}

SectionEditors.dnsZone = async function (view, { rows: zone, params, refresh }) {
  const domain = params.domain;
  // Keep unsaved edits across re-renders (tab switches, Ctrl+R); otherwise start
  // from what the server just sent.
  let rows = DnsDrafts.get(domain);
  if (!rows || !planZoneChanges(rows).count) { rows = zoneToRows(zone); DnsDrafts.delete(domain); }

  const stage = h('div', {});
  view.append(stage);

  const save = async (plan) => {
    const lines = [
      plan.update.length ? `${plan.update.length} record set(s) written` : '',
      plan.remove.length + plan.removeFirst.length ? `${plan.remove.length + plan.removeFirst.length} record set(s) deleted` : '',
    ].filter(Boolean).join(', ');
    if (!(await confirmDialog(`Save DNS changes to ${domain}?`, `${lines}. The API keeps a snapshot of the zone you can restore under Snapshots.`, { okLabel: 'Save', danger: false }))) return;
    const zoneBody = { domain, overwrite: true, zone: plan.update };
    // A name changing type has to lose its old records first, or the new ones
    // are rejected as a conflict — so that removal cannot wait for validation.
    if (plan.removeFirst.length && (await tryApi('dnsDeleteDNSRecordsV1', { domain, filters: plan.removeFirst })) === undefined) return;
    if (plan.update.length) {
      if ((await tryApi('dnsValidateDNSRecordsV1', zoneBody)) === undefined) {
        // Nothing was written. If a removal already went out, show the zone as it now is.
        if (plan.removeFirst.length) {
          toast('Zone partly changed', `${plan.removeFirst.length} record set(s) were already removed before validation failed. Restore them from Snapshots if needed.`, 'err');
          DnsDrafts.delete(domain); refresh();
        }
        return;
      }
      if ((await tryApi('dnsUpdateDNSRecordsV1', zoneBody)) === undefined) return;
    }
    if (plan.remove.length && (await tryApi('dnsDeleteDNSRecordsV1', { domain, filters: plan.remove })) === undefined) { DnsDrafts.delete(domain); refresh(); return; }
    DnsDrafts.delete(domain);
    toast('DNS zone saved', `${lines} on ${domain}`, 'ok');
    refresh();
  };

  const draw = () => {
    clear(stage);
    const plan = planZoneChanges(rows);
    if (plan.count) DnsDrafts.set(domain, rows); else DnsDrafts.delete(domain);
    const others = (row) => rows.filter((r) => r !== row);

    stage.append(h('div', { class: 'toolbar' },
      h('button', { class: 'primary', onclick: async () => {
        const rec = await dnsRecordForm('Add DNS record — ' + domain, { name: '@', type: 'A', ttl: DNS_DEFAULT_TTL, content: '' }, rows);
        if (!rec) return;
        const row = { uid: Math.max(0, ...rows.map((r) => r.uid)) + 1, disabled: false, deleted: false, orig: null };
        rows.push(applyRecord(rows, row, rec));
        draw();
      } }, '+ Record'),
      h('button', { class: plan.count ? 'primary' : 'sm', disabled: !plan.count, onclick: () => save(plan) }, plan.count ? `Save ${plan.count} change(s)` : 'No changes'),
      plan.count ? h('button', { class: 'sm', onclick: () => { DnsDrafts.delete(domain); rows = zoneToRows(zone); draw(); } }, 'Discard') : null,
      h('span', { class: 'spacer' }),
      h('span', { class: 'hint' }, plan.count ? 'Unsaved changes — nothing is sent until you save.' : 'Edits are staged locally and validated by the API before they are written.')));

    const sorted = rows.slice().sort((a, b) => a.name.localeCompare(b.name) || a.type.localeCompare(b.type) || a.uid - b.uid);
    stage.append(table(sorted, [
      { label: 'Name', cls: 'mono', render: (r) => r.name },
      { label: 'Type', render: (r) => h('span', { class: 'tag' }, r.type) },
      { label: 'TTL', cls: 'num', render: (r) => r.ttl },
      { label: 'Content', cls: 'mono', render: (r) => h('span', { class: 'trunc wide' + (r.deleted ? ' struck' : ''), title: r.content }, r.content) },
      { label: '', render: (r) => {
        const st = rowStatus(r);
        return h('span', {}, st ? h('span', { class: 'status dns-' + st }, st) : null, r.disabled ? h('span', { class: 'status off', title: 'Disabled on the server. The API reports this flag but offers no way to change it.' }, ' disabled') : null);
      } },
      { label: '', cls: 'actions', render: (r) => {
        if (r.deleted) return btn('Undo', () => { r.deleted = false; draw(); });
        const edit = btn('Edit', async () => {
          const rec = await dnsRecordForm('Edit DNS record — ' + domain, r, others(r));
          if (rec) { applyRecord(rows, r, rec); draw(); }
        });
        // A record that only exists here is simply dropped; one the server has
        // is marked, so the deletion can be reviewed (and undone) before saving.
        const del = btn('Delete', () => { if (r.orig) r.deleted = true; else rows.splice(rows.indexOf(r), 1); draw(); }, 'sm danger');
        return h('div', { class: 'action-grid' }, edit, r.type === 'SOA' ? null : del);
      } },
    ], { empty: 'No DNS records (or the zone is not hosted here). Add the first one with "+ Record".' }));
    stage.append(h('div', { class: 'toolbar' }, h('span', { class: 'hint' },
      `${rows.filter((r) => !r.deleted).length} record(s) in ${recordSets(rows.filter((r) => !r.deleted)).size} record set(s) · GET /api/dns/v1/zones/${domain}`)));
  };
  draw();
};
