# hostinger-electron

A cross-platform **desktop** app for the whole [Hostinger](https://hostinger.com)
public API — VPS, web hosting, WordPress, domains, DNS, email, ecommerce,
Reach (email marketing), agency hosting and billing — plus a session-local ops
log of every mutating action.

It started as an [Electron](https://www.electronjs.org/) port of
[`hostinger-tui`](https://github.com/nexusriot/hostinger-tui) (the Go Bubble Tea
terminal UI) and kept its hand-tuned VPS screens; the rest of the API is now
generated from Hostinger's own OpenAPI document, so **all 378 documented
operations across 12 products are implemented and reachable from the UI**.

Full endpoint reference: [`docs/API.md`](docs/API.md).

---

## Tabs

| Tab | What's there |
|---|---|
| **Dashboard** | VM / website / WordPress / domain / mailbox / store / subscription counts, and a jump-off to every product |
| **Virtual Machines** | list + details; start/stop/restart, recovery mode, recreate OS, set/reset hostname, root password, nameservers, PTR, snapshot, backups, 24 h metrics, public keys, Docker projects, actions log, copy SSH command |
| **Firewalls** | groups (create/delete), rules (add/update/delete), attach/detach/sync to a VM |
| **Public Keys** | list, add, delete, attach |
| **VPS catalogue** | OS templates, data centers, post-install scripts, purchase & setup |
| **Hosting** | websites, subdomains & parked domains, databases (+ remote connections, repair, phpMyAdmin), cron jobs, PHP version/options/extensions, Node.js builds & runtime (env, logs, vulnerabilities), redirects, files, cache |
| **WordPress** | installations (install/import/detect/delete, core updates, login links), plugins, themes, maintenance mode, LiteSpeed & object cache, AI tools |
| **Domains** | portfolio (lock, privacy, nameservers, auth code, renewal, complete setup), availability & suggestions, WHOIS profiles, transfers, incoming/outgoing moves, IRTP, forwarding |
| **DNS** | zone records (update/validate/delete/reset) and DNS snapshots per domain |
| **Email** | mail orders, mailboxes, forwarders, aliases, auto-replies, catch-alls, webhooks (+ test & secret rotation), API tokens, five log streams |
| **Ecommerce** | stores, products & variants, product images, orders (fulfil/cancel), discounts, sales channels, payment providers, shipping |
| **Reach** | profiles, contacts & custom fields, segments, tags, campaigns & statistics, automations, forms, templates |
| **Agency** | agency websites, databases & users, cron jobs, domains, PHP settings, WordPress version, orders & usage metrics, file import |
| **Horizons / Verifications** | Horizons websites — list, create, edit by follow-up message, publish, clone; active domain-access verifications |
| **Billing** | subscriptions (auto-renewal, renew now), payment methods (default/delete), catalog, purchase orders |
| **API Console** | search all 378 operations, read their generated docs, and run any of them |
| **Ops log** | every mutating action this session performed |

Curated screens cover the paths you actually use day to day. Anything else is
one click away: each product tab ends with an **All operations** section listing
every endpoint of that product with a form generated from its OpenAPI schema,
and the **API Console** can run any operation in the API.

### Faithful to the API's quirks

- Base URL is **`https://developers.hostinger.com`** (not api.hostinger.com).
- VM uses **`state`** (not `status`); **`memory`/`disk` are MB**.
- The VPS snapshot endpoint is **singular** — one snapshot per VM (404 ⇒ "none").
- Hostname and root-password use **PUT**; recreate needs an integer `template_id`.
- PTR endpoints take the **IPv4 address ID** (from the VM's `ipv4[]`), not the raw IP.
- Metrics needs `date_from`/`date_to` and returns time-bucketed series; the
  client surfaces both the latest sample and the full series for charting.
- Firewall rule protocol/source are normalized to the API enums before sending.
- Array query parameters follow the spec's serialization (`explode: false` ⇒ one
  comma-separated value, otherwise a repeated parameter).
- Responses are decoded **shape-tolerantly** (bare array or `{data:[…]}`;
  single objects flat or under `data`), and transient `429`/`5xx` are retried
  (3 attempts, exponential backoff) — exactly like the Go client.
- **Page size is never assumed.** Collections answer with 15, 25, 50 or 100 items
  depending on the endpoint, and an endpoint that takes `per_page` may still
  clamp it, so the walk follows the response `meta` (`total`/`per_page`) and
  otherwise the size of the first page. An endpoint that ignores `page` and
  keeps replaying the first one is detected rather than looped.

### Guard rails

- Every `DELETE` confirms, whether or not it also needs a form.
- Lists render at most 500 rows at a time and **say** when they are windowed —
  the app never truncates silently.
- Links from API payloads open only over `http`/`https`; other schemes are refused.
- The dashboard's per-product counts are asked for quietly: a token without a
  Reach or ecommerce plan shows `—`, not a wall of errors.

---

## Architecture

```
spec/openapi.json       vendored Hostinger OpenAPI document (spec 1.51.0)
tools/gen-api.js        generator: spec -> src/api-catalog.js + docs/API.md
src/api-catalog.js      GENERATED: 378 operation descriptors (verb, path, params,
                        body fields, enums, examples, pagination, product/group)
src/hostinger-client.js HostingerClient — the ONLY network seam. Transport +
                        retries + shape-tolerant VPS decoders, plus one method
                        per catalogued operation installed at load
src/main.js             Electron main: window, menu, ops log, one generic IPC
                        dispatcher (h:call) + catalog/config/ssh/util channels
src/config.js           config store; reads/writes the SAME file as the Go TUI
                        (~/.config/hostinger-tui/config.json), env overrides
src/ops-log.js          session ops log: what counts as a mutation, and how a
                        call is summarised without logging credentials
src/links.js            http(s)-only guard for links opened from API payloads
src/preload.js          contextBridge: window.api.call(method, …) + helpers
renderer/api-ui.js      catalogue-driven engine: forms from schemas, result
                        rendering, product screens, "All operations"
renderer/product-views.js  declarative tab/section/context descriptors
renderer/renderer.js    app shell, VPS screens, dashboard, API console, settings
```

Every operation is a client method named after its `operationId`
(`VPS_getActionsV1` → `vpsGetActionsV1`), taking one flat parameter object —
path parameters, query parameters and body fields are routed by the catalogue:

```js
await client.hostingListWebsitesV1({ page: 1, website_types: 'wordpress' });
await client.vpsSetHostnameV1({ virtualMachineId: 42, hostname: 'box.example.com' });
await client.request('reach_createANewContactV1', { email: 'a@b.c' });  // by operationId
await client.listAll('billingGetSubscriptionListV1');                   // walks every page
```

Required path parameters and required body fields are validated before a request
leaves the process; unknown body fields pass through, so the app keeps working if
the API gains a field before the spec is refreshed.

- The renderer reaches all of it through a **single validated dispatcher**
  (`api.call('listVMs')`, `api.call('hostingCreateWebsiteV1', {...})`, …);
  `main.js` resolves the method on the client, rejecting private/unknown names,
  and records mutations (anything not a `GET`) in the ops log.
- **contextIsolation on**, `nodeIntegration` off, strict CSP. Plain-DOM
  renderer via a tiny `h()` helper, with shared `table()`, `openForm()`,
  `confirmDialog()`, `modalPanel()` and `toast()`.

### Refreshing the API surface

```sh
curl -o spec/openapi.json https://developers.hostinger.com/openapi/openapi.json
npm run gen:api      # rewrites src/api-catalog.js and docs/API.md
npm test             # fails if the committed output is stale
```

New endpoints become client methods and appear in the API Console and in their
product tab's "All operations" section without any further code.

---

## Configuration

Reads the **same** JSON the Go TUI uses, so both stay in sync:

- `$HOSTINGER_CONFIG` (if set)
- `$XDG_CONFIG_HOME/hostinger-tui/config.json` or `~/.config/hostinger-tui/config.json`
- `<userData>/config.json` (fallback)

Env overrides (win over the file): `HOSTINGER_TOKEN`, `HOSTINGER_API_BASE_URL`.

```jsonc
{
  "api": { "token": "…", "base_url": "https://developers.hostinger.com" },
  "ssh": { "user": "root", "port": 22, "identity_file": "~/.ssh/id_ed25519" },
  "ssh_by_vm": { "12345": { "user": "root", "port": 2222 } }
}
```

Open **⚙ Settings** (or `Ctrl+,`) and paste your token from
hPanel → Account → API. The token inherits your account's permissions, so the
tabs for products you don't own will simply come back empty. The per-VM
`ssh_by_vm` overrides drive the **Copy SSH command** button on VM details.

> The API allows 90 requests/minute — counted per token for authenticated calls
> (per IP when unauthenticated), with domain availability checks metered
> separately. List screens page through results, so a very large account can
> approach that limit — the client backs off and retries on `429`.

---

## Develop / run / build

```sh
make install      # npm install (downloads Electron + electron-builder)
make test         # unit tests (node:test — no Electron, no network)
make gen-api      # regenerate the catalogue + docs from spec/openapi.json
make run          # launch the app
make dev          # launch with devtools open (renderer console mirrored to stdout)
                  # HOSTINGER_DEBUG=1 mirrors the console without devtools

make deb          # .deb for host arch              -> dist/
make deb-amd64    # / deb-arm64 / deb-armhf
make debs         # all three arches
make appimage     # portable AppImage
make dist         # deb + AppImage
```

…or `./build-deb.sh [amd64|arm64|armhf]`. Install with
`sudo apt install ./dist/hostinger-electron_0.3.0_amd64.deb`.

## License

MIT.
