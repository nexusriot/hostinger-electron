# Hostinger API reference

Complete reference for the [Hostinger API](https://developers.hostinger.com/), generated from the
official OpenAPI document ([`spec/openapi.json`](../spec/openapi.json), `openapi: 3.0.0`,
spec version **6.5.0**) by [`tools/gen-api.js`](../tools/gen-api.js). Regenerate with `npm run gen:api`.

The API exposes **478 operations** across **14 products** and **105 tags**.
(18 of those are flagged `x-scalar-ignore` in the spec — superseded endpoints the public reference at
<https://docs.hostinger.com/api-reference/endpoints> no longer lists; they are documented here and marked deprecated.)
**Every one of them is implemented** in [`src/hostinger-client.js`](../src/hostinger-client.js): each row below names the
client method, callable from the renderer as `window.api.call(<method>, params)` and reachable in the UI
from the product tab that owns it (or from the **API Console** tab, which can run any operation).

---

## Conventions

| | |
|---|---|
| **Base URL** | `https://developers.hostinger.com` |
| **Auth** | `Authorization: Bearer <API_TOKEN>` (HTTP bearer). Tokens are created at <https://hpanel.hostinger.com/profile/api>, inherit the owning user's permissions and may expire. |
| **Content type** | Requests send `Content-Type: application/json`; `POST`/`PUT`/`PATCH` carry a JSON body. |
| **Pagination** | 42 operations take a `page` parameter (Agency Hosting, Ecommerce, Hosting, Mail, Reach, VPS); 31 of them also take `per_page` (default 25, max 100) and the other 11 use a fixed page size. Paginated responses carry a `meta` block (`current_page`, `per_page`, `total`) — there is no `last_page` or next link. The client's `listAll()` walks every page. |
| **Rate limiting** | 90 requests/minute, counted per token for authenticated requests and per IP otherwise; domain availability checks are metered separately. Over-limit returns `429`; authenticated responses carry `X-RateLimit-Limit` and `X-RateLimit-Remaining`, and a `429` adds `Retry-After`. |
| **Errors** | Every error body is JSON: `{ "message": "…", "correlation_id": "…" }`. The same ID is sent as the `x-correlation-id` response header — quote it in support tickets. A `422` adds an `errors` object keyed by field name, each value a list of messages. |
| **Status codes** | `200` success · `201` created · `202` accepted, completes asynchronously (15 operations) · `400` bad request · `401` missing/expired/revoked token · `403` not permitted · `404` not found · `409` conflict (may carry `Retry-After`) · `422` validation failed · `429` rate limited · `5xx` Hostinger-side failure. |
| **VPS actions** | Mutating VPS calls return an **action** record (`id`, `name`, `state`, `created_at`, `updated_at`); `state` is one of `success`, `error`, `delayed`, `sent`, `created`, `started`, `cancelled`. Poll `GET /api/vps/v1/virtual-machines/{virtualMachineId}/actions/{actionId}` until it reaches `success`, `error` or `cancelled`. The client's `waitForAction(vmId, actionId)` does the polling. |
| **Hosting jobs** | 13 hosting/WordPress operations answer `202` with a `job_id`. Poll `GET /api/hosting/v1/jobs/{job_id}` (`hostingGetJobStatusV1`); `status` is one of `queued`, `running`, `succeeded`, `failed` and `error.message` says why a job failed. The client's `waitForJob(jobId)` does the polling. |
| **Purchases** | The purchase endpoints (billing orders, subscription renewals, domain registration, VPS creation) may answer `202` while the payment is processing — poll the resource rather than resending. |
| **Deprecation** | 25 operations are marked deprecated; they still work and stay callable here. 23 name a successor — see [Deprecated operations](#deprecated-operations). |

### Client behaviour

`src/hostinger-client.js` is the only network seam. It uses `fetch` with a 20 s `AbortController`
timeout and makes up to 3 attempts per call:

- `429` is retried for every verb, waiting for `Retry-After` when the API sends it (capped at 15 s),
  otherwise with exponential back-off (500 ms → 1 s).
- `5xx` and network failures/timeouts are retried **only for idempotent verbs** (`GET`, `PUT`, `DELETE`).
  A `POST`/`PATCH` whose outcome is unknown is never repeated, so a purchase, a renewal or a campaign
  send cannot be issued twice.
- Any other `4xx` fails immediately.

The client keeps the last `X-RateLimit-Limit` / `X-RateLimit-Remaining` reading (`client.rateLimit`, shown in
the app's top bar). While walking a paginated list it runs at full speed until a tenth of the budget
(at least 5 requests) is left, then drops to one request per `60 s / limit` so the walk never trips a `429`.

Failures surface as `HError` with `status`, `method`, `path`, the API `message`, the `correlationId`
and — for a `422` — the per-field `errors` map. Collections are unwrapped from either a bare array or
a `{ "data": [...] }` envelope. Generated methods validate required path parameters and required body
fields before any request leaves the process, and URL-encode every path parameter.

`v2GetDomainVerificationsDIRECT` is documented as a `GET` with a JSON request body.
`fetch` cannot send one, so the client serialises those fields as bracketed query parameters
(`domains[]=example.com&domains[]=…`) instead.

```js
// every operation is a method; parameters are one flat object
await client.hostingListWebsitesV1({ page: 1, website_types: 'wordpress' });
await client.vpsGetActionsV1({ virtualMachineId: 1268054 });
await client.dnsUpdateDNSRecordsV1({ domain: 'example.com', overwrite: true, zone: [...] });
// …or generically, by name or by OpenAPI operationId
await client.request('hosting_listWebsitesV1', { page: 1 });
await client.listAll('hostingListWebsitesV1');          // walks every page
const { job_id } = await client.hostingUpdatePHPVersionV2({ username, domain, version: '8.3' });
await client.waitForJob(job_id);                         // 202 Accepted → poll until succeeded/failed
const action = await client.restartVM(1268054);
await client.waitForAction(1268054, action.id);           // poll until success/error/cancelled
```

---

## Products

| Product | Operations | Groups |
|---|---:|---|
| [Agency Hosting](#agency-hosting) | 40 | Cache, Cron Jobs, Databases, Datacenters, Domains, Files, Metrics, Orders, PHP, SSL, Website Setups, Websites, WordPress |
| [Agent Readiness](#agent-readiness) | 3 | Checks, Scans |
| [Billing](#billing) | 11 | Catalog, Orders, Payment methods, Promotions, Subscriptions |
| [DNS](#dns) | 9 | Propagation, Snapshot, Zone |
| [Domain Access Verifier](#domain-access-verifier) | 1 | Verifications |
| [Domains](#domains) | 47 | Availability, Folders, Forwarding, Move, Portfolio, Transfer, WHOIS |
| [Ecommerce](#ecommerce) | 35 | Discounts, Miscellaneous, Orders, Payments, Product variants, Products, Sales channels, Shipping, Stores, Webhooks |
| [GPU](#gpu) | 12 | Catalog, Exposed services, Instances |
| [Hosting](#hosting) | 91 | Cache, CDN, Cron Jobs, Databases, Datacenters, Domains, Files, Git, Headless, Jobs, NodeJS, Orders, PHP, PocketBase, Redirects, SSL, Websites |
| [Mail](#mail) | 38 | Aliases, API Tokens, Autoreplies, Catchalls, Forwarders, Logs, Mailboxes, Orders, Webhooks |
| [Managed Apps](#managed-apps) | 3 | Data centers, Virtual machines |
| [Reach](#reach) | 74 | Automations, Campaigns, Contact Fields, Contacts, Forms, Integrations, Profiles, Segments, Tags, Templates |
| [VPS](#vps) | 66 | Actions, Backups, Data centers, Docker Manager, Firewall, Malware scanner, OS Templates, Post-install scripts, PTR records, Public Keys, Recovery, Snapshots, SSH Keys, Virtual machine |
| [WordPress](#wordpress) | 48 | AI Content, AI Tools, Installations, LiteSpeed Cache, Login, Maintenance, Object Cache, Plugins, Themes |

---

## Agency Hosting

### Agency Hosting · Cache

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/agency-hosting/v1/websites/{website_uid}/cache` | `agencyHostingClearWebsiteCacheV1` | Clear website cache |

<details><summary><code>agencyHostingClearWebsiteCacheV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

### Agency Hosting · Cron Jobs

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/agency-hosting/v1/websites/{website_uid}/cron-jobs/{uuid}` | `agencyHostingDeleteWebsiteCronJobV1` | Delete website cron job |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}/cron-jobs` | `agencyHostingListWebsiteCronJobsV1` | List website cron jobs |
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/cron-jobs` | `agencyHostingCreateWebsiteCronJobV1` | Create website cron job |

<details><summary><code>agencyHostingDeleteWebsiteCronJobV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `uuid` | path | `string` | **yes** | Unique identifier of the cron job as returned by the list cron jobs endpoint. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>agencyHostingListWebsiteCronJobsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `AgencyHosting.V1.Websites.CronJobs.CronJobResource` under `data` with pagination `meta` — fields: `uuid`, `time`, `command`, `created_at`

</details>

<details><summary><code>agencyHostingCreateWebsiteCronJobV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `time` | body | `string` | **yes** | Cron schedule expression (standard 5-field crontab syntax). |
| `command` | body | `string` | **yes** | Command to run on the schedule. Must not contain pipe (\|) or redirection (<, >) characters. |

**Returns** `200` · one `AgencyHosting.V1.Websites.CronJobs.CronJobResource` — fields: `uuid`, `time`, `command`, `created_at`

</details>

### Agency Hosting · Databases

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/agency-hosting/v1/websites/{website_uid}/databases/{database_name}/users/{database_user_name}` | `agencyHostingDeleteWebsiteDatabaseUserV1` | Delete website database user |
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/databases/{database_name}/users` | `agencyHostingCreateWebsiteDatabaseUserV1` | Create website database user |
| `DELETE` | `/api/agency-hosting/v1/websites/{website_uid}/databases/{database_name}` | `agencyHostingDeleteWebsiteDatabaseV1` | Delete website database |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}/databases` | `agencyHostingListWebsiteDatabasesV1` | List website databases |
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/databases` | `agencyHostingCreateWebsiteDatabaseV1` | Create website database |

<details><summary><code>agencyHostingDeleteWebsiteDatabaseUserV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `database_name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |
| `database_user_name` | path | `string` | **yes** | Database username as returned by the list databases endpoint. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>agencyHostingCreateWebsiteDatabaseUserV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `database_name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |
| `database_user` | body | `string` | **yes** | Database username to create (alphanumeric and underscores). — min length 3; max length 12 |
| `password` | body | `string` | **yes** | Password for the database user (requires mixed case, letters, and numbers). — min length 8; max length 50 |
| `host` | body | `string` | no | Host the user connects from (IPv4, IPv6, % wildcard, or localhost). Defaults to localhost. — min length 1; max length 40; nullable |

**Returns** `200` · one `AgencyHosting.V1.Websites.Databases.DatabaseUserResource` — fields: `name`, `host`, `created_at`

</details>

<details><summary><code>agencyHostingDeleteWebsiteDatabaseV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `database_name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>agencyHostingListWebsiteDatabasesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `AgencyHosting.V1.Websites.Databases.DatabaseResource` under `data` with pagination `meta` — fields: `name`, `created_at`, `users`

</details>

<details><summary><code>agencyHostingCreateWebsiteDatabaseV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `database_name` | body | `string` | **yes** | Database name to create (alphanumeric characters). — min length 3; max length 30 |
| `database_user` | body | `string` | **yes** | Database username to create alongside the database (alphanumeric characters). — min length 3; max length 12 |
| `password` | body | `string` | **yes** | Password for the database user (requires mixed case, letters, and numbers). — min length 8; max length 50 |

**Returns** `200` · one `AgencyHosting.V1.Websites.Databases.DatabaseResource` — fields: `name`, `created_at`, `users`

</details>

### Agency Hosting · Datacenters

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/agency-hosting/v1/orders/{order_id}/datacenters` | `agencyHostingListAvailableDatacentersV1` | List available datacenters |

<details><summary><code>agencyHostingListAvailableDatacentersV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | path | `integer` | **yes** | Agency Plan order ID |

**Returns** `200` · a collection of `AgencyHosting.V1.Datacenters.DatacenterResource` — fields: `title`, `code`, `country`, `coordinates`, `pinger_url`

</details>

### Agency Hosting · Domains

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/agency-hosting/v1/domains` | `agencyHostingListDomainsV1` | List domains |
| `DELETE` | `/api/agency-hosting/v1/websites/{website_uid}/domains/{domain}` | `agencyHostingUnlinkDomainFromWebsiteV1` | Unlink domain from website |
| `PUT` | `/api/agency-hosting/v1/websites/{website_uid}/domains/{from_domain}` | `agencyHostingChangeWebsiteDomainV1` | Change website domain |
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/domains` | `agencyHostingLinkDomainToWebsiteV1` | Link domain to website |

<details><summary><code>agencyHostingListDomainsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |
| `website_uuids` | query | `array` | no | Filter by website UIDs — nullable |

**Returns** `200` · a collection of `AgencyHosting.V1.Domains.DomainResource` under `data` with pagination `meta` — fields: `fqdn`, `website_uid`, `created_at`

</details>

<details><summary><code>agencyHostingUnlinkDomainFromWebsiteV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>agencyHostingChangeWebsiteDomainV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `from_domain` | path | `string` | **yes** | Current domain name to change from |
| `domain` | body | `string` | **yes** | New domain to assign to the website. Set to null to revert to the temporary domain. — nullable |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>agencyHostingLinkDomainToWebsiteV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `domain` | body | `string` | **yes** | Fully qualified domain name to link to the website |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

### Agency Hosting · Files

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/files/import-archive` | `agencyHostingImportWebsiteFromArchiveV1` | Import website from archive |
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/files/upload-urls` | `agencyHostingGenerateUploadURLV1` | Generate upload URL |

<details><summary><code>agencyHostingImportWebsiteFromArchiveV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `archive_name` | body | `string` | **yes** | Archive filename (e.g., archive.zip). The file must already be uploaded to the website's .h5g/ directory. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>agencyHostingGenerateUploadURLV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

**Returns** `200` · one `AgencyHosting.V1.Files.UploadUrlResource` — fields: `url`, `auth_key`, `rest_auth_key`

</details>

### Agency Hosting · Metrics

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/agency-hosting/v1/orders/{order_id}/disk-usage-metrics` | `agencyHostingListAgencyPlanOrderDiskUsageMetricsV1` | List Agency Plan order disk usage metrics |
| `GET` | `/api/agency-hosting/v1/orders/{order_id}/resource-usage-metrics` | `agencyHostingListOrderResourceUsageMetricsV1` | List order resource usage metrics |

<details><summary><code>agencyHostingListAgencyPlanOrderDiskUsageMetricsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | path | `integer` | **yes** | Agency Plan order ID |
| `time_frame_days` | query | `integer` | no | Length of the window in days, ending now. Bucket size grows with the window. — one of `1`, `7`, `14`, `30`; default `1` |

**Returns** `200` · one `AgencyHosting.V1.Orders.DiskUsageMetrics.MetricsResource` — fields: `limits`, `metrics`

</details>

<details><summary><code>agencyHostingListOrderResourceUsageMetricsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | path | `integer` | **yes** | Agency Plan order ID |
| `time_frame_hours` | query | `integer` | no | Length of the window in hours, ending now. Bucket size grows with the window. — one of `1`, `24`, `168`, `336`, `720`; default `24` |

**Returns** `200` · one `AgencyHosting.V1.Orders.ResourceUsageMetrics.MetricsResource` — fields: `limits`, `metrics`, `websites`

</details>

### Agency Hosting · Orders

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/agency-hosting/v1/orders` | `agencyHostingListOrdersV1` | List orders |

<details><summary><code>agencyHostingListOrdersV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `AgencyHosting.V1.Orders.OrderResource` under `data` with pagination `meta` — fields: `id`, `client_id`, `status`, `plan`, `datacenter`, `created_at`

</details>

### Agency Hosting · PHP

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/agency-hosting/v1/orders/{order_id}/websites/php-settings/versions` | `agencyHostingListAvailablePHPVersionsForAnOrderV1` | List available PHP versions for an order |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}/php-settings/extensions` | `agencyHostingListPHPExtensionsForAWebsiteV1` | List PHP extensions for a website |
| `PUT` | `/api/agency-hosting/v1/websites/{website_uid}/php-settings/extensions` | `agencyHostingReplaceWebsitePHPExtensionsV1` | Replace website PHP extensions |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}/php-settings/options` | `agencyHostingListPHPOptionsForAWebsiteV1` | List PHP options for a website |
| `PUT` | `/api/agency-hosting/v1/websites/{website_uid}/php-settings/options` | `agencyHostingReplaceWebsitePHPOptionsV1` | Replace website PHP options |
| `PATCH` | `/api/agency-hosting/v1/websites/{website_uid}/php-settings/version` | `agencyHostingUpdateWebsitePHPVersionV1` | Update website PHP version |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}/php-settings/versions` | `agencyHostingListAvailablePHPVersionsForAWebsiteV1` | List available PHP versions for a website |

<details><summary><code>agencyHostingListAvailablePHPVersionsForAnOrderV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | path | `integer` | **yes** | Agency Plan order ID |

**Returns** `200` · a collection of `AgencyHosting.V1.Php.VersionResource` — fields: `version`

</details>

<details><summary><code>agencyHostingListPHPExtensionsForAWebsiteV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

**Returns** `200` · a collection of `AgencyHosting.V1.Php.ExtensionResource` — fields: `name`, `description`, `state`

</details>

<details><summary><code>agencyHostingReplaceWebsitePHPExtensionsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `extensions` | body | `array` | **yes** | Extension names, exactly as returned by the extensions endpoint. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>agencyHostingListPHPOptionsForAWebsiteV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

**Returns** `200` · a collection of `AgencyHosting.V1.Php.OptionResource` — fields: `name`, `description`, `default_value`, `allowed_values`, `value`, `type`

</details>

<details><summary><code>agencyHostingReplaceWebsitePHPOptionsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `options` | body | `json` | **yes** | Option names and values. Each name must be one of the options returned by the options endpoint, and each value must satisfy that option's allowed_values when it declares them. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>agencyHostingUpdateWebsitePHPVersionV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `version` | body | `string` | **yes** | PHP version to switch the website to, as major.minor. Must be one of the versions returned by the available versions endpoint. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>agencyHostingListAvailablePHPVersionsForAWebsiteV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

**Returns** `200` · a collection of `AgencyHosting.V1.Php.VersionResource` — fields: `version`

</details>

### Agency Hosting · SSL

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/domains/{domain}/ssl/reinstall` | `agencyHostingReinstallWebsiteSSLV1` | Reinstall website SSL |
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/domains/{domain}/ssl/setup` | `agencyHostingInstallWebsiteSSLV1` | Install website SSL |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}/domains/{domain}/ssl/status` | `agencyHostingGetWebsiteSSLStatusV1` | Get website SSL status |
| `DELETE` | `/api/agency-hosting/v1/websites/{website_uid}/domains/{domain}/ssl` | `agencyHostingUninstallWebsiteSSLV1` | Uninstall website SSL |

<details><summary><code>agencyHostingReinstallWebsiteSSLV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>agencyHostingInstallWebsiteSSLV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>agencyHostingGetWebsiteSSLStatusV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `AgencyHosting.V1.Ssl.SslStatusResource` — fields: `status`, `is_custom`, `expires_at`

</details>

<details><summary><code>agencyHostingUninstallWebsiteSSLV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

### Agency Hosting · Website Setups

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/agency-hosting/v1/orders/{order_id}/websites/setups/{setup_uuid}` | `agencyHostingGetWebsiteSetupStatusV1` | Get website setup status |
| `POST` | `/api/agency-hosting/v1/orders/{order_id}/websites/setups` | `agencyHostingCreateANewWebsiteV1` | Create a new website |

<details><summary><code>agencyHostingGetWebsiteSetupStatusV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | path | `integer` | **yes** | Agency Plan order ID |
| `setup_uuid` | path | `string` | **yes** | Website setup UUID |

**Returns** `200` · one `AgencyHosting.V1.Setups.WebsiteSetupStatusResource` — fields: `website_uid`, `status`

</details>

<details><summary><code>agencyHostingCreateANewWebsiteV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | path | `integer` | **yes** | Agency Plan order ID |
| `datacenter_code` | body | `string` | **yes** | Datacenter code where the website should be provisioned. Available codes depend on live capacity and are not a fixed set. |
| `flavor` | body | `string` | **yes** | Setup flavor: a specific WordPress version in the format `wp-<major>.<minor>` or `wp-<major>.<minor>.<patch>` (e.g. `wp-6.8.2`), or `php-fpm` for a plain PHP stack. Generic versions like `wp-latest`… |
| `settings` | body | `json` | **yes** | Website settings |
| `domain` | body | `string` | no | Primary domain to attach to the website. Omit or set to null to get a free auto-generated *.hostingersite.com subdomain instead. — nullable |
| `type` | body | `string` | no | Website type — one of `node-static`; nullable |
| `wordpress` | body | `json` | no | WordPress installation options |

**Returns** `200` · one `AgencyHosting.V1.Setups.WebsiteSetupResource` — fields: `setup_uuid`

</details>

### Agency Hosting · Websites

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/build-assets` | `agencyHostingBuildWebsiteNodeJSAssetsV1` | Build website NodeJS assets |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}/processes` | `agencyHostingListWebsiteProcessesV1` | List website processes |
| `DELETE` | `/api/agency-hosting/v1/websites/{website_uid}` | `agencyHostingDeleteWebsiteV1` | Delete website |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}` | `agencyHostingGetWebsiteDetailsV1` | Get website details |
| `GET` | `/api/agency-hosting/v1/websites` | `agencyHostingListAgencyPlanWebsitesV1` | List Agency Plan websites |

<details><summary><code>agencyHostingBuildWebsiteNodeJSAssetsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `archive_path` | body | `string` | **yes** | Directory, relative to the website document root, where the uploaded site archive currently lives. Most commonly this is simply `public_html`. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>agencyHostingListWebsiteProcessesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

**Returns** `200` · a collection of `AgencyHosting.V1.Websites.WebsiteProcessResource` — fields: `id`, `type`, `status`

</details>

<details><summary><code>agencyHostingDeleteWebsiteV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>agencyHostingGetWebsiteDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

**Returns** `200` · one `AgencyHosting.V1.Websites.WebsiteResource` — fields: `uid`, `ipv4`, `flavor`, `type`, `description`, `state`, `created_at`, `domains`, `preview_domain`, `settings`, `wordpress`, `remote_access`, `server`, `order`, `user`, `staging_root`

</details>

<details><summary><code>agencyHostingListAgencyPlanWebsitesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |
| `order_ids` | query | `array` | no | Filter by order IDs. Accepts a comma-separated list. — nullable |
| `states` | query | `array` | no | Filter by website state. Accepts a comma-separated list. — one of `active`, `locked`, `suspended`, `deleting`, `deleted`; nullable |
| `website_types` | query | `array` | no | Filter by detected website type, e.g. wordpress,nodejs. Accepts a comma-separated list. — one of `wordpress`, `builder`, `horizons`, `nodejs`, `other`; nullable |
| `domain` | query | `string` | no | Filter by domain name (case-insensitive substring match) — nullable |

**Returns** `200` · a collection of `AgencyHosting.V1.Websites.WebsiteListItemResource` under `data` with pagination `meta` — fields: `id`, `client_id`, `order_id`, `platform`, `state`, `created_at`, `plan`, `details`, `suspension_reason`

</details>

### Agency Hosting · WordPress

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `PATCH` | `/api/agency-hosting/v1/websites/{website_uid}/wordpress/settings/version` | `agencyHostingChangeWordPressVersionV1` | Change WordPress version |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}/wordpress/settings/versions` | `agencyHostingListAvailableWordPressVersionsV1` | List available WordPress versions |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}/wordpress/settings` | `agencyHostingGetWordPressSettingsV1` | Get WordPress settings |

<details><summary><code>agencyHostingChangeWordPressVersionV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `version` | body | `string` | **yes** | Target WordPress core version to install. Must be one of the available versions. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>agencyHostingListAvailableWordPressVersionsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

**Returns** `200` · a collection of `AgencyHosting.V1.WordPress.VersionResource` — fields: `version`

</details>

<details><summary><code>agencyHostingGetWordPressSettingsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

**Returns** `200` · one `AgencyHosting.V1.WordPress.SettingsResource` — fields: `core_version`, `is_lite_speed_cache_enabled`, `is_object_cache_enabled`, `is_maintenance_mode_enabled`

</details>

---

## Agent Readiness

### Agent Readiness · Checks

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/agent-readiness/v1/checks` | `agentReadinessListChecksV1` | List checks |

<details><summary><code>agentReadinessListChecksV1</code> — response</summary>

**Returns** `200` · a collection of `AgentReadiness.V1.Checks.CheckResource` — fields: `id`, `name`, `category`, `category_label`, `weight`

</details>

### Agent Readiness · Scans

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/agent-readiness/v1/scans/{domain}` | `agentReadinessGetAgentReadinessScanV1` | Get agent readiness scan |
| `POST` | `/api/agent-readiness/v1/scans` | `agentReadinessRunAgentReadinessScanV1` | Run agent readiness scan |

<details><summary><code>agentReadinessGetAgentReadinessScanV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name the scan was run for |

**Returns** `200` · one `AgentReadiness.V1.Scans.ScanResource` — fields: `domain`, `status`, `score`, `grade`, `is_unreachable`, `scanner_version`, `is_outdated`, `scanned_at`, `categories`, `unassessed_categories`, `results`

</details>

<details><summary><code>agentReadinessRunAgentReadinessScanV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name or full URL of the website to scan. Only the host is used. |

**Returns** `200` · one `AgentReadiness.V1.Scans.ScanResource` — fields: `domain`, `status`, `score`, `grade`, `is_unreachable`, `scanner_version`, `is_outdated`, `scanned_at`, `categories`, `unassessed_categories`, `results`

</details>

---

## Billing

### Billing · Catalog

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/billing/v1/catalog` | `billingGetCatalogItemListV1` | Get catalog item list |

<details><summary><code>billingGetCatalogItemListV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `category` | query | `string` | no | Filter catalog items by category — one of `DOMAIN`, `VPS`, `EMAIL`, `HOSTING` |
| `name` | query | `string` | no | Filter catalog items by name. Use `*` for wildcard search, e.g. `.COM*` to find .com domain |

**Returns** `200` · a collection of `Billing.V1.Catalog.CatalogItemResource` — fields: `id`, `name`, `category`, `metadata`, `prices`

</details>

### Billing · Orders

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/billing/v1/orders` | `billingCreatePurchaseOrderV1` | Create purchase order |

<details><summary><code>billingCreatePurchaseOrderV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `payment_method_id` | body | `integer` | no | Payment method ID, default will be used if not provided |
| `items` | body | `json` | **yes** | Catalog price items to purchase |
| `coupons` | body | `array` | no | Discount coupon codes |

**Returns** `200` · one `Billing.V1.Order.OrderResource` — fields: `id`, `subscription_id`, `status`, `currency`, `subtotal`, `total`, `billing_address`, `created_at`, `updated_at`

</details>

### Billing · Payment methods

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/billing/v1/payment-methods/{paymentMethodId}` | `billingDeletePaymentMethodV1` | Delete payment method |
| `POST` | `/api/billing/v1/payment-methods/{paymentMethodId}` | `billingSetDefaultPaymentMethodV1` | Set default payment method |
| `GET` | `/api/billing/v1/payment-methods` | `billingGetPaymentMethodListV1` | Get payment method list |

<details><summary><code>billingDeletePaymentMethodV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `paymentMethodId` | path | `integer` | **yes** | Payment method ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>billingSetDefaultPaymentMethodV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `paymentMethodId` | path | `integer` | **yes** | Payment method ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>billingGetPaymentMethodListV1</code> — response</summary>

**Returns** `200` · a collection of `Billing.V1.PaymentMethod.PaymentMethodResource` — fields: `id`, `name`, `identifier`, `payment_method`, `is_default`, `is_expired`, `is_suspended`, `created_at`, `expires_at`, `suspended_at`

</details>

### Billing · Promotions

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/billing/v1/promotions/{promotionCode}/claim` | `billingClaimPromotionV1` | Claim promotion |
| `GET` | `/api/billing/v1/promotions` | `billingGetClaimablePromotionListV1` | Get claimable promotion list |

<details><summary><code>billingClaimPromotionV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `promotionCode` | path | `string` | **yes** | Promotion code, the `code` of a promotion from the claimable promotion list |

**Returns** `200` · one `Billing.V1.Subscription.TrialSubscriptionResource` — fields: `id`, `name`, `status`, `billing_period`, `billing_period_unit`, `currency_code`, `total_price`, `renewal_price`, `trial_ends_at`, `created_at`

</details>

<details><summary><code>billingGetClaimablePromotionListV1</code> — response</summary>

**Returns** `200` · a collection of `Billing.V1.Promotion.PromotionResource` — fields: `code`, `name`, `type`, `item`, `trial_type`, `trial_duration_days`, `expires_at`

</details>

### Billing · Subscriptions

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/billing/v1/subscriptions/{subscriptionId}/auto-renewal/disable` | `billingDisableAutoRenewalV1` | Disable auto-renewal |
| `PATCH` | `/api/billing/v1/subscriptions/{subscriptionId}/auto-renewal/enable` | `billingEnableAutoRenewalV1` | Enable auto-renewal |
| `POST` | `/api/billing/v1/subscriptions/{subscriptionId}/renew` | `billingRenewSubscriptionV1` | Renew subscription |
| `GET` | `/api/billing/v1/subscriptions` | `billingGetSubscriptionListV1` | Get subscription list |

<details><summary><code>billingDisableAutoRenewalV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `subscriptionId` | path | `string` | **yes** | Subscription ID |

**Returns** `200` · one `Billing.V1.Subscription.SubscriptionResource` — fields: `id`, `name`, `status`, `billing_period`, `billing_period_unit`, `currency_code`, `total_price`, `renewal_price`, `is_auto_renewed`, `created_at`, `expires_at`, `next_billing_at`

</details>

<details><summary><code>billingEnableAutoRenewalV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `subscriptionId` | path | `string` | **yes** | Subscription ID |

**Returns** `200` · one `Billing.V1.Subscription.SubscriptionResource` — fields: `id`, `name`, `status`, `billing_period`, `billing_period_unit`, `currency_code`, `total_price`, `renewal_price`, `is_auto_renewed`, `created_at`, `expires_at`, `next_billing_at`

</details>

<details><summary><code>billingRenewSubscriptionV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `subscriptionId` | path | `string` | **yes** | Subscription ID |
| `payment_method_id` | body | `integer` | no | Payment method ID, default will be used if not provided |
| `coupons` | body | `array` | no | Discount coupon codes |

**Returns** `200` · one `Billing.V1.Order.OrderResource` — fields: `id`, `subscription_id`, `status`, `currency`, `subtotal`, `total`, `billing_address`, `created_at`, `updated_at`

</details>

<details><summary><code>billingGetSubscriptionListV1</code> — response</summary>

**Returns** `200` · a collection of `Billing.V1.Subscription.SubscriptionResource` — fields: `id`, `name`, `status`, `billing_period`, `billing_period_unit`, `currency_code`, `total_price`, `renewal_price`, `is_auto_renewed`, `created_at`, `expires_at`, `next_billing_at`

</details>

---

## DNS

### DNS · Propagation

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/dns/v1/propagation/{domain}/{type}` | `dnsCheckDNSRecordPropagationV1` | Check DNS record propagation |

<details><summary><code>dnsCheckDNSRecordPropagationV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain or host name to check, either a domain or a subdomain |
| `type` | path | `string` | **yes** | DNS record type to check, uppercase. One of: A, AAAA, CAA, CNAME, DNAME, DNSKEY, HTTPS, LOC, MX, NS, PTR, SOA, SRV, SSHFP, SVCB, TLSA, TXT, URI. PTR takes the reverse name, e.g. 10.2.0.192.in-addr.ar… |

**Returns** `200` · one `DNS.V1.Propagation.PropagationReportResource` — fields: `authoritative`, `vantage_points`

</details>

### DNS · Snapshot

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/dns/v1/snapshots/{domain}/{snapshotId}/restore` | `dnsRestoreDNSSnapshotV1` | Restore DNS snapshot |
| `GET` | `/api/dns/v1/snapshots/{domain}/{snapshotId}` | `dnsGetDNSSnapshotV1` | Get DNS snapshot |
| `GET` | `/api/dns/v1/snapshots/{domain}` | `dnsGetDNSSnapshotListV1` | Get DNS snapshot list |

<details><summary><code>dnsRestoreDNSSnapshotV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `snapshotId` | path | `integer` | **yes** | Snapshot ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>dnsGetDNSSnapshotV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `snapshotId` | path | `integer` | **yes** | Snapshot ID |

**Returns** `200` · one `DNS.V1.Snapshot.SnapshotWithContentResource` — fields: `id`, `reason`, `snapshot`, `created_at`

</details>

<details><summary><code>dnsGetDNSSnapshotListV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · a collection of `DNS.V1.Snapshot.SnapshotResource` — fields: `id`, `reason`, `created_at`

</details>

### DNS · Zone

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/dns/v1/zones/{domain}/reset` | `dnsResetDNSRecordsV1` | Reset DNS records |
| `POST` | `/api/dns/v1/zones/{domain}/validate` | `dnsValidateDNSRecordsV1` | Validate DNS records |
| `DELETE` | `/api/dns/v1/zones/{domain}` | `dnsDeleteDNSRecordsV1` | Delete DNS records |
| `GET` | `/api/dns/v1/zones/{domain}` | `dnsGetDNSRecordsV1` | Get DNS records |
| `PUT` | `/api/dns/v1/zones/{domain}` | `dnsUpdateDNSRecordsV1` | Update DNS records |

<details><summary><code>dnsResetDNSRecordsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `sync` | body | `boolean` | no | Determines if operation should be run synchronously — default `true` |
| `reset_email_records` | body | `boolean` | no | Determines if email records should be reset — default `true` |
| `whitelisted_record_types` | body | `array` | no | Specifies which record types to not reset |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>dnsValidateDNSRecordsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `overwrite` | body | `boolean` | no | If `true`, resource records (RRs) matching name and type will be deleted and new RRs will be created, otherwise resource records' ttl's are updated and new records are appended. If no matching RRs ar… — default `true` |
| `zone` | body | `json` | **yes** |  |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>dnsDeleteDNSRecordsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `filters` | body | `json` | **yes** | Filter records for deletion |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>dnsGetDNSRecordsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · a collection of `DNS.V1.Zone.RecordResource` — fields: `name`, `records`, `ttl`, `type`

</details>

<details><summary><code>dnsUpdateDNSRecordsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `overwrite` | body | `boolean` | no | If `true`, resource records (RRs) matching name and type will be deleted and new RRs will be created, otherwise resource records' ttl's are updated and new records are appended. If no matching RRs ar… — default `true` |
| `zone` | body | `json` | **yes** |  |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

---

## Domain Access Verifier

### Domain Access Verifier · Verifications

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/v2/direct/verifications/active` | `v2GetDomainVerificationsDIRECT` | Get domain verifications |

<details><summary><code>v2GetDomainVerificationsDIRECT</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domains` | body | `array` | **yes** | The list of domains for which to get verification details for. |

**Returns** `200` · one `DomainAccessVerifier.V2.Verifications.ActiveVerificationsCollection` under `data` — fields: `PENDING`, `VERIFIED`

</details>

---

## Domains

### Domains · Availability

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/domains/v1/availability/alternatives-from-description` | `domainsSuggestDomainNamesFromADescriptionV1` | Suggest domain names from a description |
| `POST` | `/api/domains/v1/availability/alternatives-from-domain` | `domainsSuggestDomainNamesFromADomainV1` | Suggest domain names from a domain |
| `POST` | `/api/domains/v1/availability` | `domainsCheckDomainAvailabilityV1` | Check domain availability |

<details><summary><code>domainsSuggestDomainNamesFromADescriptionV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `description` | body | `string` | **yes** | Free-text description of the project the domain is needed for — min length 2; max length 1000 |
| `limit` | body | `integer` | **yes** | Amount of domain names to suggest |

**Returns** `200` · a collection of `Domains.V1.Availability.AlternativeCollection`

</details>

<details><summary><code>domainsSuggestDomainNamesFromADomainV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name to base the suggestions on — min length 1; max length 255 |
| `limit` | body | `integer` | **yes** | Amount of domain names to suggest |

**Returns** `200` · a collection of `Domains.V1.Availability.AlternativeCollection`

</details>

<details><summary><code>domainsCheckDomainAvailabilityV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name (without TLD) |
| `tlds` | body | `array` | **yes** | TLDs list |
| `with_alternatives` | body | `boolean` | no | Should response include alternatives — default `false` |

**Returns** `200` · a collection of `Domains.V1.Availability.AvailabilityResource` — fields: `domain`, `is_available`, `is_alternative`, `is_premium`, `restriction`

</details>

### Domains · Folders

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/domains/v1/folders/{folderId}/domains` | `domainsRemoveDomainsFromFolderV1` | Remove domains from folder |
| `POST` | `/api/domains/v1/folders/{folderId}/domains` | `domainsAddDomainsToFolderV1` | Add domains to folder |
| `DELETE` | `/api/domains/v1/folders/{folderId}` | `domainsDeleteDomainFolderV1` | Delete domain folder |
| `PATCH` | `/api/domains/v1/folders/{folderId}` | `domainsUpdateDomainFolderV1` | Update domain folder |
| `GET` | `/api/domains/v1/folders` | `domainsGetDomainFolderListV1` | Get domain folder list |
| `POST` | `/api/domains/v1/folders` | `domainsCreateDomainFolderV1` | Create domain folder |

<details><summary><code>domainsRemoveDomainsFromFolderV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `folderId` | path | `integer` | **yes** | Folder ID |
| `domains` | body | `array` | **yes** | Domain names |

**Returns** `200` · one `Domains.V1.Folder.FolderResource` — fields: `id`, `name`, `sort_order`, `domains_count`, `created_at`, `updated_at`

</details>

<details><summary><code>domainsAddDomainsToFolderV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `folderId` | path | `integer` | **yes** | Folder ID |
| `domains` | body | `array` | **yes** | Domain names |

**Returns** `200` · one `Domains.V1.Folder.FolderResource` — fields: `id`, `name`, `sort_order`, `domains_count`, `created_at`, `updated_at`

</details>

<details><summary><code>domainsDeleteDomainFolderV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `folderId` | path | `integer` | **yes** | Folder ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsUpdateDomainFolderV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `folderId` | path | `integer` | **yes** | Folder ID |
| `name` | body | `string` | no | Folder name, unique within the account — min length 1; max length 60 |
| `sort_order` | body | `integer` | no | Zero-based position in the folder list. Other folders shift to make room; a value past the end places the folder last. — min 0; max 255 |

**Returns** `200` · one `Domains.V1.Folder.FolderResource` — fields: `id`, `name`, `sort_order`, `domains_count`, `created_at`, `updated_at`

</details>

<details><summary><code>domainsGetDomainFolderListV1</code> — response</summary>

**Returns** `200` · a collection of `Domains.V1.Folder.FolderResource` — fields: `id`, `name`, `sort_order`, `domains_count`, `created_at`, `updated_at`

</details>

<details><summary><code>domainsCreateDomainFolderV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `name` | body | `string` | **yes** | Folder name, unique within the account — min length 1; max length 60 |
| `sort_order` | body | `integer` | no | Zero-based position in the folder list. Other folders shift to make room; a value past the end places the folder last. Defaults to the end of the list. — min 0; max 255 |

**Returns** `200` · one `Domains.V1.Folder.FolderResource` — fields: `id`, `name`, `sort_order`, `domains_count`, `created_at`, `updated_at`

</details>

### Domains · Forwarding

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/domains/v1/forwarding/{domain}` | `domainsDeleteDomainForwardingV1` | Delete domain forwarding |
| `GET` | `/api/domains/v1/forwarding/{domain}` | `domainsGetDomainForwardingV1` | Get domain forwarding |
| `PUT` | `/api/domains/v1/forwarding/{domain}` | `domainsUpdateDomainForwardingV1` | Update domain forwarding |
| `POST` | `/api/domains/v1/forwarding` | `domainsCreateDomainForwardingV1` | Create domain forwarding |

<details><summary><code>domainsDeleteDomainForwardingV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsGetDomainForwardingV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Domains.V1.Forwarding.ForwardingResource` — fields: `domain`, `redirect_type`, `redirect_url`, `created_at`, `updated_at`

</details>

<details><summary><code>domainsUpdateDomainForwardingV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `redirect_type` | body | `string` | **yes** | Redirect type — one of `301`, `302` |
| `redirect_url` | body | `string` | **yes** | URL to forward domain to |

**Returns** `200` · one `Domains.V1.Forwarding.ForwardingResource` — fields: `domain`, `redirect_type`, `redirect_url`, `created_at`, `updated_at`

</details>

<details><summary><code>domainsCreateDomainForwardingV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name |
| `redirect_type` | body | `string` | **yes** | Redirect type — one of `301`, `302` |
| `redirect_url` | body | `string` | **yes** | URL to forward domain to |

**Returns** `200` · one `Domains.V1.Forwarding.ForwardingResource` — fields: `domain`, `redirect_type`, `redirect_url`, `created_at`, `updated_at`

</details>

### Domains · Move

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/domains/v1/move/incoming/{domain}` | `domainsRejectIncomingDomainMoveV1` | Reject incoming domain move |
| `GET` | `/api/domains/v1/move/incoming/{domain}` | `domainsGetIncomingDomainMoveV1` | Get incoming domain move |
| `PUT` | `/api/domains/v1/move/incoming/{domain}` | `domainsAcceptIncomingDomainMoveV1` | Accept incoming domain move |
| `GET` | `/api/domains/v1/move/incoming` | `domainsGetIncomingDomainMoveListV1` | Get incoming domain move list |
| `DELETE` | `/api/domains/v1/move/outgoing/{domain}` | `domainsCancelOutgoingDomainMoveV1` | Cancel outgoing domain move |
| `GET` | `/api/domains/v1/move/outgoing/{domain}` | `domainsGetOutgoingDomainMoveV1` | Get outgoing domain move |
| `POST` | `/api/domains/v1/move/outgoing/{domain}` | `domainsStartOutgoingDomainMoveV1` | Start outgoing domain move |
| `GET` | `/api/domains/v1/move/outgoing` | `domainsGetOutgoingDomainMoveListV1` | Get outgoing domain move list |

<details><summary><code>domainsRejectIncomingDomainMoveV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsGetIncomingDomainMoveV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `force_sync` | query | `boolean` | no | Re-check the move against the registry before responding. Only has an effect while the move is in the `activating` status. — default `false` |

**Returns** `200` · one `Domains.V1.Move.MoveResource` — fields: `domain`, `status`, `created_at`, `updated_at`

</details>

<details><summary><code>domainsAcceptIncomingDomainMoveV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `domain_contacts` | body | `json` | **yes** | WHOIS profiles of the accepting account. Only the contact types required by the TLD are applied, but all four IDs must be provided. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsGetIncomingDomainMoveListV1</code> — response</summary>

**Returns** `200` · a collection of `Domains.V1.Move.MoveResource` — fields: `domain`, `status`, `created_at`, `updated_at`

</details>

<details><summary><code>domainsCancelOutgoingDomainMoveV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsGetOutgoingDomainMoveV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Domains.V1.Move.MoveResource` — fields: `domain`, `status`, `created_at`, `updated_at`

</details>

<details><summary><code>domainsStartOutgoingDomainMoveV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `new_customer_email` | body | `string` | **yes** | Email address of the Hostinger account receiving the domain |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsGetOutgoingDomainMoveListV1</code> — response</summary>

**Returns** `200` · a collection of `Domains.V1.Move.MoveResource` — fields: `domain`, `status`, `created_at`, `updated_at`

</details>

### Domains · Portfolio

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/domains/v1/portfolio/{domain}/auth-code` | `domainsGetDomainAuthorizationCodeV1` | Get domain authorization code |
| `DELETE` | `/api/domains/v1/portfolio/{domain}/domain-lock` | `domainsDisableDomainLockV1` | Disable domain lock |
| `PUT` | `/api/domains/v1/portfolio/{domain}/domain-lock` | `domainsEnableDomainLockV1` | Enable domain lock |
| `PUT` | `/api/domains/v1/portfolio/{domain}/nameservers` | `domainsUpdateDomainNameserversV1` | Update domain nameservers |
| `DELETE` | `/api/domains/v1/portfolio/{domain}/privacy-protection` | `domainsDisablePrivacyProtectionV1` | Disable privacy protection |
| `PUT` | `/api/domains/v1/portfolio/{domain}/privacy-protection` | `domainsEnablePrivacyProtectionV1` | Enable privacy protection |
| `GET` | `/api/domains/v1/portfolio/{domain}/renewal` | `domainsGetDomainRenewalInformationV1` | Get domain renewal information |
| `POST` | `/api/domains/v1/portfolio/{domain}/setup` | `domainsCompleteDomainSetupV1` | Complete domain setup |
| `GET` | `/api/domains/v1/portfolio/{domain}` | `domainsGetDomainDetailsV1` | Get domain details |
| `POST` | `/api/domains/v1/portfolio/claim` | `domainsClaimFreeDomainV1` | Claim free domain |
| `GET` | `/api/domains/v1/portfolio` | `domainsGetDomainListV1` | Get domain list |
| `POST` | `/api/domains/v1/portfolio` | `domainsPurchaseNewDomainV1` | Purchase new domain |

<details><summary><code>domainsGetDomainAuthorizationCodeV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Domains.V1.Portfolio.AuthCode.AuthCodeResource` — fields: `auth_code`

</details>

<details><summary><code>domainsDisableDomainLockV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsEnableDomainLockV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsUpdateDomainNameserversV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `ns1` | body | `string` | **yes** | First name server |
| `ns2` | body | `string` | **yes** | Second name server |
| `ns3` | body | `string` | no | Third name server |
| `ns4` | body | `string` | no | Fourth name server |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsDisablePrivacyProtectionV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsEnablePrivacyProtectionV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsGetDomainRenewalInformationV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Domains.V1.Portfolio.Renewal.RenewalInformationResource` — fields: `domain`, `status`, `expires_at`, `is_grace_period`, `grace_period_ends_at`, `is_redemption_period`, `redemption_period_ends_at`, `is_renewable`

</details>

<details><summary><code>domainsCompleteDomainSetupV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `domain_contacts` | body | `json` | no | Domain contact information |
| `additional_details` | body | `json` | no | Additional registration data, possible values depends on TLD |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsGetDomainDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Domains.V1.Domain.DomainExtendedResource` — fields: `domain`, `status`, `message`, `is_privacy_protection_allowed`, `is_privacy_protected`, `is_lockable`, `is_locked`, `name_servers`, `child_name_servers`, `domain_contacts`, `created_at`, `updated_at`, `60_days_lock_expires_at`, `registered_at`, `expires_at`, `contact_verification`

</details>

<details><summary><code>domainsClaimFreeDomainV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name |
| `domain_contacts` | body | `json` | no | Domain contact information |
| `additional_details` | body | `json` | no | Additional registration data, possible values depends on TLD |

**Returns** `200` · one `Domains.V1.Portfolio.ClaimResource` — fields: `domain`, `status`, `created_at`

</details>

<details><summary><code>domainsGetDomainListV1</code> — response</summary>

**Returns** `200` · a collection of `Domains.V1.Domain.DomainResource` — fields: `id`, `domain`, `type`, `status`, `created_at`, `expires_at`, `verification`, `folders`

</details>

<details><summary><code>domainsPurchaseNewDomainV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name |
| `item_id` | body | `string` | **yes** | Catalog price item ID |
| `payment_method_id` | body | `integer` | no | Payment method ID, default will be used if not provided |
| `domain_contacts` | body | `json` | no | Domain contact information |
| `additional_details` | body | `json` | no | Additional registration data, possible values depends on TLD |
| `coupons` | body | `array` | no | Discount coupon codes |

**Returns** `200` · one `Billing.V1.Order.OrderResource` — fields: `id`, `subscription_id`, `status`, `currency`, `subtotal`, `total`, `billing_address`, `created_at`, `updated_at`

</details>

### Domains · Transfer

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/domains/v1/transfers/{domain}` | `domainsGetTransferV1` | Get transfer |
| `POST` | `/api/domains/v1/transfers/claim` | `domainsClaimFreeDomainTransferV1` | Claim free domain transfer |
| `GET` | `/api/domains/v1/transfers` | `domainsGetTransferListV1` | Get transfer list |
| `POST` | `/api/domains/v1/transfers` | `domainsStartDomainTransferV1` | Start domain transfer |

<details><summary><code>domainsGetTransferV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Domains.V1.Transfer.TransferResource` — fields: `domain`, `status`, `initiated_at`, `completed_at`

</details>

<details><summary><code>domainsClaimFreeDomainTransferV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name |
| `auth_code` | body | `string` | no | EPP code that authorizes this transfer, which the domain owner gets from the current registrar. Required only for TLDs whose transfers use one. — nullable |
| `domain_contacts` | body | `json` | no | Domain contact information |
| `should_keep_ns` | body | `boolean` | no | Keep the existing nameservers of the domain — default `true` |

**Returns** `200` · one `Domains.V1.Transfer.TransferResource` — fields: `domain`, `status`, `initiated_at`, `completed_at`

</details>

<details><summary><code>domainsGetTransferListV1</code> — response</summary>

**Returns** `200` · a collection of `Domains.V1.Transfer.TransferResource` — fields: `domain`, `status`, `initiated_at`, `completed_at`

</details>

<details><summary><code>domainsStartDomainTransferV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name |
| `auth_code` | body | `string` | no | EPP code that authorizes this transfer, which the domain owner gets from the current registrar. Required only for TLDs whose transfers use one. — nullable |
| `domain_contacts` | body | `json` | no | Domain contact information |
| `should_keep_ns` | body | `boolean` | no | Keep the existing nameservers of the domain — default `true` |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

### Domains · WHOIS

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/domains/v1/irtp/{domain}` | `domainsCancelPendingIRTPVerificationV1` | Cancel pending IRTP verification |
| `GET` | `/api/domains/v1/irtp/{domain}` | `domainsGetPendingIRTPVerificationV1` | Get pending IRTP verification |
| `GET` | `/api/domains/v1/whois/{whoisId}/usage` | `domainsGetWHOISProfileUsageV1` | Get WHOIS profile usage |
| `DELETE` | `/api/domains/v1/whois/{whoisId}` | `domainsDeleteWHOISProfileV1` | Delete WHOIS profile |
| `GET` | `/api/domains/v1/whois/{whoisId}` | `domainsGetWHOISProfileV1` | Get WHOIS profile |
| `PUT` | `/api/domains/v1/whois/change` | `domainsChangeWHOISProfileForDomainV1` | Change WHOIS profile for domain |
| `DELETE` | `/api/domains/v1/whois/default/{whoisId}` | `domainsUnsetDefaultWHOISProfileV1` | Unset default WHOIS profile |
| `PUT` | `/api/domains/v1/whois/default/{whoisId}` | `domainsSetWHOISProfileAsDefaultV1` | Set WHOIS profile as default |
| `GET` | `/api/domains/v1/whois` | `domainsGetWHOISProfileListV1` | Get WHOIS profile list |
| `POST` | `/api/domains/v1/whois` | `domainsCreateWHOISProfileV1` | Create WHOIS profile |

<details><summary><code>domainsCancelPendingIRTPVerificationV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsGetPendingIRTPVerificationV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Domains.V1.IRTP.VerificationResource` — fields: `domain`, `status`, `old_confirmed_at`, `new_confirmed_at`, `old_whois_profile_email`, `new_whois_profile_email`, `expires_at`

</details>

<details><summary><code>domainsGetWHOISProfileUsageV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `whoisId` | path | `integer` | **yes** | WHOIS ID |

**Returns** `200` · a collection of `Domains.V1.WHOIS.ProfileUsageResource`

</details>

<details><summary><code>domainsDeleteWHOISProfileV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `whoisId` | path | `integer` | **yes** | WHOIS ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsGetWHOISProfileV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `whoisId` | path | `integer` | **yes** | WHOIS ID |

**Returns** `200` · one `Domains.V1.WHOIS.ProfileResource` — fields: `id`, `tld`, `country`, `entity_type`, `is_default`, `whois_details`, `tld_details`, `created_at`, `updated_at`

</details>

<details><summary><code>domainsChangeWHOISProfileForDomainV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `new_whois_id` | body | `integer` | **yes** | WHOIS profile ID to assign to the domain |
| `domain` | body | `string` | **yes** | Domain name |
| `change_for` | body | `array` | **yes** | Contact roles to repoint to the new WHOIS profile — one of `owner`, `admin`, `billing`, `tech` |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsUnsetDefaultWHOISProfileV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `whoisId` | path | `integer` | **yes** | WHOIS ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsSetWHOISProfileAsDefaultV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `whoisId` | path | `integer` | **yes** | WHOIS ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>domainsGetWHOISProfileListV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `tld` | query | `string` | no | Filter by TLD (without leading dot) |

**Returns** `200` · a collection of `Domains.V1.WHOIS.ProfileResource` — fields: `id`, `tld`, `country`, `entity_type`, `is_default`, `whois_details`, `tld_details`, `created_at`, `updated_at`

</details>

<details><summary><code>domainsCreateWHOISProfileV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `tld` | body | `string` | **yes** | TLD of the domain (without leading dot) |
| `country` | body | `string` | **yes** | ISO 3166 2-letter country code |
| `entity_type` | body | `string` | **yes** | Legal entity type — one of `individual`, `organization` |
| `tld_details` | body | `json` | no | TLD-specific details. The required keys depend on the TLD, country and entity type. |
| `whois_details` | body | `json` | **yes** | WHOIS contact details. The required keys depend on the TLD, country and entity type, and can be country-specific (e.g. `state_lt` and `zip_lt` instead of `state` and `zip` for Lithuania). |

**Returns** `200` · one `Domains.V1.WHOIS.ProfileResource` — fields: `id`, `tld`, `country`, `entity_type`, `is_default`, `whois_details`, `tld_details`, `created_at`, `updated_at`

</details>

---

## Ecommerce

### Ecommerce · Discounts

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/ecommerce/v1/stores/{store_id}/discounts` | `ecommerceListDiscountsV1` | List discounts |
| `POST` | `/api/ecommerce/v1/stores/{store_id}/discounts` | `ecommerceCreateADiscountV1` | Create a discount |

<details><summary><code>ecommerceListDiscountsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to list discounts for. |
| `q` | query | `string` | no | Free-text search over discount code and name. |
| `is_disabled` | query | `string` | no | Filter by disabled state. — one of `true`, `false` |
| `page` | query | `integer` | no | Page number |

**Returns** `200` · a collection of `Ecommerce.V1.Discount.DiscountResource` under `data` with pagination `meta` — fields: `id`, `code`, `name`, `type`, `value`, `allocation`, `is_disabled`, `starts_at`, `ends_at`, `usage_limit`, `usage_count`

</details>

<details><summary><code>ecommerceCreateADiscountV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to create the discount for. |
| `code` | body | `string` | **yes** | The discount code customers enter at checkout. — min length 1; max length 255 |
| `name` | body | `string` | no | A human-friendly discount name. — min length 1; max length 255 |
| `type` | body | `string` | **yes** | The discount type. — one of `percentage`, `fixed`, `free_shipping` |
| `value` | body | `integer` | **yes** | For percentage discounts a whole number 1-100; for fixed discounts an amount in the smallest currency unit (e.g. $10 is 1000). Ignored for free_shipping. — min 0 |
| `allocation` | body | `string` | no | Whether the discount applies to the cart total or to each eligible item. — one of `total`, `item` |
| `starts_at` | body | `string` | no | When the discount becomes active. A bare date (2026-11-27) anchors to time_zone. Defaults to now when omitted. |
| `ends_at` | body | `string` | no | When the discount expires. A bare date runs to the end of that day in time_zone. Never expires when omitted. |
| `usage_limit` | body | `integer` | no | Maximum number of times the discount can be redeemed. — min 1 |
| `min_cart_value` | body | `integer` | no | Minimum cart value in the smallest currency unit required for the discount to apply. — min 1 |
| `time_zone` | body | `string` | no | IANA time zone used to interpret starts_at and ends_at. |

**Returns** `201` · one `Ecommerce.V1.Discount.DiscountResource` under `data` — fields: `id`, `code`, `name`, `type`, `value`, `allocation`, `is_disabled`, `starts_at`, `ends_at`, `usage_limit`, `usage_count`

</details>

### Ecommerce · Miscellaneous

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/ecommerce/v1/miscellaneous/custom-storefront-instructions` | `ecommerceGetCustomStorefrontSetupInstructionsV1` | Get custom storefront setup instructions |

<details><summary><code>ecommerceGetCustomStorefrontSetupInstructionsV1</code> — response</summary>

**Returns** `200` · one `Ecommerce.V1.Miscellaneous.CustomStorefrontInstructionsResource` — fields: `instructions`

</details>

### Ecommerce · Orders

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/ecommerce/v1/stores/{store_id}/orders/{order_id}/cancel` | `ecommerceCancelAnOrderV1` | Cancel an order |
| `POST` | `/api/ecommerce/v1/stores/{store_id}/orders/{order_id}/fulfill` | `ecommerceFulfilAnOrderV1` | Fulfil an order |
| `GET` | `/api/ecommerce/v1/stores/{store_id}/orders/{order_id}` | `ecommerceRetrieveAnOrderV1` | Retrieve an order |
| `GET` | `/api/ecommerce/v1/stores/{store_id}/orders` | `ecommerceListStoreOrdersV1` | List store orders |

<details><summary><code>ecommerceCancelAnOrderV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the order. |
| `order_id` | path | `string` | **yes** | The ID of the order to cancel. |
| `notify_customer` | body | `boolean` | no | Whether to email the customer about the cancellation. Defaults to true. |

**Returns** `200` · one `Ecommerce.V1.Order.OrderResource` under `data` — fields: `id`, `display_id`, `status`, `payment_status`, `fulfillment_status`, `total`, `currency_code`, `customer_email`, `item_count`, `created_at`

</details>

<details><summary><code>ecommerceFulfilAnOrderV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the order. |
| `order_id` | path | `string` | **yes** | The ID of the order to fulfil. |
| `items` | body | `json` | no | Line items to fulfil. Omit to fulfil every remaining unfulfilled item. |
| `tracking_number` | body | `string` | no | Carrier tracking number for the shipment. — max length 255 |
| `tracking_url` | body | `string` | no | Public tracking URL for the shipment. Requires tracking_number. — max length 2048 |
| `notify_customer` | body | `boolean` | no | Whether to email the customer about the fulfilment. Defaults to true. |

**Returns** `200` · one `Ecommerce.V1.Order.OrderResource` under `data` — fields: `id`, `display_id`, `status`, `payment_status`, `fulfillment_status`, `total`, `currency_code`, `customer_email`, `item_count`, `created_at`

</details>

<details><summary><code>ecommerceRetrieveAnOrderV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the order. |
| `order_id` | path | `string` | **yes** | The ID of the order to retrieve. |

**Returns** `200` · one `Ecommerce.V1.Order.OrderDetailResource` under `data` — fields: `id`, `display_id`, `status`, `payment_status`, `fulfillment_status`, `total`, `currency_code`, `customer_email`, `item_count`, `created_at`, `merchant_note`, `metadata`, `subtotal`, `discount_total`, `tax_total`, `shipping_total`, `paid_total`, `refunded_total`, `shipping_address`, `billing_address`, `items`, `fulfillments`, `shipping_methods`

</details>

<details><summary><code>ecommerceListStoreOrdersV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to list orders for. |
| `status` | query | `array` | no | Order statuses to include. — one of `pending`, `completed`, `archived`, `canceled`, `requires_action` |
| `payment_status` | query | `array` | no | Payment statuses to include. A paid order is "captured". — one of `not_paid`, `awaiting`, `captured`, `partially_refunded`, `refunded`, `canceled`, `requires_action`, `not_required` |
| `fulfillment_status` | query | `array` | no | Fulfilment statuses to include. — one of `not_fulfilled`, `partially_fulfilled`, `fulfilled`, `partially_shipped`, `shipped`, `partially_returned`, `returned`, `canceled`, `requires_action` |
| `email` | query | `string` | no | Customer email, matched exactly. |
| `display_id` | query | `string` | no | The order number the merchant and customer see. |
| `q` | query | `string` | no | Free-text search over customer name, email, order number and line items. |
| `created_at_from` | query | `string` | no | Earliest creation time to include, inclusive. Accepts a date or ISO date-time (UTC). |
| `created_at_to` | query | `string` | no | Latest creation time to include, inclusive. A bare date covers that whole day. |
| `page` | query | `integer` | no | Page number |

**Returns** `200` · a collection of `Ecommerce.V1.Order.OrderResource` under `data` with pagination `meta` — fields: `id`, `display_id`, `status`, `payment_status`, `fulfillment_status`, `total`, `currency_code`, `customer_email`, `item_count`, `created_at`

</details>

### Ecommerce · Payments

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/ecommerce/v1/stores/{store_id}/payment-methods/manual` | `ecommerceEnableManualPaymentMethodV1` | Enable manual payment method |
| `POST` | `/api/ecommerce/v1/stores/{store_id}/payment-providers/{provider_id}/connect-link` | `ecommerceCreateAPaymentProviderConnectLinkV1` | Create a payment provider connect link |
| `GET` | `/api/ecommerce/v1/stores/{store_id}/payment-providers` | `ecommerceListStorePaymentProvidersV1` | List store payment providers |

<details><summary><code>ecommerceEnableManualPaymentMethodV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to enable manual payment for. |
| `title` | body | `string` | no | Optional display name shown to customers at checkout. — max length 255; nullable |

**Returns** `201` · one `Ecommerce.V1.Payment.ManualPaymentResource` — fields: `payment_method`, `admin_url`

</details>

<details><summary><code>ecommerceCreateAPaymentProviderConnectLinkV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to connect the payment provider to. |
| `provider_id` | path | `string` | **yes** | The ID of the payment gateway to connect, e.g. stripe. |

**Returns** `201` · one `Ecommerce.V1.PaymentProvider.PaymentProviderConnectLinkResource` under `data` — fields: `url`, `admin_url`

</details>

<details><summary><code>ecommerceListStorePaymentProvidersV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to list payment providers for. |
| `include_currency_unsupported` | query | `boolean` | no | Include gateways that do not support the store currency in the available list. |

**Returns** `200` · one `Ecommerce.V1.PaymentProvider.PaymentProviderListResource` under `data` — fields: `connected`, `available`

</details>

### Ecommerce · Product variants

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/ecommerce/v1/stores/{store_id}/products/{product_id}/variants/{variant_id}` | `ecommerceDeleteAProductVariantV1` | Delete a product variant |
| `PATCH` | `/api/ecommerce/v1/stores/{store_id}/products/{product_id}/variants/batch` | `ecommerceUpdateProductVariantsInBatchV1` | Update product variants in batch |
| `GET` | `/api/ecommerce/v1/stores/{store_id}/products/{product_id}/variants` | `ecommerceListProductVariantsV1` | List product variants |
| `POST` | `/api/ecommerce/v1/stores/{store_id}/products/{product_id}/variants` | `ecommerceCreateAProductVariantV1` | Create a product variant |

<details><summary><code>ecommerceDeleteAProductVariantV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the product. |
| `product_id` | path | `string` | **yes** | The ID of the product that owns the variant. |
| `variant_id` | path | `string` | **yes** | The ID of the variant to delete. |

**Returns** `200` · one `Ecommerce.V1.Variant.VariantDeletedResource` under `data` — fields: `id`, `is_deleted`

</details>

<details><summary><code>ecommerceUpdateProductVariantsInBatchV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the product. |
| `product_id` | path | `string` | **yes** | The ID of the product whose variants are being updated. |
| `variants` | body | `json` | **yes** | Variants to update in place by id, up to 100. Variants omitted from the list are left untouched. |

**Returns** `200` · a collection of `Ecommerce.V1.Variant.VariantResource` under `data` — fields: `id`, `title`, `sku`, `options`, `prices`, `inventory_quantity`, `manage_inventory`

</details>

<details><summary><code>ecommerceListProductVariantsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the product. |
| `product_id` | path | `string` | **yes** | The ID of the product to list variants for. |
| `page` | query | `integer` | no | Page number |

**Returns** `200` · a collection of `Ecommerce.V1.Variant.VariantResource` under `data` with pagination `meta` — fields: `id`, `title`, `sku`, `options`, `prices`, `inventory_quantity`, `manage_inventory`

</details>

<details><summary><code>ecommerceCreateAProductVariantV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the product. |
| `product_id` | path | `string` | **yes** | The ID of the product to add the variant to. |
| `title` | body | `string` | no | The variant title. Defaults to the option values joined with ' / ' (e.g. 'Red / L'). — max length 255 |
| `sku` | body | `string` | no | The variant SKU. — max length 255 |
| `options` | body | `json` | **yes** | Option name/value pairs that distinguish this variant, e.g. [{name: Size, value: M}]. Options missing from the product are created; provide a value for every option the product already has. |
| `prices` | body | `json` | no | Prices per currency. Amounts are integers in the smallest currency unit. A free item is amount: 0. |
| `inventory_quantity` | body | `integer` | no | Units in stock. Defaults to 0. — min 0 |
| `manage_inventory` | body | `boolean` | no | Whether stock is tracked for this variant. Defaults to false. |

**Returns** `201` · one `Ecommerce.V1.Variant.VariantResource` under `data` — fields: `id`, `title`, `sku`, `options`, `prices`, `inventory_quantity`, `manage_inventory`

</details>

### Ecommerce · Products

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/ecommerce/v1/stores/{store_id}/products/{product_id}/images/upload-url` | `ecommerceCreateAProductImageUploadURLV1` | Create a product image upload URL |
| `POST` | `/api/ecommerce/v1/stores/{store_id}/products/{product_id}/images` | `ecommerceUploadAndAttachAProductImageV1` | Upload and attach a product image |
| `DELETE` | `/api/ecommerce/v1/stores/{store_id}/products/{product_id}` | `ecommerceDeleteAProductV1` | Delete a product |
| `PATCH` | `/api/ecommerce/v1/stores/{store_id}/products/{product_id}` | `ecommerceUpdateAProductV1` | Update a product |
| `POST` | `/api/ecommerce/v1/stores/{store_id}/products/digital` | `ecommerceCreateDigitalProductV1` | Create digital product |
| `POST` | `/api/ecommerce/v1/stores/{store_id}/products/physical` | `ecommerceCreatePhysicalProductV1` | Create physical product |
| `GET` | `/api/ecommerce/v1/stores/{store_id}/products` | `ecommerceListProductsV1` | List products |

<details><summary><code>ecommerceCreateAProductImageUploadURLV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store the product belongs to. |
| `product_id` | path | `string` | **yes** | The ID of the product the image will be attached to. |

**Returns** `200` · one `Ecommerce.V1.Product.ProductImageUploadUrlResource` — fields: `upload_url`, `fields`, `object_name`, `max_bytes`

</details>

<details><summary><code>ecommerceUploadAndAttachAProductImageV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store the product belongs to. |
| `product_id` | path | `string` | **yes** | The ID of the product to attach the image to. |
| `image_url` | body | `string` | no | Publicly reachable URL of a raster image (JPEG, PNG, GIF or WebP), maximum 15MB. Fetching the image requires HTTPS on port 443 without embedded credentials. At most one redirect is allowed; its desti… — max length 2048 |
| `object_name` | body | `string` | no | Key returned by the upload-url endpoint. Provide this instead of image_url to attach an uploaded image. — max length 1024 |
| `is_thumbnail` | body | `boolean` | no | When true, the image becomes the product's thumbnail (primary image). When omitted, it becomes the thumbnail only if the product does not have one yet. — nullable |

**Returns** `200` · one `Ecommerce.V1.Product.ProductImageUploadResource` — fields: `url`, `is_thumbnail`

</details>

<details><summary><code>ecommerceDeleteAProductV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the product. |
| `product_id` | path | `string` | **yes** | The ID of the product to delete. |

**Returns** `200` · one `Ecommerce.V1.Product.ProductDeletedResource` under `data` — fields: `id`, `is_deleted`, `is_archived`

</details>

<details><summary><code>ecommerceUpdateAProductV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the product. |
| `product_id` | path | `string` | **yes** | The ID of the product to update. |
| `name` | body | `string` | no | The product name. — max length 255 |
| `description` | body | `string` | no | The product description. — max length 5000 |
| `status` | body | `string` | no | Set "published" to make the product buyable, "draft" to hide it, or "archived" to retire it. — one of `draft`, `published`, `archived` |
| `seo_settings` | body | `json` | no | Search-engine settings to change. Send at least one field; omitted fields keep their current values. |
| `collection_changes` | body | `json` | no | Adds the product to or removes it from collections without touching its other collections. Send at least one collection in add or remove. |

**Returns** `200` · one `Ecommerce.V1.Product.ProductResource` under `data` — fields: `id`, `title`, `status`, `thumbnail`, `type`, `variant_count`, `price_range`, `variants`, `media`

</details>

<details><summary><code>ecommerceCreateDigitalProductV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to create the product in. |
| `name` | body | `string` | **yes** | The product name. — max length 255 |
| `price` | body | `integer` | **yes** | Price in the smallest currency unit (e.g. cents). Must be positive. — min 1 |
| `description` | body | `string` | no | The product description. — max length 5000; nullable |
| `currency` | body | `string` | no | ISO 4217 currency code. Defaults to the store's default currency when omitted. — min length 3; max length 3; nullable |
| `download_url` | body | `string` | no | Optional external download link delivered to the customer after purchase. — max length 2048; nullable |

**Returns** `201` · one `Ecommerce.V1.Product.ProductCreationResource` — fields: `product`, `admin_url`

</details>

<details><summary><code>ecommerceCreatePhysicalProductV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to create the product in. |
| `name` | body | `string` | **yes** | The product name. — max length 255 |
| `price` | body | `integer` | **yes** | Price in the smallest currency unit (e.g. cents). Must be positive. — min 1 |
| `description` | body | `string` | no | The product description. — max length 5000; nullable |
| `currency` | body | `string` | no | ISO 4217 currency code. Defaults to the store's default currency when omitted. — min length 3; max length 3; nullable |
| `seo_settings` | body | `json` | no | Search-engine settings. Omitted fields are generated from the name and description; a slug already in use gets a numeric suffix. Send at least one field. |

**Returns** `201` · one `Ecommerce.V1.Product.ProductCreationResource` — fields: `product`, `admin_url`

</details>

<details><summary><code>ecommerceListProductsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to list products for. |
| `product_ids` | query | `array` | no | Restrict to these product ids. Doubles as a single-product lookup. Up to 200 ids. |
| `status` | query | `array` | no | Product statuses to include. — one of `draft`, `proposed`, `published`, `rejected`, `archived` |
| `q` | query | `string` | no | Free-text search over product title and SKU. |
| `include` | query | `array` | no | Opt-in heavy data: "variants" embeds each product's variants; "media" embeds its media. — one of `variants`, `media` |
| `page` | query | `integer` | no | Page number |

**Returns** `200` · a collection of `Ecommerce.V1.Product.ProductResource` under `data` with pagination `meta` — fields: `id`, `title`, `status`, `thumbnail`, `type`, `variant_count`, `price_range`, `variants`, `media`

</details>

### Ecommerce · Sales channels

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `PATCH` | `/api/ecommerce/v1/stores/{store_id}/sales-channels/{sales_channel_id}` | `ecommerceUpdateSalesChannelV1` | Update sales channel |
| `GET` | `/api/ecommerce/v1/stores/{store_id}/sales-channels` | `ecommerceListSalesChannelsV1` | List sales channels |
| `POST` | `/api/ecommerce/v1/stores/{store_id}/sales-channels` | `ecommerceCreateASalesChannelV1` | Create a sales channel |

<details><summary><code>ecommerceUpdateSalesChannelV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the sales channel. |
| `sales_channel_id` | path | `string` | **yes** | The ID of the sales channel to update. |
| `name` | body | `string` | no | Merchant-facing custom name shown in the sales channels list. Pass null to clear it. — max length 100; nullable |
| `url` | body | `string` | no | Public address where the custom sales channel lives. Pass null to clear it. — max length 2048; nullable |

**Returns** `200` · one `Ecommerce.V1.SalesChannel.SalesChannelUpdateResource` — fields: `sales_channel`

</details>

<details><summary><code>ecommerceListSalesChannelsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to list sales channels for. |

**Returns** `200` · one `Ecommerce.V1.SalesChannel.SalesChannelListResource` — fields: `sales_channels`

</details>

<details><summary><code>ecommerceCreateASalesChannelV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to create the sales channel for. |
| `type` | body | `string` | **yes** | Sales channel type. "custom" is a headless channel: it requires a name and takes an optional public url. "quick-link" is a one-page store whose handle is auto-generated; it supports neither name nor… — one of `custom`, `quick-link` |
| `name` | body | `string` | no | Merchant-facing custom name. Required for custom channels; not supported for quick-link. — max length 100 |
| `url` | body | `string` | no | Optional public url for the channel. Custom channels only; not supported for quick-link. — max length 2048; nullable |

**Returns** `201` · one `Ecommerce.V1.SalesChannel.SalesChannelCreationResource` — fields: `sales_channel`

</details>

### Ecommerce · Shipping

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/ecommerce/v1/stores/{store_id}/shipping` | `ecommerceSetStoreShippingV1` | Set store shipping |

<details><summary><code>ecommerceSetStoreShippingV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to configure shipping for. |
| `price` | body | `integer` | **yes** | Flat shipping rate in the smallest currency unit (e.g. cents). Use 0 for free shipping. — min 0 |

**Returns** `200` · one `Ecommerce.V1.Shipping.ShippingResource` — fields: `shipping_option`, `admin_url`

</details>

### Ecommerce · Stores

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/ecommerce/v1/stores/{store_id}/metadata` | `ecommerceGetStoreMetadataV1` | Get store metadata |
| `DELETE` | `/api/ecommerce/v1/stores/{store_id}` | `ecommerceDeleteStoreV1` | Delete store |
| `GET` | `/api/ecommerce/v1/stores` | `ecommerceGetStoresV1` | Get stores |
| `POST` | `/api/ecommerce/v1/stores` | `ecommerceCreateStoreV1` | Create store |

<details><summary><code>ecommerceGetStoreMetadataV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to read metadata for. |

**Returns** `200` · one `Ecommerce.V1.Store.StoreMetadataResource` — fields: `metadata`

</details>

<details><summary><code>ecommerceDeleteStoreV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to delete. |

**Returns** `200` · one `Ecommerce.V1.Store.StoreDeleteResource` — fields: `id`, `is_deleted`

</details>

<details><summary><code>ecommerceGetStoresV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |

**Returns** `200` · a collection of `Ecommerce.V1.Store.StoreResource` under `data` with pagination `meta` — fields: `id`, `name`, `created_at`, `updated_at`, `version`, `company_name`

</details>

<details><summary><code>ecommerceCreateStoreV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `name` | body | `string` | no | max length 255 |
| `country_code` | body | `string` | no | ISO 3166-1 alpha-2 country code. — min length 2; max length 2 |
| `company_email` | body | `string` | no |  |
| `company_name` | body | `string` | no |  |
| `language` | body | `string` | no | ISO 639-1 language code. — min length 2; max length 2 |
| `sales_channel` | body | `json` | no |  |

**Returns** `201` · one `Ecommerce.V1.Store.StoreCreationResource` — fields: `store`, `sales_channel`

</details>

### Ecommerce · Webhooks

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/ecommerce/v1/stores/{store_id}/webhooks/{endpoint_id}/rotate-secret` | `ecommerceRotateAnEcommerceWebhookSecretV1` | Rotate an ecommerce webhook secret |
| `DELETE` | `/api/ecommerce/v1/stores/{store_id}/webhooks/{endpoint_id}` | `ecommerceDeleteAnEcommerceWebhookV1` | Delete an ecommerce webhook |
| `GET` | `/api/ecommerce/v1/stores/{store_id}/webhooks/{endpoint_id}` | `ecommerceGetAnEcommerceWebhookV1` | Get an ecommerce webhook |
| `PATCH` | `/api/ecommerce/v1/stores/{store_id}/webhooks/{endpoint_id}` | `ecommerceUpdateAnEcommerceWebhookV1` | Update an ecommerce webhook |
| `GET` | `/api/ecommerce/v1/stores/{store_id}/webhooks` | `ecommerceListEcommerceWebhooksV1` | List ecommerce webhooks |
| `POST` | `/api/ecommerce/v1/stores/{store_id}/webhooks` | `ecommerceCreateAnEcommerceWebhookV1` | Create an ecommerce webhook |

<details><summary><code>ecommerceRotateAnEcommerceWebhookSecretV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | ID of the store owned by your account. |
| `endpoint_id` | path | `string` | **yes** | Webhook endpoint ID belonging to this store. |

**Returns** `200` · one `Ecommerce.V1.Webhook.WebhookSecretResource` — fields: `endpoint`, `secret`

</details>

<details><summary><code>ecommerceDeleteAnEcommerceWebhookV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | ID of the store owned by your account. |
| `endpoint_id` | path | `string` | **yes** | Webhook endpoint ID belonging to this store. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>ecommerceGetAnEcommerceWebhookV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | ID of the store owned by your account. |
| `endpoint_id` | path | `string` | **yes** | Webhook endpoint ID belonging to this store. |

**Returns** `200` · one `Ecommerce.V1.Webhook.WebhookResource` — fields: `endpoint`

</details>

<details><summary><code>ecommerceUpdateAnEcommerceWebhookV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | ID of the store owned by your account. |
| `endpoint_id` | path | `string` | **yes** | Webhook endpoint ID belonging to this store. |
| `url` | body | `string` | no | HTTPS receiver on port 443, without credentials or a fragment. Omit to preserve. A changed URL must be a public destination under the same rules as creation; resending the saved URL unchanged is acce… — max length 2048 |
| `events` | body | `array` | no | Replacement event types. Omit to preserve. — one of `order.placed`, `order.paid`, `order.cancelled`, `order.refunded`, `order.fulfilled`, `fulfillment.created`, `fulfillment.updated`, `fulfillment.cancelled`, `product.created`, `product.updated`, `product.deleted` |
| `sales_channel_ids` | body | `array` | no | Omit to preserve; null restores store-wide delivery. Empty or foreign-store IDs are invalid. — nullable |
| `enabled` | body | `boolean` | no | Merchant-disabled endpoints can be enabled again; lifecycle-revoked endpoints cannot. |

**Returns** `200` · one `Ecommerce.V1.Webhook.WebhookResource` — fields: `endpoint`

</details>

<details><summary><code>ecommerceListEcommerceWebhooksV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | ID of the store owned by your account. |

**Returns** `200` · one `Ecommerce.V1.Webhook.WebhookListResource` — fields: `endpoints`

</details>

<details><summary><code>ecommerceCreateAnEcommerceWebhookV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | ID of the store owned by your account. |
| `url` | body | `string` | **yes** | HTTPS receiver on port 443, without credentials or a fragment. Must be a public destination: localhost, single-label and local-network names (.local, .home.arpa, .internal), Hostinger service domains… — max length 2048 |
| `events` | body | `array` | **yes** | Event types to subscribe to. — one of `order.placed`, `order.paid`, `order.cancelled`, `order.refunded`, `order.fulfilled`, `fulfillment.created`, `fulfillment.updated`, `fulfillment.cancelled`, `product.created`, `product.updated`, `product.deleted` |
| `sales_channel_ids` | body | `array` | no | Omit for store-wide delivery. IDs must belong to this store; empty arrays are invalid. |

**Returns** `201` · one `Ecommerce.V1.Webhook.WebhookCreationResource`

</details>

---

## GPU

### GPU · Catalog

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/gpu/v1/pools/{poolId}/instances/{poolInstanceId}/os-templates` | `gpuGetPoolOSTemplatesV1` | Get pool OS templates |
| `GET` | `/api/gpu/v1/pools/{poolId}/instances` | `gpuGetPoolInstanceTypesV1` | Get pool instance types |
| `GET` | `/api/gpu/v1/pools` | `gpuGetPoolListV1` | Get pool list |

<details><summary><code>gpuGetPoolOSTemplatesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `poolId` | path | `integer` | **yes** | GPU pool ID |
| `poolInstanceId` | path | `integer` | **yes** | GPU pool instance type ID |

**Returns** `200` · a collection of `GPU.V1.OsTemplate.OsTemplateResource` — fields: `id`, `name`, `kb_url`

</details>

<details><summary><code>gpuGetPoolInstanceTypesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `poolId` | path | `integer` | **yes** | GPU pool ID |

**Returns** `200` · a collection of `GPU.V1.Pool.PoolInstanceResource` — fields: `id`, `name`, `description`, `cpu_cores`, `ram`, `storage`, `price_per_hour`

</details>

<details><summary><code>gpuGetPoolListV1</code> — response</summary>

**Returns** `200` · a collection of `GPU.V1.Pool.PoolResource` — fields: `id`, `name`, `gpus`, `vram`, `is_available`, `region`

</details>

### GPU · Exposed services

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/gpu/v1/instances/{instanceId}/exposed-services/{exposedServiceId}` | `gpuDeleteExposedServiceV1` | Delete exposed service |
| `GET` | `/api/gpu/v1/instances/{instanceId}/exposed-services` | `gpuGetExposedServicesV1` | Get exposed services |
| `POST` | `/api/gpu/v1/instances/{instanceId}/exposed-services` | `gpuCreateExposedServiceV1` | Create exposed service |

<details><summary><code>gpuDeleteExposedServiceV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `instanceId` | path | `integer` | **yes** | GPU instance ID |
| `exposedServiceId` | path | `integer` | **yes** | Exposed service ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>gpuGetExposedServicesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `instanceId` | path | `integer` | **yes** | GPU instance ID |

**Returns** `200` · a collection of `GPU.V1.ExposedService.ExposedServiceResource` — fields: `id`, `name`, `hostname`, `internal_port`, `external_port`, `protocol`, `type`

</details>

<details><summary><code>gpuCreateExposedServiceV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `instanceId` | path | `integer` | **yes** | GPU instance ID |
| `name` | body | `string` | **yes** | Service name, unique within the instance — min length 3; max length 128 |
| `internal_port` | body | `integer` | **yes** | Port the service listens on inside the instance, unique within the instance — min 1; max 65535 |
| `protocol` | body | `string` | **yes** | one of `tcp`, `udp` |
| `type` | body | `string` | **yes** | one of `http`, `https` |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

### GPU · Instances

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/gpu/v1/instances/{instanceId}/credentials` | `gpuGetInstanceCredentialsV1` | Get instance credentials |
| `GET` | `/api/gpu/v1/instances/{instanceId}/metrics` | `gpuGetInstanceMetricsV1` | Get instance metrics |
| `DELETE` | `/api/gpu/v1/instances/{instanceId}` | `gpuDeleteInstanceV1` | Delete instance |
| `GET` | `/api/gpu/v1/instances/{instanceId}` | `gpuGetInstanceDetailsV1` | Get instance details |
| `GET` | `/api/gpu/v1/instances` | `gpuGetInstancesV1` | Get instances |
| `POST` | `/api/gpu/v1/instances` | `gpuCreateInstanceV1` | Create instance |

<details><summary><code>gpuGetInstanceCredentialsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `instanceId` | path | `integer` | **yes** | GPU instance ID |

**Returns** `200` · one `GPU.V1.Instance.CredentialsResource` — fields: `hostname`, `port`, `username`, `password`

</details>

<details><summary><code>gpuGetInstanceMetricsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `instanceId` | path | `integer` | **yes** | GPU instance ID |

**Returns** `200` · a collection of `GPU.V1.Metrics.MetricsResource` — fields: `timestamp`, `cpu_percentage`, `memory_used`, `gpu_percentage`, `gpu_memory_used`, `gpu_tflops`

</details>

<details><summary><code>gpuDeleteInstanceV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `instanceId` | path | `integer` | **yes** | GPU instance ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>gpuGetInstanceDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `instanceId` | path | `integer` | **yes** | GPU instance ID |

**Returns** `200` · one `GPU.V1.Instance.InstanceResource` — fields: `id`, `name`, `status`, `action_lock`, `action_lock_reason`, `pool`, `pool_instance`, `os_template`, `llm_model_variant`, `ssh_keys`

</details>

<details><summary><code>gpuGetInstancesV1</code> — response</summary>

**Returns** `200` · a collection of `GPU.V1.Instance.InstanceListResource` — fields: `id`, `name`, `status`, `action_lock`, `action_lock_reason`, `pool`, `pool_instance`, `os_template`

</details>

<details><summary><code>gpuCreateInstanceV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `pool_instance_id` | body | `integer` | **yes** | Instance type ID from the pool instance types list |
| `os_template_id` | body | `integer` | **yes** | OS template ID available for the selected instance type |
| `name` | body | `string` | **yes** | Instance name, unique among your instances. Letters, numbers, dashes and underscores only — min length 3; max length 128 |
| `public_keys` | body | `array` | no | SSH public keys to add to the instance |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

---

## Hosting

### Hosting · Cache

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/hosting/v1/accounts/{username}/websites/{domain}/cache/clear` | `hostingClearWebsiteCacheV1` | Clear website cache |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/cache/status` | `hostingGetCacheStatusV1` | Get cache status |
| `PATCH` | `/api/hosting/v1/accounts/{username}/websites/{domain}/cache/toggle` | `hostingToggleWebsiteCacheV1` | Toggle website cache |
| `PATCH` | `/api/hosting/v1/accounts/{username}/websites/{domain}/cacheless-mode/toggle` | `hostingToggleCachelessModeV1` | Toggle cacheless mode |

<details><summary><code>hostingClearWebsiteCacheV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `directory` | query | `string` | no | Directory of the website installation to clear, relative to the website root. Defaults to the website root. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingGetCacheStatusV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Hosting.V1.Cache.CacheStatusResource` — fields: `is_enabled`, `is_cacheless_mode_enabled`

</details>

<details><summary><code>hostingToggleWebsiteCacheV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `enabled` | body | `boolean` | **yes** | Turn server-side caching on (true) or off (false) for the website. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingToggleCachelessModeV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `enabled` | body | `boolean` | **yes** | Turn development (cacheless) mode on (true) or off (false) for the website. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

### Hosting · CDN

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/cdn/disable` | `hostingDisableCDNV1` | Disable CDN |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/cdn/enable` | `hostingEnableCDNV1` | Enable CDN |
| `DELETE` | `/api/hosting/v1/accounts/{username}/websites/{domain}/cdn/purge` | `hostingPurgeCDNCacheV1` | Purge CDN cache |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/cdn/status` | `hostingGetCDNStatusV1` | Get CDN status |

<details><summary><code>hostingDisableCDNV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingEnableCDNV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingPurgeCDNCacheV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingGetCDNStatusV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Hosting.V1.Cdn.CdnStatusResource` — fields: `is_enabled`

</details>

### Hosting · Cron Jobs

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/cron-jobs/{uid}/output` | `hostingGetCronJobOutputV1` | Get cron job output |
| `DELETE` | `/api/hosting/v1/accounts/{username}/cron-jobs/{uid}` | `hostingDeleteAccountCronJobV1` | Delete account cron job |
| `GET` | `/api/hosting/v1/accounts/{username}/cron-jobs` | `hostingListAccountCronJobsV1` | List account cron jobs |
| `POST` | `/api/hosting/v1/accounts/{username}/cron-jobs` | `hostingCreateAccountCronJobV1` | Create account cron job |

<details><summary><code>hostingGetCronJobOutputV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `uid` | path | `string` | **yes** | Unique identifier of the cron job as returned by the list cron jobs endpoint. |

**Returns** `200` · one `Hosting.V1.CronJobs.CronJobOutputResource` — fields: `output`

</details>

<details><summary><code>hostingDeleteAccountCronJobV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `uid` | path | `string` | **yes** | Unique identifier of the cron job as returned by the list cron jobs endpoint. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingListAccountCronJobsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |

**Returns** `200` · a collection of `Hosting.V1.CronJobs.CronJobResource` — fields: `uid`, `username`, `time`, `command`

</details>

<details><summary><code>hostingCreateAccountCronJobV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `time` | body | `string` | **yes** | Cron schedule expression (for example "0 2 * * *" runs daily at 02:00). |
| `command` | body | `string` | **yes** | Command to execute on the schedule. |

**Returns** `200` · one `Hosting.V1.CronJobs.CronJobResource` — fields: `uid`, `username`, `time`, `command`

</details>

### Hosting · Databases

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `PATCH` | `/api/hosting/v1/accounts/{username}/databases/{name}/change-password` | `hostingChangeDatabasePasswordV1` | Change database password |
| `GET` | `/api/hosting/v1/accounts/{username}/databases/{name}/phpmyadmin-link` | `hostingGetPhpMyAdminLinkV1` | Get phpMyAdmin link |
| `DELETE` | `/api/hosting/v1/accounts/{username}/databases/{name}/remote-connections` | `hostingDeleteDatabaseRemoteConnectionV1` | Delete database remote connection |
| `POST` | `/api/hosting/v1/accounts/{username}/databases/{name}/remote-connections` | `hostingCreateDatabaseRemoteConnectionV1` | Create database remote connection |
| `PATCH` | `/api/hosting/v1/accounts/{username}/databases/{name}/repair` | `hostingRepairDatabaseV1` | Repair database |
| `DELETE` | `/api/hosting/v1/accounts/{username}/databases/{name}` | `hostingDeleteAccountDatabaseV1` | Delete account database |
| `GET` | `/api/hosting/v1/accounts/{username}/databases/remote-connections` | `hostingListDatabaseRemoteConnectionsV1` | List database remote connections |
| `GET` | `/api/hosting/v1/accounts/{username}/databases` | `hostingListAccountDatabasesV1` | List account databases |
| `POST` | `/api/hosting/v1/accounts/{username}/databases` | `hostingCreateAccountDatabaseV1` | Create account database |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/databases/setup` | `hostingSetupWebsiteDatabaseV1` | Setup website database |

<details><summary><code>hostingChangeDatabasePasswordV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |
| `password` | body | `string` | **yes** | New database user password. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingGetPhpMyAdminLinkV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |

**Returns** `200` · one `Hosting.V1.Databases.PhpMyAdminLinkResource` — fields: `link`

</details>

<details><summary><code>hostingDeleteDatabaseRemoteConnectionV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |
| `ip` | query | `string` | **yes** | Remote host to revoke: the IPv4/IPv6 address, or "%", exactly as returned by the list remote connections endpoint. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingCreateDatabaseRemoteConnectionV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |
| `ip` | body | `string` | **yes** | Remote host to allow: an IPv4/IPv6 address, or "%" for any host. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingRepairDatabaseV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingDeleteAccountDatabaseV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingListDatabaseRemoteConnectionsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | query | `string` | no | Filter remote connections by the domain the database is assigned to. Rules for databases not assigned to any domain are always included. — nullable |

**Returns** `200` · a collection of `Hosting.V1.Databases.RemoteConnections.RemoteConnectionResource` — fields: `database_name`, `database_user`, `ip`

</details>

<details><summary><code>hostingListAccountDatabasesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |
| `domain` | query | `string` | no | Filter by domain name (case-insensitive substring match) — nullable |
| `is_assigned` | query | `boolean` | no | When used with domain, return only databases assigned to that domain. — nullable |
| `search` | query | `string` | no | Search databases by name, user, or creation date. — max length 512; nullable |

**Returns** `200` · a collection of `Hosting.V1.Databases.DatabaseResource` under `data` with pagination `meta` — fields: `name`, `user`, `domain`, `permissions`, `created_at`, `updated_at`, `disk_usage_mb`, `max_size_mb`, `host`, `port`

</details>

<details><summary><code>hostingCreateAccountDatabaseV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `name` | body | `string` | **yes** | Database name. If the account username prefix is omitted, it is added automatically. |
| `user` | body | `string` | **yes** | Database user. If the account username prefix is omitted, it is added automatically. |
| `password` | body | `string` | **yes** | Database user password. |
| `website_domain` | body | `string` | **yes** | Website domain assigned to the database. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingSetupWebsiteDatabaseV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `name` | body | `string` | no | Optional database name. Generated when omitted. Letters, digits and underscores; must not start with an underscore. Up to 14 characters without the account username prefix (`u123456789_`), which is a… — min length 1; max length 25 |
| `user` | body | `string` | no | Optional database user. Generated when omitted. Letters, digits and underscores; must not start with an underscore. Up to 14 characters without the account username prefix (`u123456789_`), which is a… — min length 1; max length 25 |

**Returns** `200` · one `Hosting.V1.Databases.WebsiteDatabaseResource` — fields: `database`, `env_var_keys`

</details>

### Hosting · Datacenters

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/datacenters` | `hostingListAvailableDatacentersV1` | List available datacenters |

<details><summary><code>hostingListAvailableDatacentersV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | query | `integer` | **yes** | Order ID |

**Returns** `200` · a collection of `Hosting.V1.Datacenter.DatacenterResource` — fields: `title`, `code`, `coordinates`

</details>

### Hosting · Domains

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/hosting/v1/accounts/{username}/websites/{domain}/parked-domains/{parkedDomain}` | `hostingDeleteWebsiteParkedDomainV1` | Delete website parked domain |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/parked-domains` | `hostingListWebsiteParkedDomainsV1` | List website parked domains |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/parked-domains` | `hostingCreateWebsiteParkedDomainV1` | Create website parked domain |
| `DELETE` | `/api/hosting/v1/accounts/{username}/websites/{domain}/subdomains/{subdomain}` | `hostingDeleteWebsiteSubdomainV1` | Delete website subdomain **(deprecated — use `hostingDeleteWebsiteSubdomainV2`)** |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/subdomains` | `hostingListWebsiteSubdomainsV1` | List website subdomains |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/subdomains` | `hostingCreateWebsiteSubdomainV1` | Create website subdomain |
| `POST` | `/api/hosting/v1/domains/free-subdomains` | `hostingGenerateAFreeSubdomainV1` | Generate a free subdomain |
| `POST` | `/api/hosting/v1/domains/verify-ownership` | `hostingVerifyDomainOwnershipV1` | Verify domain ownership |
| `DELETE` | `/api/hosting/v2/accounts/{username}/websites/{domain}/subdomains/{subdomain}` | `hostingDeleteWebsiteSubdomainV2` | Delete website subdomain |

<details><summary><code>hostingDeleteWebsiteParkedDomainV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `parkedDomain` | path | `string` | **yes** |  |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingListWebsiteParkedDomainsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · a collection of `Hosting.V1.Domains.ParkedDomainResource` — fields: `username`, `domain`, `parent_domain`, `root_directory`, `type`

</details>

<details><summary><code>hostingCreateWebsiteParkedDomainV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `parked_domain` | body | `string` | **yes** | Domain name or IP address to park on the selected website |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingDeleteWebsiteSubdomainV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `subdomain` | path | `string` | **yes** |  |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingListWebsiteSubdomainsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · a collection of `Hosting.V1.Domains.SubdomainResource` — fields: `username`, `domain`, `parent_domain`, `root_directory`, `subdomain`

</details>

<details><summary><code>hostingCreateWebsiteSubdomainV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `subdomain` | body | `string` | **yes** | Subdomain prefix to create under the selected website |
| `directory` | body | `string` | no | Directory name for the subdomain relative to the website root — nullable |
| `is_using_public_directory` | body | `boolean` | no | Use the website public directory as the subdomain root directory |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingGenerateAFreeSubdomainV1</code> — response</summary>

**Returns** `200` · one `Hosting.V1.Domains.FreeSubdomainResource` — fields: `domain`

</details>

<details><summary><code>hostingVerifyDomainOwnershipV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain to verify ownership for |

**Returns** `200` · one `Hosting.V1.Domains.DomainAccessResource` — fields: `domain`, `is_accessible`, `txt_to_verify`

</details>

<details><summary><code>hostingDeleteWebsiteSubdomainV2</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `subdomain` | path | `string` | **yes** |  |

**Returns** `202` · one `Hosting.V1.Jobs.AcceptedJobResource` — fields: `job_id`

</details>

### Hosting · Files

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/domains/{domain}/files/content` | `hostingGetWebsiteFileContentV1` | Get website file content |
| `GET` | `/api/hosting/v1/accounts/{username}/domains/{domain}/files` | `hostingListWebsiteFilesAndDirectoriesV1` | List website files and directories |
| `POST` | `/api/hosting/v1/files/upload-urls` | `hostingGenerateUploadURLV1` | Generate upload URL |

<details><summary><code>hostingGetWebsiteFileContentV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `path` | query | `string` | **yes** | File path, relative to the document root. |
| `from_line` | query | `integer` | no | Line offset to start reading from. — default `0`; min 0; nullable |
| `max_lines` | query | `integer` | no | Max number of lines to return. — default `5000`; min 1; max 5000; nullable |

**Returns** `200` · one `Hosting.V1.Files.FileContentResource` — fields: `path`, `content`, `from_line`, `total_lines`, `size_bytes`

</details>

<details><summary><code>hostingListWebsiteFilesAndDirectoriesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `directory` | query | `string` | no | Directory path to check — default `""` |
| `max_depth` | query | `integer` | no | How many directory levels deep to recurse. — default `5`; min 1; max 10; nullable |
| `max_items` | query | `integer` | no | Max number of entries to return in this page. — default `1000`; min 1; max 2000; nullable |
| `offset` | query | `integer` | no | Number of entries to skip. Page with offset + item count until reaching total_items. — default `0`; min 0; nullable |
| `file_types` | query | `array` | no | Filter by entry type, e.g. file,directory. Omit for all types. — one of `file`, `directory`, `symlink`, `other` |

**Returns** `200` · one `Hosting.V1.Files.FilesResource` — fields: `path`, `items`, `total_items`, `total_items_current_page`, `offset`

</details>

<details><summary><code>hostingGenerateUploadURLV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | body | `string` | **yes** | Account username |
| `domain` | body | `string` | **yes** | Website domain |

**Returns** `200` · one `Hosting.V1.Files.UploadUrlResource` — fields: `url`, `auth_key`, `rest_auth_key`

</details>

### Hosting · Git

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/git/ssh-key` | `hostingGetGitSSHPublicKeyV1` | Get Git SSH public key |
| `POST` | `/api/hosting/v1/accounts/{username}/git/ssh-key` | `hostingGenerateGitSSHKeyV1` | Generate Git SSH key |
| `DELETE` | `/api/hosting/v1/accounts/{username}/websites/{domain}/git/auto-deployments/settings` | `hostingDeleteGitAutoDeploymentSettingsV1` | Delete Git auto-deployment settings |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/git/auto-deployments/settings` | `hostingGetGitAutoDeploymentSettingsV1` | Get Git auto-deployment settings |
| `PUT` | `/api/hosting/v1/accounts/{username}/websites/{domain}/git/auto-deployments/settings` | `hostingUpdateGitAutoDeploymentSettingsV1` | Update Git auto-deployment settings |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/git/repositories/deploy` | `hostingDeployWebsiteGitRepositoryV1` | Deploy website Git repository |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/git/repositories` | `hostingListWebsiteGitRepositoriesV1` | List website Git repositories |
| `GET` | `/api/hosting/v1/git/installations/{uuid}/repositories` | `hostingListGitInstallationRepositoriesV1` | List Git installation repositories |
| `GET` | `/api/hosting/v1/git/installations` | `hostingListGitInstallationsV1` | List Git installations |

<details><summary><code>hostingGetGitSSHPublicKeyV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |

**Returns** `200` · one `Hosting.V1.Git.GitSshKeyResource` — fields: `public_key`

</details>

<details><summary><code>hostingGenerateGitSSHKeyV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |

**Returns** `200` · one `Hosting.V1.Git.GitSshKeyResource` — fields: `public_key`

</details>

<details><summary><code>hostingDeleteGitAutoDeploymentSettingsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingGetGitAutoDeploymentSettingsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Hosting.V1.Git.GitAutoDeploymentSettingsResource` — fields: `installation_uuid`, `is_enabled`, `owner`, `repository`, `branch`, `directory`

</details>

<details><summary><code>hostingUpdateGitAutoDeploymentSettingsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `installation_uuid` | body | `string` | **yes** | Active Git installation from `List Git installations` |
| `owner` | body | `string` | **yes** | Repository owner login, as returned by `List Git installation repositories`. GitLab group paths use slashes. — min length 1; max length 200 |
| `repository` | body | `string` | **yes** | Repository name without the .git suffix — min length 1; max length 100 |
| `branch` | body | `string` | **yes** | Branch to deploy — min length 1; max length 200 |
| `directory` | body | `string` | no | Subdirectory under the website document root to deploy into. Empty, null or omitted means the document root. — default `""`; max length 255; nullable |
| `is_enabled` | body | `boolean` | no | Whether pushes to the branch deploy automatically — default `true` |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingDeployWebsiteGitRepositoryV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `repository_url` | body | `string` | **yes** | Clone URL of the repository on any Git host, SSH or HTTPS. Private repositories need an SSH URL and the account's Git SSH key added to the repository as a deploy key. An HTTP or HTTPS URL with a user… — min length 1; max length 255 |
| `branch` | body | `string` | **yes** | Branch to clone and pull — min length 1; max length 255 |
| `directory` | body | `string` | no | Directory under the website document root, exactly as `List website Git repositories` returns it for an existing repository. Empty, null or omitted means the document root. — default `""`; max length 100; nullable |

**Returns** `200` · one `Hosting.V1.Git.GitDeployOutputResource` — fields: `is_success`, `output`

</details>

<details><summary><code>hostingListWebsiteGitRepositoriesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · a collection of `Hosting.V1.Git.WebsiteGitRepositoryResource` — fields: `repository_url`, `branch`, `directory`, `webhook`

</details>

<details><summary><code>hostingListGitInstallationRepositoriesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `uuid` | path | `string` | **yes** | Git installation UUID from the List Git installations endpoint |

**Returns** `200` · a collection of `Hosting.V1.Git.GitRepositoryResource` — fields: `id`, `name`, `full_name`, `owner`, `is_private`, `html_url`, `clone_url`, `default_branch`

</details>

<details><summary><code>hostingListGitInstallationsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `provider` | query | `string` | no | Filter by Git provider — one of `github`, `gitlab`, `bitbucket`; nullable |
| `status` | query | `string` | no | Filter by installation status — one of `pending`, `active`, `suspended`; default `"active"` |

**Returns** `200` · a collection of `Hosting.V1.Git.GitInstallationResource` — fields: `uuid`, `provider`, `account_login`, `account_type`, `account_avatar_url`, `status`, `installed_at`, `created_at`, `has_oauth`

</details>

### Hosting · Headless

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/hosting/v1/headless/agent-reports` | `hostingSubmitHeadlessBuildReportV1` | Submit headless build report |

<details><summary><code>hostingSubmitHeadlessBuildReportV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `schema_version` | body | `string` | **yes** | Report schema version — one of `1` |
| `generated_at` | body | `string` | **yes** | When the report was written |
| `consent` | body | `json` | **yes** | Upload status of the report, as written by the headless skill |
| `run` | body | `json` | **yes** | The run the report is for |
| `info` | body | `json` | **yes** | Website, tool and outcome of the run |
| `timing` | body | `json` | **yes** | Run start and end times and per-stage timings |
| `tokens` | body | `json` | **yes** | Token usage, only when the tool reports its own usage — nullable |
| `issues` | body | `json` | **yes** | Problems hit during the run |
| `user_feedback` | body | `json` | **yes** | Feedback the user gave during the run |
| `skill_gaps` | body | `json` | **yes** | Places where the skill instructions were missing or wrong |
| `what_went_well` | body | `json` | **yes** | Things that worked well during the run |
| `logging_gaps` | body | `json` | no | Where the run log is missing or unsure |
| `previous_runs` | body | `json` | **yes** | Earlier runs for the same website |

**Returns** `201` · one `Hosting.V1.Headless.AgentReportResource` — fields: `id`, `run_id`, `created_at`

</details>

### Hosting · Jobs

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/jobs/{job_id}` | `hostingGetJobStatusV1` | Get job status |

<details><summary><code>hostingGetJobStatusV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `job_id` | path | `string` | **yes** | Job ID returned when the operation was started |

**Returns** `200` · one `Hosting.V1.Jobs.JobResource` — fields: `id`, `operation_name`, `status`, `error`, `created_at`, `updated_at`

</details>

### Hosting · NodeJS

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds/{uuid}/analysis` | `hostingAnalyseFailedNodeJsBuildV1` | Analyse failed Node.js build |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds/{uuid}/logs` | `hostingGetNodeJSBuildLogsV1` | Get NodeJS build logs |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds/{uuid}` | `hostingGetNodeJsBuildDetailsV1` | Get Node.js build details |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds/settings/env` | `hostingListNodeJsEnvironmentVariablesV1` | List Node.js environment variables |
| `PUT` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds/settings/env` | `hostingReplaceNodeJsEnvironmentVariablesV1` | Replace Node.js environment variables |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds/settings/from-archive` | `hostingGetNodeJsBuildSettingsFromArchiveV1` | Get Node.js build settings from archive |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds/settings/from-repository` | `hostingGetNodeJsBuildSettingsFromRepositoryV1` | Get Node.js build settings from repository |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds/settings` | `hostingGetNodeJsBuildSettingsV1` | Get Node.js build settings |
| `PUT` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds/settings` | `hostingUpdateNodeJsBuildSettingsV1` | Update Node.js build settings |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds` | `hostingListNodeJSBuildsV1` | List NodeJS builds |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds` | `hostingStartNodeJsBuildV1` | Start Node.js build |
| `DELETE` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/runtime-logs` | `hostingClearNodeJsRuntimeLogsV1` | Clear Node.js runtime logs |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/runtime-logs` | `hostingGetNodeJsRuntimeLogsV1` | Get Node.js runtime logs |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/server/restart` | `hostingRestartNodeJsApplicationV1` | Restart Node.js application |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/vulnerabilities/patch` | `hostingPatchNodeJsVulnerabilitiesV1` | Patch Node.js vulnerabilities |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/vulnerabilities` | `hostingListNodeJsVulnerabilitiesV1` | List Node.js vulnerabilities |

<details><summary><code>hostingAnalyseFailedNodeJsBuildV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `uuid` | path | `string` | **yes** | Build UUID |

**Returns** `200` · one `Hosting.V1.NodeJs.BuildAnalysisResource` — fields: `analysis`, `solution`

</details>

<details><summary><code>hostingGetNodeJSBuildLogsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `uuid` | path | `string` | **yes** | Build UUID |
| `from_line` | query | `integer` | no | Line from which to start retrieving logs — default `0`; nullable |

**Returns** `200` · one `Hosting.V1.NodeJs.BuildLogsResource` — fields: `logs`, `lines`

</details>

<details><summary><code>hostingGetNodeJsBuildDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `uuid` | path | `string` | **yes** | Build UUID |

**Returns** `200` · one `Hosting.V1.NodeJs.BuildResource` — fields: `uuid`, `state`, `options`, `created_at`, `updated_at`

</details>

<details><summary><code>hostingListNodeJsEnvironmentVariablesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · a collection of `Hosting.V1.NodeJs.EnvVarResource` — fields: `key`, `value`

</details>

<details><summary><code>hostingReplaceNodeJsEnvironmentVariablesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `env_vars` | body | `json` | **yes** | Environment variables to set. This is the full desired set: any variable not in this list is deleted, and an empty array deletes every variable. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingGetNodeJsBuildSettingsFromArchiveV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `archive_path` | query | `string` | **yes** | The path to the archive file relative to the document root of the vhost |

**Returns** `200` · one `Hosting.V1.NodeJs.BuildSettingsResource` — fields: `app_type`, `node_version`, `root_directory`, `output_directory`, `build_script`, `entry_file`, `package_manager`, `runtime`, `available_scripts`

</details>

<details><summary><code>hostingGetNodeJsBuildSettingsFromRepositoryV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `owner` | query | `string` | **yes** | Repository owner login. GitLab group paths use slashes. — min length 1; max length 200 |
| `repository` | query | `string` | **yes** | Repository name without the .git suffix — min length 1; max length 100 |
| `branch` | query | `string` | **yes** | Branch whose package.json is inspected — min length 1; max length 200 |
| `installation_uuid` | query | `string` | **yes** | Git installation used to access the repository, taken from `List Git installations` |

**Returns** `200` · one `Hosting.V1.NodeJs.BuildSettingsResource` — fields: `app_type`, `node_version`, `root_directory`, `output_directory`, `build_script`, `entry_file`, `package_manager`, `runtime`, `available_scripts`

</details>

<details><summary><code>hostingGetNodeJsBuildSettingsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Hosting.V1.NodeJs.StoredBuildSettingsResource` — fields: `node_version`, `app_type`, `root_directory`, `output_directory`, `build_script`, `entry_file`, `package_manager`, `runtime`

</details>

<details><summary><code>hostingUpdateNodeJsBuildSettingsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `node_version` | body | `integer` | **yes** | Node.js major version — one of `18`, `20`, `22`, `24` |
| `app_type` | body | `string` | no | Node.js application framework. Set it explicitly when auto-detection picked the wrong one. — one of `create-react-app`, `gatsby`, `vite`, `angular`, `react`, `vue`, `parcel`, `next`, `nuxt`, `nest`, `express`, `fastify`, `astro`, `svelte`, `svelte-kit`, `hono`, `react-router`, `nitro`, `other`; nullable |
| `root_directory` | body | `string` | no | Application root directory (where package.json is located) relative to public_html. Omit it, or send ".", for public_html itself. — min length 1; max length 200; nullable |
| `output_directory` | body | `string` | no | Build output directory relative to the root directory — min length 1; max length 200; nullable |
| `build_script` | body | `string` | no | The package.json script that builds the application — min length 1; max length 64; nullable |
| `entry_file` | body | `string` | no | The main entry point file for the application (required for express, fastify, nest, nuxt and hono app types) — min length 1; max length 200; nullable |
| `package_manager` | body | `string` | no | Package manager used to install dependencies — one of `npm`, `yarn`, `pnpm`, `bun`; min length 1; max length 20; nullable |
| `runtime` | body | `string` | no | JavaScript runtime that runs the application. Install and build steps still use Node.js. Omit it to keep the stored value (node for new settings). — one of `node`, `bun`; nullable |

**Returns** `200` · one `Hosting.V1.NodeJs.StoredBuildSettingsResource` — fields: `node_version`, `app_type`, `root_directory`, `output_directory`, `build_script`, `entry_file`, `package_manager`, `runtime`

</details>

<details><summary><code>hostingListNodeJSBuildsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |
| `states` | query | `array` | no | Build states to filter by — one of `pending`, `running`, `completed`, `failed` |

**Returns** `200` · a collection of `Hosting.V1.NodeJs.BuildResource` under `data` with pagination `meta` — fields: `uuid`, `state`, `options`, `created_at`, `updated_at`

</details>

<details><summary><code>hostingStartNodeJsBuildV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `node_version` | body | `integer` | **yes** | Node.js version — one of `18`, `20`, `22`, `24` |
| `app_type` | body | `string` | **yes** | Node.js application type — one of `create-react-app`, `gatsby`, `vite`, `angular`, `react`, `vue`, `parcel`, `next`, `nuxt`, `nest`, `express`, `fastify`, `astro`, `svelte`, `svelte-kit`, `hono`, `react-router`, `nitro`, `other`; nullable |
| `root_directory` | body | `string` | **yes** | Application root directory (where package.json is located) relative to public_html — min length 1; max length 200; nullable |
| `output_directory` | body | `string` | **yes** | Build output directory relative to the root directory — min length 1; max length 200; nullable |
| `build_script` | body | `string` | **yes** | Build script that will be ran to build the application — min length 1; max length 64; nullable |
| `entry_file` | body | `string` | no | The main entry point file for the application — min length 1; max length 200; nullable |
| `package_manager` | body | `string` | no | Package manager — one of `npm`, `yarn`, `pnpm`, `bun`; min length 1; max length 20; nullable |
| `runtime` | body | `string` | no | JavaScript runtime that runs the application. Install and build steps still use Node.js. Omit it to keep the runtime stored in the build settings (node when none are stored). — one of `node`, `bun`; nullable |
| `source_type` | body | `string` | **yes** | Where the files come from: `archive` (an uploaded archive on the website) or `git` (a branch of a repository reachable through a Git installation). — one of `archive`, `git` |
| `source_options` | body | `json` | **yes** | Source-specific options. For `archive` send `archive_path` and a `message` describing the change. For `git` send `owner`, `repository`, `branch` and `installation_uuid`, taken from `List Git installa… — nullable |

**Returns** `200` · one `Hosting.V1.NodeJs.BuildResource` — fields: `uuid`, `state`, `options`, `created_at`, `updated_at`

</details>

<details><summary><code>hostingClearNodeJsRuntimeLogsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingGetNodeJsRuntimeLogsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `period` | query | `string` | no | Time window for the first fetch. Required when `from_line` is not sent. — one of `1h`, `1d`, `1w`, `1m` |
| `from_line` | query | `integer` | no | 1-based line of the log file to start from. For polling send `total_lines + 1` from the previous response. Cannot be combined with `period`. — min 1 |
| `limit` | query | `integer` | no | Maximum number of log entries to return. When more entries match, the newest are kept. — default `1000`; min 1; max 5000 |
| `levels` | query | `array` | no | Return only entries with these log levels, sent as a comma-separated list, e.g. ERROR,WARN. Matching runs on the raw log line, so entries written with numeric levels (for example by pino) are exclude… — one of `LOG`, `ERROR`, `WARN`, `INFO`, `DEBUG`, `TRACE` |

**Returns** `200` · one `Hosting.V1.NodeJs.RuntimeLogsResource` — fields: `logs`, `started_at`, `total_lines`, `last_deployed_at`

</details>

<details><summary><code>hostingRestartNodeJsApplicationV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingPatchNodeJsVulnerabilitiesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `vulnerability_ids` | body | `array` | **yes** | List of vulnerability IDs to patch, as returned by the list vulnerabilities endpoint. |

**Returns** `201` · one `Hosting.V1.NodeJs.PatchResultResource` — fields: `pr_url`, `pr_number`, `head_branch`, `patched_vulnerability_ids`

</details>

<details><summary><code>hostingListNodeJsVulnerabilitiesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `severities` | query | `array` | no | Severities to filter by — one of `low`, `moderate`, `high`, `critical`, `unknown` |

**Returns** `200` · a collection of `Hosting.V1.NodeJs.VulnerabilityResource` — fields: `package_name`, `installed_version`, `is_direct`, `is_patchable`, `fix_version`, `vulnerability_id`, `severity`, `title`, `description`, `cvss_score`, `cve`, `cwe`, `url`, `published_at`, `is_patching_in_progress`

</details>

### Hosting · Orders

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/orders` | `hostingListOrdersV1` | List orders |

<details><summary><code>hostingListOrdersV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |
| `statuses` | query | `array` | no | Filter by order statuses — one of `active`, `deleting`, `deleted`, `suspended`; nullable |
| `order_ids` | query | `array` | no | Filter by specific order IDs — nullable |

**Returns** `200` · a collection of `Hosting.V1.Orders.OrderResource` under `data` with pagination `meta` — fields: `id`, `client_id`, `subscription_id`, `created_at`, `plan`, `status`

</details>

### Hosting · PHP

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/php/details` | `hostingGetPHPDetailsV1` | Get PHP details |
| `PATCH` | `/api/hosting/v1/accounts/{username}/websites/{domain}/php/extensions/reset` | `hostingResetPHPExtensionsV1` | Reset PHP extensions |
| `PATCH` | `/api/hosting/v1/accounts/{username}/websites/{domain}/php/extensions` | `hostingUpdatePHPExtensionsV1` | Update PHP extensions |
| `PATCH` | `/api/hosting/v1/accounts/{username}/websites/{domain}/php/options` | `hostingUpdatePHPOptionsV1` | Update PHP options |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/php/php-info` | `hostingGetPHPInfoV1` | Get PHP info |
| `PATCH` | `/api/hosting/v1/accounts/{username}/websites/{domain}/php/version` | `hostingUpdatePHPVersionV1` | Update PHP version **(deprecated — use `hostingUpdatePHPVersionV2`)** |
| `PATCH` | `/api/hosting/v2/accounts/{username}/websites/{domain}/php/version` | `hostingUpdatePHPVersionV2` | Update PHP version |

<details><summary><code>hostingGetPHPDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Hosting.V1.Php.PhpDetailsResource` — fields: `php_version`, `php_version_full`, `php_versions`, `options`, `extensions`, `conflicting_extensions`

</details>

<details><summary><code>hostingResetPHPExtensionsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingUpdatePHPExtensionsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `enable` | body | `array` | no | PHP extensions to enable. |
| `disable` | body | `array` | no | PHP extensions to disable. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingUpdatePHPOptionsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `options` | body | `json` | **yes** | Map of PHP options to update, keyed by option name. Only include options you want to change. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingGetPHPInfoV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Hosting.V1.Php.PhpInfoResource` — fields: `info`

</details>

<details><summary><code>hostingUpdatePHPVersionV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `version` | body | `string` | **yes** | PHP version to switch the website to. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingUpdatePHPVersionV2</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `version` | body | `string` | **yes** | PHP version to switch the website to. |

**Returns** `202` · one `Hosting.V1.Jobs.AcceptedJobResource` — fields: `job_id`

</details>

### Hosting · PocketBase

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/pocketbase` | `hostingListAccountPocketBaseBackendsV1` | List account PocketBase backends |
| `PUT` | `/api/hosting/v1/accounts/{username}/websites/{domain}/pocketbase/superuser` | `hostingSetPocketBaseSuperuserV1` | Set PocketBase superuser |
| `DELETE` | `/api/hosting/v1/accounts/{username}/websites/{domain}/pocketbase` | `hostingDeletePocketBaseBackendV1` | Delete PocketBase backend |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/pocketbase` | `hostingGetPocketBaseBackendV1` | Get PocketBase backend |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/pocketbase` | `hostingCreatePocketBaseBackendV1` | Create PocketBase backend |

<details><summary><code>hostingListAccountPocketBaseBackendsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |

**Returns** `200` · a collection of `Hosting.V1.PocketBase.InstanceResource` — fields: `instance_id`, `domain`, `api_url`, `admin_url`, `state`, `failure_reason`, `retry_after_seconds`, `version`, `disk_usage_kb`

</details>

<details><summary><code>hostingSetPocketBaseSuperuserV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `superuser_email` | body | `string` | no | Email of the superuser to create or update. Defaults to the email of the website owner. — max length 255; nullable |
| `superuser_password` | body | `string` | no | New password of the PocketBase superuser, 10-128 characters. Leave it out to have a strong one generated. Either way it is returned once in the response and never stored. — min length 10; max length 128; nullable |

**Returns** `200` · one `Hosting.V1.PocketBase.SuperuserResource` — fields: `domain`, `superuser_email`, `superuser_password`

</details>

<details><summary><code>hostingDeletePocketBaseBackendV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingGetPocketBaseBackendV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Hosting.V1.PocketBase.BackendResource` — fields: `instance_id`, `domain`, `api_url`, `admin_url`, `state`, `failure_reason`, `retry_after_seconds`, `version`, `next_steps`

</details>

<details><summary><code>hostingCreatePocketBaseBackendV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `superuser_email` | body | `string` | no | Email of the PocketBase superuser. Defaults to the email of the website owner. — max length 255; nullable |
| `superuser_password` | body | `string` | no | Password for the PocketBase superuser, 10-128 characters. Leave it out to have a strong one generated. Either way it is returned once in the response and never stored. — min length 10; max length 128; nullable |

**Returns** `201` · one `Hosting.V1.PocketBase.BackendCreatedResource` — fields: `instance_id`, `domain`, `api_url`, `admin_url`, `superuser_email`, `superuser_password`, `state`, `version`, `next_steps`

</details>

### Hosting · Redirects

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/hosting/v1/accounts/{username}/websites/{domain}/redirects` | `hostingDeleteWebsiteRedirectV1` | Delete website redirect |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/redirects` | `hostingListWebsiteRedirectsV1` | List website redirects |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/redirects` | `hostingCreateWebsiteRedirectV1` | Create website redirect |

<details><summary><code>hostingDeleteWebsiteRedirectV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `from` | query | `string` | **yes** | Source URL returned by the list redirects endpoint. — max length 255 |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingListWebsiteRedirectsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Hosting.V1.Redirects.RedirectResource` under `data` with pagination `meta` — fields: `from`, `to`

</details>

<details><summary><code>hostingCreateWebsiteRedirectV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `from` | body | `string` | **yes** | Source URL on the selected website — max length 255 |
| `to` | body | `string` | **yes** | Destination URL or IP address — max length 255 |

**Returns** `200` · one `Hosting.V1.Redirects.RedirectResource` — fields: `from`, `to`

</details>

### Hosting · SSL

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `PATCH` | `/api/hosting/v1/accounts/{username}/websites/{domain}/ssl/https-redirect/toggle` | `hostingToggleHTTPSRedirectV1` | Toggle HTTPS redirect |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/ssl/setup` | `hostingInstallSSLV1` | Install SSL |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/ssl/status` | `hostingGetSSLStatusV1` | Get SSL status |
| `DELETE` | `/api/hosting/v1/accounts/{username}/websites/{domain}/ssl` | `hostingUninstallSSLV1` | Uninstall SSL |

<details><summary><code>hostingToggleHTTPSRedirectV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `is_enabled` | body | `boolean` | **yes** | Turn the HTTP to HTTPS redirect on (true) or off (false) for the website. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingInstallSSLV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingGetSSLStatusV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Hosting.V1.Ssl.SslStatusResource` — fields: `status`, `provider`, `is_lifetime`, `is_https_redirect_enabled`, `expires_at`, `last_error`

</details>

<details><summary><code>hostingUninstallSSLV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

### Hosting · Websites

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/content/generations/{generation_id}` | `hostingGetWebsiteImageGenerationResultV1` | Get website image generation result |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/content/images/generate` | `hostingGenerateWebsiteImagesV1` | Generate website images |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/deploy` | `hostingDeployStaticSiteArchiveV1` | Deploy static site archive **(deprecated — use `hostingDeployStaticSiteArchiveV2`)** |
| `GET` | `/api/hosting/v1/onboardings` | `hostingListWebsiteSetupsV1` | List website setups |
| `POST` | `/api/hosting/v1/orders/{order_id}/onboardings` | `hostingStartWebsiteSetupV1` | Start website setup |
| `DELETE` | `/api/hosting/v1/websites/{domain}` | `hostingDeleteWebsiteV1` | Delete website |
| `GET` | `/api/hosting/v1/websites` | `hostingListWebsitesV1` | List websites |
| `POST` | `/api/hosting/v1/websites` | `hostingCreateWebsiteV1` | Create website **(deprecated — use `hostingStartWebsiteSetupV1`)** |
| `POST` | `/api/hosting/v2/accounts/{username}/websites/{domain}/deploy` | `hostingDeployStaticSiteArchiveV2` | Deploy static site archive |

<details><summary><code>hostingGetWebsiteImageGenerationResultV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `generation_id` | path | `string` | **yes** | Generation ID returned when the generation was started |

**Returns** `200` · one `Hosting.V1.Content.GenerationResource` — fields: `generation_id`, `type`, `status`, `result`

</details>

<details><summary><code>hostingGenerateWebsiteImagesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `prompt` | body | `string` | **yes** | What the image should show. For the logo type, the wordmark and mark to render. — min length 3; max length 2500 |
| `image_type` | body | `string` | **yes** | Kind of image to generate. It sets the default size and cropping. — one of `hero`, `background`, `inline`, `gallery`, `product`, `logo` |
| `num_of_images` | body | `integer` | no | How many images to generate — default `1`; min 1; max 10 |
| `width` | body | `integer` | no | Output width in pixels. Defaults per image type and is ignored for the logo type. — min 128; max 2048; nullable |
| `height` | body | `integer` | no | Output height in pixels. Defaults per image type and is ignored for the logo type. — min 128; max 2048; nullable |
| `style` | body | `string` | no | Style tokens appended to photographic prompts. Ignored for the logo type. — max length 500; nullable |
| `color_guidance` | body | `string` | no | Colour direction for the logo type only. It is not rendered as text. — max length 500; nullable |

**Returns** `202` · one `Hosting.V1.Content.GenerationResource` — fields: `generation_id`, `type`, `status`, `result`

</details>

<details><summary><code>hostingDeployStaticSiteArchiveV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `archive_path` | body | `string` | **yes** | Relative path to the archive file from website root directory |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingListWebsiteSetupsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | query | `integer` | no | Order ID — nullable |
| `subscription_id` | query | `string` | no | Filter by hosting order subscription ID — max length 255; nullable |
| `domain` | query | `string` | no | Filter by domain name (exact match) — max length 255; nullable |

**Returns** `200` · a collection of `Hosting.V1.Onboardings.OnboardingResource` — fields: `domain`, `username`, `type`, `status`, `created_at`, `updated_at`, `error`

</details>

<details><summary><code>hostingStartWebsiteSetupV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | path | `integer` | **yes** | Hosting order ID. List orders to find available IDs. |
| `type` | body | `string` | no | Website type. Omit or `null` for an empty website. `wordpress` installs WordPress in the website root and requires `wordpress`. The headless types (`headless_empty`, `headless_wordpress`, `headless_e… — one of `wordpress`, `headless_empty`, `headless_wordpress`, `headless_ecommerce`, `headless_pocketbase`; nullable |
| `domain` | body | `string` | no | Customer-owned domain. Omit or `null` to set the website up on a generated temporary free subdomain. Cannot start with "www." and can have at most one subdomain level, e.g. `blog.example.com`. A free… — max length 255; nullable |
| `datacenter_code` | body | `string` | no | Datacenter for the hosting account when the order does not have one yet. Omit to use the order's default datacenter. Ignored when the order already has a hosting account. List available datacenters t… — nullable |
| `wordpress` | body | `json` | no | WordPress install settings. Required when `type` is `wordpress`, not allowed otherwise. The site title is the domain. — nullable |

**Returns** `201` · one `Hosting.V1.Onboardings.OnboardingResource` — fields: `domain`, `username`, `type`, `status`, `created_at`, `updated_at`, `error`

</details>

<details><summary><code>hostingDeleteWebsiteV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingListWebsitesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |
| `username` | query | `string` | no | Filter by specific username — nullable |
| `order_id` | query | `integer` | no | Order ID — nullable |
| `is_enabled` | query | `boolean` | no | Filter by enabled status — nullable |
| `domain` | query | `string` | no | Filter by domain name (case-insensitive substring match) — nullable |
| `website_types` | query | `array` | no | Filter by detected website type, e.g. wordpress,nodejs. Accepts a comma-separated list. — one of `wordpress`, `builder`, `horizons`, `nodejs`, `other`; nullable |

**Returns** `200` · a collection of `Hosting.V1.Websites.WebsiteResource` under `data` with pagination `meta` — fields: `domain`, `vhost_type`, `is_enabled`, `username`, `client_id`, `order_id`, `created_at`, `root_directory`, `parent_domain`, `website_type`, `horizons_uuid`

</details>

<details><summary><code>hostingCreateWebsiteV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name for the website. Cannot start with "www." and can have at most one subdomain level, e.g. `blog.example.com`. |
| `order_id` | body | `integer` | **yes** | Hosting order ID to create this website on. Choose the order whose hosting plan should host the new website. List orders to find available IDs. |
| `datacenter_code` | body | `string` | no | Datacenter for the hosting account when the order does not have one yet. Omit to use the order's default datacenter. Ignored when the order already has a hosting account. Must be an available datacen… — nullable |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingDeployStaticSiteArchiveV2</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `archive_path` | body | `string` | **yes** | Relative path to the archive file from website root directory |

**Returns** `202` · one `Hosting.V1.Jobs.AcceptedJobResource` — fields: `job_id`

</details>

---

## Mail

### Mail · Aliases

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/mail/v1/aliases/{aliasId}` | `mailDeleteAliasV1` | Delete alias |
| `POST` | `/api/mail/v1/mailboxes/{mailboxId}/aliases` | `mailCreateAliasV1` | Create alias |
| `GET` | `/api/mail/v1/orders/{orderId}/aliases` | `mailListAliasesV1` | List aliases |

<details><summary><code>mailDeleteAliasV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `aliasId` | path | `string` | **yes** | Alias resource ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>mailCreateAliasV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `mailboxId` | path | `string` | **yes** | Mailbox resource ID |
| `local_part` | body | `string` | **yes** | Local part of the alias address (the part before the @). The domain is taken from the mailbox. Case-insensitive and stored lowercase; must start and end with a letter or digit; single dots, underscor… — max length 50 |

**Returns** `201` · one `Mail.V1.Aliases.AliasResource` — fields: `id`, `address`, `mailbox`, `is_active`, `created_at`, `updated_at`

</details>

<details><summary><code>mailListAliasesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Mail.V1.Aliases.AliasResource` under `data` with pagination `meta` — fields: `id`, `address`, `mailbox`, `is_active`, `created_at`, `updated_at`

</details>

### Mail · API Tokens

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/mail/v1/api-tokens/{tokenId}` | `mailRevokeAPITokenV1` | Revoke API token |
| `GET` | `/api/mail/v1/api-tokens` | `mailListAPITokensV1` | List API tokens |
| `POST` | `/api/mail/v1/orders/{orderId}/api-tokens` | `mailCreateAPITokenV1` | Create API token |

<details><summary><code>mailRevokeAPITokenV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `tokenId` | path | `string` | **yes** | API token ID (returned when the token was created) |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>mailListAPITokensV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | query | `string` | no | Filter tokens by order resource ID. Single value or comma-separated list. — nullable |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Mail.V1.ApiTokens.ApiTokenResource` under `data` with pagination `meta` — fields: `id`, `order_id`, `name`, `scope`, `created_at`, `last_used_at`, `type`

</details>

<details><summary><code>mailCreateAPITokenV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `name` | body | `string` | **yes** | Human-readable label for this token — max length 255 |
| `scope` | body | `json` | **yes** | Mailbox scope this token can access |

**Returns** `201` · one `Mail.V1.ApiTokens.ApiTokenCreatedResource` — fields: `id`, `token`, `name`, `scope`, `created_at`, `type`

</details>

### Mail · Autoreplies

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/mail/v1/autoreplies/{autoreplyId}` | `mailDeleteAutoreplyV1` | Delete autoreply |
| `PUT` | `/api/mail/v1/autoreplies/{autoreplyId}` | `mailUpdateAutoreplyV1` | Update autoreply |
| `POST` | `/api/mail/v1/mailboxes/{mailboxId}/autoreplies` | `mailCreateAutoreplyV1` | Create autoreply |
| `GET` | `/api/mail/v1/orders/{orderId}/autoreplies` | `mailListAutorepliesV1` | List autoreplies |

<details><summary><code>mailDeleteAutoreplyV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `autoreplyId` | path | `string` | **yes** | Autoreply resource ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>mailUpdateAutoreplyV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `autoreplyId` | path | `string` | **yes** | Autoreply resource ID |
| `subject` | body | `string` | **yes** | Subject of the automatic reply |
| `body` | body | `string` | **yes** | Body of the automatic reply |
| `display_name` | body | `string` | no | Sender display name used for the reply — max length 255; nullable |
| `starts_at` | body | `string` | no | When the autoreply becomes active. Defaults to now. — nullable |
| `ends_at` | body | `string` | no | When the autoreply stops. Omit for an indefinite autoreply. — nullable |

**Returns** `200` · one `Mail.V1.Autoreplies.AutoreplyResource` — fields: `id`, `mailbox`, `subject`, `body`, `display_name`, `starts_at`, `ends_at`, `created_at`, `updated_at`

</details>

<details><summary><code>mailCreateAutoreplyV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `mailboxId` | path | `string` | **yes** | Mailbox resource ID |
| `subject` | body | `string` | **yes** | Subject of the automatic reply |
| `body` | body | `string` | **yes** | Body of the automatic reply |
| `display_name` | body | `string` | no | Sender display name used for the reply — max length 255; nullable |
| `starts_at` | body | `string` | no | When the autoreply becomes active. Defaults to now. — nullable |
| `ends_at` | body | `string` | no | When the autoreply stops. Omit for an indefinite autoreply. — nullable |

**Returns** `201` · one `Mail.V1.Autoreplies.AutoreplyResource` — fields: `id`, `mailbox`, `subject`, `body`, `display_name`, `starts_at`, `ends_at`, `created_at`, `updated_at`

</details>

<details><summary><code>mailListAutorepliesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Mail.V1.Autoreplies.AutoreplyResource` under `data` with pagination `meta` — fields: `id`, `mailbox`, `subject`, `body`, `display_name`, `starts_at`, `ends_at`, `created_at`, `updated_at`

</details>

### Mail · Catchalls

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/mail/v1/catchalls/{catchallId}/confirmation/resend` | `mailResendCatchAllConfirmationV1` | Resend catch-all confirmation |
| `DELETE` | `/api/mail/v1/catchalls/{catchallId}` | `mailDeleteCatchAllV1` | Delete catch-all |
| `POST` | `/api/mail/v1/mailboxes/{mailboxId}/catchalls` | `mailCreateCatchAllV1` | Create catch-all |
| `GET` | `/api/mail/v1/orders/{orderId}/catchalls` | `mailListCatchAllsV1` | List catch-alls |

<details><summary><code>mailResendCatchAllConfirmationV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `catchallId` | path | `string` | **yes** | Catch-all resource ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>mailDeleteCatchAllV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `catchallId` | path | `string` | **yes** | Catch-all resource ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>mailCreateCatchAllV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `mailboxId` | path | `string` | **yes** | Mailbox resource ID |

**Returns** `201` · one `Mail.V1.Catchalls.CatchallResource` — fields: `id`, `mailbox`, `domain`, `is_active`, `is_confirmed`, `created_at`, `updated_at`

</details>

<details><summary><code>mailListCatchAllsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Mail.V1.Catchalls.CatchallResource` under `data` with pagination `meta` — fields: `id`, `mailbox`, `domain`, `is_active`, `is_confirmed`, `created_at`, `updated_at`

</details>

### Mail · Forwarders

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/mail/v1/forwarders/{forwarderId}/confirmation/resend` | `mailResendForwarderConfirmationV1` | Resend forwarder confirmation |
| `PATCH` | `/api/mail/v1/forwarders/{forwarderId}/keep-copy` | `mailUpdateForwarderKeepCopySettingV1` | Update forwarder keep-copy setting |
| `DELETE` | `/api/mail/v1/forwarders/{forwarderId}` | `mailDeleteForwarderV1` | Delete forwarder |
| `POST` | `/api/mail/v1/mailboxes/{mailboxId}/forwarders` | `mailCreateForwarderV1` | Create forwarder |
| `GET` | `/api/mail/v1/orders/{orderId}/forwarders` | `mailListForwardersV1` | List forwarders |

<details><summary><code>mailResendForwarderConfirmationV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `forwarderId` | path | `string` | **yes** | Forwarder resource ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>mailUpdateForwarderKeepCopySettingV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `forwarderId` | path | `string` | **yes** | Forwarder resource ID |
| `is_keep_copy_enabled` | body | `boolean` | **yes** | Whether to keep a copy of forwarded messages in the mailbox |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>mailDeleteForwarderV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `forwarderId` | path | `string` | **yes** | Forwarder resource ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>mailCreateForwarderV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `mailboxId` | path | `string` | **yes** | Mailbox resource ID |
| `destination` | body | `string` | **yes** | Email address the messages will be forwarded to |
| `is_keep_copy_enabled` | body | `boolean` | no | Whether to keep a copy of forwarded messages in the mailbox. Defaults to false. |

**Returns** `201` · one `Mail.V1.Forwarders.ForwarderResource` — fields: `id`, `mailbox`, `destination`, `is_keep_copy_enabled`, `is_active`, `is_confirmed`, `created_at`, `updated_at`

</details>

<details><summary><code>mailListForwardersV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Mail.V1.Forwarders.ForwarderResource` under `data` with pagination `meta` — fields: `id`, `mailbox`, `destination`, `is_keep_copy_enabled`, `is_active`, `is_confirmed`, `created_at`, `updated_at`

</details>

### Mail · Logs

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/mail/v1/orders/{orderId}/logs/access` | `mailListAccessLogsV1` | List access logs |
| `GET` | `/api/mail/v1/orders/{orderId}/logs/action` | `mailListActionLogsV1` | List action logs |
| `GET` | `/api/mail/v1/orders/{orderId}/logs/inbound` | `mailListInboundLogsV1` | List inbound logs |
| `GET` | `/api/mail/v1/orders/{orderId}/logs/mailbox-actions` | `mailListMailboxActionLogsV1` | List mailbox action logs |
| `GET` | `/api/mail/v1/orders/{orderId}/logs/outbound` | `mailListOutboundLogsV1` | List outbound logs |

<details><summary><code>mailListAccessLogsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `account` | query | `string` | no | Filter log entries by a specific email account — nullable |
| `date` | query | `string` | no | Exact date filter (YYYY-MM-DD). Takes precedence over `from_date`/`to_date` when both are given. — nullable |
| `from_date` | query | `string` | no | Date range start (RFC 3339) — nullable |
| `to_date` | query | `string` | no | Date range end (RFC 3339) — nullable |
| `status` | query | `string` | no | Filter log entries by status — one of `Successful`, `Failed`; nullable |
| `protocol` | query | `string` | no | Filter access log entries by protocol — one of `imap`, `pop3`, `smtp`; nullable |
| `has_deletions` | query | `boolean` | no | Filter access log entries by whether the session had deletions — nullable |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Mail.V1.Logs.Access.AccessLogResource` under `data` with pagination `meta` — fields: `account`, `domain`, `session`, `protocol`, `remote_ip`, `login_time`, `in`, `out`, `deleted`, `expunged`, `trashed`, `logout_time`, `timestamp`, `app_name`, `has_deletions`, `result`, `status`, `is_important`

</details>

<details><summary><code>mailListActionLogsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `account` | query | `string` | no | Filter log entries by a specific email account — nullable |
| `date` | query | `string` | no | Exact date filter (YYYY-MM-DD). Takes precedence over `from_date`/`to_date` when both are given. — nullable |
| `from_date` | query | `string` | no | Date range start (RFC 3339) — nullable |
| `to_date` | query | `string` | no | Date range end (RFC 3339) — nullable |
| `status` | query | `string` | no | Filter log entries by status — one of `Successful`, `Failed`; nullable |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Mail.V1.Logs.Action.ActionLogResource` under `data` with pagination `meta` — fields: `action`, `extra`, `created_at`, `ip_address`, `role`, `action_context`, `response_status`

</details>

<details><summary><code>mailListInboundLogsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `account` | query | `string` | no | Filter log entries by a specific email account — nullable |
| `date` | query | `string` | no | Exact date filter (YYYY-MM-DD). Takes precedence over `from_date`/`to_date` when both are given. — nullable |
| `from_date` | query | `string` | no | Date range start (RFC 3339) — nullable |
| `to_date` | query | `string` | no | Date range end (RFC 3339) — nullable |
| `status` | query | `string` | no | Filter log entries by status — one of `Successful`, `Failed`; nullable |
| `sender` | query | `string` | no | Filter log entries by sender. Accepts a full email address or a domain. — nullable |
| `recipient` | query | `string` | no | Filter log entries by recipient. Accepts a full email address or a domain. — nullable |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Mail.V1.Logs.Common.DeliveryLogResource` under `data` with pagination `meta` — fields: `account`, `rcpt`, `rcpts`, `client_ip`, `from`, `nrcpt`, `timestamp`, `relay_events`, `status`, `is_spam`

</details>

<details><summary><code>mailListMailboxActionLogsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `email` | query | `string` | **yes** | Mailbox email address. Must belong to the order's domain. |
| `date` | query | `string` | no | Exact date filter (YYYY-MM-DD). Takes precedence over `from_date`/`to_date` when both are given. — nullable |
| `from_date` | query | `string` | no | Date range start (RFC 3339) — nullable |
| `to_date` | query | `string` | no | Date range end (RFC 3339) — nullable |
| `event` | query | `string` | no | Filter mailbox action log entries by event type — one of `MessageNew`, `MessageRead`, `MessageAppend`, `MessageExpunge`, `MailboxCreate`, `MailboxDelete`, `MailboxRename`; nullable |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Mail.V1.Logs.MailboxActions.MailboxActionLogResource` under `data` with pagination `meta` — fields: `folder`, `time`, `event`, `mailbox`, `hostname`, `timestamp`

</details>

<details><summary><code>mailListOutboundLogsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `account` | query | `string` | no | Filter log entries by a specific email account — nullable |
| `date` | query | `string` | no | Exact date filter (YYYY-MM-DD). Takes precedence over `from_date`/`to_date` when both are given. — nullable |
| `from_date` | query | `string` | no | Date range start (RFC 3339) — nullable |
| `to_date` | query | `string` | no | Date range end (RFC 3339) — nullable |
| `status` | query | `string` | no | Filter log entries by status — one of `Successful`, `Failed`; nullable |
| `sender` | query | `string` | no | Filter log entries by sender. Accepts a full email address or a domain. — nullable |
| `recipient` | query | `string` | no | Filter log entries by recipient. Accepts a full email address or a domain. — nullable |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Mail.V1.Logs.Common.DeliveryLogResource` under `data` with pagination `meta` — fields: `account`, `rcpt`, `rcpts`, `client_ip`, `from`, `nrcpt`, `timestamp`, `relay_events`, `status`, `is_spam`

</details>

### Mail · Mailboxes

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `PATCH` | `/api/mail/v1/mailboxes/{mailboxId}/password` | `mailChangeMailboxPasswordV1` | Change mailbox password |
| `DELETE` | `/api/mail/v1/mailboxes/{mailboxId}` | `mailDeleteMailboxV1` | Delete mailbox |
| `GET` | `/api/mail/v1/orders/{orderId}/mailboxes` | `mailListMailboxesV1` | List mailboxes |
| `POST` | `/api/mail/v1/orders/{orderId}/mailboxes` | `mailCreateMailboxV1` | Create mailbox |

<details><summary><code>mailChangeMailboxPasswordV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `mailboxId` | path | `string` | **yes** | Mailbox resource ID |
| `password` | body | `string` | **yes** | New mailbox password. Minimum 8 characters with uppercase, lowercase, number and special character; must not be a commonly used password. — min length 8; max length 50 |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>mailDeleteMailboxV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `mailboxId` | path | `string` | **yes** | Mailbox resource ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>mailListMailboxesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `search` | query | `string` | no | Filter mailboxes whose email address contains the given string — max length 255; nullable |
| `sort` | query | `string` | no | Sort mailboxes by field. Prefix with `-` for descending order. — one of `address`, `-address`; default `"address"`; nullable |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Mail.V1.Mailboxes.MailboxResource` under `data` with pagination `meta` — fields: `id`, `address`, `status`, `status_reason`, `protocols`, `counts`, `is_catchall`, `usage`, `created_at`, `updated_at`

</details>

<details><summary><code>mailCreateMailboxV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `local_part` | body | `string` | **yes** | Local part of the mailbox address (the part before the @). The domain is taken from the order. Must start and end with a letter or digit; single dots, underscores and hyphens are allowed in between. — max length 50 |
| `password` | body | `string` | **yes** | Mailbox password. Minimum 8 characters with uppercase, lowercase, number and special character. — min length 8; max length 50 |

**Returns** `201` · one `Mail.V1.Mailboxes.MailboxResource` — fields: `id`, `address`, `status`, `status_reason`, `protocols`, `counts`, `is_catchall`, `usage`, `created_at`, `updated_at`

</details>

### Mail · Orders

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/mail/v1/orders/{orderId}/plan` | `mailGetOrderPlanV1` | Get order plan |
| `GET` | `/api/mail/v1/orders` | `mailListOrdersV1` | List orders |

<details><summary><code>mailGetOrderPlanV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |

**Returns** `200` · one `Mail.V1.Orders.PlanResource` — fields: `name`, `title`, `domain`, `mailbox`

</details>

<details><summary><code>mailListOrdersV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | query | `string` | no | Filter orders by domain name (exact match) — nullable |
| `status` | query | `string` | no | Filter orders by status — one of `pending_setup`, `active`, `suspended`; nullable |
| `is_trial` | query | `boolean` | no | Filter orders by trial state — nullable |
| `sort` | query | `string` | no | Sort orders by field. Prefix with `-` for descending order. — one of `created_at`, `-created_at`, `expires_at`, `-expires_at`; default `"-created_at"`; nullable |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Mail.V1.Orders.OrderResource` under `data` with pagination `meta` — fields: `id`, `status`, `is_trial`, `seats`, `domain`, `plan`, `has_pending_upgrade`, `created_at`, `expires_at`

</details>

### Mail · Webhooks

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/mail/v1/mailboxes/{mailboxId}/webhooks` | `mailCreateWebhookV1` | Create webhook |
| `GET` | `/api/mail/v1/orders/{orderId}/webhooks/delivery-logs` | `mailListWebhookDeliveryLogsV1` | List webhook delivery logs |
| `GET` | `/api/mail/v1/orders/{orderId}/webhooks` | `mailListWebhooksV1` | List webhooks |
| `POST` | `/api/mail/v1/webhooks/{webhookId}/regenerate-secret` | `mailRegenerateWebhookSecretV1` | Regenerate webhook secret |
| `POST` | `/api/mail/v1/webhooks/{webhookId}/test` | `mailTestWebhookV1` | Test webhook |
| `DELETE` | `/api/mail/v1/webhooks/{webhookId}` | `mailDeleteWebhookV1` | Delete webhook |
| `GET` | `/api/mail/v1/webhooks/{webhookId}` | `mailGetWebhookV1` | Get webhook |
| `PATCH` | `/api/mail/v1/webhooks/{webhookId}` | `mailUpdateWebhookV1` | Update webhook |

<details><summary><code>mailCreateWebhookV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `mailboxId` | path | `string` | **yes** | Mailbox resource ID |
| `name` | body | `string` | **yes** | Human-readable name for this webhook — max length 255 |
| `description` | body | `string` | no | Optional description of the webhook's purpose — nullable |
| `events` | body | `array` | **yes** | Events that trigger this webhook — one of `message.received` |
| `status` | body | `string` | no | Initial status of the webhook — one of `active`, `disabled`, `paused`; default `"active"` |
| `url` | body | `string` | **yes** | Publicly reachable URL that receives the webhook POST requests — max length 2048 |

**Returns** `201` · one `Mail.V1.Webhooks.WebhookCreatedResource` — fields: `id`, `mailbox`, `name`, `description`, `events`, `status`, `url`, `secret`, `created_at`, `updated_at`

</details>

<details><summary><code>mailListWebhookDeliveryLogsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `mailbox_id` | query | `string` | no | Filter by the mailbox resource ID the webhooks are attached to — nullable |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Mail.V1.Webhooks.WebhookDeliveryLogResource` under `data` with pagination `meta` — fields: `created_at`, `mailbox_address`, `webhook_url`, `is_successful`, `duration`, `retry_count`, `max_retry_count`

</details>

<details><summary><code>mailListWebhooksV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `mailbox_id` | query | `string` | no | Filter by the mailbox resource ID the webhooks are attached to — nullable |
| `status` | query | `string` | no | Filter webhooks by status — one of `active`, `disabled`, `paused`; nullable |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Mail.V1.Webhooks.WebhookResource` under `data` with pagination `meta` — fields: `id`, `mailbox`, `name`, `description`, `events`, `status`, `url`, `created_at`, `updated_at`

</details>

<details><summary><code>mailRegenerateWebhookSecretV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `webhookId` | path | `string` | **yes** | Webhook ID (returned when the webhook was created) |

**Returns** `200` · one `Mail.V1.Webhooks.WebhookSecretResource` — fields: `id`, `mailbox`, `name`, `description`, `events`, `status`, `url`, `secret`, `created_at`, `updated_at`

</details>

<details><summary><code>mailTestWebhookV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `webhookId` | path | `string` | **yes** | Webhook ID (returned when the webhook was created) |

**Returns** `200` · one `Mail.V1.Webhooks.WebhookTestResultResource` — fields: `http_status`, `is_successful`, `error`

</details>

<details><summary><code>mailDeleteWebhookV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `webhookId` | path | `string` | **yes** | Webhook ID (returned when the webhook was created) |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>mailGetWebhookV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `webhookId` | path | `string` | **yes** | Webhook ID (returned when the webhook was created) |

**Returns** `200` · one `Mail.V1.Webhooks.WebhookResource` — fields: `id`, `mailbox`, `name`, `description`, `events`, `status`, `url`, `created_at`, `updated_at`

</details>

<details><summary><code>mailUpdateWebhookV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `webhookId` | path | `string` | **yes** | Webhook ID (returned when the webhook was created) |
| `name` | body | `string` | no | New human-readable name for the webhook — max length 255 |
| `description` | body | `string` | no | New description, or null to clear it — nullable |
| `events` | body | `array` | no | Replaces the full list of subscribed events — one of `message.received` |
| `status` | body | `string` | no | New status for the webhook — one of `active`, `disabled`, `paused` |
| `url` | body | `string` | no | New URL to deliver events to — max length 2048 |

**Returns** `200` · one `Mail.V1.Webhooks.WebhookResource` — fields: `id`, `mailbox`, `name`, `description`, `events`, `status`, `url`, `created_at`, `updated_at`

</details>

---

## Managed Apps

### Managed Apps · Data centers

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/managed-apps/v1/data-centers` | `managedAppsListDataCentersV1` | List data centers |

<details><summary><code>managedAppsListDataCentersV1</code> — response</summary>

**Returns** `200` · a collection of `ManagedApps.V1.DataCenter.DataCenterResource` — fields: `id`, `code`, `name`, `city`, `location`, `continent`

</details>

### Managed Apps · Virtual machines

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/managed-apps/v1/virtual-machines/{virtualMachineId}` | `managedAppsGetVirtualMachineV1` | Get virtual machine |
| `GET` | `/api/managed-apps/v1/virtual-machines` | `managedAppsListVirtualMachinesV1` | List virtual machines |

<details><summary><code>managedAppsGetVirtualMachineV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `string` | **yes** | Virtual machine ID |

**Returns** `200` · one `ManagedApps.V1.VirtualMachine.VirtualMachineResource` — fields: `id`, `hostname`, `state`, `action_lock`, `domains`, `ip_addresses`, `cpu_count`, `memory_bytes`, `disk_bytes`, `bandwidth_bytes`, `applications`, `created_at`

</details>

<details><summary><code>managedAppsListVirtualMachinesV1</code> — response</summary>

**Returns** `200` · a collection of `ManagedApps.V1.VirtualMachine.VirtualMachineResource` — fields: `id`, `hostname`, `state`, `action_lock`, `domains`, `ip_addresses`, `cpu_count`, `memory_bytes`, `disk_bytes`, `bandwidth_bytes`, `applications`, `created_at`

</details>

---

## Reach

### Reach · Automations

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/reach/v1/profiles/{profileUuid}/automations/{automationUuid}/steps` | `reachListAutomationStepsV1` | List automation steps |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/automations/{automationUuid}` | `reachGetAutomationDetailsV1` | Get automation details |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/automations` | `reachListAutomationsV1` | List automations |

<details><summary><code>reachListAutomationStepsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `automationUuid` | path | `string` | **yes** | Automation uuid parameter |

**Returns** `200` · a collection of `Reach.V1.Automations.Steps.AutomationStepResource` — fields: `uuid`, `parent_uuid`, `step_order`, `type`, `value`, `config`

</details>

<details><summary><code>reachGetAutomationDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `automationUuid` | path | `string` | **yes** | Automation uuid parameter |

**Returns** `200` · one `Reach.V1.Automations.AutomationResource` — fields: `uuid`, `name`, `status`, `type`, `config`, `events`, `created_at`, `updated_at`

</details>

<details><summary><code>reachListAutomationsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `status` | query | `string` | no | Filter automations by status. — one of `active`, `paused`, `draft` |
| `sort_direction` | query | `string` | no | Order automations by creation date. Newest first unless set to `asc`. — one of `asc`, `desc` |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Reach.V1.Automations.AutomationResource` under `data` with pagination `meta` — fields: `uuid`, `name`, `status`, `type`, `config`, `events`, `created_at`, `updated_at`

</details>

### Reach · Campaigns

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/reach/v1/profiles/{profileUuid}/campaigns/{campaignUuid}/send` | `reachSendCampaignV1` | Send campaign |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/campaigns/{campaignUuid}/statistics` | `reachGetCampaignPerformanceV1` | Get campaign performance |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/campaigns/{campaignUuid}` | `reachGetCampaignDetailsV1` | Get campaign details |
| `PATCH` | `/api/reach/v1/profiles/{profileUuid}/campaigns/{campaignUuid}` | `reachUpdateCampaignV1` | Update campaign |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/campaigns` | `reachListCampaignsV1` | List campaigns |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/campaigns` | `reachCreateADraftCampaignV1` | Create a draft campaign |

<details><summary><code>reachSendCampaignV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `campaignUuid` | path | `string` | **yes** | Campaign uuid parameter |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachGetCampaignPerformanceV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `campaignUuid` | path | `string` | **yes** | Campaign uuid parameter |

**Returns** `200` · one `Reach.V1.Campaigns.CampaignStatisticsResource` — fields: `total_sent`, `estimated_total_recipients`, `processed_count`, `delivered_count`, `dropped_count`, `bounced_count`, `soft_bounced_count`, `opened_count`, `clicked_count`, `unsubscribed_count`, `open_rate`, `click_rate`, `click_to_open_rate`, `unsubscribe_rate`, `has_bounced_contacts`

</details>

<details><summary><code>reachGetCampaignDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `campaignUuid` | path | `string` | **yes** | Campaign uuid parameter |

**Returns** `200` · one `Reach.V1.Campaigns.CampaignDetailsResource` — fields: `uuid`, `title`, `subject`, `sender_name`, `sender_email`, `template_uuid`, `status`, `type`, `failure_reason`, `is_smart_send`, `is_all_contacts`, `delivery`, `segment_uuids`, `created_at`, `updated_at`, `sent_at`, `scheduled_at`

</details>

<details><summary><code>reachUpdateCampaignV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `campaignUuid` | path | `string` | **yes** | Campaign uuid parameter |
| `title` | body | `string` | no | Name the campaign is listed under. Not shown to the recipients. — max length 255 |
| `subject` | body | `string` | no | Subject line of the email. — max length 255 |
| `sender_name` | body | `string` | no | From name shown to the recipients. — max length 50 |
| `sender_email` | body | `string` | no | From address of the campaign. Its domain has to be verified on the profile before the campaign can be sent. |
| `template_uuid` | body | `string` | no | Template to send, as returned by the template endpoints. |
| `all_contacts` | body | `boolean` | no | `true` targets every contact of the profile, `false` targets only `segment_uuids`. Required when `segment_uuids` or `excluded_segment_uuids` is sent. |
| `segment_uuids` | body | `array` | no | Segments to target. Replaces the segments currently targeted. |
| `excluded_segment_uuids` | body | `array` | no | Segments to leave out. Only allowed together with `all_contacts: true`. |
| `metadata` | body | `json` | no | Extra campaign fields. Any key outside the listed ones is rejected. — nullable |

**Returns** `200` · one `Reach.V1.Campaigns.CreatedCampaignResource` — fields: `uuid`, `title`, `subject`, `sender_name`, `sender_email`, `template_uuid`, `status`, `type`, `is_all_contacts`, `metadata`, `created_at`, `updated_at`

</details>

<details><summary><code>reachListCampaignsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `status` | query | `string` | no | Filter campaigns by status. — one of `draft`, `scheduled`, `sending`, `publish`, `failed` |
| `type` | query | `string` | no | Filter campaigns by type. — one of `campaign`, `automation`, `double_opt_in`; default `"campaign"` |
| `sort_direction` | query | `string` | no | Order campaigns by creation date. Newest first unless set to `asc`. — one of `asc`, `desc` |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Reach.V1.Campaigns.CampaignResource` under `data` with pagination `meta` — fields: `uuid`, `title`, `subject`, `sender_name`, `sender_email`, `template_uuid`, `status`, `type`, `created_at`, `updated_at`, `sent_at`, `scheduled_at`, `statistics`

</details>

<details><summary><code>reachCreateADraftCampaignV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `sender_name` | body | `string` | **yes** | From name shown to the recipients. — max length 50 |
| `sender_email` | body | `string` | **yes** | From address of the campaign. Its domain has to be verified on the profile before the campaign can be sent. |
| `title` | body | `string` | no | Name the campaign is listed under. Not shown to the recipients. |
| `subject` | body | `string` | no | Subject line of the email. |
| `template_uuid` | body | `string` | no | Template to send, as returned by the template endpoints. Can be left out and attached later, but the campaign cannot be sent without one. |
| `metadata` | body | `json` | no | Extra campaign fields. Any key outside the listed ones is rejected. — nullable |

**Returns** `200` · one `Reach.V1.Campaigns.CreatedCampaignResource` — fields: `uuid`, `title`, `subject`, `sender_name`, `sender_email`, `template_uuid`, `status`, `type`, `is_all_contacts`, `metadata`, `created_at`, `updated_at`

</details>

### Reach · Contact Fields

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/contacts/fields/{fieldUuid}` | `reachDeleteAContactFieldV1` | Delete a contact field |
| `PATCH` | `/api/reach/v1/profiles/{profileUuid}/contacts/fields/{fieldUuid}` | `reachUpdateAContactFieldV1` | Update a contact field |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/contacts/fields` | `reachListContactFieldsV1` | List contact fields |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/contacts/fields` | `reachCreateAContactFieldV1` | Create a contact field |

<details><summary><code>reachDeleteAContactFieldV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `fieldUuid` | path | `string` | **yes** | Contact field uuid parameter |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachUpdateAContactFieldV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `fieldUuid` | path | `string` | **yes** | Contact field uuid parameter |
| `label` | body | `string` | **yes** | max length 255 |
| `options` | body | `json` | no | Replaces the option set when provided. Entries carrying a uuid are kept and relabelled, entries without one are created, and any existing option missing from the list is deleted along with the values… — nullable |

**Returns** `200` · one `Reach.V1.Contacts.Fields.ContactFieldResource` — fields: `uuid`, `type`, `label`, `slug`, `options`, `created_at`

</details>

<details><summary><code>reachListContactFieldsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

**Returns** `200` · a collection of `Reach.V1.Contacts.Fields.ContactFieldResource` — fields: `uuid`, `type`, `label`, `slug`, `options`, `created_at`

</details>

<details><summary><code>reachCreateAContactFieldV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `type` | body | `string` | **yes** | Immutable once the field exists — one of `text`, `number`, `date`, `single_choice`, `multi_choice` |
| `label` | body | `string` | **yes** | max length 255 |
| `options` | body | `array` | no | Required for single_choice and multi_choice, ignored for the scalar types. Labels must be unique regardless of casing. |

**Returns** `200` · one `Reach.V1.Contacts.Fields.ContactFieldResource` — fields: `uuid`, `type`, `label`, `slug`, `options`, `created_at`

</details>

### Reach · Contacts

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/reach/v1/contacts/{uuid}` | `reachDeleteAContactV1` | Delete a contact **(deprecated — use `reachDeleteAProfileContactV1`)** |
| `GET` | `/api/reach/v1/contacts/groups` | `reachListContactGroupsV1` | List contact groups **(deprecated)** |
| `GET` | `/api/reach/v1/contacts` | `reachListContactsV1` | List contacts **(deprecated — use `reachListProfileContactsV1`)** |
| `POST` | `/api/reach/v1/contacts` | `reachCreateANewContactV1` | Create a new contact **(deprecated)** |
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/contacts/{contactUuid}` | `reachDeleteAProfileContactV1` | Delete a profile contact |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/contacts/{contactUuid}` | `reachGetContactDetailsV1` | Get contact details |
| `PATCH` | `/api/reach/v1/profiles/{profileUuid}/contacts/{contactUuid}` | `reachUpdateAContactV1` | Update a contact |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/contacts/bulk` | `reachCreateContactsInBulkV1` | Create contacts in bulk |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/contacts` | `reachListProfileContactsV1` | List profile contacts |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/contacts` | `reachCreateNewContactsV1` | Create new contacts |

<details><summary><code>reachDeleteAContactV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `uuid` | path | `string` | **yes** | UUID of the contact to delete |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachListContactGroupsV1</code> — response</summary>

**Returns** `200` · a collection of `Reach.V1.Contacts.Groups.ContactGroupResource` — fields: `uuid`, `title`

</details>

<details><summary><code>reachListContactsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `group_uuid` | query | `string` | no | Filter contacts by group UUID |
| `subscription_status` | query | `string` | no | Filter contacts by subscription status — one of `subscribed`, `unsubscribed`, `confirmed`, `pending` |
| `page` | query | `integer` | no | Page number |

**Returns** `200` · a collection of `Reach.V1.Contacts.ContactResource` under `data` with pagination `meta` — fields: `uuid`, `name`, `surname`, `email`, `subscription_status`, `subscribed_at`, `source`, `note`

</details>

<details><summary><code>reachCreateANewContactV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `email` | body | `string` | **yes** |  |
| `name` | body | `string` | no | nullable |
| `surname` | body | `string` | no | nullable |
| `phone` | body | `string` | no | Phone number in E.164 format (leading "+" then 7-15 digits) — max length 20; nullable |
| `note` | body | `string` | no | max length 75; nullable |
| `tag_uuids` | body | `array` | no | Existing tags to attach to the created contact |
| `fields` | body | `json` | no | Custom field values to set on the contact. When a contact with this email already exists, only fields that have no value yet are filled. Unknown field UUIDs and values that do not match the field typ… |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachDeleteAProfileContactV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `contactUuid` | path | `string` | **yes** | Contact uuid parameter |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachGetContactDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `contactUuid` | path | `string` | **yes** | Contact uuid parameter |

**Returns** `200` · one `Reach.V1.Contacts.ContactDetailsResource` — fields: `uuid`, `email`, `name`, `surname`, `phone`, `subscription_status`, `subscribed_at`, `unsubscribed_at`, `created_at`, `domain`, `source`, `note`, `tags`, `fields`

</details>

<details><summary><code>reachUpdateAContactV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `contactUuid` | path | `string` | **yes** | Contact uuid parameter |
| `email` | body | `string` | no | nullable |
| `name` | body | `string` | no | nullable |
| `surname` | body | `string` | no | nullable |
| `phone` | body | `string` | no | Phone number in E.164 format (leading "+" then 7-15 digits) — max length 20; nullable |
| `subscription_status` | body | `string` | no | one of `subscribed`, `unsubscribed`, `confirmed`, `pending`; nullable |
| `note` | body | `string` | no | max length 75; nullable |
| `fields` | body | `json` | no | Set custom field values. Omit to leave untouched, send an empty array to clear them all. |

**Returns** `200` · one `Reach.V1.Contacts.ProfileContactUpdateResource` — fields: `uuid`, `name`, `surname`, `email`, `phone`, `subscription_status`, `subscribed_at`, `unsubscribed_at`

</details>

<details><summary><code>reachCreateContactsInBulkV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `contacts` | body | `json` | **yes** |  |
| `tag_uuids` | body | `array` | no | Existing tags to attach to every created contact |
| `note` | body | `string` | no | Note applied to every created contact — max length 75; nullable |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachListProfileContactsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `subscription_status` | query | `string` | no | Filter contacts by subscription status — one of `subscribed`, `unsubscribed`, `confirmed`, `pending` |
| `tag_uuid` | query | `string` | no | Filter contacts by tag UUID |
| `search` | query | `string` | no | Search contacts by email — max length 255 |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Reach.V1.Contacts.ProfileContactResource` under `data` with pagination `meta` — fields: `uuid`, `name`, `surname`, `email`, `phone`, `subscription_status`, `subscribed_at`, `unsubscribed_at`, `source`, `note`

</details>

<details><summary><code>reachCreateNewContactsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `email` | body | `string` | **yes** |  |
| `name` | body | `string` | no | nullable |
| `surname` | body | `string` | no | nullable |
| `phone` | body | `string` | no | Phone number in E.164 format (leading "+" then 7-15 digits) — max length 20; nullable |
| `note` | body | `string` | no | max length 75; nullable |
| `tag_uuids` | body | `array` | no | Existing tags to attach to the created contact |
| `fields` | body | `json` | no | Custom field values to set on the contact. When a contact with this email already exists, only fields that have no value yet are filled. Unknown field UUIDs and values that do not match the field typ… |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

### Reach · Forms

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/reach/v1/profiles/{profileUuid}/forms/{formUuid}/duplicate` | `reachDuplicateFormV1` | Duplicate form |
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/forms/{formUuid}/tags` | `reachRemoveFormSubmitterTagV1` | Remove form submitter tag |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/forms/{formUuid}/tags` | `reachAddFormSubmitterTagsV1` | Add form submitter tags |
| `PATCH` | `/api/reach/v1/profiles/{profileUuid}/forms/{formUuid}/template` | `reachUpdateFormTemplateV1` | Update form template |
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/forms/{formUuid}` | `reachDeleteFormV1` | Delete form |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/forms/{formUuid}` | `reachGetFormDetailsV1` | Get form details |
| `PATCH` | `/api/reach/v1/profiles/{profileUuid}/forms/{formUuid}` | `reachUpdateFormV1` | Update form |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/forms` | `reachListFormsV1` | List forms |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/forms` | `reachCreateFormV1` | Create form |

<details><summary><code>reachDuplicateFormV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `formUuid` | path | `string` | **yes** | Form uuid parameter |

**Returns** `200` · one `Reach.V1.Forms.FormResource` — fields: `uuid`, `name`, `status`, `type`, `template`, `created_at`, `updated_at`

</details>

<details><summary><code>reachRemoveFormSubmitterTagV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `formUuid` | path | `string` | **yes** | Form uuid parameter |
| `tag_uuid` | body | `string` | **yes** |  |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachAddFormSubmitterTagsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `formUuid` | path | `string` | **yes** | Form uuid parameter |
| `tag_uuids` | body | `array` | **yes** |  |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachUpdateFormTemplateV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `formUuid` | path | `string` | **yes** | Form uuid parameter |
| `content` | body | `string` | **yes** | HTML of the form design. After sanitizing it must still contain a form container (`data-reach-form`), an email input (`data-reach-field="email"`) and a submit button (`data-reach-submit`). |

**Returns** `200` · one `Reach.V1.Forms.FormTemplateVersionResource` — fields: `uuid`, `path`, `edit_type`, `created_at`, `updated_at`

</details>

<details><summary><code>reachDeleteFormV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `formUuid` | path | `string` | **yes** | Form uuid parameter |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachGetFormDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `formUuid` | path | `string` | **yes** | Form uuid parameter |

**Returns** `200` · one `Reach.V1.Forms.FormDetailsResource` — fields: `uuid`, `name`, `status`, `type`, `template`, `tags`, `created_at`, `updated_at`

</details>

<details><summary><code>reachUpdateFormV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `formUuid` | path | `string` | **yes** | Form uuid parameter |
| `name` | body | `string` | no | Form name. Letters, digits, spaces and - . ' _ only. — max length 255 |
| `status` | body | `string` | no | `active` takes the form live, `paused` and `draft` stop it accepting submissions. — one of `active`, `paused`, `draft` |

**Returns** `200` · one `Reach.V1.Forms.FormResource` — fields: `uuid`, `name`, `status`, `type`, `template`, `created_at`, `updated_at`

</details>

<details><summary><code>reachListFormsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |
| `status` | query | `string` | no | Return only forms with this status. — one of `active`, `paused`, `draft` |

**Returns** `200` · a collection of `Reach.V1.Forms.FormResource` under `data` with pagination `meta` — fields: `uuid`, `name`, `status`, `type`, `template`, `created_at`, `updated_at`

</details>

<details><summary><code>reachCreateFormV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `name` | body | `string` | **yes** | Form name. Letters, digits, spaces and - . ' _ only. — max length 255 |

**Returns** `200` · one `Reach.V1.Forms.FormResource` — fields: `uuid`, `name`, `status`, `type`, `template`, `created_at`, `updated_at`

</details>

### Reach · Integrations

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/ecommerce/stores/{storeId}` | `reachDisconnectEcommerceStoreV1` | Disconnect Ecommerce store |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/ecommerce/stores/{storeId}` | `reachConnectEcommerceStoreV1` | Connect Ecommerce store |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/ecommerce/stores` | `reachListEcommerceStoresV1` | List Ecommerce stores |
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/websites/website-builder` | `reachDisconnectAIWebsiteBuilderSiteV1` | Disconnect AI Website Builder site |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/websites/website-builder` | `reachConnectAIWebsiteBuilderSiteV1` | Connect AI Website Builder site |
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/websites/wordpress` | `reachDisconnectWordPressSiteV1` | Disconnect WordPress site |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/websites` | `reachListConnectedWebsitesV1` | List connected websites |

<details><summary><code>reachDisconnectEcommerceStoreV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `storeId` | path | `string` | **yes** | Hostinger eCommerce store ID, as returned by the eCommerce stores list — max length 255 |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachConnectEcommerceStoreV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `storeId` | path | `string` | **yes** | Hostinger eCommerce store ID, as returned by the eCommerce stores list — max length 255 |

**Returns** `200` · one `Reach.V1.Stores.ConnectionResource` — fields: `uuid`, `store_id`, `store`

</details>

<details><summary><code>reachListEcommerceStoresV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

**Returns** `200` · a collection of `Reach.V1.Stores.StoreResource` — fields: `store_id`, `business_name`, `domain`, `logo_url`, `version`, `sales_channels`, `connection_status`

</details>

<details><summary><code>reachDisconnectAIWebsiteBuilderSiteV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `domain` | body | `string` | **yes** | max length 255 |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachConnectAIWebsiteBuilderSiteV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `domain` | body | `string` | **yes** | max length 255 |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachDisconnectWordPressSiteV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `domain` | body | `string` | **yes** | max length 255 |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachListConnectedWebsitesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

**Returns** `200` · a collection of `Reach.V1.Websites.WebsiteResource` — fields: `domain`, `platform_type`

</details>

### Reach · Profiles

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/reach/v1/profiles/{profileUuid}/domains/dns-status` | `reachGetProfileDomainDNSStatusV1` | Get profile domain DNS status |
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/domains` | `reachDeleteSendingDomainV1` | Delete sending domain |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/domains` | `reachGetConnectedSendingDomainV1` | Get connected sending domain |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/domains` | `reachConnectSendingDomainV1` | Connect sending domain |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/features` | `reachListPlanFeatureAccessV1` | List plan feature access |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/limits` | `reachGetRemainingPlanLimitsV1` | Get remaining plan limits |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/settings` | `reachGetProfileSettingsV1` | Get profile settings |
| `PATCH` | `/api/reach/v1/profiles/{profileUuid}/settings` | `reachUpdateProfileSettingsV1` | Update profile settings |
| `PATCH` | `/api/reach/v1/profiles/{profileUuid}` | `reachRenameProfileV1` | Rename profile |
| `GET` | `/api/reach/v1/profiles` | `reachListProfilesV1` | List Profiles |
| `POST` | `/api/reach/v1/profiles` | `reachCreateProfileV1` | Create profile |

<details><summary><code>reachGetProfileDomainDNSStatusV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

**Returns** `200` · one `Reach.V1.Profiles.Domains.DnsStatusResource` — fields: `domain`, `mx`, `spf`, `dkim`, `dmarc`, `a`

</details>

<details><summary><code>reachDeleteSendingDomainV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `domain` | body | `string` | **yes** | max length 255 |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachGetConnectedSendingDomainV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

**Returns** `200` · one `Reach.V1.Profiles.Domains.SendingDomainResource` — fields: `domain`, `status`, `created_at`, `updated_at`, `suspended_sender_emails`

</details>

<details><summary><code>reachConnectSendingDomainV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `domain` | body | `string` | **yes** | max length 255 |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachListPlanFeatureAccessV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

**Returns** `200` · a collection of `Reach.V1.Profiles.Features.PlanFeatureResource` — fields: `feature`, `is_available`, `is_locked`

</details>

<details><summary><code>reachGetRemainingPlanLimitsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

**Returns** `200` · one `Reach.V1.Profiles.PlanLimitsResource` — fields: `emails`, `recipients`, `ai_credits`, `period_start`, `period_end`

</details>

<details><summary><code>reachGetProfileSettingsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

**Returns** `200` · one `Reach.V1.Profiles.Settings.SettingsResource` — fields: `brand_name`, `website_url`, `business_address`, `privacy_policy_url`, `accent_color`, `button_color`, `background_color`, `text_color`, `links_color`, `button_text`, `button_corners`, `font_family`, `heading_font_family`, `logo_url`, `social_links`, `socials`, `about`, `keywords`, `topics`, `selling_points`, `sender_name`, `sender_email`

</details>

<details><summary><code>reachUpdateProfileSettingsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `brand_name` | body | `string` | no | max length 50; nullable |
| `website_url` | body | `string` | no | max length 2048; nullable |
| `business_address` | body | `string` | no | max length 120; nullable |
| `privacy_policy_url` | body | `string` | no | max length 2048; nullable |
| `accent_color` | body | `string` | no | nullable |
| `button_color` | body | `string` | no | nullable |
| `background_color` | body | `string` | no | nullable |
| `text_color` | body | `string` | no | nullable |
| `links_color` | body | `string` | no | nullable |
| `button_text` | body | `string` | no | Button text colour. — nullable |
| `button_corners` | body | `integer` | no | min 0; max 100; nullable |
| `font_family` | body | `string` | no | max length 100; nullable |
| `heading_font_family` | body | `string` | no | max length 100; nullable |
| `logo_url` | body | `string` | no | Public image URL. Logo uploads are not supported. — max length 2048; nullable |
| `social_links` | body | `array` | no |  |
| `socials` | body | `json` | no | Social profile links keyed by platform. — nullable |
| `about` | body | `string` | no | max length 1000; nullable |
| `keywords` | body | `array` | no | nullable |
| `topics` | body | `array` | no | nullable |
| `selling_points` | body | `array` | no | nullable |
| `sender_name` | body | `string` | no | Default sender name. Letters, numbers and spaces only. — max length 50; nullable |
| `sender_email` | body | `string` | no | Part of the default sender address before the `@`, for example `hello`. Never send a full address: Reach adds the profile's connected sending domain itself. — max length 64; nullable |

**Returns** `200` · one `Reach.V1.Profiles.Settings.SettingsResource` — fields: `brand_name`, `website_url`, `business_address`, `privacy_policy_url`, `accent_color`, `button_color`, `background_color`, `text_color`, `links_color`, `button_text`, `button_corners`, `font_family`, `heading_font_family`, `logo_url`, `social_links`, `socials`, `about`, `keywords`, `topics`, `selling_points`, `sender_name`, `sender_email`

</details>

<details><summary><code>reachRenameProfileV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `name` | body | `string` | **yes** | max length 255 |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachListProfilesV1</code> — response</summary>

**Returns** `200` · a collection of `Reach.V1.Profiles.ProfileResource` — fields: `limits`, `is_trial`, `expires_at`, `resource_id`, `status`, `profiles`

</details>

<details><summary><code>reachCreateProfileV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `resource_id` | body | `integer` | **yes** | Resource ID of the plan, as returned by the list profiles endpoint. — min 1 |
| `name` | body | `string` | no | Name shown to the customer. Without it Reach falls back to the brand name or domain. — max length 255; nullable |

**Returns** `200` · one `Reach.V1.Profiles.CreatedProfileResource` — fields: `uuid`, `name`, `created_at`, `updated_at`

</details>

### Reach · Segments

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/reach/v1/profiles/{profileUuid}/segmentation/filters/attributes` | `reachListSegmentFilterAttributesV1` | List segment filter attributes |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/segmentation/filters/contacts` | `reachPreviewContactsMatchingConditionsV1` | Preview contacts matching conditions |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/segmentation/segments/{segmentUuid}/contacts` | `reachListProfileSegmentContactsV1` | List profile segment contacts |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/segmentation/segments/{segmentUuid}/count` | `reachCountProfileSegmentContactsV1` | Count profile segment contacts |
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/segmentation/segments/{segmentUuid}` | `reachDeleteAProfileSegmentV1` | Delete a profile segment |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/segmentation/segments/{segmentUuid}` | `reachGetProfileSegmentDetailsV1` | Get profile segment details |
| `PUT` | `/api/reach/v1/profiles/{profileUuid}/segmentation/segments/{segmentUuid}` | `reachUpdateAProfileSegmentV1` | Update a profile segment |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/segmentation/segments` | `reachListProfileSegmentsV1` | List profile segments |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/segmentation/segments` | `reachCreateAProfileSegmentV1` | Create a profile segment |
| `GET` | `/api/reach/v1/segmentation/segments/{segmentUuid}/contacts` | `reachListSegmentContactsV1` | List segment contacts **(deprecated — use `reachListProfileSegmentContactsV1`)** |
| `GET` | `/api/reach/v1/segmentation/segments/{segmentUuid}` | `reachGetSegmentDetailsV1` | Get segment details **(deprecated — use `reachGetProfileSegmentDetailsV1`)** |
| `GET` | `/api/reach/v1/segmentation/segments` | `reachListSegmentsV1` | List segments **(deprecated — use `reachListProfileSegmentsV1`)** |
| `POST` | `/api/reach/v1/segmentation/segments` | `reachCreateANewContactSegmentV1` | Create a new contact segment **(deprecated — use `reachCreateAProfileSegmentV1`)** |

<details><summary><code>reachListSegmentFilterAttributesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

**Returns** `200` · one `Reach.V1.Contacts.Segments.SegmentFilterAttributesResource` — fields: `attributes`, `logic_operators`

</details>

<details><summary><code>reachPreviewContactsMatchingConditionsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `conditions` | body | `json` | **yes** | Conditions a contact must satisfy to appear in the preview |
| `logic` | body | `string` | **yes** | How to combine multiple conditions — one of `AND`, `OR` |
| `page` | body | `integer` | no | Page number |
| `per_page` | body | `integer` | no | Number of items per page — min 1; max 100 |
| `search` | body | `string` | no | Narrow the preview to contacts whose email matches |
| `sort_by` | body | `string` | no | one of `email`, `name`, `surname`, `phone`, `subscription_status` |
| `sort_direction` | body | `string` | no | one of `asc`, `desc` |

**Returns** `200` · a collection of `Reach.V1.Contacts.ProfileContactResource` under `data` — fields: `uuid`, `name`, `surname`, `email`, `phone`, `subscription_status`, `subscribed_at`, `unsubscribed_at`, `source`, `note`

</details>

<details><summary><code>reachListProfileSegmentContactsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `segmentUuid` | path | `string` | **yes** | Segment uuid parameter |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Reach.V1.Contacts.Segments.SegmentationContactResource` under `data` with pagination `meta` — fields: `uuid`, `name`, `surname`, `email`, `subscription_status`, `subscribed_at`, `source`, `note`

</details>

<details><summary><code>reachCountProfileSegmentContactsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `segmentUuid` | path | `string` | **yes** | Segment uuid parameter |

**Returns** `200` · one `Reach.V1.Contacts.Segments.SegmentContactsCountResource` — fields: `count`

</details>

<details><summary><code>reachDeleteAProfileSegmentV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `segmentUuid` | path | `string` | **yes** | Segment uuid parameter |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachGetProfileSegmentDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `segmentUuid` | path | `string` | **yes** | Segment uuid parameter |

**Returns** `200` · one `Reach.V1.Contacts.Segments.SegmentResource` — fields: `uuid`, `name`, `query`, `created_at`, `updated_at`

</details>

<details><summary><code>reachUpdateAProfileSegmentV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `segmentUuid` | path | `string` | **yes** | Segment uuid parameter |
| `name` | body | `string` | **yes** | max length 255 |
| `conditions` | body | `json` | no | Replaces the existing conditions entirely. Omit to keep the current ones. |
| `logic` | body | `string` | no | How to combine multiple conditions. Required when conditions are given. — one of `AND`, `OR` |

**Returns** `200` · one `Reach.V1.Contacts.Segments.SegmentResource` — fields: `uuid`, `name`, `query`, `created_at`, `updated_at`

</details>

<details><summary><code>reachListProfileSegmentsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `count_type` | query | `string` | no | Which matching contacts to count for each segment — one of `all`, `subscribed`; default `"all"` |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Reach.V1.Contacts.Segments.SegmentListItemResource` under `data` with pagination `meta` — fields: `uuid`, `name`, `contacts_count`, `created_at`, `updated_at`

</details>

<details><summary><code>reachCreateAProfileSegmentV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `name` | body | `string` | **yes** | max length 255 |
| `conditions` | body | `json` | **yes** | Conditions a contact must satisfy to fall into the segment |
| `logic` | body | `string` | **yes** | How to combine multiple conditions — one of `AND`, `OR` |

**Returns** `200` · one `Reach.V1.Contacts.Segments.SegmentResource` — fields: `uuid`, `name`, `query`, `created_at`, `updated_at`

</details>

<details><summary><code>reachListSegmentContactsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `segmentUuid` | path | `string` | **yes** | Segment uuid parameter |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25`; max 100 |

**Returns** `200` · a collection of `Reach.V1.Contacts.Segments.SegmentationContactResource` under `data` with pagination `meta` — fields: `uuid`, `name`, `surname`, `email`, `subscription_status`, `subscribed_at`, `source`, `note`

</details>

<details><summary><code>reachGetSegmentDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `segmentUuid` | path | `string` | **yes** | Segment uuid parameter |

**Returns** `200` · one `Reach.V1.Contacts.Segments.SegmentResource` — fields: `uuid`, `name`, `query`, `created_at`, `updated_at`

</details>

<details><summary><code>reachListSegmentsV1</code> — response</summary>

**Returns** `200` · a collection of `Reach.V1.Contacts.Segments.ContactSegmentResource` — fields: `uuid`, `name`, `created_at`, `updated_at`

</details>

<details><summary><code>reachCreateANewContactSegmentV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `name` | body | `string` | **yes** |  |
| `conditions` | body | `json` | **yes** |  |
| `logic` | body | `string` | **yes** | one of `AND`, `OR` |

**Returns** `200` · one `Reach.V1.Contacts.Segments.SegmentResource` — fields: `uuid`, `name`, `query`, `created_at`, `updated_at`

</details>

### Reach · Tags

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/tags/{tagUuid}/contacts/{contactUuid}` | `reachRemoveAContactFromATagV1` | Remove a contact from a tag |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/tags/{tagUuid}/contacts/{contactUuid}` | `reachAssignAContactToATagV1` | Assign a contact to a tag |
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/tags/{tagUuid}/contacts` | `reachRemoveContactsFromATagV1` | Remove contacts from a tag |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/tags/{tagUuid}/contacts` | `reachAssignContactsToATagV1` | Assign contacts to a tag |
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/tags/{tagUuid}` | `reachDeleteATagV1` | Delete a tag |
| `PATCH` | `/api/reach/v1/profiles/{profileUuid}/tags/{tagUuid}` | `reachRenameATagV1` | Rename a tag |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/tags` | `reachListProfileTagsV1` | List profile tags |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/tags` | `reachCreateOrFindTagsV1` | Create or find tags |

<details><summary><code>reachRemoveAContactFromATagV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `tagUuid` | path | `string` | **yes** | Tag uuid parameter |
| `contactUuid` | path | `string` | **yes** | Contact uuid parameter |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachAssignAContactToATagV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `tagUuid` | path | `string` | **yes** | Tag uuid parameter |
| `contactUuid` | path | `string` | **yes** | Contact uuid parameter |

**Returns** `200` · one `Reach.V1.Contacts.Tags.TagResource` — fields: `uuid`, `type`, `value`, `created_at`

</details>

<details><summary><code>reachRemoveContactsFromATagV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `tagUuid` | path | `string` | **yes** | Tag uuid parameter |
| `contact_uuids` | body | `array` | no | Contacts to apply the change to. Required unless all_contacts is true. |
| `all_contacts` | body | `boolean` | no | Apply to every contact in the profile — default `false` |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachAssignContactsToATagV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `tagUuid` | path | `string` | **yes** | Tag uuid parameter |
| `contact_uuids` | body | `array` | no | Contacts to apply the change to. Required unless all_contacts is true. |
| `all_contacts` | body | `boolean` | no | Apply to every contact in the profile — default `false` |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachDeleteATagV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `tagUuid` | path | `string` | **yes** | Tag uuid parameter |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>reachRenameATagV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `tagUuid` | path | `string` | **yes** | Tag uuid parameter |
| `value` | body | `string` | **yes** | New tag name — max length 255 |

**Returns** `200` · one `Reach.V1.Contacts.Tags.TagResource` — fields: `uuid`, `type`, `value`, `created_at`

</details>

<details><summary><code>reachListProfileTagsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

**Returns** `200` · a collection of `Reach.V1.Contacts.Tags.TagResource` — fields: `uuid`, `type`, `value`, `created_at`

</details>

<details><summary><code>reachCreateOrFindTagsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `names` | body | `array` | **yes** |  |

**Returns** `200` · a collection of `Reach.V1.Contacts.Tags.TagResource` — fields: `uuid`, `type`, `value`, `created_at`

</details>

### Reach · Templates

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/reach/v1/profiles/{profileUuid}/templates/{templateUuid}` | `reachGetEmailTemplateV1` | Get email template |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/templates` | `reachListEmailTemplatesV1` | List email templates |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/templates` | `reachCreateAnEmailTemplateV1` | Create an email template |

<details><summary><code>reachGetEmailTemplateV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `templateUuid` | path | `string` | **yes** | Template uuid parameter |

**Returns** `200` · one `Reach.V1.Templates.TemplateDetailsResource` — fields: `uuid`, `title`, `template_content`, `created_at`, `updated_at`

</details>

<details><summary><code>reachListEmailTemplatesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

**Returns** `200` · a collection of `Reach.V1.Templates.TemplateResource` — fields: `uuid`, `title`, `created_at`, `updated_at`

</details>

<details><summary><code>reachCreateAnEmailTemplateV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `template_content` | body | `string` | **yes** | The email body as HTML. It is sanitised before it is stored, so the saved template can differ from what was sent - inline any styles the email clients need and keep the markup self-contained. |
| `title` | body | `string` | no | Name the template is listed under. Not shown to the recipients. — max length 255; nullable |

**Returns** `200` · one `Reach.V1.Templates.TemplateResource` — fields: `uuid`, `title`, `created_at`, `updated_at`

</details>

---

## VPS

### VPS · Actions

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/actions/{actionId}` | `vpsGetActionDetailsV1` | Get action details |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/actions` | `vpsGetActionsV1` | Get actions |

<details><summary><code>vpsGetActionDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `actionId` | path | `integer` | **yes** | Action ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsGetActionsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `page` | query | `integer` | no | Page number |

**Returns** `200` · a collection of `VPS.V1.Action.ActionResource` under `data` with pagination `meta` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

### VPS · Backups

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/backups/{backupId}/restore` | `vpsRestoreBackupV1` | Restore backup |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/backups` | `vpsGetBackupsV1` | Get backups |

<details><summary><code>vpsRestoreBackupV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `backupId` | path | `integer` | **yes** | Backup ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsGetBackupsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `page` | query | `integer` | no | Page number |

**Returns** `200` · a collection of `VPS.V1.Backup.BackupResource` under `data` with pagination `meta` — fields: `id`, `size`, `restore_time`, `location`, `created_at`

</details>

### VPS · Data centers

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/vps/v1/data-centers` | `vpsGetDataCenterListV1` | Get data center list |

<details><summary><code>vpsGetDataCenterListV1</code> — response</summary>

**Returns** `200` · a collection of `VPS.V1.DataCenter.DataCenterResource` — fields: `id`, `name`, `location`, `city`, `continent`

</details>

### VPS · Docker Manager

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/docker/{projectName}/containers` | `vpsGetProjectContainersV1` | Get project containers |
| `DELETE` | `/api/vps/v1/virtual-machines/{virtualMachineId}/docker/{projectName}/down` | `vpsDeleteProjectV1` | Delete project |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/docker/{projectName}/logs` | `vpsGetProjectLogsV1` | Get project logs |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/docker/{projectName}/restart` | `vpsRestartProjectV1` | Restart project |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/docker/{projectName}/start` | `vpsStartProjectV1` | Start project |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/docker/{projectName}/stop` | `vpsStopProjectV1` | Stop project |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/docker/{projectName}/update` | `vpsUpdateProjectV1` | Update project |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/docker/{projectName}` | `vpsGetProjectContentsV1` | Get project contents |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/docker` | `vpsGetProjectListV1` | Get project list |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/docker` | `vpsCreateNewProjectV1` | Create new project |

<details><summary><code>vpsGetProjectContainersV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

**Returns** `200` · a collection of `VPS.V1.DockerManager.ContainerResource` — fields: `id`, `name`, `image`, `command`, `status`, `state`, `health`, `ports`, `stats`

</details>

<details><summary><code>vpsDeleteProjectV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsGetProjectLogsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

**Returns** `200` · a collection of `VPS.V1.DockerManager.LogsResource` — fields: `service`, `entries`

</details>

<details><summary><code>vpsRestartProjectV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsStartProjectV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsStopProjectV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsUpdateProjectV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsGetProjectContentsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

**Returns** `200` · one `VPS.V1.DockerManager.ContentResource` — fields: `content`, `environment`

</details>

<details><summary><code>vpsGetProjectListV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · a collection of `VPS.V1.DockerManager.ProjectResource` — fields: `name`, `status`, `state`, `path`, `containers`

</details>

<details><summary><code>vpsCreateNewProjectV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `project_name` | body | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |
| `content` | body | `string` | **yes** | URL pointing to docker-compose.yaml file, Github repository or raw YAML content of the compose file — max length 8192 |
| `environment` | body | `string` | no | Project environment variables — max length 8192; nullable |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

### VPS · Firewall

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/vps/v1/firewall/{firewallId}/activate/{virtualMachineId}` | `vpsActivateFirewallV1` | Activate firewall |
| `POST` | `/api/vps/v1/firewall/{firewallId}/deactivate/{virtualMachineId}` | `vpsDeactivateFirewallV1` | Deactivate firewall |
| `DELETE` | `/api/vps/v1/firewall/{firewallId}/rules/{ruleId}` | `vpsDeleteFirewallRuleV1` | Delete firewall rule |
| `PUT` | `/api/vps/v1/firewall/{firewallId}/rules/{ruleId}` | `vpsUpdateFirewallRuleV1` | Update firewall rule |
| `POST` | `/api/vps/v1/firewall/{firewallId}/rules` | `vpsCreateFirewallRuleV1` | Create firewall rule |
| `PUT` | `/api/vps/v1/firewall/{firewallId}/rules` | `vpsReplaceAllFirewallRulesInGroupV1` | Replace all firewall rules in group |
| `POST` | `/api/vps/v1/firewall/{firewallId}/sync/{virtualMachineId}` | `vpsSyncFirewallV1` | Sync firewall **(deprecated — use `vpsSyncFirewallToAllAssignedVMsV1`)** |
| `POST` | `/api/vps/v1/firewall/{firewallId}/sync` | `vpsSyncFirewallToAllAssignedVMsV1` | Sync firewall to all assigned VMs |
| `DELETE` | `/api/vps/v1/firewall/{firewallId}` | `vpsDeleteFirewallV1` | Delete firewall |
| `GET` | `/api/vps/v1/firewall/{firewallId}` | `vpsGetFirewallDetailsV1` | Get firewall details |
| `GET` | `/api/vps/v1/firewall` | `vpsGetFirewallListV1` | Get firewall list |
| `POST` | `/api/vps/v1/firewall` | `vpsCreateNewFirewallV1` | Create new firewall |

<details><summary><code>vpsActivateFirewallV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsDeactivateFirewallV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsDeleteFirewallRuleV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |
| `ruleId` | path | `integer` | **yes** | Firewall Rule ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>vpsUpdateFirewallRuleV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |
| `ruleId` | path | `integer` | **yes** | Firewall Rule ID |
| `protocol` | body | `string` | **yes** | one of `TCP`, `UDP`, `ICMP`, `GRE`, `any`, `ESP`, `AH`, `ICMPv6`, `SSH`, `HTTP`, `HTTPS`, `MySQL`, `PostgreSQL` |
| `port` | body | `string` | **yes** | Port or port range, ex: 1024:2048 |
| `source` | body | `string` | **yes** | one of `any`, `custom` |
| `source_detail` | body | `string` | **yes** | IP range, CIDR, single IP or `any` |

**Returns** `200` · one `VPS.V1.Firewall.FirewallRuleResource` — fields: `id`, `action`, `protocol`, `port`, `source`, `source_detail`

</details>

<details><summary><code>vpsCreateFirewallRuleV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |
| `protocol` | body | `string` | **yes** | one of `TCP`, `UDP`, `ICMP`, `GRE`, `any`, `ESP`, `AH`, `ICMPv6`, `SSH`, `HTTP`, `HTTPS`, `MySQL`, `PostgreSQL` |
| `port` | body | `string` | **yes** | Port or port range, ex: 1024:2048 |
| `source` | body | `string` | **yes** | one of `any`, `custom` |
| `source_detail` | body | `string` | **yes** | IP range, CIDR, single IP or `any` |

**Returns** `200` · one `VPS.V1.Firewall.FirewallRuleResource` — fields: `id`, `action`, `protocol`, `port`, `source`, `source_detail`

</details>

<details><summary><code>vpsReplaceAllFirewallRulesInGroupV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |
| `rules` | body | `json` | **yes** | The complete set of firewall rules that atomically replaces all existing rules in the group |
| `sync` | body | `boolean` | no | Synchronize the firewall group to all its virtual machines after replacing the rules |

**Returns** `200` · one `VPS.V1.Firewall.FirewallResource` — fields: `id`, `name`, `is_synced`, `rules`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsSyncFirewallV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsSyncFirewallToAllAssignedVMsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>vpsDeleteFirewallV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>vpsGetFirewallDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |

**Returns** `200` · one `VPS.V1.Firewall.FirewallResource` — fields: `id`, `name`, `is_synced`, `rules`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsGetFirewallListV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |

**Returns** `200` · a collection of `VPS.V1.Firewall.FirewallResource` under `data` with pagination `meta` — fields: `id`, `name`, `is_synced`, `rules`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsCreateNewFirewallV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `name` | body | `string` | **yes** |  |

**Returns** `200` · one `VPS.V1.Firewall.FirewallResource` — fields: `id`, `name`, `is_synced`, `rules`, `created_at`, `updated_at`

</details>

### VPS · Malware scanner

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/vps/v1/virtual-machines/{virtualMachineId}/monarx` | `vpsUninstallMonarxV1` | Uninstall Monarx |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/monarx` | `vpsGetScanMetricsV1` | Get scan metrics |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/monarx` | `vpsInstallMonarxV1` | Install Monarx |

<details><summary><code>vpsUninstallMonarxV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsGetScanMetricsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Malware.MetricsResource` — fields: `records`, `malicious`, `compromised`, `scanned_files`, `scan_started_at`, `scan_ended_at`

</details>

<details><summary><code>vpsInstallMonarxV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

### VPS · OS Templates

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/vps/v1/templates/{templateId}` | `vpsGetTemplateDetailsV1` | Get template details |
| `GET` | `/api/vps/v1/templates` | `vpsGetTemplatesV1` | Get templates |

<details><summary><code>vpsGetTemplateDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `templateId` | path | `integer` | **yes** | Template ID |

**Returns** `200` · one `VPS.V1.Template.TemplateResource` — fields: `id`, `name`, `description`, `documentation`

</details>

<details><summary><code>vpsGetTemplatesV1</code> — response</summary>

**Returns** `200` · a collection of `VPS.V1.Template.TemplateResource` — fields: `id`, `name`, `description`, `documentation`

</details>

### VPS · Post-install scripts

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/vps/v1/post-install-scripts/{postInstallScriptId}` | `vpsDeletePostInstallScriptV1` | Delete post-install script |
| `GET` | `/api/vps/v1/post-install-scripts/{postInstallScriptId}` | `vpsGetPostInstallScriptV1` | Get post-install script |
| `PUT` | `/api/vps/v1/post-install-scripts/{postInstallScriptId}` | `vpsUpdatePostInstallScriptV1` | Update post-install script |
| `GET` | `/api/vps/v1/post-install-scripts` | `vpsGetPostInstallScriptsV1` | Get post-install scripts |
| `POST` | `/api/vps/v1/post-install-scripts` | `vpsCreatePostInstallScriptV1` | Create post-install script |

<details><summary><code>vpsDeletePostInstallScriptV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `postInstallScriptId` | path | `integer` | **yes** | Post-install script ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>vpsGetPostInstallScriptV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `postInstallScriptId` | path | `integer` | **yes** | Post-install script ID |

**Returns** `200` · one `VPS.V1.PostInstallScript.PostInstallScriptResource` — fields: `id`, `name`, `content`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsUpdatePostInstallScriptV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `postInstallScriptId` | path | `integer` | **yes** | Post-install script ID |
| `name` | body | `string` | **yes** | Name of the script |
| `content` | body | `string` | **yes** | Content of the script |

**Returns** `200` · one `VPS.V1.PostInstallScript.PostInstallScriptResource` — fields: `id`, `name`, `content`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsGetPostInstallScriptsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |

**Returns** `200` · a collection of `VPS.V1.PostInstallScript.PostInstallScriptResource` under `data` with pagination `meta` — fields: `id`, `name`, `content`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsCreatePostInstallScriptV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `name` | body | `string` | **yes** | Name of the script |
| `content` | body | `string` | **yes** | Content of the script |

**Returns** `200` · one `VPS.V1.PostInstallScript.PostInstallScriptResource` — fields: `id`, `name`, `content`, `created_at`, `updated_at`

</details>

### VPS · PTR records

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/vps/v1/virtual-machines/{virtualMachineId}/ptr/{ipAddressId}` | `vpsDeletePTRRecordV1` | Delete PTR record |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/ptr/{ipAddressId}` | `vpsCreatePTRRecordV1` | Create PTR record |

<details><summary><code>vpsDeletePTRRecordV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `ipAddressId` | path | `integer` | **yes** | IP Address ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsCreatePTRRecordV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `ipAddressId` | path | `integer` | **yes** | IP Address ID |
| `domain` | body | `string` | **yes** | Pointer record domain |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

### VPS · Public Keys

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/vps/v1/public-keys/{publicKeyId}` | `vpsDeletePublicKeyV1` | Delete public key **(deprecated — use `vpsRemoveVirtualMachineSSHKeysV1`)** |
| `GET` | `/api/vps/v1/public-keys` | `vpsGetPublicKeysV1` | Get public keys **(deprecated — use `vpsListVirtualMachineSSHKeysV1`)** |
| `POST` | `/api/vps/v1/public-keys` | `vpsCreatePublicKeyV1` | Create public key **(deprecated — use `vpsAddVirtualMachineSSHKeysV1`)** |

<details><summary><code>vpsDeletePublicKeyV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `publicKeyId` | path | `integer` | **yes** | Public Key ID |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>vpsGetPublicKeysV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |

**Returns** `200` · a collection of `VPS.V1.PublicKey.PublicKeyResource` under `data` with pagination `meta` — fields: `id`, `name`, `key`

</details>

<details><summary><code>vpsCreatePublicKeyV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `name` | body | `string` | **yes** |  |
| `key` | body | `string` | **yes** |  |

**Returns** `200` · one `VPS.V1.PublicKey.PublicKeyResource` — fields: `id`, `name`, `key`

</details>

### VPS · Recovery

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/vps/v1/virtual-machines/{virtualMachineId}/recovery` | `vpsStopRecoveryModeV1` | Stop recovery mode |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/recovery` | `vpsStartRecoveryModeV1` | Start recovery mode |

<details><summary><code>vpsStopRecoveryModeV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsStartRecoveryModeV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `root_password` | body | `string` | **yes** | Temporary root password for recovery mode |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

### VPS · Snapshots

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/snapshot/restore` | `vpsRestoreSnapshotV1` | Restore snapshot |
| `DELETE` | `/api/vps/v1/virtual-machines/{virtualMachineId}/snapshot` | `vpsDeleteSnapshotV1` | Delete snapshot |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/snapshot` | `vpsGetSnapshotV1` | Get snapshot |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/snapshot` | `vpsCreateSnapshotV1` | Create snapshot |

<details><summary><code>vpsRestoreSnapshotV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsDeleteSnapshotV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsGetSnapshotV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Snapshot.SnapshotResource` — fields: `id`, `restore_time`, `created_at`, `expires_at`

</details>

<details><summary><code>vpsCreateSnapshotV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

### VPS · SSH Keys

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/vps/v1/virtual-machines/{virtualMachineId}/ssh-keys` | `vpsRemoveVirtualMachineSSHKeysV1` | Remove virtual machine SSH keys |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/ssh-keys` | `vpsListVirtualMachineSSHKeysV1` | List virtual machine SSH keys |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/ssh-keys` | `vpsAddVirtualMachineSSHKeysV1` | Add virtual machine SSH keys |

<details><summary><code>vpsRemoveVirtualMachineSSHKeysV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `keys` | body | `array` | **yes** | SSH public keys in OpenSSH format to remove |

**Returns** `200` · a collection of `VPS.V1.SshKey.SshKeyResource` — fields: `key`, `type`, `data`, `name`

</details>

<details><summary><code>vpsListVirtualMachineSSHKeysV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · a collection of `VPS.V1.SshKey.SshKeyResource` — fields: `key`, `type`, `data`, `name`

</details>

<details><summary><code>vpsAddVirtualMachineSSHKeysV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `keys` | body | `array` | **yes** | SSH public keys in OpenSSH format to add |

**Returns** `200` · a collection of `VPS.V1.SshKey.SshKeyResource` — fields: `key`, `type`, `data`, `name`

</details>

### VPS · Virtual machine

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/vps/v1/virtual-machines/{virtualMachineId}/hostname` | `vpsResetHostnameV1` | Reset hostname |
| `PUT` | `/api/vps/v1/virtual-machines/{virtualMachineId}/hostname` | `vpsSetHostnameV1` | Set hostname |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/metrics` | `vpsGetMetricsV1` | Get metrics **(deprecated — use `vpsGetMetricsV2`)** |
| `PUT` | `/api/vps/v1/virtual-machines/{virtualMachineId}/nameservers` | `vpsSetNameserversV1` | Set nameservers |
| `PUT` | `/api/vps/v1/virtual-machines/{virtualMachineId}/panel-password` | `vpsSetPanelPasswordV1` | Set panel password |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/recreate` | `vpsRecreateVirtualMachineV1` | Recreate virtual machine |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/restart` | `vpsRestartVirtualMachineV1` | Restart virtual machine |
| `PUT` | `/api/vps/v1/virtual-machines/{virtualMachineId}/root-password` | `vpsSetRootPasswordV1` | Set root password |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/setup` | `vpsSetupPurchasedVirtualMachineV1` | Setup purchased virtual machine |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/start` | `vpsStartVirtualMachineV1` | Start virtual machine |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/stop` | `vpsStopVirtualMachineV1` | Stop virtual machine |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}` | `vpsGetVirtualMachineDetailsV1` | Get virtual machine details |
| `GET` | `/api/vps/v1/virtual-machines` | `vpsGetVirtualMachinesV1` | Get virtual machines |
| `POST` | `/api/vps/v1/virtual-machines` | `vpsPurchaseNewVirtualMachineV1` | Purchase new virtual machine |
| `GET` | `/api/vps/v2/virtual-machines/{virtualMachineId}/metrics` | `vpsGetMetricsV2` | Get metrics |

<details><summary><code>vpsResetHostnameV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsSetHostnameV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `hostname` | body | `string` | **yes** |  |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsGetMetricsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `date_from` | query | `string` | **yes** |  |
| `date_to` | query | `string` | **yes** |  |

**Returns** `200` · one `VPS.V1.Metrics.MetricsCollection` — fields: `cpu_usage`, `ram_usage`, `disk_space`, `outgoing_traffic`, `incoming_traffic`, `uptime`

</details>

<details><summary><code>vpsSetNameserversV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `ns1` | body | `string` | **yes** |  |
| `ns2` | body | `string` | no | nullable |
| `ns3` | body | `string` | no | nullable |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsSetPanelPasswordV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `password` | body | `string` | **yes** | Panel password for the virtual machine. 12 to 50 characters with an uppercase letter, a lowercase letter, a number and at least one of #%+:?@ (no other symbols). Known compromised passwords are rejec… — min length 12; max length 50 |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsRecreateVirtualMachineV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `template_id` | body | `integer` | **yes** | Template ID |
| `password` | body | `string` | no | Root password for the virtual machine. If not provided, random password will be generated. Password will not be shown in the response. 12 to 50 characters with an uppercase letter, a lowercase letter… — min length 12; max length 50 |
| `panel_password` | body | `string` | no | Panel password for the panel-based OS template. If not provided, random password will be generated. If OS does not support panel_password this field will be ignored. Password will not be shown in the… — min length 12; max length 50 |
| `post_install_script_id` | body | `integer` | no | Post-install script to execute after virtual machine was recreated |
| `ssh_keys` | body | `array` | no | SSH public keys to add to the recreated virtual machine |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsRestartVirtualMachineV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsSetRootPasswordV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `password` | body | `string` | **yes** | Root password for the virtual machine. 12 to 50 characters with an uppercase letter, a lowercase letter, a number and at least one of -().&@?'#;/,+ (no other symbols). Known compromised passwords are… — min length 12; max length 50 |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsSetupPurchasedVirtualMachineV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `template_id` | body | `integer` | **yes** | Template ID |
| `data_center_id` | body | `integer` | **yes** | Data center ID |
| `post_install_script_id` | body | `integer` | no | Post-install script ID |
| `password` | body | `string` | no | Password for the virtual machine. If not provided, random password will be generated. Password will not be shown in the response. Used as both the root and the panel password, so it must pass both ru… — min length 12; max length 50 |
| `hostname` | body | `string` | no | Override default hostname of the virtual machine |
| `install_monarx` | body | `boolean` | no | Install Monarx malware scanner (if supported) — default `false` |
| `enable_backups` | body | `boolean` | no | Enable weekly backup schedule — default `true` |
| `ns1` | body | `string` | no | Name server 1 |
| `ns2` | body | `string` | no | Name server 2 |
| `public_key` | body | `json` | no | Use SSH key. Deprecated: use ssh_keys instead |
| `ssh_keys` | body | `array` | no | SSH public keys to add to the virtual machine |

**Returns** `200` · one `VPS.V1.VirtualMachine.VirtualMachineResource` — fields: `id`, `firewall_group_id`, `subscription_id`, `data_center_id`, `plan`, `hostname`, `state`, `actions_lock`, `cpus`, `memory`, `disk`, `bandwidth`, `ns1`, `ns2`, `ipv4`, `ipv6`, `template`, `created_at`

</details>

<details><summary><code>vpsStartVirtualMachineV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsStopVirtualMachineV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.Action.ActionResource` — fields: `id`, `name`, `state`, `created_at`, `updated_at`

</details>

<details><summary><code>vpsGetVirtualMachineDetailsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

**Returns** `200` · one `VPS.V1.VirtualMachine.VirtualMachineResource` — fields: `id`, `firewall_group_id`, `subscription_id`, `data_center_id`, `plan`, `hostname`, `state`, `actions_lock`, `cpus`, `memory`, `disk`, `bandwidth`, `ns1`, `ns2`, `ipv4`, `ipv6`, `template`, `created_at`

</details>

<details><summary><code>vpsGetVirtualMachinesV1</code> — response</summary>

**Returns** `200` · a collection of `VPS.V1.VirtualMachine.VirtualMachineResource` — fields: `id`, `firewall_group_id`, `subscription_id`, `data_center_id`, `plan`, `hostname`, `state`, `actions_lock`, `cpus`, `memory`, `disk`, `bandwidth`, `ns1`, `ns2`, `ipv4`, `ipv6`, `template`, `created_at`

</details>

<details><summary><code>vpsPurchaseNewVirtualMachineV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `item_id` | body | `string` | **yes** | Catalog price item ID |
| `payment_method_id` | body | `integer` | no | Payment method ID, default will be used if not provided |
| `setup` | body | `json` | **yes** |  |
| `coupons` | body | `array` | no | Discount coupon codes |

**Returns** `200` · one `Billing.V1.Order.VirtualMachineOrderResource` — fields: `order`, `virtual_machine`

</details>

<details><summary><code>vpsGetMetricsV2</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `period` | query | `string` | **yes** | Trailing time range: daily (5m resolution), weekly/monthly (1h), 6months (1d) — one of `daily`, `weekly`, `monthly`, `6months` |

**Returns** `200` · one `VPS.V2.Metrics.UsageMetricsResource` — fields: `period`, `resolution`, `points`

</details>

---

## WordPress

### WordPress · AI Content

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/content/generations/{generation_id}` | `hostingGetGenerationResultV1` | Get generation result |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/content/images/generate` | `hostingGenerateImagesV1` | Generate images |

<details><summary><code>hostingGetGenerationResultV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `generation_id` | path | `string` | **yes** | Generation ID returned when the generation was started |
| `type` | query | `string` | no | Generation type to look up. When omitted, every generation type is checked. — one of `website-generation`, `image-generation`, `post-generation`; nullable |

**Returns** `200` · one `WordPress.V1.Content.GenerationResource` — fields: `generation_id`, `type`, `status`, `result`

</details>

<details><summary><code>hostingGenerateImagesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `prompt` | body | `string` | **yes** | What the image should show. For the logo type, the wordmark and mark to render. — min length 3; max length 2500 |
| `image_type` | body | `string` | **yes** | Kind of image to generate. It sets the default size and cropping. — one of `hero`, `background`, `inline`, `gallery`, `product`, `logo` |
| `num_of_images` | body | `integer` | no | How many images to generate — default `1`; min 1; max 10 |
| `width` | body | `integer` | no | Output width in pixels. Defaults per image type and is ignored for the logo type. — min 128; max 2048; nullable |
| `height` | body | `integer` | no | Output height in pixels. Defaults per image type and is ignored for the logo type. — min 128; max 2048; nullable |
| `style` | body | `string` | no | Style tokens appended to photographic prompts. Ignored for the logo type. — max length 500; nullable |
| `color_guidance` | body | `string` | no | Colour direction for the logo type only. It is not rendered as text. — max length 500; nullable |

**Returns** `202` · one `WordPress.V1.Content.GenerationResource` — fields: `generation_id`, `type`, `status`, `result`

</details>

### WordPress · AI Tools

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/hostinger-plugins/ai-option/status` | `hostingShowAIOptionStatusV1` | Show AI option status |
| `PATCH` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/hostinger-plugins/ai-option/status` | `hostingSetAIOptionStatusV1` | Set AI option status |

<details><summary><code>hostingShowAIOptionStatusV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `option` | query | `string` | no | Filter the status by a single AI option. — one of `llmstxt`, `web2agent`; nullable |

**Returns** `200` · one `WordPress.V1.HostingerPlugins.AiOptionStatusResource` — fields: `is_llmstxt_enabled`, `is_web2agent_enabled`

</details>

<details><summary><code>hostingSetAIOptionStatusV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `option` | body | `string` | **yes** | AI option name — one of `llmstxt`, `web2agent` |
| `enable` | body | `boolean` | **yes** | Enable (true) or disable (false) the AI option. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

### WordPress · Installations

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/wordpress/import` | `hostingImportWordPressWebsiteV1` | Import WordPress website |
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/jwt-token` | `hostingGetInstallationJWTTokenV1` | Get installation JWT token |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/update` | `hostingUpdateWordPressCoreV1` | Update WordPress core |
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/updates` | `hostingListAvailableWordPressCoreUpdatesV1` | List available WordPress core updates |
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/version` | `hostingShowWordPressCoreVersionV1` | Show WordPress core version |
| `DELETE` | `/api/hosting/v1/accounts/{username}/wordpress/{software}` | `hostingDeleteWordPressInstallationV1` | Delete WordPress installation **(deprecated — use `hostingDeleteWordPressInstallationV2`)** |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/installations/check-is-valid` | `hostingCheckIfWordPressInstallationsAreValidV1` | Check if WordPress installations are valid |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/installations/detect` | `hostingDetectWordPressInstallationsV1` | Detect WordPress installations |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/installations` | `hostingInstallWordPressV1` | Install WordPress |
| `GET` | `/api/hosting/v1/wordpress/installations` | `hostingListWordPressInstallationsV1` | List WordPress installations |
| `DELETE` | `/api/hosting/v2/accounts/{username}/wordpress/{software}` | `hostingDeleteWordPressInstallationV2` | Delete WordPress installation |

<details><summary><code>hostingImportWordPressWebsiteV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `archive_path` | body | `string` | **yes** | Path to the WordPress archive file (relative to website root) |
| `sql_path` | body | `string` | **yes** | Path to the database SQL file (relative to website root) |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingGetInstallationJWTTokenV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

**Returns** `200` · one `WordPress.V1.Installations.JwtTokenResource` — fields: `token`, `expires_in`, `expires_at`, `mcp_url`

</details>

<details><summary><code>hostingUpdateWordPressCoreV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `minor` | body | `boolean` | no | Update the minor version only. — default `false` |
| `version` | body | `string` | no | Update to a specific WordPress core version. — nullable |

**Returns** `202` · one `Hosting.V1.Jobs.AcceptedJobResource` — fields: `job_id`

</details>

<details><summary><code>hostingListAvailableWordPressCoreUpdatesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

**Returns** `200` · a collection of `WordPress.V1.Installations.UpdateResource` — fields: `version`, `type`, `url`

</details>

<details><summary><code>hostingShowWordPressCoreVersionV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

**Returns** `200` · one `WordPress.V1.Installations.VersionResource` — fields: `version`, `vulnerabilities`

</details>

<details><summary><code>hostingDeleteWordPressInstallationV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `delete_files` | body | `boolean` | no | Delete installation files from disk. — default `false` |
| `delete_database` | body | `boolean` | no | Delete the installation database. — default `false` |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingCheckIfWordPressInstallationsAreValidV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software_ids` | body | `array` | **yes** | WordPress installation (software) identifiers to validate. |
| `force` | body | `boolean` | no | Force fresh validation without cache. Preferable for troubleshooting purposes. — default `false` |

**Returns** `200` · a collection of `WordPress.V1.Installations.CheckIsValidResultResource` — fields: `software_id`, `is_valid`

</details>

<details><summary><code>hostingDetectWordPressInstallationsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingInstallWordPressV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | body | `string` | **yes** | Domain of the existing website where WordPress will be installed |
| `site_title` | body | `string` | **yes** | Title of the WordPress site |
| `language` | body | `string` | no | WordPress locale. Defaults to en_US when omitted. — nullable |
| `type` | body | `string` | no | Installation kind; `default` when omitted. `headless` installs WordPress into the `cms` directory with the Hostinger headless MU plugin and marks the website as a headless WordPress website. Accepted… — one of `default`, `headless`; nullable |
| `directory` | body | `string` | no | Installation subdirectory relative to the document root; omit for the root. Not allowed with `type: headless`, which always installs into `cms`. — nullable |
| `overwrite` | body | `boolean` | no | When false (default), does not replace an existing installation. If WordPress is already installed on the domain/path, the async install job fails unless true. — nullable |
| `auto_updates` | body | `string` | no | WordPress core auto-update policy — one of `all`, `none`, `minor`; nullable |
| `version` | body | `string` | no | WordPress core version to install. If omitted, the latest core version compatible with the account vhost PHP version is selected. — nullable |
| `credentials` | body | `json` | **yes** | WordPress admin credentials |
| `database` | body | `json` | no | Optional. If the named database already exists on the account, it is used for this WordPress install. Otherwise a new database is created with this name, or with a generated name when database is omi… — nullable |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingListWordPressInstallationsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | query | `string` | no | Filter by specific username — nullable |
| `domain` | query | `string` | no | Filter by domain name (case-insensitive substring match) — nullable |
| `ownership` | query | `string` | no | Filter by ownership type. Defaults to "owned". Use "all" to include both owned and managed installations. — one of `owned`, `managed`, `all`; nullable |

**Returns** `200` · a collection of `WordPress.V1.Installations.WordPressInstallationResource` — fields: `id`, `username`, `domain`, `site_title`, `url`, `directory`, `language`, `login`, `email`, `is_valid`, `validation_error`, `created_at`

</details>

<details><summary><code>hostingDeleteWordPressInstallationV2</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `delete_files` | body | `boolean` | no | Delete installation files from disk. — default `false` |
| `delete_database` | body | `boolean` | no | Delete the installation database. — default `false` |

**Returns** `202` · one `Hosting.V1.Jobs.AcceptedJobResource` — fields: `job_id`

</details>

### WordPress · LiteSpeed Cache

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/litespeed-cache/purge` | `hostingPurgeLiteSpeedCacheV1` | Purge LiteSpeed Cache |
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/litespeed-cache/status` | `hostingShowLiteSpeedCacheStatusV1` | Show LiteSpeed Cache status |

<details><summary><code>hostingPurgeLiteSpeedCacheV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingShowLiteSpeedCacheStatusV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

**Returns** `200` · one `WordPress.V1.Litespeed.LitespeedCacheStatusResource` — fields: `is_installed`, `is_active`

</details>

### WordPress · Login

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/login/links` | `hostingCreateLoginLinksV1` | Create login links |

<details><summary><code>hostingCreateLoginLinksV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

**Returns** `200` · one `WordPress.V1.Login.LoginLinksResource` — fields: `login`, `fallback`, `default`

</details>

### WordPress · Maintenance

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/maintenance/status` | `hostingShowMaintenanceStatusV1` | Show maintenance status |
| `PATCH` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/maintenance/toggle` | `hostingToggleMaintenanceModeV1` | Toggle maintenance mode |

<details><summary><code>hostingShowMaintenanceStatusV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

**Returns** `200` · one `WordPress.V1.Maintenance.MaintenanceStatusResource` — fields: `status`

</details>

<details><summary><code>hostingToggleMaintenanceModeV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `enabled` | body | `boolean` | **yes** | Enable (true) or disable (false) maintenance mode for the WordPress installation. |

**Returns** `202` · one `Hosting.V1.Jobs.AcceptedJobResource` — fields: `job_id`

</details>

### WordPress · Object Cache

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/memcached/status` | `hostingShowMemcachedObjectCacheStatusV1` | Show Memcached object cache status |
| `PATCH` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/memcached/toggle` | `hostingToggleMemcachedObjectCacheV1` | Toggle Memcached object cache **(deprecated — use `hostingToggleMemcachedObjectCacheV2`)** |
| `PATCH` | `/api/hosting/v2/accounts/{username}/wordpress/{software}/memcached/toggle` | `hostingToggleMemcachedObjectCacheV2` | Toggle Memcached object cache |

<details><summary><code>hostingShowMemcachedObjectCacheStatusV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

**Returns** `200` · one `WordPress.V1.Memcached.MemcachedStatusResource` — fields: `status`

</details>

<details><summary><code>hostingToggleMemcachedObjectCacheV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `enabled` | body | `boolean` | **yes** | Activate (true) or deactivate (false) the Memcached object cache for the WordPress installation. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingToggleMemcachedObjectCacheV2</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `enabled` | body | `boolean` | **yes** | Activate (true) or deactivate (false) the Memcached object cache for the WordPress installation. |

**Returns** `202` · one `Hosting.V1.Jobs.AcceptedJobResource` — fields: `job_id`

</details>

### WordPress · Plugins

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/wordpress/plugins/deploy` | `hostingDeployWordPressPluginV1` | Deploy WordPress plugin **(deprecated — use `hostingDeployWordPressPluginV2`)** |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/activate` | `hostingActivateWordPressPluginV1` | Activate WordPress plugin **(deprecated — use `hostingActivateWordPressPluginV2`)** |
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/available` | `hostingListAvailableWordPressPluginsV1` | List available WordPress plugins |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/deactivate` | `hostingDeactivateWordPressPluginV1` | Deactivate WordPress plugin |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/hostinger/update` | `hostingUpdateHostingerWordPressPluginV1` | Update Hostinger WordPress plugin **(deprecated — use `hostingUpdateHostingerWordPressPluginV2`)** |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/install` | `hostingInstallWordPressPluginsV1` | Install WordPress plugins |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/uninstall` | `hostingUninstallWordPressPluginsV1` | Uninstall WordPress plugins **(deprecated — use `hostingUninstallWordPressPluginsV2`)** |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/update` | `hostingUpdateWordPressPluginsV1` | Update WordPress plugins |
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins` | `hostingListInstalledWordPressPluginsV1` | List installed WordPress plugins |
| `GET` | `/api/hosting/v1/wordpress/plugins/is-woocommerce-installed` | `hostingCheckIfWooCommerceIsInstalledV1` | Check if WooCommerce is installed |
| `GET` | `/api/hosting/v1/wordpress/plugins/suggested` | `hostingListSuggestedWordPressPluginsV1` | List suggested WordPress plugins |
| `GET` | `/api/hosting/v1/wordpress/plugins` | `hostingSearchWordPressPluginsV1` | Search WordPress plugins |
| `POST` | `/api/hosting/v2/accounts/{username}/websites/{domain}/wordpress/plugins/deploy` | `hostingDeployWordPressPluginV2` | Deploy WordPress plugin |
| `POST` | `/api/hosting/v2/accounts/{username}/wordpress/{software}/plugins/activate` | `hostingActivateWordPressPluginV2` | Activate WordPress plugin |
| `POST` | `/api/hosting/v2/accounts/{username}/wordpress/{software}/plugins/hostinger/update` | `hostingUpdateHostingerWordPressPluginV2` | Update Hostinger WordPress plugin |
| `POST` | `/api/hosting/v2/accounts/{username}/wordpress/{software}/plugins/uninstall` | `hostingUninstallWordPressPluginsV2` | Uninstall WordPress plugins |

<details><summary><code>hostingDeployWordPressPluginV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `slug` | body | `string` | **yes** | Slug of the plugin |
| `plugin_path` | body | `string` | **yes** | Relative path to the plugin directory from wp-content/plugins |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingActivateWordPressPluginV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `plugin` | body | `string` | **yes** | Slug of the installed plugin to activate. — min length 1; max length 255 |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingListAvailableWordPressPluginsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

**Returns** `200` · a collection of `WordPress.V1.Plugins.AvailablePluginResource` — fields: `slug`, `title`, `description`, `onboarding_description_slug`, `recommended_description_slug`, `link`, `version`, `required_wordpress_version`, `required_php_version`, `is_plan_upgrade_needed`

</details>

<details><summary><code>hostingDeactivateWordPressPluginV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `plugin` | body | `string` | **yes** | Slug of the installed plugin to deactivate. — min length 1; max length 255 |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingUpdateHostingerWordPressPluginV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `slug` | body | `string` | **yes** | Slug of the Hostinger plugin to update to its latest version. — one of `hostinger`, `hostinger-ai-assistant`, `hostinger-affiliate-plugin`, `hostinger-easy-onboarding`, `hostinger-reach` |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingInstallWordPressPluginsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `plugins` | body | `array` | **yes** | Plugin slugs to install. Use GET /api/hosting/v1/wordpress/plugins to discover available slugs. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingUninstallWordPressPluginsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `plugins` | body | `array` | **yes** | Slugs of the installed plugins to uninstall. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingUpdateWordPressPluginsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `plugins` | body | `array` | **yes** | Slugs of the installed plugins to update to their latest version. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingListInstalledWordPressPluginsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `category` | query | `string` | no | Filter installed plugins by category. — one of `cache`; nullable |

**Returns** `200` · a collection of `WordPress.V1.Plugins.InstalledPluginResource` — fields: `name`, `title`, `version`, `status`, `update`, `vulnerabilities`

</details>

<details><summary><code>hostingCheckIfWooCommerceIsInstalledV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | query | `string` | no | Filter by domain name (case-insensitive substring match) — nullable |

**Returns** `200` · one `WordPress.V1.Plugins.WoocommerceInstalledResource` — fields: `is_installed`

</details>

<details><summary><code>hostingListSuggestedWordPressPluginsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | query | `integer` | no | Optionally scope suggestions to a specific order. — nullable |

**Returns** `200` · a collection of `WordPress.V1.Plugins.SuggestedPluginGroupResource` — fields: `website_type`, `plugins`

</details>

<details><summary><code>hostingSearchWordPressPluginsV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `search` | query | `string` | **yes** | Search term to match against plugin names. Minimum 3 characters. — min length 3 |

**Returns** `200` · a collection of `WordPress.V1.Plugins.PluginResource` — fields: `slug`, `title`, `icons`, `description`

</details>

<details><summary><code>hostingDeployWordPressPluginV2</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `slug` | body | `string` | **yes** | Slug of the plugin |
| `plugin_path` | body | `string` | **yes** | Relative path to the plugin directory from wp-content/plugins |

**Returns** `202` · one `Hosting.V1.Jobs.AcceptedJobResource` — fields: `job_id`

</details>

<details><summary><code>hostingActivateWordPressPluginV2</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `plugin` | body | `string` | **yes** | Slug of the installed plugin to activate. — min length 1; max length 255 |

**Returns** `202` · one `Hosting.V1.Jobs.AcceptedJobResource` — fields: `job_id`

</details>

<details><summary><code>hostingUpdateHostingerWordPressPluginV2</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `slug` | body | `string` | **yes** | Slug of the Hostinger plugin to update to its latest version. — one of `hostinger`, `hostinger-ai-assistant`, `hostinger-affiliate-plugin`, `hostinger-easy-onboarding`, `hostinger-reach` |

**Returns** `202` · one `Hosting.V1.Jobs.AcceptedJobResource` — fields: `job_id`

</details>

<details><summary><code>hostingUninstallWordPressPluginsV2</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `plugins` | body | `array` | **yes** | Slugs of the installed plugins to uninstall. |

**Returns** `202` · one `Hosting.V1.Jobs.AcceptedJobResource` — fields: `job_id`

</details>

### WordPress · Themes

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/wordpress/themes/deploy` | `hostingDeployWordPressThemeV1` | Deploy WordPress theme **(deprecated — use `hostingDeployWordPressThemeV2`)** |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/themes/activate` | `hostingActivateWordPressThemeV1` | Activate WordPress theme |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/themes/install` | `hostingInstallWordPressThemeV1` | Install WordPress theme |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/themes/uninstall` | `hostingUninstallWordPressThemesV1` | Uninstall WordPress themes **(deprecated — use `hostingUninstallWordPressThemesV2`)** |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/themes/update` | `hostingUpdateWordPressThemesV1` | Update WordPress themes |
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/themes` | `hostingListInstalledWordPressThemesV1` | List installed WordPress themes |
| `GET` | `/api/hosting/v1/wordpress/themes` | `hostingListWordPressThemesV1` | List WordPress themes |
| `POST` | `/api/hosting/v2/accounts/{username}/websites/{domain}/wordpress/themes/deploy` | `hostingDeployWordPressThemeV2` | Deploy WordPress theme |
| `POST` | `/api/hosting/v2/accounts/{username}/wordpress/{software}/themes/uninstall` | `hostingUninstallWordPressThemesV2` | Uninstall WordPress themes |

<details><summary><code>hostingDeployWordPressThemeV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `slug` | body | `string` | **yes** | Slug of the theme |
| `theme_path` | body | `string` | **yes** | Relative path to the theme directory from wp-content/themes |
| `is_activated` | body | `boolean` | no | Whether to activate the theme after deployment — default `false`; nullable |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingActivateWordPressThemeV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `theme` | body | `string` | **yes** | Slug of the installed theme to activate. — min length 1; max length 50 |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingInstallWordPressThemeV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `theme` | body | `string` | **yes** | Slug of the theme to install. Hostinger theme slugs (hostinger-blog, hostinger-affiliate-theme, hostinger-ai-theme) trigger the custom installer and forward the optional palette/layout/font fields; a… — min length 1; max length 50 |
| `palette` | body | `string` | no | Palette identifier. Only applied when the theme is a Hostinger theme; the default is used when omitted. — default `"palette1"`; min length 1; max length 50; nullable |
| `layout` | body | `string` | no | Layout identifier. Only applied when the theme is a Hostinger theme; the default is used when omitted. — default `"layout1"`; min length 1; max length 50; nullable |
| `font` | body | `string` | no | Font identifier. Only applied when the theme is a Hostinger theme; the default is used when omitted. — one of `professional`, `modern`, `elegant`, `creative`, `dynamic`, `default`; default `"default"`; nullable |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingUninstallWordPressThemesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `themes` | body | `array` | **yes** | Slugs of the installed themes to uninstall. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingUpdateWordPressThemesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `themes` | body | `array` | **yes** | Slugs of the installed themes to update to their latest version. |

**Returns** `200` · one `Common.SuccessEmptyResource` — fields: `message`

</details>

<details><summary><code>hostingListInstalledWordPressThemesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

**Returns** `200` · a collection of `WordPress.V1.Themes.InstalledThemeResource` — fields: `name`, `title`, `version`, `status`, `update`, `vulnerabilities`

</details>

<details><summary><code>hostingListWordPressThemesV1</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | query | `integer` | no | Optionally scope themes to a specific order. — nullable |
| `search` | query | `string` | no | Search term to match against theme names. — nullable |

**Returns** `200` · a collection of `WordPress.V1.Themes.ThemeResource` — fields: `slug`, `title`, `url`, `featured_image_url`, `full_image_url`, `description`, `logo_url`, `is_plan_upgrade_needed`

</details>

<details><summary><code>hostingDeployWordPressThemeV2</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `slug` | body | `string` | **yes** | Slug of the theme |
| `theme_path` | body | `string` | **yes** | Relative path to the theme directory from wp-content/themes |
| `is_activated` | body | `boolean` | no | Whether to activate the theme after deployment — default `false`; nullable |

**Returns** `202` · one `Hosting.V1.Jobs.AcceptedJobResource` — fields: `job_id`

</details>

<details><summary><code>hostingUninstallWordPressThemesV2</code> — parameters & response</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `themes` | body | `array` | **yes** | Slugs of the installed themes to uninstall. |

**Returns** `202` · one `Hosting.V1.Jobs.AcceptedJobResource` — fields: `job_id`

</details>

---

## Deprecated operations

Marked `deprecated` in the OpenAPI document. They keep working, but new code should call the successor.

| Deprecated | Endpoint | Use instead |
|---|---|---|
| `hostingDeleteWebsiteSubdomainV1` | `DELETE /api/hosting/v1/accounts/{username}/websites/{domain}/subdomains/{subdomain}` | `hostingDeleteWebsiteSubdomainV2` — `DELETE /api/hosting/v2/accounts/{username}/websites/{domain}/subdomains/{subdomain}` |
| `hostingUpdatePHPVersionV1` | `PATCH /api/hosting/v1/accounts/{username}/websites/{domain}/php/version` | `hostingUpdatePHPVersionV2` — `PATCH /api/hosting/v2/accounts/{username}/websites/{domain}/php/version` |
| `hostingDeployStaticSiteArchiveV1` | `POST /api/hosting/v1/accounts/{username}/websites/{domain}/deploy` | `hostingDeployStaticSiteArchiveV2` — `POST /api/hosting/v2/accounts/{username}/websites/{domain}/deploy` |
| `hostingCreateWebsiteV1` | `POST /api/hosting/v1/websites` | `hostingStartWebsiteSetupV1` — `POST /api/hosting/v1/orders/{order_id}/onboardings` |
| `reachDeleteAContactV1` | `DELETE /api/reach/v1/contacts/{uuid}` | `reachDeleteAProfileContactV1` — `DELETE /api/reach/v1/profiles/{profileUuid}/contacts/{contactUuid}` |
| `reachListContactGroupsV1` | `GET /api/reach/v1/contacts/groups` | no direct replacement named by the API |
| `reachListContactsV1` | `GET /api/reach/v1/contacts` | `reachListProfileContactsV1` — `GET /api/reach/v1/profiles/{profileUuid}/contacts` |
| `reachCreateANewContactV1` | `POST /api/reach/v1/contacts` | no direct replacement named by the API |
| `reachListSegmentContactsV1` | `GET /api/reach/v1/segmentation/segments/{segmentUuid}/contacts` | `reachListProfileSegmentContactsV1` — `GET /api/reach/v1/profiles/{profileUuid}/segmentation/segments/{segmentUuid}/contacts` |
| `reachGetSegmentDetailsV1` | `GET /api/reach/v1/segmentation/segments/{segmentUuid}` | `reachGetProfileSegmentDetailsV1` — `GET /api/reach/v1/profiles/{profileUuid}/segmentation/segments/{segmentUuid}` |
| `reachListSegmentsV1` | `GET /api/reach/v1/segmentation/segments` | `reachListProfileSegmentsV1` — `GET /api/reach/v1/profiles/{profileUuid}/segmentation/segments` |
| `reachCreateANewContactSegmentV1` | `POST /api/reach/v1/segmentation/segments` | `reachCreateAProfileSegmentV1` — `POST /api/reach/v1/profiles/{profileUuid}/segmentation/segments` |
| `vpsSyncFirewallV1` | `POST /api/vps/v1/firewall/{firewallId}/sync/{virtualMachineId}` | `vpsSyncFirewallToAllAssignedVMsV1` — `POST /api/vps/v1/firewall/{firewallId}/sync` |
| `vpsDeletePublicKeyV1` | `DELETE /api/vps/v1/public-keys/{publicKeyId}` | `vpsRemoveVirtualMachineSSHKeysV1` — `DELETE /api/vps/v1/virtual-machines/{virtualMachineId}/ssh-keys` |
| `vpsGetPublicKeysV1` | `GET /api/vps/v1/public-keys` | `vpsListVirtualMachineSSHKeysV1` — `GET /api/vps/v1/virtual-machines/{virtualMachineId}/ssh-keys` |
| `vpsCreatePublicKeyV1` | `POST /api/vps/v1/public-keys` | `vpsAddVirtualMachineSSHKeysV1` — `POST /api/vps/v1/virtual-machines/{virtualMachineId}/ssh-keys` |
| `vpsGetMetricsV1` | `GET /api/vps/v1/virtual-machines/{virtualMachineId}/metrics` | `vpsGetMetricsV2` — `GET /api/vps/v2/virtual-machines/{virtualMachineId}/metrics` |
| `hostingDeleteWordPressInstallationV1` | `DELETE /api/hosting/v1/accounts/{username}/wordpress/{software}` | `hostingDeleteWordPressInstallationV2` — `DELETE /api/hosting/v2/accounts/{username}/wordpress/{software}` |
| `hostingToggleMemcachedObjectCacheV1` | `PATCH /api/hosting/v1/accounts/{username}/wordpress/{software}/memcached/toggle` | `hostingToggleMemcachedObjectCacheV2` — `PATCH /api/hosting/v2/accounts/{username}/wordpress/{software}/memcached/toggle` |
| `hostingDeployWordPressPluginV1` | `POST /api/hosting/v1/accounts/{username}/websites/{domain}/wordpress/plugins/deploy` | `hostingDeployWordPressPluginV2` — `POST /api/hosting/v2/accounts/{username}/websites/{domain}/wordpress/plugins/deploy` |
| `hostingActivateWordPressPluginV1` | `POST /api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/activate` | `hostingActivateWordPressPluginV2` — `POST /api/hosting/v2/accounts/{username}/wordpress/{software}/plugins/activate` |
| `hostingUpdateHostingerWordPressPluginV1` | `POST /api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/hostinger/update` | `hostingUpdateHostingerWordPressPluginV2` — `POST /api/hosting/v2/accounts/{username}/wordpress/{software}/plugins/hostinger/update` |
| `hostingUninstallWordPressPluginsV1` | `POST /api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/uninstall` | `hostingUninstallWordPressPluginsV2` — `POST /api/hosting/v2/accounts/{username}/wordpress/{software}/plugins/uninstall` |
| `hostingDeployWordPressThemeV1` | `POST /api/hosting/v1/accounts/{username}/websites/{domain}/wordpress/themes/deploy` | `hostingDeployWordPressThemeV2` — `POST /api/hosting/v2/accounts/{username}/websites/{domain}/wordpress/themes/deploy` |
| `hostingUninstallWordPressThemesV1` | `POST /api/hosting/v1/accounts/{username}/wordpress/{software}/themes/uninstall` | `hostingUninstallWordPressThemesV2` — `POST /api/hosting/v2/accounts/{username}/wordpress/{software}/themes/uninstall` |

---

## Coverage

All **478** operations are generated onto `HostingerClient` at module load and are dispatchable
through the single IPC channel in `src/main.js`. On top of them the client keeps a set of hand-written,
shape-tolerant convenience methods used by the VPS UI (`listVMs`, `getVM`, `getMetrics`, `listFirewalls`,
`getSnapshot`, `listVMSSHKeys`, …) which decode the loose response shapes into stable JS objects, and
`waitForJob` / `waitForAction`, which poll a queued hosting job or a VPS action to completion.

| Product | Operations |
|---|---:|
| Agency Hosting | 40 |
| Agent Readiness | 3 |
| Billing | 11 |
| DNS | 9 |
| Domain Access Verifier | 1 |
| Domains | 47 |
| Ecommerce | 35 |
| GPU | 12 |
| Hosting | 91 |
| Mail | 38 |
| Managed Apps | 3 |
| Reach | 74 |
| VPS | 66 |
| WordPress | 48 |
| **Total** | **478** |
