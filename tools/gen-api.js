'use strict';

// Generates src/api-catalog.js and docs/API.md from the vendored OpenAPI
// document (spec/openapi.json, fetched from developers.hostinger.com/openapi).
// Run with `npm run gen:api`. Both outputs are committed so neither the app nor
// the docs need network access or a build step.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SPEC_PATH = path.join(ROOT, 'spec', 'openapi.json');
const CATALOG_PATH = path.join(ROOT, 'src', 'api-catalog.js');
const DOC_PATH = path.join(ROOT, 'docs', 'API.md');
const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

const spec = JSON.parse(fs.readFileSync(SPEC_PATH, 'utf8'));

function resolve(node, seen = 0) {
  if (!node || typeof node !== 'object' || seen > 10) return node;
  if (!node.$ref) return node;
  const parts = node.$ref.replace(/^#\//, '').split('/');
  let cur = spec;
  for (const p of parts) cur = cur && cur[p];
  return resolve(cur, seen + 1);
}

// firstLine collapses a multi-paragraph description to one sentence-ish line.
function firstLine(s, max = 240) {
  if (!s) return '';
  const t = String(s).split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
}

// methodName turns an OpenAPI operationId into the client method name:
// `agency-hosting_listDomainsV1` -> `agencyHostingListDomainsV1`,
// `VPS_getActionsV1` -> `vpsGetActionsV1`.
function methodName(opId) {
  const [prefixRaw, ...rest] = String(opId).split('_');
  const prefix = prefixRaw
    .split('-')
    .map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join('');
  const tail = rest.join('_');
  const raw = tail ? prefix + tail[0].toUpperCase() + tail.slice(1) : prefix;
  // A few operationIds carry punctuation (`…Node.jsBuild…`); strip it so every
  // generated name is a plain identifier usable as `client.foo(…)`.
  return raw.replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c ? c.toUpperCase() : ''));
}

function schemaType(sch) {
  sch = resolve(sch) || {};
  if (Array.isArray(sch.oneOf) || Array.isArray(sch.anyOf)) {
    const alts = (sch.oneOf || sch.anyOf).map((a) => schemaType(a));
    return alts.includes('object') || alts.includes('array') ? 'json' : alts[0] || 'string';
  }
  if (sch.type === 'array') {
    const it = resolve(sch.items) || {};
    return it.type === 'object' || it.$ref || it.properties ? 'json' : 'array';
  }
  if (sch.type === 'object' || sch.properties) return 'json';
  return sch.type || 'string';
}

function describeField(name, sch, required) {
  sch = resolve(sch) || {};
  const f = { name, type: schemaType(sch), required: !!required };
  if (sch.description) f.description = firstLine(sch.description, 200);
  if (Array.isArray(sch.enum)) f.enum = sch.enum.slice();
  else {
    const inner = resolve(sch.items);
    if (f.type === 'array' && inner && Array.isArray(inner.enum)) f.enum = inner.enum.slice();
  }
  if (sch.default !== undefined && sch.default !== null) f.default = sch.default;
  if (sch.example !== undefined) f.example = sch.example;
  else {
    const inner = resolve(sch.items);
    if (inner && inner.example !== undefined) f.example = [inner.example];
  }
  if (sch.nullable) f.nullable = true;
  if (sch.format) f.format = sch.format;
  if (typeof sch.minLength === 'number') f.minLength = sch.minLength;
  if (typeof sch.maxLength === 'number') f.maxLength = sch.maxLength;
  if (typeof sch.minimum === 'number') f.minimum = sch.minimum;
  if (typeof sch.maximum === 'number') f.maximum = sch.maximum;
  return f;
}

// bodyFields flattens the top-level properties of a JSON request body. Nested
// objects/arrays-of-objects keep type `json` and carry their sub-schema so the
// renderer can seed a JSON editor with a realistic example.
function bodyFields(op) {
  const rb = resolve(op.requestBody);
  const sch = resolve(rb && rb.content && rb.content['application/json'] && rb.content['application/json'].schema);
  if (!sch) return null;
  const req = new Set(sch.required || []);
  const props = sch.properties || {};
  const fields = Object.entries(props).map(([name, ps]) => {
    const f = describeField(name, ps, req.has(name));
    if (f.type === 'json' && f.example === undefined) {
      const shape = exampleFor(ps);
      if (shape !== undefined) f.example = shape;
    }
    return f;
  });
  return { required: !!(rb && rb.required), fields };
}

// exampleFor builds a minimal example value for a nested schema so JSON fields
// open pre-filled with the right shape instead of an empty box.
function exampleFor(sch, depth = 0) {
  sch = resolve(sch) || {};
  if (sch.example !== undefined) return sch.example;
  if (depth > 3) return null;
  if (sch.type === 'array') {
    const it = exampleFor(sch.items, depth + 1);
    return it === undefined ? [] : [it];
  }
  if (sch.type === 'object' || sch.properties) {
    const out = {};
    for (const [k, v] of Object.entries(sch.properties || {})) {
      const ex = exampleFor(v, depth + 1);
      if (ex !== undefined) out[k] = ex;
    }
    return out;
  }
  if (sch.type === 'integer' || sch.type === 'number') return 0;
  if (sch.type === 'boolean') return false;
  if (Array.isArray(sch.enum)) return sch.enum[0];
  return '';
}

function responseKind(op) {
  const ok = (op.responses && (op.responses['200'] || op.responses['201'] || op.responses['202'])) || null;
  const sch = resolve(ok && ok.content && ok.content['application/json'] && ok.content['application/json'].schema);
  if (!sch) return 'empty';
  const data = resolve(sch.properties && sch.properties.data);
  if (data && data.type === 'array') return 'collection';
  if (sch.type === 'array') return 'collection';
  if (data) return 'object';
  return 'object';
}

// successResponse finds the documented 2xx answer of an operation.
function successResponse(op) {
  const code = Object.keys(op.responses || {}).filter((c) => /^2\d\d$/.test(c)).sort()[0];
  return code ? { code: Number(code), response: resolve(op.responses[code]) } : { code: 200, response: null };
}

// responseShape describes the success payload for the docs: its status code,
// whether it is one record or a collection, the schema it is built from and
// the top-level fields of one record.
function responseShape(op) {
  const { code, response } = successResponse(op);
  const media = response && response.content && response.content['application/json'];
  const rawSchema = media && media.schema;
  let schema = resolve(rawSchema);
  if (!schema) return { code, kind: 'empty', fields: [] };
  let ref = rawSchema && rawSchema.$ref;
  let enveloped = false;
  if (schema.properties && schema.properties.data) {
    enveloped = true;
    ref = schema.properties.data.$ref || ref;
    schema = resolve(schema.properties.data) || {};
  }
  let kind = 'object';
  if (schema.type === 'array') {
    kind = 'collection';
    ref = (schema.items && schema.items.$ref) || ref;
    schema = resolve(schema.items) || {};
  }
  const name = ref ? ref.split('/').pop() : '';
  return { code, kind, enveloped, schema: name, fields: Object.keys(schema.properties || {}) };
}

// replacementFor reads the successor of a deprecated operation out of its
// description ("Deprecated: use `POST /api/…` instead"). Returns the successor's
// `METHOD path`, or '' when the spec names none.
function replacementFor(op, selfKey) {
  if (!op.deprecated) return '';
  const known = new Set();
  for (const [p, item] of Object.entries(spec.paths)) for (const m of METHODS) if (item[m]) known.add(`${m.toUpperCase()} ${p}`);
  for (const m of String(op.description || '').matchAll(/`(GET|POST|PUT|PATCH|DELETE) (\/api\/[^`\s]+)`/g)) {
    const key = `${m[1]} ${m[2]}`;
    if (key !== selfKey && known.has(key)) return key;
  }
  return '';
}

function buildCatalog() {
  const ops = [];
  for (const [p, item] of Object.entries(spec.paths)) {
    const shared = (item.parameters || []).map(resolve);
    for (const [m, op] of Object.entries(item)) {
      if (!METHODS.includes(m)) continue;
      const tag = (op.tags && op.tags[0]) || 'Other';
      const [product, group] = tag.includes(':') ? tag.split(':').map((s) => s.trim()) : [tag.trim(), tag.trim()];
      const params = shared.concat((op.parameters || []).map(resolve))
        .filter((prm) => prm && (prm.in === 'path' || prm.in === 'query'))
        .map((prm) => {
          const f = describeField(prm.name, prm.schema || {}, prm.in === 'path' ? true : !!prm.required);
          f.in = prm.in;
          // OpenAPI serialisation: `explode: false` means one comma-separated
          // value, the default means the parameter repeats once per item.
          if (prm.explode === false) f.explode = false;
          if (prm.description) f.description = firstLine(prm.description, 200);
          return f;
        });
      const entry = {
        name: methodName(op.operationId),
        opId: op.operationId,
        method: m.toUpperCase(),
        path: p,
        product,
        group,
        tag,
        summary: op.summary || op.operationId,
        description: firstLine(op.description || op.summary || '', 400),
        params,
        body: bodyFields(op),
        returns: responseKind(op),
      };
      // 201 Created / 202 Accepted are worth knowing about (a 202 only queues
      // the work); a plain 200 is the default and is left out.
      const { code } = successResponse(op);
      if (code !== 200) entry.status = code;
      if (op.deprecated) {
        entry.deprecated = true;
        const successor = replacementFor(op, `${entry.method} ${p}`);
        if (successor) entry.replacedByRoute = successor;
      }
      if (params.some((x) => x.in === 'query' && x.name === 'page')) entry.paged = true;
      ops.push(entry);
    }
  }
  // Resolve successors to client method names once every operation is known.
  const byRoute = new Map(ops.map((o) => [`${o.method} ${o.path}`, o.name]));
  for (const o of ops) {
    if (!o.replacedByRoute) continue;
    o.replacedBy = byRoute.get(o.replacedByRoute);
    delete o.replacedByRoute;
  }
  ops.sort((a, b) => (a.product + a.group + a.path + a.method).localeCompare(b.product + b.group + b.path + b.method));
  return ops;
}

const catalog = buildCatalog();

const dupes = catalog.map((o) => o.name).filter((n, i, a) => a.indexOf(n) !== i);
if (dupes.length) throw new Error('duplicate generated method names: ' + dupes.join(', '));

function catalogSource() {
  const header = `'use strict';

// GENERATED by tools/gen-api.js from spec/openapi.json — do not edit by hand.
// Hostinger API ${spec.info.version} · ${catalog.length} operations · run \`npm run gen:api\` to refresh.

const SPEC_VERSION = ${JSON.stringify(spec.info.version)};
const BASE_URL = ${JSON.stringify((spec.servers && spec.servers[0] && spec.servers[0].url) || 'https://developers.hostinger.com')};

const OPERATIONS = [
`;
  const rows = catalog.map((o) => JSON.stringify(o)).join(',\n');
  const footer = `
];

const BY_NAME = new Map(OPERATIONS.map((o) => [o.name, o]));
const BY_OP_ID = new Map(OPERATIONS.map((o) => [o.opId, o]));

// findOperation accepts either the generated method name or the raw OpenAPI
// operationId, so callers can use whichever they have.
function findOperation(key) {
  return BY_NAME.get(key) || BY_OP_ID.get(key) || null;
}

function operationsByProduct() {
  const out = new Map();
  for (const op of OPERATIONS) {
    if (!out.has(op.product)) out.set(op.product, []);
    out.get(op.product).push(op);
  }
  return out;
}

module.exports = { OPERATIONS, BY_NAME, BY_OP_ID, findOperation, operationsByProduct, SPEC_VERSION, BASE_URL };
`;
  return header + rows + footer;
}

function writeCatalog() { fs.writeFileSync(CATALOG_PATH, catalogSource()); }

const BY_NAME_DOC = new Map(catalog.map((o) => [o.name, o]));
// specOp maps a catalogue entry back to its OpenAPI operation object.
function specOp(o) { return spec.paths[o.path][o.method.toLowerCase()]; }

function mdEscape(s) { return String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' '); }

function docSource() {
  const byProduct = new Map();
  for (const op of catalog) {
    if (!byProduct.has(op.product)) byProduct.set(op.product, new Map());
    const groups = byProduct.get(op.product);
    if (!groups.has(op.group)) groups.set(op.group, []);
    groups.get(op.group).push(op);
  }
  const anchor = (s) => s.toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/\s+/g, '-');

  const L = [];
  L.push('# Hostinger API reference');
  L.push('');
  L.push(`Complete reference for the [Hostinger API](https://developers.hostinger.com/), generated from the`);
  L.push(`official OpenAPI document ([\`spec/openapi.json\`](../spec/openapi.json), \`openapi: ${spec.openapi}\`,`);
  L.push(`spec version **${spec.info.version}**) by [\`tools/gen-api.js\`](../tools/gen-api.js). Regenerate with \`npm run gen:api\`.`);
  L.push('');
  const tagCount = new Set(catalog.map((o) => o.tag)).size;
  L.push(`The API exposes **${catalog.length} operations** across **${byProduct.size} products** and **${tagCount} tags**.`);
  const hidden = Object.values(spec.paths).flatMap((item) => METHODS.filter((m) => item[m] && item[m]['x-scalar-ignore'])).length;
  L.push(`(${hidden} of those are flagged \`x-scalar-ignore\` in the spec — superseded endpoints the public reference at`);
  L.push('<https://docs.hostinger.com/api-reference/endpoints> no longer lists; they are documented here and marked deprecated.)');
  L.push('**Every one of them is implemented** in [`src/hostinger-client.js`](../src/hostinger-client.js): each row below names the');
  L.push('client method, callable from the renderer as `window.api.call(<method>, params)` and reachable in the UI');
  L.push('from the product tab that owns it (or from the **API Console** tab, which can run any operation).');
  L.push('');
  L.push('---');
  L.push('');
  L.push('## Conventions');
  L.push('');
  L.push('| | |');
  L.push('|---|---|');
  L.push('| **Base URL** | `https://developers.hostinger.com` |');
  L.push('| **Auth** | `Authorization: Bearer <API_TOKEN>` (HTTP bearer). Tokens are created at <https://hpanel.hostinger.com/profile/api>, inherit the owning user\'s permissions and may expire. |');
  L.push('| **Content type** | Requests send `Content-Type: application/json`; `POST`/`PUT`/`PATCH` carry a JSON body. |');
  // The pagination row is counted from the catalogue, not written by hand, so a
  // spec refresh that adds or removes a paginated endpoint cannot leave it stale.
  const paged = catalog.filter((o) => o.paged);
  const pagedProducts = [...new Set(paged.map((o) => o.product))].sort().join(', ');
  const fixedSize = paged.filter((o) => !o.params.some((p) => p.in === 'query' && p.name === 'per_page')).length;
  L.push(`| **Pagination** | ${paged.length} operations take a \`page\` parameter (${pagedProducts}); ${paged.length - fixedSize} of them also take \`per_page\` (default 25, max 100) and the other ${fixedSize} use a fixed page size. Paginated responses carry a \`meta\` block (\`current_page\`, \`per_page\`, \`total\`) — there is no \`last_page\` or next link. The client's \`listAll()\` walks every page. |`);
  L.push('| **Rate limiting** | 90 requests/minute, counted per token for authenticated requests and per IP otherwise; domain availability checks are metered separately. Over-limit returns `429`; authenticated responses carry `X-RateLimit-Limit` and `X-RateLimit-Remaining`, and a `429` adds `Retry-After`. |');
  L.push('| **Errors** | Every error body is JSON: `{ "message": "…", "correlation_id": "…" }`. The same ID is sent as the `x-correlation-id` response header — quote it in support tickets. A `422` adds an `errors` object keyed by field name, each value a list of messages. |');
  const actionStates = (((spec.components.schemas['VPS.V1.Action.ActionResource'] || {}).properties || {}).state || {}).enum || [];
  const jobStates = (((spec.components.schemas['Hosting.V1.Jobs.JobResource'] || {}).properties || {}).status || {}).enum || [];
  const accepted = catalog.filter((o) => o.status === 202);
  const acceptedJobs = accepted.filter((o) => responseShape(specOp(o)).fields.includes('job_id')).length;
  L.push(`| **Status codes** | \`200\` success · \`201\` created · \`202\` accepted, completes asynchronously (${accepted.length} operations) · \`400\` bad request · \`401\` missing/expired/revoked token · \`403\` not permitted · \`404\` not found · \`409\` conflict (may carry \`Retry-After\`) · \`422\` validation failed · \`429\` rate limited · \`5xx\` Hostinger-side failure. |`);
  L.push(`| **VPS actions** | Mutating VPS calls return an **action** record (\`id\`, \`name\`, \`state\`, \`created_at\`, \`updated_at\`); \`state\` is one of ${actionStates.map((x) => '`' + x + '`').join(', ')}. Poll \`GET /api/vps/v1/virtual-machines/{virtualMachineId}/actions/{actionId}\` until it reaches \`success\`, \`error\` or \`cancelled\`. The client's \`waitForAction(vmId, actionId)\` does the polling. |`);
  L.push(`| **Hosting jobs** | ${acceptedJobs} hosting/WordPress operations answer \`202\` with a \`job_id\`. Poll \`GET /api/hosting/v1/jobs/{job_id}\` (\`hostingGetJobStatusV1\`); \`status\` is one of ${jobStates.map((x) => '`' + x + '`').join(', ')} and \`error.message\` says why a job failed. The client's \`waitForJob(jobId)\` does the polling. |`);
  L.push('| **Purchases** | The purchase endpoints (billing orders, subscription renewals, domain registration, VPS creation) may answer `202` while the payment is processing — poll the resource rather than resending. |');
  const deprecated = catalog.filter((o) => o.deprecated);
  L.push(`| **Deprecation** | ${deprecated.length} operations are marked deprecated; they still work and stay callable here. ${deprecated.filter((o) => o.replacedBy).length} name a successor — see [Deprecated operations](#deprecated-operations). |`);
  L.push('');
  L.push('### Client behaviour');
  L.push('');
  L.push('`src/hostinger-client.js` is the only network seam. It uses `fetch` with a 20 s `AbortController`');
  L.push('timeout and makes up to 3 attempts per call:');
  L.push('');
  L.push('- `429` is retried for every verb, waiting for `Retry-After` when the API sends it (capped at 15 s),');
  L.push('  otherwise with exponential back-off (500 ms → 1 s).');
  L.push('- `5xx` and network failures/timeouts are retried **only for idempotent verbs** (`GET`, `PUT`, `DELETE`).');
  L.push('  A `POST`/`PATCH` whose outcome is unknown is never repeated, so a purchase, a renewal or a campaign');
  L.push('  send cannot be issued twice.');
  L.push('- Any other `4xx` fails immediately.');
  L.push('');
  L.push('The client keeps the last `X-RateLimit-Limit` / `X-RateLimit-Remaining` reading (`client.rateLimit`, shown in');
  L.push('the app\'s top bar). While walking a paginated list it runs at full speed until a tenth of the budget');
  L.push('(at least 5 requests) is left, then drops to one request per `60 s / limit` so the walk never trips a `429`.');
  L.push('');
  L.push('Failures surface as `HError` with `status`, `method`, `path`, the API `message`, the `correlationId`');
  L.push('and — for a `422` — the per-field `errors` map. Collections are unwrapped from either a bare array or');
  L.push('a `{ "data": [...] }` envelope. Generated methods validate required path parameters and required body');
  L.push('fields before any request leaves the process, and URL-encode every path parameter.');
  const getWithBody = catalog.filter((o) => o.method === 'GET' && o.body);
  if (getWithBody.length) {
    L.push('');
    L.push(`${getWithBody.map((o) => '`' + o.name + '`').join(', ')} ${getWithBody.length === 1 ? 'is' : 'are'} documented as a \`GET\` with a JSON request body.`);
    L.push('`fetch` cannot send one, so the client serialises those fields as bracketed query parameters');
    L.push('(`domains[]=example.com&domains[]=…`) instead.');
  }
  L.push('');
  L.push('```js');
  L.push("// every operation is a method; parameters are one flat object");
  L.push("await client.hostingListWebsitesV1({ page: 1, website_types: 'wordpress' });");
  L.push("await client.vpsGetActionsV1({ virtualMachineId: 1268054 });");
  L.push("await client.dnsUpdateDNSRecordsV1({ domain: 'example.com', overwrite: true, zone: [...] });");
  L.push('// …or generically, by name or by OpenAPI operationId');
  L.push("await client.request('hosting_listWebsitesV1', { page: 1 });");
  L.push("await client.listAll('hostingListWebsitesV1');          // walks every page");
  L.push("const { job_id } = await client.hostingUpdatePHPVersionV2({ username, domain, version: '8.3' });");
  L.push("await client.waitForJob(job_id);                         // 202 Accepted → poll until succeeded/failed");
  L.push("const action = await client.restartVM(1268054);");
  L.push("await client.waitForAction(1268054, action.id);           // poll until success/error/cancelled");
  L.push('```');
  L.push('');
  L.push('---');
  L.push('');
  L.push('## Products');
  L.push('');
  L.push('| Product | Operations | Groups |');
  L.push('|---|---:|---|');
  for (const [product, groups] of byProduct) {
    const n = [...groups.values()].reduce((a, g) => a + g.length, 0);
    L.push(`| [${product}](#${anchor(product)}) | ${n} | ${[...groups.keys()].join(', ')} |`);
  }
  L.push('');
  L.push('---');
  L.push('');

  for (const [product, groups] of byProduct) {
    L.push(`## ${product}`);
    L.push('');
    for (const [group, list] of groups) {
      L.push(`### ${product} · ${group}`);
      L.push('');
      L.push('| Method | Endpoint | Client method | Description |');
      L.push('|---|---|---|---|');
      for (const op of list) {
        const dep = op.deprecated ? (op.replacedBy ? ` **(deprecated — use \`${op.replacedBy}\`)**` : ' **(deprecated)**') : '';
        L.push(`| \`${op.method}\` | \`${op.path}\` | \`${op.name}\` | ${mdEscape(op.summary)}${dep} |`);
      }
      L.push('');
      for (const op of list) {
        const pathP = op.params.filter((p) => p.in === 'path');
        const queryP = op.params.filter((p) => p.in === 'query');
        const bodyP = (op.body && op.body.fields) || [];
        const shape = responseShape(specOp(op));
        const hasParams = pathP.length || queryP.length || bodyP.length;
        L.push(`<details><summary><code>${op.name}</code> — ${hasParams ? 'parameters & response' : 'response'}</summary>`);
        L.push('');
        const line = (f, where) => {
          const bits = [];
          if (f.enum) bits.push('one of ' + f.enum.map((e) => `\`${e}\``).join(', '));
          if (f.default !== undefined) bits.push(`default \`${JSON.stringify(f.default)}\``);
          if (f.minLength) bits.push(`min length ${f.minLength}`);
          if (f.maxLength) bits.push(`max length ${f.maxLength}`);
          if (typeof f.minimum === 'number') bits.push(`min ${f.minimum}`);
          if (typeof f.maximum === 'number') bits.push(`max ${f.maximum}`);
          if (f.nullable) bits.push('nullable');
          const notes = [mdEscape(f.description || ''), bits.join('; ')].filter(Boolean).join(' — ');
          return `| \`${f.name}\` | ${where} | \`${f.type}\` | ${f.required ? '**yes**' : 'no'} | ${notes} |`;
        };
        if (hasParams) {
          L.push('| Name | In | Type | Required | Notes |');
          L.push('|---|---|---|---|---|');
          for (const f of pathP) L.push(line(f, 'path'));
          for (const f of queryP) L.push(line(f, 'query'));
          for (const f of bodyP) L.push(line(f, 'body'));
          L.push('');
        }
        const what = shape.kind === 'empty' ? 'no body'
          : `${shape.kind === 'collection' ? 'a collection of' : 'one'} ${shape.schema ? '`' + shape.schema + '`' : 'object'}`
            + (shape.enveloped ? ' under `data`' : '')
            + (shape.kind === 'collection' && op.paged ? ' with pagination `meta`' : '');
        const fieldList = shape.fields.length ? ` — fields: ${shape.fields.map((k) => '`' + k + '`').join(', ')}` : '';
        L.push(`**Returns** \`${shape.code}\` · ${what}${fieldList}`);
        L.push('');
        L.push('</details>');
        L.push('');
      }
    }
    L.push('---');
    L.push('');
  }

  L.push('## Deprecated operations');
  L.push('');
  L.push('Marked `deprecated` in the OpenAPI document. They keep working, but new code should call the successor.');
  L.push('');
  L.push('| Deprecated | Endpoint | Use instead |');
  L.push('|---|---|---|');
  for (const op of deprecated) {
    const next = op.replacedBy ? BY_NAME_DOC.get(op.replacedBy) : null;
    L.push(`| \`${op.name}\` | \`${op.method} ${op.path}\` | ${next ? `\`${next.name}\` — \`${next.method} ${next.path}\`` : 'no direct replacement named by the API'} |`);
  }
  L.push('');
  L.push('---');
  L.push('');
  L.push('## Coverage');
  L.push('');
  L.push(`All **${catalog.length}** operations are generated onto \`HostingerClient\` at module load and are dispatchable`);
  L.push('through the single IPC channel in `src/main.js`. On top of them the client keeps a set of hand-written,');
  L.push('shape-tolerant convenience methods used by the VPS UI (`listVMs`, `getVM`, `getMetrics`, `listFirewalls`,');
  L.push('`getSnapshot`, `listVMSSHKeys`, …) which decode the loose response shapes into stable JS objects, and');
  L.push('`waitForJob` / `waitForAction`, which poll a queued hosting job or a VPS action to completion.');
  L.push('');
  L.push('| Product | Operations |');
  L.push('|---|---:|');
  for (const [product, groups] of byProduct) {
    L.push(`| ${product} | ${[...groups.values()].reduce((a, g) => a + g.length, 0)} |`);
  }
  L.push(`| **Total** | **${catalog.length}** |`);
  L.push('');
  return L.join('\n');
}

function writeDoc() { fs.writeFileSync(DOC_PATH, docSource()); }

if (require.main === module) {
  writeCatalog();
  writeDoc();
  process.stdout.write(`gen-api: ${catalog.length} operations -> src/api-catalog.js, docs/API.md (spec ${spec.info.version})\n`);
}

module.exports = { catalog, methodName, responseShape, replacementFor, successResponse, describeField, schemaType, exampleFor, buildCatalog, catalogSource, docSource, SPEC_PATH, CATALOG_PATH, DOC_PATH };
