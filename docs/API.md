# Hostinger API reference

Complete reference for the [Hostinger API](https://developers.hostinger.com/), generated from the
official OpenAPI document ([`spec/openapi.json`](../spec/openapi.json), `openapi: 3.0.0`,
spec version **1.51.0**) by [`tools/gen-api.js`](../tools/gen-api.js). Regenerate with `npm run gen:api`.

The API exposes **378 operations** across **12 products** and **85 tags**.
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
| **Pagination** | 43 operations take a `page` parameter (Agency Hosting, Ecommerce, Hosting, Mail, Reach, VPS); 31 of them also take `per_page` (default 25, max 100) and the other 12 use a fixed page size. Paginated responses carry a `meta` block (`current_page`, `per_page`, `total`) — there is no `last_page` or next link. The client's `listAll()` walks every page. |
| **Rate limiting** | 90 requests/minute, counted per token for authenticated requests and per IP otherwise; domain availability checks are metered separately. Over-limit returns `429`; authenticated responses carry `X-RateLimit-Limit` and `X-RateLimit-Remaining`, and a `429` adds `Retry-After`. |
| **Errors** | Non-2xx bodies carry a human-readable `message`/`error` and a `correlation_id` — quote it in support tickets. |
| **Async ops** | Mutating VPS calls return an **action** record (`id`, `state` = `pending`/`completed`/`failed`). Poll `GET /api/vps/v1/virtual-machines/{id}/actions/{actionId}` until terminal. |

### Client behaviour

`src/hostinger-client.js` is the only network seam. It uses `fetch` with a 20 s `AbortController`
timeout, retries `429`/`5xx` up to 3 times with truncated exponential back-off (500 ms → 1 s), and
fails fast on other `4xx`. Collections are unwrapped from either a bare array or a `{ "data": [...] }`
envelope. Generated methods validate required path parameters and required body fields before any
request leaves the process.

```js
// every operation is a method; parameters are one flat object
await client.hostingListWebsitesV1({ page: 1, website_types: 'wordpress' });
await client.vpsGetActionsV1({ virtualMachineId: 1268054 });
await client.dnsUpdateZoneRecordsV1({ domain: 'example.com', overwrite: true, zone: [...] });
// …or generically, by name or by OpenAPI operationId
await client.request('hosting_listWebsitesV1', { page: 1 });
await client.listAll('billingGetSubscriptionListV1');   // walks every page
```

---

## Products

| Product | Operations | Groups |
|---|---:|---|
| [Agency Hosting](#agency-hosting) | 36 | Cache, Cron Jobs, Databases, Datacenters, Domains, Files, Metrics, Orders, PHP, Website Setups, Websites, WordPress |
| [Billing](#billing) | 9 | Catalog, Orders, Payment methods, Subscriptions |
| [DNS](#dns) | 8 | Snapshot, Zone |
| [Domain Access Verifier](#domain-access-verifier) | 1 | Verifications |
| [Domains](#domains) | 40 | Availability, Forwarding, Move, Portfolio, Transfer, WHOIS |
| [Ecommerce](#ecommerce) | 29 | Discounts, Miscellaneous, Orders, Payments, Product variants, Products, Sales channels, Shipping, Stores |
| [Horizons](#horizons) | 6 | Websites |
| [Hosting](#hosting) | 57 | Cache, Cron Jobs, Databases, Datacenters, Domains, Files, NodeJS, Orders, PHP, Redirects, Websites |
| [Mail](#mail) | 38 | Aliases, API Tokens, Autoreplies, Catchalls, Forwarders, Logs, Mailboxes, Orders, Webhooks |
| [Reach](#reach) | 52 | Automations, Campaigns, Contact Fields, Contacts, Forms, Profiles, Segments, Tags, Templates |
| [VPS](#vps) | 64 | Actions, Backups, Data centers, Docker Manager, Firewall, Malware scanner, OS Templates, Post-install scripts, PTR records, Public Keys, Recovery, Snapshots, Virtual machine |
| [WordPress](#wordpress) | 38 | AI Tools, Installations, LiteSpeed Cache, Login, Maintenance, Object Cache, Plugins, Themes |

---

## Agency Hosting

### Agency Hosting · Cache

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/agency-hosting/v1/websites/{website_uid}/cache` | `agencyHostingClearWebsiteCacheV1` | Clear website cache |

<details><summary><code>agencyHostingClearWebsiteCacheV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

</details>

### Agency Hosting · Cron Jobs

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/agency-hosting/v1/websites/{website_uid}/cron-jobs/{uuid}` | `agencyHostingDeleteWebsiteCronJobV1` | Delete website cron job |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}/cron-jobs` | `agencyHostingListWebsiteCronJobsV1` | List website cron jobs |
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/cron-jobs` | `agencyHostingCreateWebsiteCronJobV1` | Create website cron job |

<details><summary><code>agencyHostingDeleteWebsiteCronJobV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `uuid` | path | `string` | **yes** | Unique identifier of the cron job as returned by the list cron jobs endpoint. |

</details>

<details><summary><code>agencyHostingListWebsiteCronJobsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>agencyHostingCreateWebsiteCronJobV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `time` | body | `string` | **yes** | Cron schedule expression (standard 5-field crontab syntax). |
| `command` | body | `string` | **yes** | Command to run on the schedule. Must not contain pipe (\|) or redirection (<, >) characters. |

</details>

### Agency Hosting · Databases

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/agency-hosting/v1/websites/{website_uid}/databases/{database_name}/users/{database_user_name}` | `agencyHostingDeleteWebsiteDatabaseUserV1` | Delete website database user |
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/databases/{database_name}/users` | `agencyHostingCreateWebsiteDatabaseUserV1` | Create website database user |
| `DELETE` | `/api/agency-hosting/v1/websites/{website_uid}/databases/{database_name}` | `agencyHostingDeleteWebsiteDatabaseV1` | Delete website database |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}/databases` | `agencyHostingListWebsiteDatabasesV1` | List website databases |
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/databases` | `agencyHostingCreateWebsiteDatabaseV1` | Create website database |

<details><summary><code>agencyHostingDeleteWebsiteDatabaseUserV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `database_name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |
| `database_user_name` | path | `string` | **yes** | Database username as returned by the list databases endpoint. |

</details>

<details><summary><code>agencyHostingCreateWebsiteDatabaseUserV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `database_name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |
| `database_user` | body | `string` | **yes** | Database username to create (alphanumeric and underscores). — min length 3; max length 12 |
| `password` | body | `string` | **yes** | Password for the database user (requires mixed case, letters, and numbers). — min length 8; max length 50 |
| `host` | body | `string` | no | Host the user connects from (IPv4, IPv6, % wildcard, or localhost). Defaults to localhost. — min length 1; max length 40 |

</details>

<details><summary><code>agencyHostingDeleteWebsiteDatabaseV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `database_name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |

</details>

<details><summary><code>agencyHostingListWebsiteDatabasesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>agencyHostingCreateWebsiteDatabaseV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `database_name` | body | `string` | **yes** | Database name to create (alphanumeric characters). — min length 3; max length 30 |
| `database_user` | body | `string` | **yes** | Database username to create alongside the database (alphanumeric characters). — min length 3; max length 12 |
| `password` | body | `string` | **yes** | Password for the database user (requires mixed case, letters, and numbers). — min length 8; max length 50 |

</details>

### Agency Hosting · Datacenters

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/agency-hosting/v1/orders/{order_id}/datacenters` | `agencyHostingListAvailableDatacentersV1` | List available datacenters |

<details><summary><code>agencyHostingListAvailableDatacentersV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | path | `integer` | **yes** | Agency Plan order ID |

</details>

### Agency Hosting · Domains

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/agency-hosting/v1/domains` | `agencyHostingListDomainsV1` | List domains |
| `DELETE` | `/api/agency-hosting/v1/websites/{website_uid}/domains/{domain}` | `agencyHostingUnlinkDomainFromWebsiteV1` | Unlink domain from website |
| `PUT` | `/api/agency-hosting/v1/websites/{website_uid}/domains/{from_domain}` | `agencyHostingChangeWebsiteDomainV1` | Change website domain |
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/domains` | `agencyHostingLinkDomainToWebsiteV1` | Link domain to website |

<details><summary><code>agencyHostingListDomainsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |
| `website_uuids` | query | `array` | no | Filter by website UIDs |

</details>

<details><summary><code>agencyHostingUnlinkDomainFromWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>agencyHostingChangeWebsiteDomainV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `from_domain` | path | `string` | **yes** | Current domain name to change from |
| `domain` | body | `string` | **yes** | New domain to assign to the website. Set to null to revert to the temporary domain. |

</details>

<details><summary><code>agencyHostingLinkDomainToWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `domain` | body | `string` | **yes** | Fully qualified domain name to link to the website |

</details>

### Agency Hosting · Files

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/files/import-archive` | `agencyHostingImportWebsiteFromArchiveV1` | Import website from archive |
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/files/upload-urls` | `agencyHostingGenerateUploadURLV1` | Generate upload URL |

<details><summary><code>agencyHostingImportWebsiteFromArchiveV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `archive_name` | body | `string` | **yes** | Archive filename (e.g., archive.zip). The file must already be uploaded to the website's .h5g/ directory. |

</details>

<details><summary><code>agencyHostingGenerateUploadURLV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

</details>

### Agency Hosting · Metrics

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/agency-hosting/v1/orders/{order_id}/disk-usage-metrics` | `agencyHostingListAgencyPlanOrderDiskUsageMetricsV1` | List Agency Plan order disk usage metrics |
| `GET` | `/api/agency-hosting/v1/orders/{order_id}/resource-usage-metrics` | `agencyHostingListOrderResourceUsageMetricsV1` | List order resource usage metrics |

<details><summary><code>agencyHostingListAgencyPlanOrderDiskUsageMetricsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | path | `integer` | **yes** | Agency Plan order ID |
| `time_frame_days` | query | `integer` | no | Length of the window in days, ending now. Bucket size grows with the window. — one of `1`, `7`, `14`, `30`; default `1` |

</details>

<details><summary><code>agencyHostingListOrderResourceUsageMetricsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | path | `integer` | **yes** | Agency Plan order ID |
| `time_frame_hours` | query | `integer` | no | Length of the window in hours, ending now. Bucket size grows with the window. — one of `1`, `24`, `168`, `336`, `720`; default `24` |

</details>

### Agency Hosting · Orders

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/agency-hosting/v1/orders` | `agencyHostingListOrdersV1` | List orders |

<details><summary><code>agencyHostingListOrdersV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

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

<details><summary><code>agencyHostingListAvailablePHPVersionsForAnOrderV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | path | `integer` | **yes** | Agency Plan order ID |

</details>

<details><summary><code>agencyHostingListPHPExtensionsForAWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

</details>

<details><summary><code>agencyHostingReplaceWebsitePHPExtensionsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `extensions` | body | `array` | **yes** | Extension names, exactly as returned by the extensions endpoint. |

</details>

<details><summary><code>agencyHostingListPHPOptionsForAWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

</details>

<details><summary><code>agencyHostingReplaceWebsitePHPOptionsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `options` | body | `json` | **yes** | Option names and values. Each name must be one of the options returned by the options endpoint, and each value must satisfy that option's allowed_values when it declares them. |

</details>

<details><summary><code>agencyHostingUpdateWebsitePHPVersionV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `version` | body | `string` | **yes** | PHP version to switch the website to, as major.minor. Must be one of the versions returned by the available versions endpoint. |

</details>

<details><summary><code>agencyHostingListAvailablePHPVersionsForAWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

</details>

### Agency Hosting · Website Setups

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/agency-hosting/v1/orders/{order_id}/websites/setups/{setup_uuid}` | `agencyHostingGetWebsiteSetupStatusV1` | Get website setup status |
| `POST` | `/api/agency-hosting/v1/orders/{order_id}/websites/setups` | `agencyHostingCreateANewWebsiteV1` | Create a new website |

<details><summary><code>agencyHostingGetWebsiteSetupStatusV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | path | `integer` | **yes** | Agency Plan order ID |
| `setup_uuid` | path | `string` | **yes** | Website setup UUID |

</details>

<details><summary><code>agencyHostingCreateANewWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | path | `integer` | **yes** | Agency Plan order ID |
| `datacenter_code` | body | `string` | **yes** | Datacenter code where the website should be provisioned. Available codes depend on live capacity and are not a fixed set. |
| `flavor` | body | `string` | **yes** | Setup flavor: a specific WordPress version in the format `wp-<major>.<minor>` or `wp-<major>.<minor>.<patch>` (e.g. `wp-6.8.2`), or `php-fpm` for a plain PHP stack. Generic versions like `wp-latest`… |
| `settings` | body | `json` | **yes** | Website settings |
| `domain` | body | `string` | no | Primary domain to attach to the website. Omit or set to null to get a free auto-generated *.hostingersite.com subdomain instead. |
| `type` | body | `string` | no | Website type — one of `node-static` |
| `wordpress` | body | `json` | no | WordPress installation options |

</details>

### Agency Hosting · Websites

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/agency-hosting/v1/websites/{website_uid}/build-assets` | `agencyHostingBuildWebsiteNodeJSAssetsV1` | Build website NodeJS assets |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}/processes` | `agencyHostingListWebsiteProcessesV1` | List website processes |
| `DELETE` | `/api/agency-hosting/v1/websites/{website_uid}` | `agencyHostingDeleteWebsiteV1` | Delete website |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}` | `agencyHostingGetWebsiteDetailsV1` | Get website details |
| `GET` | `/api/agency-hosting/v1/websites` | `agencyHostingListAgencyPlanWebsitesV1` | List Agency Plan websites |

<details><summary><code>agencyHostingBuildWebsiteNodeJSAssetsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `archive_path` | body | `string` | **yes** | Directory, relative to the website document root, where the uploaded site archive currently lives. Most commonly this is simply `public_html`. |

</details>

<details><summary><code>agencyHostingListWebsiteProcessesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

</details>

<details><summary><code>agencyHostingDeleteWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

</details>

<details><summary><code>agencyHostingGetWebsiteDetailsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

</details>

<details><summary><code>agencyHostingListAgencyPlanWebsitesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |
| `order_ids` | query | `array` | no | Filter by order IDs. Accepts a comma-separated list. |
| `states` | query | `array` | no | Filter by website state. Accepts a comma-separated list. — one of `active`, `locked`, `suspended`, `deleting`, `deleted` |
| `website_types` | query | `array` | no | Filter by detected website type, e.g. wordpress,nodejs. Accepts a comma-separated list. — one of `wordpress`, `builder`, `horizons`, `nodejs`, `other` |
| `domain` | query | `string` | no | Filter by domain name (case-insensitive substring match) |

</details>

### Agency Hosting · WordPress

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `PATCH` | `/api/agency-hosting/v1/websites/{website_uid}/wordpress/settings/version` | `agencyHostingChangeWordPressVersionV1` | Change WordPress version |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}/wordpress/settings/versions` | `agencyHostingListAvailableWordPressVersionsV1` | List available WordPress versions |
| `GET` | `/api/agency-hosting/v1/websites/{website_uid}/wordpress/settings` | `agencyHostingGetWordPressSettingsV1` | Get WordPress settings |

<details><summary><code>agencyHostingChangeWordPressVersionV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |
| `version` | body | `string` | **yes** | Target WordPress core version to install. Must be one of the available versions. |

</details>

<details><summary><code>agencyHostingListAvailableWordPressVersionsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

</details>

<details><summary><code>agencyHostingGetWordPressSettingsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `website_uid` | path | `string` | **yes** | Agency Plan website UID |

</details>

---

## Billing

### Billing · Catalog

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/billing/v1/catalog` | `billingGetCatalogItemListV1` | Get catalog item list |

<details><summary><code>billingGetCatalogItemListV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `category` | query | `string` | no | Filter catalog items by category — one of `DOMAIN`, `VPS`, `EMAIL` |
| `name` | query | `string` | no | Filter catalog items by name. Use `*` for wildcard search, e.g. `.COM*` to find .com domain |

</details>

### Billing · Orders

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/billing/v1/orders` | `billingCreatePurchaseOrderV1` | Create purchase order |

<details><summary><code>billingCreatePurchaseOrderV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `payment_method_id` | body | `integer` | no | Payment method ID, default will be used if not provided |
| `items` | body | `json` | **yes** | Catalog price items to purchase |
| `coupons` | body | `array` | no | Discount coupon codes |

</details>

### Billing · Payment methods

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/billing/v1/payment-methods/{paymentMethodId}` | `billingDeletePaymentMethodV1` | Delete payment method |
| `POST` | `/api/billing/v1/payment-methods/{paymentMethodId}` | `billingSetDefaultPaymentMethodV1` | Set default payment method |
| `GET` | `/api/billing/v1/payment-methods` | `billingGetPaymentMethodListV1` | Get payment method list |

<details><summary><code>billingDeletePaymentMethodV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `paymentMethodId` | path | `integer` | **yes** | Payment method ID |

</details>

<details><summary><code>billingSetDefaultPaymentMethodV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `paymentMethodId` | path | `integer` | **yes** | Payment method ID |

</details>

### Billing · Subscriptions

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/billing/v1/subscriptions/{subscriptionId}/auto-renewal/disable` | `billingDisableAutoRenewalV1` | Disable auto-renewal |
| `PATCH` | `/api/billing/v1/subscriptions/{subscriptionId}/auto-renewal/enable` | `billingEnableAutoRenewalV1` | Enable auto-renewal |
| `POST` | `/api/billing/v1/subscriptions/{subscriptionId}/renew` | `billingRenewSubscriptionV1` | Renew subscription |
| `GET` | `/api/billing/v1/subscriptions` | `billingGetSubscriptionListV1` | Get subscription list |

<details><summary><code>billingDisableAutoRenewalV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `subscriptionId` | path | `string` | **yes** | Subscription ID |

</details>

<details><summary><code>billingEnableAutoRenewalV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `subscriptionId` | path | `string` | **yes** | Subscription ID |

</details>

<details><summary><code>billingRenewSubscriptionV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `subscriptionId` | path | `string` | **yes** | Subscription ID |
| `payment_method_id` | body | `integer` | no | Payment method ID, default will be used if not provided |
| `coupons` | body | `array` | no | Discount coupon codes |

</details>

---

## DNS

### DNS · Snapshot

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/dns/v1/snapshots/{domain}/{snapshotId}/restore` | `dnsRestoreDNSSnapshotV1` | Restore DNS snapshot |
| `GET` | `/api/dns/v1/snapshots/{domain}/{snapshotId}` | `dnsGetDNSSnapshotV1` | Get DNS snapshot |
| `GET` | `/api/dns/v1/snapshots/{domain}` | `dnsGetDNSSnapshotListV1` | Get DNS snapshot list |

<details><summary><code>dnsRestoreDNSSnapshotV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `snapshotId` | path | `integer` | **yes** | Snapshot ID |

</details>

<details><summary><code>dnsGetDNSSnapshotV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `snapshotId` | path | `integer` | **yes** | Snapshot ID |

</details>

<details><summary><code>dnsGetDNSSnapshotListV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

### DNS · Zone

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/dns/v1/zones/{domain}/reset` | `dnsResetDNSRecordsV1` | Reset DNS records |
| `POST` | `/api/dns/v1/zones/{domain}/validate` | `dnsValidateDNSRecordsV1` | Validate DNS records |
| `DELETE` | `/api/dns/v1/zones/{domain}` | `dnsDeleteDNSRecordsV1` | Delete DNS records |
| `GET` | `/api/dns/v1/zones/{domain}` | `dnsGetDNSRecordsV1` | Get DNS records |
| `PUT` | `/api/dns/v1/zones/{domain}` | `dnsUpdateDNSRecordsV1` | Update DNS records |

<details><summary><code>dnsResetDNSRecordsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `sync` | body | `boolean` | no | Determines if operation should be run synchronously — default `true` |
| `reset_email_records` | body | `boolean` | no | Determines if email records should be reset — default `true` |
| `whitelisted_record_types` | body | `array` | no | Specifies which record types to not reset |

</details>

<details><summary><code>dnsValidateDNSRecordsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `overwrite` | body | `boolean` | no | If `true`, resource records (RRs) matching name and type will be deleted and new RRs will be created, otherwise resource records' ttl's are updated and new records are appended. If no matching RRs ar… — default `true` |
| `zone` | body | `json` | **yes** |  |

</details>

<details><summary><code>dnsDeleteDNSRecordsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `filters` | body | `json` | **yes** | Filter records for deletion |

</details>

<details><summary><code>dnsGetDNSRecordsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>dnsUpdateDNSRecordsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `overwrite` | body | `boolean` | no | If `true`, resource records (RRs) matching name and type will be deleted and new RRs will be created, otherwise resource records' ttl's are updated and new records are appended. If no matching RRs ar… — default `true` |
| `zone` | body | `json` | **yes** |  |

</details>

---

## Domain Access Verifier

### Domain Access Verifier · Verifications

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/v2/direct/verifications/active` | `v2GetDomainVerificationsDIRECT` | Get domain verifications |

<details><summary><code>v2GetDomainVerificationsDIRECT</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domains` | body | `array` | **yes** | The list of domains for which to get verification details for. |

</details>

---

## Domains

### Domains · Availability

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/domains/v1/availability/alternatives-from-description` | `domainsSuggestDomainNamesFromADescriptionV1` | Suggest domain names from a description |
| `POST` | `/api/domains/v1/availability/alternatives-from-domain` | `domainsSuggestDomainNamesFromADomainV1` | Suggest domain names from a domain |
| `POST` | `/api/domains/v1/availability` | `domainsCheckDomainAvailabilityV1` | Check domain availability |

<details><summary><code>domainsSuggestDomainNamesFromADescriptionV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `description` | body | `string` | **yes** | Free-text description of the project the domain is needed for — min length 2; max length 1000 |
| `limit` | body | `integer` | **yes** | Amount of domain names to suggest |

</details>

<details><summary><code>domainsSuggestDomainNamesFromADomainV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name to base the suggestions on — min length 1; max length 255 |
| `limit` | body | `integer` | **yes** | Amount of domain names to suggest |

</details>

<details><summary><code>domainsCheckDomainAvailabilityV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name (without TLD) |
| `tlds` | body | `array` | **yes** | TLDs list |
| `with_alternatives` | body | `boolean` | no | Should response include alternatives — default `false` |

</details>

### Domains · Forwarding

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/domains/v1/forwarding/{domain}` | `domainsDeleteDomainForwardingV1` | Delete domain forwarding |
| `GET` | `/api/domains/v1/forwarding/{domain}` | `domainsGetDomainForwardingV1` | Get domain forwarding |
| `PUT` | `/api/domains/v1/forwarding/{domain}` | `domainsUpdateDomainForwardingV1` | Update domain forwarding |
| `POST` | `/api/domains/v1/forwarding` | `domainsCreateDomainForwardingV1` | Create domain forwarding |

<details><summary><code>domainsDeleteDomainForwardingV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsGetDomainForwardingV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsUpdateDomainForwardingV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `redirect_type` | body | `string` | **yes** | Redirect type — one of `301`, `302` |
| `redirect_url` | body | `string` | **yes** | URL to forward domain to |

</details>

<details><summary><code>domainsCreateDomainForwardingV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name |
| `redirect_type` | body | `string` | **yes** | Redirect type — one of `301`, `302` |
| `redirect_url` | body | `string` | **yes** | URL to forward domain to |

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

<details><summary><code>domainsRejectIncomingDomainMoveV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsGetIncomingDomainMoveV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `force_sync` | query | `boolean` | no | Re-check the move against the registry before responding. Only has an effect while the move is in the `activating` status. — default `false` |

</details>

<details><summary><code>domainsAcceptIncomingDomainMoveV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `domain_contacts` | body | `json` | **yes** | WHOIS profiles of the accepting account. Only the contact types required by the TLD are applied, but all four IDs must be provided. |

</details>

<details><summary><code>domainsCancelOutgoingDomainMoveV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsGetOutgoingDomainMoveV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsStartOutgoingDomainMoveV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `new_customer_email` | body | `string` | **yes** | Email address of the Hostinger account receiving the domain |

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

<details><summary><code>domainsGetDomainAuthorizationCodeV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsDisableDomainLockV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsEnableDomainLockV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsUpdateDomainNameserversV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `ns1` | body | `string` | **yes** | First name server |
| `ns2` | body | `string` | **yes** | Second name server |
| `ns3` | body | `string` | no | Third name server |
| `ns4` | body | `string` | no | Fourth name server |

</details>

<details><summary><code>domainsDisablePrivacyProtectionV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsEnablePrivacyProtectionV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsGetDomainRenewalInformationV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsCompleteDomainSetupV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |
| `domain_contacts` | body | `json` | no | Domain contact information |
| `additional_details` | body | `json` | no | Additional registration data, possible values depends on TLD |

</details>

<details><summary><code>domainsGetDomainDetailsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsClaimFreeDomainV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name |
| `domain_contacts` | body | `json` | no | Domain contact information |
| `additional_details` | body | `json` | no | Additional registration data, possible values depends on TLD |

</details>

<details><summary><code>domainsPurchaseNewDomainV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name |
| `item_id` | body | `string` | **yes** | Catalog price item ID |
| `payment_method_id` | body | `integer` | no | Payment method ID, default will be used if not provided |
| `domain_contacts` | body | `json` | no | Domain contact information |
| `additional_details` | body | `json` | no | Additional registration data, possible values depends on TLD |
| `coupons` | body | `array` | no | Discount coupon codes |

</details>

### Domains · Transfer

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/domains/v1/transfers/{domain}` | `domainsGetTransferV1` | Get transfer |
| `POST` | `/api/domains/v1/transfers/claim` | `domainsClaimFreeDomainTransferV1` | Claim free domain transfer |
| `GET` | `/api/domains/v1/transfers` | `domainsGetTransferListV1` | Get transfer list |

<details><summary><code>domainsGetTransferV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsClaimFreeDomainTransferV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name |
| `auth_code` | body | `string` | **yes** | Authorization code from the current registrar |
| `domain_contacts` | body | `json` | no | Domain contact information |
| `should_keep_ns` | body | `boolean` | no | Keep the existing nameservers of the domain — default `true` |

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

<details><summary><code>domainsCancelPendingIRTPVerificationV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsGetPendingIRTPVerificationV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>domainsGetWHOISProfileUsageV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `whoisId` | path | `integer` | **yes** | WHOIS ID |

</details>

<details><summary><code>domainsDeleteWHOISProfileV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `whoisId` | path | `integer` | **yes** | WHOIS ID |

</details>

<details><summary><code>domainsGetWHOISProfileV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `whoisId` | path | `integer` | **yes** | WHOIS ID |

</details>

<details><summary><code>domainsChangeWHOISProfileForDomainV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `new_whois_id` | body | `integer` | **yes** | WHOIS profile ID to assign to the domain |
| `domain` | body | `string` | **yes** | Domain name |
| `change_for` | body | `array` | **yes** | Contact roles to repoint to the new WHOIS profile — one of `owner`, `admin`, `billing`, `tech` |

</details>

<details><summary><code>domainsUnsetDefaultWHOISProfileV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `whoisId` | path | `integer` | **yes** | WHOIS ID |

</details>

<details><summary><code>domainsSetWHOISProfileAsDefaultV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `whoisId` | path | `integer` | **yes** | WHOIS ID |

</details>

<details><summary><code>domainsGetWHOISProfileListV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `tld` | query | `string` | no | Filter by TLD (without leading dot) |

</details>

<details><summary><code>domainsCreateWHOISProfileV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `tld` | body | `string` | **yes** | TLD of the domain (without leading dot) |
| `country` | body | `string` | **yes** | ISO 3166 2-letter country code |
| `entity_type` | body | `string` | **yes** | Legal entity type — one of `individual`, `organization` |
| `tld_details` | body | `json` | no | TLD details |
| `whois_details` | body | `json` | **yes** | WHOIS details |

</details>

---

## Ecommerce

### Ecommerce · Discounts

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/ecommerce/v1/stores/{store_id}/discounts` | `ecommerceListDiscountsV1` | List discounts |
| `POST` | `/api/ecommerce/v1/stores/{store_id}/discounts` | `ecommerceCreateADiscountV1` | Create a discount |

<details><summary><code>ecommerceListDiscountsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to list discounts for. |
| `q` | query | `string` | no | Free-text search over discount code and name. |
| `is_disabled` | query | `string` | no | Filter by disabled state. — one of `true`, `false` |
| `page` | query | `integer` | no | Page number |

</details>

<details><summary><code>ecommerceCreateADiscountV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to create the discount for. |
| `code` | body | `string` | **yes** | The discount code customers enter at checkout. — min length 1; max length 255 |
| `name` | body | `string` | no | A human-friendly discount name. — min length 1; max length 255 |
| `type` | body | `string` | **yes** | The discount type. — one of `percentage`, `fixed`, `free_shipping` |
| `value` | body | `integer` | **yes** | For percentage discounts a whole number 1-100; for fixed discounts an amount in the smallest currency unit (e.g. $10 is 1000). Ignored for free_shipping. |
| `allocation` | body | `string` | no | Whether the discount applies to the cart total or to each eligible item. — one of `total`, `item` |
| `starts_at` | body | `string` | no | When the discount becomes active. A bare date (2026-11-27) anchors to time_zone. Defaults to now when omitted. |
| `ends_at` | body | `string` | no | When the discount expires. A bare date runs to the end of that day in time_zone. Never expires when omitted. |
| `usage_limit` | body | `integer` | no | Maximum number of times the discount can be redeemed. |
| `min_cart_value` | body | `integer` | no | Minimum cart value in the smallest currency unit required for the discount to apply. |
| `time_zone` | body | `string` | no | IANA time zone used to interpret starts_at and ends_at. |

</details>

### Ecommerce · Miscellaneous

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/ecommerce/v1/miscellaneous/custom-storefront-instructions` | `ecommerceGetCustomStorefrontSetupInstructionsV1` | Get custom storefront setup instructions |

### Ecommerce · Orders

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/ecommerce/v1/stores/{store_id}/orders/{order_id}/cancel` | `ecommerceCancelAnOrderV1` | Cancel an order |
| `POST` | `/api/ecommerce/v1/stores/{store_id}/orders/{order_id}/fulfill` | `ecommerceFulfilAnOrderV1` | Fulfil an order |
| `GET` | `/api/ecommerce/v1/stores/{store_id}/orders/{order_id}` | `ecommerceRetrieveAnOrderV1` | Retrieve an order |
| `GET` | `/api/ecommerce/v1/stores/{store_id}/orders` | `ecommerceListStoreOrdersV1` | List store orders |

<details><summary><code>ecommerceCancelAnOrderV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the order. |
| `order_id` | path | `string` | **yes** | The ID of the order to cancel. |
| `notify_customer` | body | `boolean` | no | Whether to email the customer about the cancellation. Defaults to true. |

</details>

<details><summary><code>ecommerceFulfilAnOrderV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the order. |
| `order_id` | path | `string` | **yes** | The ID of the order to fulfil. |
| `items` | body | `json` | no | Line items to fulfil. Omit to fulfil every remaining unfulfilled item. |
| `tracking_number` | body | `string` | no | Carrier tracking number for the shipment. — max length 255 |
| `tracking_url` | body | `string` | no | Public tracking URL for the shipment. Requires tracking_number. — max length 2048 |
| `notify_customer` | body | `boolean` | no | Whether to email the customer about the fulfilment. Defaults to true. |

</details>

<details><summary><code>ecommerceRetrieveAnOrderV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the order. |
| `order_id` | path | `string` | **yes** | The ID of the order to retrieve. |

</details>

<details><summary><code>ecommerceListStoreOrdersV1</code> — parameters</summary>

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

</details>

### Ecommerce · Payments

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/ecommerce/v1/stores/{store_id}/payment-methods/manual` | `ecommerceEnableManualPaymentMethodV1` | Enable manual payment method |
| `POST` | `/api/ecommerce/v1/stores/{store_id}/payment-providers/{provider_id}/connect-link` | `ecommerceCreateAPaymentProviderConnectLinkV1` | Create a payment provider connect link |
| `GET` | `/api/ecommerce/v1/stores/{store_id}/payment-providers` | `ecommerceListStorePaymentProvidersV1` | List store payment providers |

<details><summary><code>ecommerceEnableManualPaymentMethodV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to enable manual payment for. |
| `title` | body | `string` | no | Optional display name shown to customers at checkout. — max length 255 |

</details>

<details><summary><code>ecommerceCreateAPaymentProviderConnectLinkV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to connect the payment provider to. |
| `provider_id` | path | `string` | **yes** | The ID of the payment gateway to connect, e.g. stripe. |

</details>

<details><summary><code>ecommerceListStorePaymentProvidersV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to list payment providers for. |
| `include_currency_unsupported` | query | `boolean` | no | Include gateways that do not support the store currency in the available list. |

</details>

### Ecommerce · Product variants

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/ecommerce/v1/stores/{store_id}/products/{product_id}/variants/{variant_id}` | `ecommerceDeleteAProductVariantV1` | Delete a product variant |
| `PATCH` | `/api/ecommerce/v1/stores/{store_id}/products/{product_id}/variants/batch` | `ecommerceUpdateProductVariantsInBatchV1` | Update product variants in batch |
| `GET` | `/api/ecommerce/v1/stores/{store_id}/products/{product_id}/variants` | `ecommerceListProductVariantsV1` | List product variants |
| `POST` | `/api/ecommerce/v1/stores/{store_id}/products/{product_id}/variants` | `ecommerceCreateAProductVariantV1` | Create a product variant |

<details><summary><code>ecommerceDeleteAProductVariantV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the product. |
| `product_id` | path | `string` | **yes** | The ID of the product that owns the variant. |
| `variant_id` | path | `string` | **yes** | The ID of the variant to delete. |

</details>

<details><summary><code>ecommerceUpdateProductVariantsInBatchV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the product. |
| `product_id` | path | `string` | **yes** | The ID of the product whose variants are being updated. |
| `variants` | body | `json` | **yes** | Variants to update in place by id, up to 100. Variants omitted from the list are left untouched. |

</details>

<details><summary><code>ecommerceListProductVariantsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the product. |
| `product_id` | path | `string` | **yes** | The ID of the product to list variants for. |
| `page` | query | `integer` | no | Page number |

</details>

<details><summary><code>ecommerceCreateAProductVariantV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the product. |
| `product_id` | path | `string` | **yes** | The ID of the product to add the variant to. |
| `title` | body | `string` | no | The variant title. Defaults to the option values joined with ' / ' (e.g. 'Red / L'). — max length 255 |
| `sku` | body | `string` | no | The variant SKU. — max length 255 |
| `options` | body | `json` | **yes** | Option name/value pairs that distinguish this variant, e.g. [{name: Size, value: M}]. Options missing from the product are created; provide a value for every option the product already has. |
| `prices` | body | `json` | no | Prices per currency. Amounts are integers in the smallest currency unit. A free item is amount: 0. |
| `inventory_quantity` | body | `integer` | no | Units in stock. Defaults to 0. |
| `manage_inventory` | body | `boolean` | no | Whether stock is tracked for this variant. Defaults to false. |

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

<details><summary><code>ecommerceCreateAProductImageUploadURLV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store the product belongs to. |
| `product_id` | path | `string` | **yes** | The ID of the product the image will be attached to. |

</details>

<details><summary><code>ecommerceUploadAndAttachAProductImageV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store the product belongs to. |
| `product_id` | path | `string` | **yes** | The ID of the product to attach the image to. |
| `image_url` | body | `string` | no | Publicly reachable URL of a raster image (JPEG, PNG, GIF or WebP), maximum 15MB. Fetching the image requires HTTPS on port 443 without embedded credentials. At most one redirect is allowed; its desti… — max length 2048 |
| `object_name` | body | `string` | no | Key returned by the upload-url endpoint. Provide this instead of image_url to attach an uploaded image. — max length 1024 |
| `is_thumbnail` | body | `boolean` | no | When true, the image becomes the product's thumbnail (primary image). When omitted, it becomes the thumbnail only if the product does not have one yet. |

</details>

<details><summary><code>ecommerceDeleteAProductV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the product. |
| `product_id` | path | `string` | **yes** | The ID of the product to delete. |

</details>

<details><summary><code>ecommerceUpdateAProductV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the product. |
| `product_id` | path | `string` | **yes** | The ID of the product to update. |
| `name` | body | `string` | no | The product name. — max length 255 |
| `description` | body | `string` | no | The product description. — max length 5000 |
| `status` | body | `string` | no | Set "published" to make the product buyable, "draft" to hide it, or "archived" to retire it. — one of `draft`, `published`, `archived` |

</details>

<details><summary><code>ecommerceCreateDigitalProductV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to create the product in. |
| `name` | body | `string` | **yes** | The product name. — max length 255 |
| `price` | body | `integer` | **yes** | Price in the smallest currency unit (e.g. cents). Must be positive. |
| `description` | body | `string` | no | The product description. — max length 5000 |
| `currency` | body | `string` | no | ISO 4217 currency code. Defaults to the store's default currency when omitted. — min length 3; max length 3 |
| `download_url` | body | `string` | no | Optional external download link delivered to the customer after purchase. — max length 2048 |

</details>

<details><summary><code>ecommerceCreatePhysicalProductV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to create the product in. |
| `name` | body | `string` | **yes** | The product name. — max length 255 |
| `price` | body | `integer` | **yes** | Price in the smallest currency unit (e.g. cents). Must be positive. |
| `description` | body | `string` | no | The product description. — max length 5000 |
| `currency` | body | `string` | no | ISO 4217 currency code. Defaults to the store's default currency when omitted. — min length 3; max length 3 |

</details>

<details><summary><code>ecommerceListProductsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to list products for. |
| `product_ids` | query | `array` | no | Restrict to these product ids. Doubles as a single-product lookup. Up to 200 ids. |
| `status` | query | `array` | no | Product statuses to include. — one of `draft`, `proposed`, `published`, `rejected`, `archived` |
| `q` | query | `string` | no | Free-text search over product title and SKU. |
| `include` | query | `array` | no | Opt-in heavy data: "variants" embeds each product's variants; "media" embeds its media. — one of `variants`, `media` |
| `page` | query | `integer` | no | Page number |

</details>

### Ecommerce · Sales channels

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `PATCH` | `/api/ecommerce/v1/stores/{store_id}/sales-channels/{sales_channel_id}` | `ecommerceUpdateSalesChannelV1` | Update sales channel |
| `GET` | `/api/ecommerce/v1/stores/{store_id}/sales-channels` | `ecommerceListSalesChannelsV1` | List sales channels |
| `POST` | `/api/ecommerce/v1/stores/{store_id}/sales-channels` | `ecommerceCreateASalesChannelV1` | Create a sales channel |

<details><summary><code>ecommerceUpdateSalesChannelV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store that owns the sales channel. |
| `sales_channel_id` | path | `string` | **yes** | The ID of the sales channel to update. |
| `name` | body | `string` | no | Merchant-facing custom name shown in the sales channels list. Pass null to clear it. — max length 100 |
| `url` | body | `string` | no | Public address where the custom sales channel lives. Pass null to clear it. — max length 2048 |

</details>

<details><summary><code>ecommerceListSalesChannelsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to list sales channels for. |

</details>

<details><summary><code>ecommerceCreateASalesChannelV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to create the sales channel for. |
| `type` | body | `string` | **yes** | Sales channel type. "custom" is a headless channel: it requires a name and takes an optional public url. "quick-link" is a one-page store whose handle is auto-generated; it supports neither name nor… — one of `custom`, `quick-link` |
| `name` | body | `string` | no | Merchant-facing custom name. Required for custom channels; not supported for quick-link. — max length 100 |
| `url` | body | `string` | no | Optional public url for the channel. Custom channels only; not supported for quick-link. — max length 2048 |

</details>

### Ecommerce · Shipping

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/ecommerce/v1/stores/{store_id}/shipping` | `ecommerceSetStoreShippingV1` | Set store shipping |

<details><summary><code>ecommerceSetStoreShippingV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to configure shipping for. |
| `price` | body | `integer` | **yes** | Flat shipping rate in the smallest currency unit (e.g. cents). Use 0 for free shipping. |

</details>

### Ecommerce · Stores

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/ecommerce/v1/stores/{store_id}/metadata` | `ecommerceGetStoreMetadataV1` | Get store metadata |
| `DELETE` | `/api/ecommerce/v1/stores/{store_id}` | `ecommerceDeleteStoreV1` | Delete store |
| `GET` | `/api/ecommerce/v1/stores` | `ecommerceGetStoresV1` | Get stores |
| `POST` | `/api/ecommerce/v1/stores` | `ecommerceCreateStoreV1` | Create store |

<details><summary><code>ecommerceGetStoreMetadataV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to read metadata for. |

</details>

<details><summary><code>ecommerceDeleteStoreV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `store_id` | path | `string` | **yes** | The ID of the store to delete. |

</details>

<details><summary><code>ecommerceGetStoresV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |

</details>

<details><summary><code>ecommerceCreateStoreV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `name` | body | `string` | no | max length 255 |
| `country_code` | body | `string` | no | ISO 3166-1 alpha-2 country code. — min length 2; max length 2 |
| `company_email` | body | `string` | no |  |
| `company_name` | body | `string` | no |  |
| `language` | body | `string` | no | ISO 639-1 language code. — min length 2; max length 2 |
| `sales_channel` | body | `json` | no |  |

</details>

---

## Horizons

### Horizons · Websites

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/horizons/v1/websites/{websiteId}/clone` | `horizonsCloneWebsiteV1` | Clone website |
| `POST` | `/api/horizons/v1/websites/{websiteId}/messages` | `horizonsEditWebsiteV1` | Edit website |
| `POST` | `/api/horizons/v1/websites/{websiteId}/publish` | `horizonsPublishWebsiteV1` | Publish website |
| `GET` | `/api/horizons/v1/websites/{websiteId}` | `horizonsGetWebsiteV1` | Get website |
| `GET` | `/api/horizons/v1/websites` | `horizonsGetWebsiteListV1` | Get website list |
| `POST` | `/api/horizons/v1/websites` | `horizonsCreateWebsiteV1` | Create website |

<details><summary><code>horizonsCloneWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `websiteId` | path | `string` | **yes** | The website ID |

</details>

<details><summary><code>horizonsEditWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `websiteId` | path | `string` | **yes** | The website ID |
| `message` | body | `json` | **yes** |  |

</details>

<details><summary><code>horizonsPublishWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `websiteId` | path | `string` | **yes** | The website ID |

</details>

<details><summary><code>horizonsGetWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `websiteId` | path | `string` | **yes** | The website ID |

</details>

<details><summary><code>horizonsCreateWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `message` | body | `json` | **yes** |  |

</details>

---

## Hosting

### Hosting · Cache

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/hosting/v1/accounts/{username}/websites/{domain}/cache/clear` | `hostingClearWebsiteCacheV1` | Clear website cache |
| `PATCH` | `/api/hosting/v1/accounts/{username}/websites/{domain}/cache/toggle` | `hostingToggleWebsiteCacheV1` | Toggle website cache |
| `PATCH` | `/api/hosting/v1/accounts/{username}/websites/{domain}/cacheless-mode/toggle` | `hostingToggleCachelessModeV1` | Toggle cacheless mode |

<details><summary><code>hostingClearWebsiteCacheV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `directory` | query | `string` | no | Directory of the website installation to clear, relative to the website root. Defaults to the website root. |

</details>

<details><summary><code>hostingToggleWebsiteCacheV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `enabled` | body | `boolean` | **yes** | Turn server-side caching on (true) or off (false) for the website. |

</details>

<details><summary><code>hostingToggleCachelessModeV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `enabled` | body | `boolean` | **yes** | Turn development (cacheless) mode on (true) or off (false) for the website. |

</details>

### Hosting · Cron Jobs

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/cron-jobs/{uid}/output` | `hostingGetCronJobOutputV1` | Get cron job output |
| `DELETE` | `/api/hosting/v1/accounts/{username}/cron-jobs/{uid}` | `hostingDeleteAccountCronJobV1` | Delete account cron job |
| `GET` | `/api/hosting/v1/accounts/{username}/cron-jobs` | `hostingListAccountCronJobsV1` | List account cron jobs |
| `POST` | `/api/hosting/v1/accounts/{username}/cron-jobs` | `hostingCreateAccountCronJobV1` | Create account cron job |

<details><summary><code>hostingGetCronJobOutputV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `uid` | path | `string` | **yes** | Unique identifier of the cron job as returned by the list cron jobs endpoint. |

</details>

<details><summary><code>hostingDeleteAccountCronJobV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `uid` | path | `string` | **yes** | Unique identifier of the cron job as returned by the list cron jobs endpoint. |

</details>

<details><summary><code>hostingListAccountCronJobsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |

</details>

<details><summary><code>hostingCreateAccountCronJobV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `time` | body | `string` | **yes** | Cron schedule expression (for example "0 2 * * *" runs daily at 02:00). |
| `command` | body | `string` | **yes** | Command to execute on the schedule. |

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

<details><summary><code>hostingChangeDatabasePasswordV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |
| `password` | body | `string` | **yes** | New database user password. |

</details>

<details><summary><code>hostingGetPhpMyAdminLinkV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |

</details>

<details><summary><code>hostingDeleteDatabaseRemoteConnectionV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |
| `ip` | query | `string` | **yes** | Remote host to revoke: the IPv4/IPv6 address, or "%", exactly as returned by the list remote connections endpoint. |

</details>

<details><summary><code>hostingCreateDatabaseRemoteConnectionV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |
| `ip` | body | `string` | **yes** | Remote host to allow: an IPv4/IPv6 address, or "%" for any host. |

</details>

<details><summary><code>hostingRepairDatabaseV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |

</details>

<details><summary><code>hostingDeleteAccountDatabaseV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `name` | path | `string` | **yes** | Full database name as returned by the list databases endpoint. |

</details>

<details><summary><code>hostingListDatabaseRemoteConnectionsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | query | `string` | no | Filter remote connections by the domain the database is assigned to. Rules for databases not assigned to any domain are always included. |

</details>

<details><summary><code>hostingListAccountDatabasesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |
| `domain` | query | `string` | no | Filter by domain name (case-insensitive substring match) |
| `is_assigned` | query | `boolean` | no | When used with domain, return only databases assigned to that domain. |
| `search` | query | `string` | no | Search databases by name, user, or creation date. — max length 512 |

</details>

<details><summary><code>hostingCreateAccountDatabaseV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `name` | body | `string` | **yes** | Database name. If the account username prefix is omitted, it is added automatically. |
| `user` | body | `string` | **yes** | Database user. If the account username prefix is omitted, it is added automatically. |
| `password` | body | `string` | **yes** | Database user password. |
| `website_domain` | body | `string` | **yes** | Website domain assigned to the database. |

</details>

### Hosting · Datacenters

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/datacenters` | `hostingListAvailableDatacentersV1` | List available datacenters |

<details><summary><code>hostingListAvailableDatacentersV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | query | `integer` | **yes** | Order ID |

</details>

### Hosting · Domains

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/hosting/v1/accounts/{username}/websites/{domain}/parked-domains/{parkedDomain}` | `hostingDeleteWebsiteParkedDomainV1` | Delete website parked domain |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/parked-domains` | `hostingListWebsiteParkedDomainsV1` | List website parked domains |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/parked-domains` | `hostingCreateWebsiteParkedDomainV1` | Create website parked domain |
| `DELETE` | `/api/hosting/v1/accounts/{username}/websites/{domain}/subdomains/{subdomain}` | `hostingDeleteWebsiteSubdomainV1` | Delete website subdomain |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/subdomains` | `hostingListWebsiteSubdomainsV1` | List website subdomains |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/subdomains` | `hostingCreateWebsiteSubdomainV1` | Create website subdomain |
| `POST` | `/api/hosting/v1/domains/free-subdomains` | `hostingGenerateAFreeSubdomainV1` | Generate a free subdomain |
| `POST` | `/api/hosting/v1/domains/verify-ownership` | `hostingVerifyDomainOwnershipV1` | Verify domain ownership |

<details><summary><code>hostingDeleteWebsiteParkedDomainV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `parkedDomain` | path | `string` | **yes** |  |

</details>

<details><summary><code>hostingListWebsiteParkedDomainsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>hostingCreateWebsiteParkedDomainV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `parked_domain` | body | `string` | **yes** | Domain name or IP address to park on the selected website |

</details>

<details><summary><code>hostingDeleteWebsiteSubdomainV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `subdomain` | path | `string` | **yes** |  |

</details>

<details><summary><code>hostingListWebsiteSubdomainsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>hostingCreateWebsiteSubdomainV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `subdomain` | body | `string` | **yes** | Subdomain prefix to create under the selected website |
| `directory` | body | `string` | no | Directory name for the subdomain relative to the website root |
| `is_using_public_directory` | body | `boolean` | no | Use the website public directory as the subdomain root directory |

</details>

<details><summary><code>hostingVerifyDomainOwnershipV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain to verify ownership for |

</details>

### Hosting · Files

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/domains/{domain}/files/content` | `hostingGetWebsiteFileContentV1` | Get website file content |
| `GET` | `/api/hosting/v1/accounts/{username}/domains/{domain}/files` | `hostingListWebsiteFilesAndDirectoriesV1` | List website files and directories |
| `POST` | `/api/hosting/v1/files/upload-urls` | `hostingGenerateUploadURLV1` | Generate upload URL |

<details><summary><code>hostingGetWebsiteFileContentV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `path` | query | `string` | **yes** | File path, relative to the document root. |
| `from_line` | query | `integer` | no | Line offset to start reading from. — default `0` |
| `max_lines` | query | `integer` | no | Max number of lines to return. — default `5000` |

</details>

<details><summary><code>hostingListWebsiteFilesAndDirectoriesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `directory` | query | `string` | no | Directory path to check — default `""` |
| `max_depth` | query | `integer` | no | How many directory levels deep to recurse. — default `5` |
| `max_items` | query | `integer` | no | Max number of entries to return in this page. — default `1000` |
| `offset` | query | `integer` | no | Number of entries to skip. Page with offset + item count until reaching total_items. — default `0` |
| `file_types` | query | `array` | no | Filter by entry type, e.g. file,directory. Omit for all types. — one of `file`, `directory`, `symlink`, `other` |

</details>

<details><summary><code>hostingGenerateUploadURLV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | body | `string` | **yes** | Account username |
| `domain` | body | `string` | **yes** | Website domain |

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
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds/settings` | `hostingGetNodeJsBuildSettingsV1` | Get Node.js build settings |
| `PUT` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds/settings` | `hostingUpdateNodeJsBuildSettingsV1` | Update Node.js build settings |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds` | `hostingListNodeJSBuildsV1` | List NodeJS builds |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/builds` | `hostingStartNodeJsBuildV1` | Start Node.js build |
| `DELETE` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/runtime-logs` | `hostingClearNodeJsRuntimeLogsV1` | Clear Node.js runtime logs |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/runtime-logs` | `hostingGetNodeJsRuntimeLogsV1` | Get Node.js runtime logs |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/server/restart` | `hostingRestartNodeJsApplicationV1` | Restart Node.js application |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/vulnerabilities/patch` | `hostingPatchNodeJsVulnerabilitiesV1` | Patch Node.js vulnerabilities |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/nodejs/vulnerabilities` | `hostingListNodeJsVulnerabilitiesV1` | List Node.js vulnerabilities |

<details><summary><code>hostingAnalyseFailedNodeJsBuildV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `uuid` | path | `string` | **yes** | Build UUID |

</details>

<details><summary><code>hostingGetNodeJSBuildLogsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `uuid` | path | `string` | **yes** | Build UUID |
| `from_line` | query | `integer` | no | Line from which to start retrieving logs — default `0` |

</details>

<details><summary><code>hostingGetNodeJsBuildDetailsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `uuid` | path | `string` | **yes** | Build UUID |

</details>

<details><summary><code>hostingListNodeJsEnvironmentVariablesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>hostingReplaceNodeJsEnvironmentVariablesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `env_vars` | body | `json` | **yes** | Environment variables to set. This is the full desired set: any variable not in this list is deleted, and an empty array deletes every variable. |

</details>

<details><summary><code>hostingGetNodeJsBuildSettingsFromArchiveV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `archive_path` | query | `string` | **yes** | The path to the archive file relative to the document root of the vhost |

</details>

<details><summary><code>hostingGetNodeJsBuildSettingsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>hostingUpdateNodeJsBuildSettingsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `node_version` | body | `integer` | **yes** | Node.js major version — one of `18`, `20`, `22`, `24` |
| `app_type` | body | `string` | no | Node.js application framework. Set it explicitly when auto-detection picked the wrong one. — one of `create-react-app`, `gatsby`, `vite`, `angular`, `react`, `vue`, `parcel`, `next`, `nuxt`, `nest`, `express`, `fastify`, `astro`, `svelte`, `svelte-kit`, `hono`, `react-router`, `nitro`, `other` |
| `root_directory` | body | `string` | no | Application root directory (where package.json is located) relative to public_html. Omit it, or send ".", for public_html itself. — min length 1; max length 200 |
| `output_directory` | body | `string` | no | Build output directory relative to the root directory — min length 1; max length 200 |
| `build_script` | body | `string` | no | The package.json script that builds the application — min length 1; max length 64 |
| `entry_file` | body | `string` | no | The main entry point file for the application (required for express, fastify, nest, nuxt and hono app types) — min length 1; max length 200 |
| `package_manager` | body | `string` | no | Package manager used to install dependencies — one of `npm`, `yarn`, `pnpm`; min length 1; max length 20 |

</details>

<details><summary><code>hostingListNodeJSBuildsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |
| `states` | query | `array` | no | Build states to filter by — one of `pending`, `running`, `completed`, `failed` |

</details>

<details><summary><code>hostingStartNodeJsBuildV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `node_version` | body | `integer` | **yes** | Node.js version — one of `18`, `20`, `22`, `24` |
| `app_type` | body | `string` | **yes** | Node.js application type — one of `create-react-app`, `gatsby`, `vite`, `angular`, `react`, `vue`, `parcel`, `next`, `nuxt`, `nest`, `express`, `fastify`, `astro`, `svelte`, `svelte-kit`, `hono`, `react-router`, `nitro`, `other` |
| `root_directory` | body | `string` | **yes** | Application root directory (where package.json is located) relative to public_html — min length 1; max length 200 |
| `output_directory` | body | `string` | **yes** | Build output directory relative to the root directory — min length 1; max length 200 |
| `build_script` | body | `string` | **yes** | Build script that will be ran to build the application — min length 1; max length 64 |
| `entry_file` | body | `string` | no | The main entry point file for the application — min length 1; max length 200 |
| `package_manager` | body | `string` | no | Package manager — one of `npm`, `yarn`, `pnpm`; min length 1; max length 20 |
| `source_type` | body | `string` | **yes** | The source type of the files — one of `archive` |
| `source_options` | body | `json` | **yes** | Source-specific options |

</details>

<details><summary><code>hostingClearNodeJsRuntimeLogsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>hostingGetNodeJsRuntimeLogsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `period` | query | `string` | no | Time window for the first fetch. Required when `from_line` is not sent. — one of `1h`, `1d`, `1w`, `1m` |
| `from_line` | query | `integer` | no | 1-based line of the log file to start from. For polling send `total_lines + 1` from the previous response. Cannot be combined with `period`. |
| `limit` | query | `integer` | no | Maximum number of log entries to return. When more entries match, the newest are kept. — default `1000` |
| `levels` | query | `array` | no | Return only entries with these log levels, sent as a comma-separated list, e.g. ERROR,WARN. Matching runs on the raw log line, so entries written with numeric levels (for example by pino) are exclude… — one of `LOG`, `ERROR`, `WARN`, `INFO`, `DEBUG`, `TRACE` |

</details>

<details><summary><code>hostingRestartNodeJsApplicationV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>hostingPatchNodeJsVulnerabilitiesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `vulnerability_ids` | body | `array` | **yes** | List of vulnerability IDs to patch, as returned by the list vulnerabilities endpoint. |

</details>

<details><summary><code>hostingListNodeJsVulnerabilitiesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `severities` | query | `array` | no | Severities to filter by — one of `low`, `moderate`, `high`, `critical`, `unknown` |

</details>

### Hosting · Orders

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/orders` | `hostingListOrdersV1` | List orders |

<details><summary><code>hostingListOrdersV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |
| `statuses` | query | `array` | no | Filter by order statuses — one of `active`, `deleting`, `deleted`, `suspended` |
| `order_ids` | query | `array` | no | Filter by specific order IDs |

</details>

### Hosting · PHP

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/php/details` | `hostingGetPHPDetailsV1` | Get PHP details |
| `PATCH` | `/api/hosting/v1/accounts/{username}/websites/{domain}/php/extensions/reset` | `hostingResetPHPExtensionsV1` | Reset PHP extensions |
| `PATCH` | `/api/hosting/v1/accounts/{username}/websites/{domain}/php/extensions` | `hostingUpdatePHPExtensionsV1` | Update PHP extensions |
| `PATCH` | `/api/hosting/v1/accounts/{username}/websites/{domain}/php/options` | `hostingUpdatePHPOptionsV1` | Update PHP options |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/php/php-info` | `hostingGetPHPInfoV1` | Get PHP info |
| `PATCH` | `/api/hosting/v1/accounts/{username}/websites/{domain}/php/version` | `hostingUpdatePHPVersionV1` | Update PHP version |

<details><summary><code>hostingGetPHPDetailsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>hostingResetPHPExtensionsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>hostingUpdatePHPExtensionsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `enable` | body | `array` | no | PHP extensions to enable. |
| `disable` | body | `array` | no | PHP extensions to disable. |

</details>

<details><summary><code>hostingUpdatePHPOptionsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `options` | body | `json` | **yes** | Map of PHP options to update, keyed by option name. Only include options you want to change. |

</details>

<details><summary><code>hostingGetPHPInfoV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>hostingUpdatePHPVersionV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `version` | body | `string` | **yes** | PHP version to switch the website to. |

</details>

### Hosting · Redirects

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/hosting/v1/accounts/{username}/websites/{domain}/redirects` | `hostingDeleteWebsiteRedirectV1` | Delete website redirect |
| `GET` | `/api/hosting/v1/accounts/{username}/websites/{domain}/redirects` | `hostingListWebsiteRedirectsV1` | List website redirects |
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/redirects` | `hostingCreateWebsiteRedirectV1` | Create website redirect |

<details><summary><code>hostingDeleteWebsiteRedirectV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `from` | query | `string` | **yes** | Source URL returned by the list redirects endpoint. — max length 255 |

</details>

<details><summary><code>hostingListWebsiteRedirectsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>hostingCreateWebsiteRedirectV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `from` | body | `string` | **yes** | Source URL on the selected website — max length 255 |
| `to` | body | `string` | **yes** | Destination URL or IP address — max length 255 |

</details>

### Hosting · Websites

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/deploy` | `hostingDeployStaticSiteArchiveV1` | Deploy static site archive |
| `DELETE` | `/api/hosting/v1/websites/{domain}` | `hostingDeleteWebsiteV1` | Delete website |
| `GET` | `/api/hosting/v1/websites` | `hostingListWebsitesV1` | List websites |
| `POST` | `/api/hosting/v1/websites` | `hostingCreateWebsiteV1` | Create website |

<details><summary><code>hostingDeployStaticSiteArchiveV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `archive_path` | body | `string` | **yes** | Relative path to the archive file from website root directory |

</details>

<details><summary><code>hostingDeleteWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | path | `string` | **yes** | Domain name |

</details>

<details><summary><code>hostingListWebsitesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |
| `username` | query | `string` | no | Filter by specific username |
| `order_id` | query | `integer` | no | Order ID |
| `is_enabled` | query | `boolean` | no | Filter by enabled status |
| `domain` | query | `string` | no | Filter by domain name (case-insensitive substring match) |
| `website_types` | query | `array` | no | Filter by detected website type, e.g. wordpress,nodejs. Accepts a comma-separated list. — one of `wordpress`, `builder`, `horizons`, `nodejs`, `other` |

</details>

<details><summary><code>hostingCreateWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | body | `string` | **yes** | Domain name for the website. Cannot start with "www." |
| `order_id` | body | `integer` | **yes** | ID of the associated order |
| `datacenter_code` | body | `string` | no | Datacenter code. This parameter is required when creating the first website on a new hosting plan. |

</details>

---

## Mail

### Mail · Aliases

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/mail/v1/aliases/{aliasId}` | `mailDeleteAliasV1` | Delete alias |
| `POST` | `/api/mail/v1/mailboxes/{mailboxId}/aliases` | `mailCreateAliasV1` | Create alias |
| `GET` | `/api/mail/v1/orders/{orderId}/aliases` | `mailListAliasesV1` | List aliases |

<details><summary><code>mailDeleteAliasV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `aliasId` | path | `string` | **yes** | Alias resource ID |

</details>

<details><summary><code>mailCreateAliasV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `mailboxId` | path | `string` | **yes** | Mailbox resource ID |
| `local_part` | body | `string` | **yes** | Local part of the alias address (the part before the @). The domain is taken from the mailbox. Case-insensitive and stored lowercase; must start and end with a letter or digit; single dots, underscor… — max length 50 |

</details>

<details><summary><code>mailListAliasesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

### Mail · API Tokens

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/mail/v1/api-tokens/{tokenId}` | `mailRevokeAPITokenV1` | Revoke API token |
| `GET` | `/api/mail/v1/api-tokens` | `mailListAPITokensV1` | List API tokens |
| `POST` | `/api/mail/v1/orders/{orderId}/api-tokens` | `mailCreateAPITokenV1` | Create API token |

<details><summary><code>mailRevokeAPITokenV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `tokenId` | path | `string` | **yes** | API token ID (returned when the token was created) |

</details>

<details><summary><code>mailListAPITokensV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | query | `string` | no | Filter tokens by order resource ID. Single value or comma-separated list. |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>mailCreateAPITokenV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `name` | body | `string` | **yes** | Human-readable label for this token — max length 255 |
| `scope` | body | `json` | **yes** | Mailbox scope this token can access |

</details>

### Mail · Autoreplies

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/mail/v1/autoreplies/{autoreplyId}` | `mailDeleteAutoreplyV1` | Delete autoreply |
| `PUT` | `/api/mail/v1/autoreplies/{autoreplyId}` | `mailUpdateAutoreplyV1` | Update autoreply |
| `POST` | `/api/mail/v1/mailboxes/{mailboxId}/autoreplies` | `mailCreateAutoreplyV1` | Create autoreply |
| `GET` | `/api/mail/v1/orders/{orderId}/autoreplies` | `mailListAutorepliesV1` | List autoreplies |

<details><summary><code>mailDeleteAutoreplyV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `autoreplyId` | path | `string` | **yes** | Autoreply resource ID |

</details>

<details><summary><code>mailUpdateAutoreplyV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `autoreplyId` | path | `string` | **yes** | Autoreply resource ID |
| `subject` | body | `string` | **yes** | Subject of the automatic reply |
| `body` | body | `string` | **yes** | Body of the automatic reply |
| `display_name` | body | `string` | no | Sender display name used for the reply — max length 255 |
| `starts_at` | body | `string` | no | When the autoreply becomes active. Defaults to now. |
| `ends_at` | body | `string` | no | When the autoreply stops. Omit for an indefinite autoreply. |

</details>

<details><summary><code>mailCreateAutoreplyV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `mailboxId` | path | `string` | **yes** | Mailbox resource ID |
| `subject` | body | `string` | **yes** | Subject of the automatic reply |
| `body` | body | `string` | **yes** | Body of the automatic reply |
| `display_name` | body | `string` | no | Sender display name used for the reply — max length 255 |
| `starts_at` | body | `string` | no | When the autoreply becomes active. Defaults to now. |
| `ends_at` | body | `string` | no | When the autoreply stops. Omit for an indefinite autoreply. |

</details>

<details><summary><code>mailListAutorepliesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

### Mail · Catchalls

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/mail/v1/catchalls/{catchallId}/confirmation/resend` | `mailResendCatchAllConfirmationV1` | Resend catch-all confirmation |
| `DELETE` | `/api/mail/v1/catchalls/{catchallId}` | `mailDeleteCatchAllV1` | Delete catch-all |
| `POST` | `/api/mail/v1/mailboxes/{mailboxId}/catchalls` | `mailCreateCatchAllV1` | Create catch-all |
| `GET` | `/api/mail/v1/orders/{orderId}/catchalls` | `mailListCatchAllsV1` | List catch-alls |

<details><summary><code>mailResendCatchAllConfirmationV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `catchallId` | path | `string` | **yes** | Catch-all resource ID |

</details>

<details><summary><code>mailDeleteCatchAllV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `catchallId` | path | `string` | **yes** | Catch-all resource ID |

</details>

<details><summary><code>mailCreateCatchAllV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `mailboxId` | path | `string` | **yes** | Mailbox resource ID |

</details>

<details><summary><code>mailListCatchAllsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

### Mail · Forwarders

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/mail/v1/forwarders/{forwarderId}/confirmation/resend` | `mailResendForwarderConfirmationV1` | Resend forwarder confirmation |
| `PATCH` | `/api/mail/v1/forwarders/{forwarderId}/keep-copy` | `mailUpdateForwarderKeepCopySettingV1` | Update forwarder keep-copy setting |
| `DELETE` | `/api/mail/v1/forwarders/{forwarderId}` | `mailDeleteForwarderV1` | Delete forwarder |
| `POST` | `/api/mail/v1/mailboxes/{mailboxId}/forwarders` | `mailCreateForwarderV1` | Create forwarder |
| `GET` | `/api/mail/v1/orders/{orderId}/forwarders` | `mailListForwardersV1` | List forwarders |

<details><summary><code>mailResendForwarderConfirmationV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `forwarderId` | path | `string` | **yes** | Forwarder resource ID |

</details>

<details><summary><code>mailUpdateForwarderKeepCopySettingV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `forwarderId` | path | `string` | **yes** | Forwarder resource ID |
| `is_keep_copy_enabled` | body | `boolean` | **yes** | Whether to keep a copy of forwarded messages in the mailbox |

</details>

<details><summary><code>mailDeleteForwarderV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `forwarderId` | path | `string` | **yes** | Forwarder resource ID |

</details>

<details><summary><code>mailCreateForwarderV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `mailboxId` | path | `string` | **yes** | Mailbox resource ID |
| `destination` | body | `string` | **yes** | Email address the messages will be forwarded to |
| `is_keep_copy_enabled` | body | `boolean` | no | Whether to keep a copy of forwarded messages in the mailbox. Defaults to false. |

</details>

<details><summary><code>mailListForwardersV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

### Mail · Logs

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/mail/v1/orders/{orderId}/logs/access` | `mailListAccessLogsV1` | List access logs |
| `GET` | `/api/mail/v1/orders/{orderId}/logs/action` | `mailListActionLogsV1` | List action logs |
| `GET` | `/api/mail/v1/orders/{orderId}/logs/inbound` | `mailListInboundLogsV1` | List inbound logs |
| `GET` | `/api/mail/v1/orders/{orderId}/logs/mailbox-actions` | `mailListMailboxActionLogsV1` | List mailbox action logs |
| `GET` | `/api/mail/v1/orders/{orderId}/logs/outbound` | `mailListOutboundLogsV1` | List outbound logs |

<details><summary><code>mailListAccessLogsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `account` | query | `string` | no | Filter log entries by a specific email account |
| `date` | query | `string` | no | Exact date filter (YYYY-MM-DD). Takes precedence over `from_date`/`to_date` when both are given. |
| `from_date` | query | `string` | no | Date range start (RFC 3339) |
| `to_date` | query | `string` | no | Date range end (RFC 3339) |
| `status` | query | `string` | no | Filter log entries by status — one of `Successful`, `Failed` |
| `protocol` | query | `string` | no | Filter access log entries by protocol — one of `imap`, `pop3`, `smtp` |
| `has_deletions` | query | `boolean` | no | Filter access log entries by whether the session had deletions |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>mailListActionLogsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `account` | query | `string` | no | Filter log entries by a specific email account |
| `date` | query | `string` | no | Exact date filter (YYYY-MM-DD). Takes precedence over `from_date`/`to_date` when both are given. |
| `from_date` | query | `string` | no | Date range start (RFC 3339) |
| `to_date` | query | `string` | no | Date range end (RFC 3339) |
| `status` | query | `string` | no | Filter log entries by status — one of `Successful`, `Failed` |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>mailListInboundLogsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `account` | query | `string` | no | Filter log entries by a specific email account |
| `date` | query | `string` | no | Exact date filter (YYYY-MM-DD). Takes precedence over `from_date`/`to_date` when both are given. |
| `from_date` | query | `string` | no | Date range start (RFC 3339) |
| `to_date` | query | `string` | no | Date range end (RFC 3339) |
| `status` | query | `string` | no | Filter log entries by status — one of `Successful`, `Failed` |
| `sender` | query | `string` | no | Filter log entries by sender. Accepts a full email address or a domain. |
| `recipient` | query | `string` | no | Filter log entries by recipient. Accepts a full email address or a domain. |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>mailListMailboxActionLogsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `email` | query | `string` | **yes** | Mailbox email address. Must belong to the order's domain. |
| `date` | query | `string` | no | Exact date filter (YYYY-MM-DD). Takes precedence over `from_date`/`to_date` when both are given. |
| `from_date` | query | `string` | no | Date range start (RFC 3339) |
| `to_date` | query | `string` | no | Date range end (RFC 3339) |
| `event` | query | `string` | no | Filter mailbox action log entries by event type — one of `MessageNew`, `MessageRead`, `MessageAppend`, `MessageExpunge`, `MailboxCreate`, `MailboxDelete`, `MailboxRename` |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>mailListOutboundLogsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `account` | query | `string` | no | Filter log entries by a specific email account |
| `date` | query | `string` | no | Exact date filter (YYYY-MM-DD). Takes precedence over `from_date`/`to_date` when both are given. |
| `from_date` | query | `string` | no | Date range start (RFC 3339) |
| `to_date` | query | `string` | no | Date range end (RFC 3339) |
| `status` | query | `string` | no | Filter log entries by status — one of `Successful`, `Failed` |
| `sender` | query | `string` | no | Filter log entries by sender. Accepts a full email address or a domain. |
| `recipient` | query | `string` | no | Filter log entries by recipient. Accepts a full email address or a domain. |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

### Mail · Mailboxes

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `PATCH` | `/api/mail/v1/mailboxes/{mailboxId}/password` | `mailChangeMailboxPasswordV1` | Change mailbox password |
| `DELETE` | `/api/mail/v1/mailboxes/{mailboxId}` | `mailDeleteMailboxV1` | Delete mailbox |
| `GET` | `/api/mail/v1/orders/{orderId}/mailboxes` | `mailListMailboxesV1` | List mailboxes |
| `POST` | `/api/mail/v1/orders/{orderId}/mailboxes` | `mailCreateMailboxV1` | Create mailbox |

<details><summary><code>mailChangeMailboxPasswordV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `mailboxId` | path | `string` | **yes** | Mailbox resource ID |
| `password` | body | `string` | **yes** | New mailbox password. Minimum 8 characters with uppercase, lowercase, number and special character; must not be a commonly used password. — min length 8; max length 50 |

</details>

<details><summary><code>mailDeleteMailboxV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `mailboxId` | path | `string` | **yes** | Mailbox resource ID |

</details>

<details><summary><code>mailListMailboxesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `search` | query | `string` | no | Filter mailboxes whose email address contains the given string — max length 255 |
| `sort` | query | `string` | no | Sort mailboxes by field. Prefix with `-` for descending order. — one of `address`, `-address`; default `"address"` |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>mailCreateMailboxV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `local_part` | body | `string` | **yes** | Local part of the mailbox address (the part before the @). The domain is taken from the order. Must start and end with a letter or digit; single dots, underscores and hyphens are allowed in between. — max length 50 |
| `password` | body | `string` | **yes** | Mailbox password. Minimum 8 characters with uppercase, lowercase, number and special character. — min length 8; max length 50 |

</details>

### Mail · Orders

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/mail/v1/orders/{orderId}/plan` | `mailGetOrderPlanV1` | Get order plan |
| `GET` | `/api/mail/v1/orders` | `mailListOrdersV1` | List orders |

<details><summary><code>mailGetOrderPlanV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |

</details>

<details><summary><code>mailListOrdersV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | query | `string` | no | Filter orders by domain name (exact match) |
| `status` | query | `string` | no | Filter orders by status — one of `pending_setup`, `active`, `suspended` |
| `is_trial` | query | `boolean` | no | Filter orders by trial state |
| `sort` | query | `string` | no | Sort orders by field. Prefix with `-` for descending order. — one of `created_at`, `-created_at`, `expires_at`, `-expires_at`; default `"-created_at"` |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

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

<details><summary><code>mailCreateWebhookV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `mailboxId` | path | `string` | **yes** | Mailbox resource ID |
| `name` | body | `string` | **yes** | Human-readable name for this webhook — max length 255 |
| `description` | body | `string` | no | Optional description of the webhook's purpose |
| `events` | body | `array` | **yes** | Events that trigger this webhook — one of `message.received` |
| `status` | body | `string` | no | Initial status of the webhook — one of `active`, `disabled`, `paused`; default `"active"` |
| `url` | body | `string` | **yes** | Publicly reachable URL that receives the webhook POST requests — max length 2048 |

</details>

<details><summary><code>mailListWebhookDeliveryLogsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `mailbox_id` | query | `string` | no | Filter by the mailbox resource ID the webhooks are attached to |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>mailListWebhooksV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `orderId` | path | `string` | **yes** | Order resource ID |
| `mailbox_id` | query | `string` | no | Filter by the mailbox resource ID the webhooks are attached to |
| `status` | query | `string` | no | Filter webhooks by status — one of `active`, `disabled`, `paused` |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>mailRegenerateWebhookSecretV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `webhookId` | path | `string` | **yes** | Webhook ID (returned when the webhook was created) |

</details>

<details><summary><code>mailTestWebhookV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `webhookId` | path | `string` | **yes** | Webhook ID (returned when the webhook was created) |

</details>

<details><summary><code>mailDeleteWebhookV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `webhookId` | path | `string` | **yes** | Webhook ID (returned when the webhook was created) |

</details>

<details><summary><code>mailGetWebhookV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `webhookId` | path | `string` | **yes** | Webhook ID (returned when the webhook was created) |

</details>

<details><summary><code>mailUpdateWebhookV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `webhookId` | path | `string` | **yes** | Webhook ID (returned when the webhook was created) |
| `name` | body | `string` | no | New human-readable name for the webhook — max length 255 |
| `description` | body | `string` | no | New description, or null to clear it |
| `events` | body | `array` | no | Replaces the full list of subscribed events — one of `message.received` |
| `status` | body | `string` | no | New status for the webhook — one of `active`, `disabled`, `paused` |
| `url` | body | `string` | no | New URL to deliver events to — max length 2048 |

</details>

---

## Reach

### Reach · Automations

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/reach/v1/profiles/{profileUuid}/automations/{automationUuid}/steps` | `reachListAutomationStepsV1` | List automation steps |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/automations/{automationUuid}` | `reachGetAutomationDetailsV1` | Get automation details |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/automations` | `reachListAutomationsV1` | List automations |

<details><summary><code>reachListAutomationStepsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `automationUuid` | path | `string` | **yes** | Automation uuid parameter |

</details>

<details><summary><code>reachGetAutomationDetailsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `automationUuid` | path | `string` | **yes** | Automation uuid parameter |

</details>

<details><summary><code>reachListAutomationsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `status` | query | `string` | no | Filter automations by status. — one of `active`, `paused`, `draft` |
| `sort_direction` | query | `string` | no | Order automations by creation date. Newest first unless set to `asc`. — one of `asc`, `desc` |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

### Reach · Campaigns

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/reach/v1/profiles/{profileUuid}/campaigns/{campaignUuid}/statistics` | `reachGetCampaignPerformanceV1` | Get campaign performance |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/campaigns/{campaignUuid}` | `reachGetCampaignDetailsV1` | Get campaign details |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/campaigns` | `reachListCampaignsV1` | List campaigns |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/campaigns` | `reachCreateADraftCampaignV1` | Create a draft campaign |

<details><summary><code>reachGetCampaignPerformanceV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `campaignUuid` | path | `string` | **yes** | Campaign uuid parameter |

</details>

<details><summary><code>reachGetCampaignDetailsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `campaignUuid` | path | `string` | **yes** | Campaign uuid parameter |

</details>

<details><summary><code>reachListCampaignsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `status` | query | `string` | no | Filter campaigns by status. — one of `draft`, `scheduled`, `sending`, `publish`, `failed` |
| `type` | query | `string` | no | Filter campaigns by type. — one of `campaign`, `automation`, `double_opt_in`; default `"campaign"` |
| `sort_direction` | query | `string` | no | Order campaigns by creation date. Newest first unless set to `asc`. — one of `asc`, `desc` |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>reachCreateADraftCampaignV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `sender_name` | body | `string` | **yes** | From name shown to the recipients. — max length 50 |
| `sender_email` | body | `string` | **yes** | From address of the campaign. Its domain has to be verified on the profile before the campaign can be sent. |
| `title` | body | `string` | no | Name the campaign is listed under. Not shown to the recipients. |
| `subject` | body | `string` | no | Subject line of the email. |
| `template_uuid` | body | `string` | no | Template to send, as returned by the template endpoints. Can be left out and attached later, but the campaign cannot be sent without one. |
| `metadata` | body | `json` | no | Extra campaign fields. Any key outside the listed ones is rejected. |

</details>

### Reach · Contact Fields

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/contacts/fields/{fieldUuid}` | `reachDeleteAContactFieldV1` | Delete a contact field |
| `PATCH` | `/api/reach/v1/profiles/{profileUuid}/contacts/fields/{fieldUuid}` | `reachUpdateAContactFieldV1` | Update a contact field |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/contacts/fields` | `reachListContactFieldsV1` | List contact fields |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/contacts/fields` | `reachCreateAContactFieldV1` | Create a contact field |

<details><summary><code>reachDeleteAContactFieldV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `fieldUuid` | path | `string` | **yes** | Contact field uuid parameter |

</details>

<details><summary><code>reachUpdateAContactFieldV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `fieldUuid` | path | `string` | **yes** | Contact field uuid parameter |
| `label` | body | `string` | **yes** | max length 255 |
| `options` | body | `json` | no | Replaces the option set when provided. Entries carrying a uuid are kept and relabelled, entries without one are created, and any existing option missing from the list is deleted along with the values… |

</details>

<details><summary><code>reachListContactFieldsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

</details>

<details><summary><code>reachCreateAContactFieldV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `type` | body | `string` | **yes** | Immutable once the field exists — one of `text`, `number`, `date`, `single_choice`, `multi_choice` |
| `label` | body | `string` | **yes** | max length 255 |
| `options` | body | `array` | no | Required for single_choice and multi_choice, ignored for the scalar types. Labels must be unique regardless of casing. |

</details>

### Reach · Contacts

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/reach/v1/contacts/{uuid}` | `reachDeleteAContactV1` | Delete a contact **(deprecated)** |
| `GET` | `/api/reach/v1/contacts/groups` | `reachListContactGroupsV1` | List contact groups **(deprecated)** |
| `GET` | `/api/reach/v1/contacts` | `reachListContactsV1` | List contacts **(deprecated)** |
| `POST` | `/api/reach/v1/contacts` | `reachCreateANewContactV1` | Create a new contact **(deprecated)** |
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/contacts/{contactUuid}` | `reachDeleteAProfileContactV1` | Delete a profile contact |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/contacts/{contactUuid}` | `reachGetContactDetailsV1` | Get contact details |
| `PATCH` | `/api/reach/v1/profiles/{profileUuid}/contacts/{contactUuid}` | `reachUpdateAContactV1` | Update a contact |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/contacts/bulk` | `reachCreateContactsInBulkV1` | Create contacts in bulk |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/contacts` | `reachListProfileContactsV1` | List profile contacts |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/contacts` | `reachCreateNewContactsV1` | Create new contacts |

<details><summary><code>reachDeleteAContactV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `uuid` | path | `string` | **yes** | UUID of the contact to delete |

</details>

<details><summary><code>reachListContactsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `group_uuid` | query | `string` | no | Filter contacts by group UUID |
| `subscription_status` | query | `string` | no | Filter contacts by subscription status — one of `subscribed`, `unsubscribed`, `confirmed`, `pending` |
| `page` | query | `integer` | no | Page number |

</details>

<details><summary><code>reachCreateANewContactV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `email` | body | `string` | **yes** |  |
| `name` | body | `string` | no |  |
| `surname` | body | `string` | no |  |
| `phone` | body | `string` | no | Phone number in E.164 format (leading "+" then 7-15 digits) — max length 20 |
| `note` | body | `string` | no | max length 75 |
| `tag_uuids` | body | `array` | no | Existing tags to attach to the created contact |

</details>

<details><summary><code>reachDeleteAProfileContactV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `contactUuid` | path | `string` | **yes** | Contact uuid parameter |

</details>

<details><summary><code>reachGetContactDetailsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `contactUuid` | path | `string` | **yes** | Contact uuid parameter |

</details>

<details><summary><code>reachUpdateAContactV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `contactUuid` | path | `string` | **yes** | Contact uuid parameter |
| `email` | body | `string` | no |  |
| `name` | body | `string` | no |  |
| `surname` | body | `string` | no |  |
| `phone` | body | `string` | no | Phone number in E.164 format (leading "+" then 7-15 digits) — max length 20 |
| `subscription_status` | body | `string` | no | one of `subscribed`, `unsubscribed`, `confirmed`, `pending` |
| `note` | body | `string` | no | max length 75 |
| `fields` | body | `json` | no | Set custom field values. Omit to leave untouched, send an empty array to clear them all. |

</details>

<details><summary><code>reachCreateContactsInBulkV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `contacts` | body | `json` | **yes** |  |
| `tag_uuids` | body | `array` | no | Existing tags to attach to every created contact |
| `note` | body | `string` | no | Note applied to every created contact — max length 75 |

</details>

<details><summary><code>reachListProfileContactsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `subscription_status` | query | `string` | no | Filter contacts by subscription status — one of `subscribed`, `unsubscribed`, `confirmed`, `pending` |
| `tag_uuid` | query | `string` | no | Filter contacts by tag UUID |
| `search` | query | `string` | no | Search contacts by email — max length 255 |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>reachCreateNewContactsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `email` | body | `string` | **yes** |  |
| `name` | body | `string` | no |  |
| `surname` | body | `string` | no |  |
| `phone` | body | `string` | no | Phone number in E.164 format (leading "+" then 7-15 digits) — max length 20 |
| `note` | body | `string` | no | max length 75 |
| `tag_uuids` | body | `array` | no | Existing tags to attach to the created contact |

</details>

### Reach · Forms

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/reach/v1/profiles/{profileUuid}/forms/{formUuid}` | `reachDeleteFormV1` | Delete form |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/forms/{formUuid}` | `reachGetFormDetailsV1` | Get form details |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/forms` | `reachListFormsV1` | List forms |

<details><summary><code>reachDeleteFormV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `formUuid` | path | `string` | **yes** | Form uuid parameter |

</details>

<details><summary><code>reachGetFormDetailsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `formUuid` | path | `string` | **yes** | Form uuid parameter |

</details>

<details><summary><code>reachListFormsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

### Reach · Profiles

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/reach/v1/profiles/{profileUuid}/domains/dns-status` | `reachGetProfileDomainDNSStatusV1` | Get profile domain DNS status |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/domains` | `reachGetConnectedSendingDomainV1` | Get connected sending domain |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/features` | `reachListPlanFeatureAccessV1` | List plan feature access |
| `GET` | `/api/reach/v1/profiles/{profileUuid}/limits` | `reachGetRemainingPlanLimitsV1` | Get remaining plan limits |
| `GET` | `/api/reach/v1/profiles` | `reachListProfilesV1` | List Profiles |

<details><summary><code>reachGetProfileDomainDNSStatusV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

</details>

<details><summary><code>reachGetConnectedSendingDomainV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

</details>

<details><summary><code>reachListPlanFeatureAccessV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

</details>

<details><summary><code>reachGetRemainingPlanLimitsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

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
| `GET` | `/api/reach/v1/segmentation/segments/{segmentUuid}/contacts` | `reachListSegmentContactsV1` | List segment contacts **(deprecated)** |
| `GET` | `/api/reach/v1/segmentation/segments/{segmentUuid}` | `reachGetSegmentDetailsV1` | Get segment details **(deprecated)** |
| `GET` | `/api/reach/v1/segmentation/segments` | `reachListSegmentsV1` | List segments **(deprecated)** |
| `POST` | `/api/reach/v1/segmentation/segments` | `reachCreateANewContactSegmentV1` | Create a new contact segment **(deprecated)** |

<details><summary><code>reachListSegmentFilterAttributesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

</details>

<details><summary><code>reachPreviewContactsMatchingConditionsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `conditions` | body | `json` | **yes** | Conditions a contact must satisfy to appear in the preview |
| `logic` | body | `string` | **yes** | How to combine multiple conditions — one of `AND`, `OR` |
| `page` | body | `integer` | no | Page number |
| `per_page` | body | `integer` | no | Number of items per page |
| `search` | body | `string` | no | Narrow the preview to contacts whose email matches |
| `sort_by` | body | `string` | no | one of `email`, `name`, `surname`, `phone`, `subscription_status` |
| `sort_direction` | body | `string` | no | one of `asc`, `desc` |

</details>

<details><summary><code>reachListProfileSegmentContactsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `segmentUuid` | path | `string` | **yes** | Segment uuid parameter |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>reachCountProfileSegmentContactsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `segmentUuid` | path | `string` | **yes** | Segment uuid parameter |

</details>

<details><summary><code>reachDeleteAProfileSegmentV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `segmentUuid` | path | `string` | **yes** | Segment uuid parameter |

</details>

<details><summary><code>reachGetProfileSegmentDetailsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `segmentUuid` | path | `string` | **yes** | Segment uuid parameter |

</details>

<details><summary><code>reachUpdateAProfileSegmentV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `segmentUuid` | path | `string` | **yes** | Segment uuid parameter |
| `name` | body | `string` | **yes** | max length 255 |
| `conditions` | body | `json` | no | Replaces the existing conditions entirely. Omit to keep the current ones. |
| `logic` | body | `string` | no | How to combine multiple conditions. Required when conditions are given. — one of `AND`, `OR` |

</details>

<details><summary><code>reachListProfileSegmentsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `count_type` | query | `string` | no | Which matching contacts to count for each segment — one of `all`, `subscribed`; default `"all"` |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>reachCreateAProfileSegmentV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `name` | body | `string` | **yes** | max length 255 |
| `conditions` | body | `json` | **yes** | Conditions a contact must satisfy to fall into the segment |
| `logic` | body | `string` | **yes** | How to combine multiple conditions — one of `AND`, `OR` |

</details>

<details><summary><code>reachListSegmentContactsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `segmentUuid` | path | `string` | **yes** | Segment uuid parameter |
| `page` | query | `integer` | no | Page number |
| `per_page` | query | `integer` | no | Number of items per page — default `25` |

</details>

<details><summary><code>reachGetSegmentDetailsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `segmentUuid` | path | `string` | **yes** | Segment uuid parameter |

</details>

<details><summary><code>reachCreateANewContactSegmentV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `name` | body | `string` | **yes** |  |
| `conditions` | body | `json` | **yes** |  |
| `logic` | body | `string` | **yes** | one of `AND`, `OR` |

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

<details><summary><code>reachRemoveAContactFromATagV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `tagUuid` | path | `string` | **yes** | Tag uuid parameter |
| `contactUuid` | path | `string` | **yes** | Contact uuid parameter |

</details>

<details><summary><code>reachAssignAContactToATagV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `tagUuid` | path | `string` | **yes** | Tag uuid parameter |
| `contactUuid` | path | `string` | **yes** | Contact uuid parameter |

</details>

<details><summary><code>reachRemoveContactsFromATagV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `tagUuid` | path | `string` | **yes** | Tag uuid parameter |
| `contact_uuids` | body | `array` | no | Contacts to apply the change to. Required unless all_contacts is true. |
| `all_contacts` | body | `boolean` | no | Apply to every contact in the profile — default `false` |

</details>

<details><summary><code>reachAssignContactsToATagV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `tagUuid` | path | `string` | **yes** | Tag uuid parameter |
| `contact_uuids` | body | `array` | no | Contacts to apply the change to. Required unless all_contacts is true. |
| `all_contacts` | body | `boolean` | no | Apply to every contact in the profile — default `false` |

</details>

<details><summary><code>reachDeleteATagV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `tagUuid` | path | `string` | **yes** | Tag uuid parameter |

</details>

<details><summary><code>reachRenameATagV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `tagUuid` | path | `string` | **yes** | Tag uuid parameter |
| `value` | body | `string` | **yes** | New tag name — max length 255 |

</details>

<details><summary><code>reachListProfileTagsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

</details>

<details><summary><code>reachCreateOrFindTagsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `names` | body | `array` | **yes** |  |

</details>

### Reach · Templates

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/reach/v1/profiles/{profileUuid}/templates` | `reachListEmailTemplatesV1` | List email templates |
| `POST` | `/api/reach/v1/profiles/{profileUuid}/templates` | `reachCreateAnEmailTemplateV1` | Create an email template |

<details><summary><code>reachListEmailTemplatesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |

</details>

<details><summary><code>reachCreateAnEmailTemplateV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `profileUuid` | path | `string` | **yes** | Profile uuid parameter |
| `template_content` | body | `string` | **yes** | The email body as HTML. It is sanitised before it is stored, so the saved template can differ from what was sent - inline any styles the email clients need and keep the markup self-contained. |
| `title` | body | `string` | no | Name the template is listed under. Not shown to the recipients. — max length 255 |

</details>

---

## VPS

### VPS · Actions

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/actions/{actionId}` | `vpsGetActionDetailsV1` | Get action details |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/actions` | `vpsGetActionsV1` | Get actions |

<details><summary><code>vpsGetActionDetailsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `actionId` | path | `integer` | **yes** | Action ID |

</details>

<details><summary><code>vpsGetActionsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `page` | query | `integer` | no | Page number |

</details>

### VPS · Backups

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/backups/{backupId}/restore` | `vpsRestoreBackupV1` | Restore backup |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/backups` | `vpsGetBackupsV1` | Get backups |

<details><summary><code>vpsRestoreBackupV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `backupId` | path | `integer` | **yes** | Backup ID |

</details>

<details><summary><code>vpsGetBackupsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `page` | query | `integer` | no | Page number |

</details>

### VPS · Data centers

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/vps/v1/data-centers` | `vpsGetDataCenterListV1` | Get data center list |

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

<details><summary><code>vpsGetProjectContainersV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

</details>

<details><summary><code>vpsDeleteProjectV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

</details>

<details><summary><code>vpsGetProjectLogsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

</details>

<details><summary><code>vpsRestartProjectV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

</details>

<details><summary><code>vpsStartProjectV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

</details>

<details><summary><code>vpsStopProjectV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

</details>

<details><summary><code>vpsUpdateProjectV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

</details>

<details><summary><code>vpsGetProjectContentsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `projectName` | path | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |

</details>

<details><summary><code>vpsGetProjectListV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsCreateNewProjectV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `project_name` | body | `string` | **yes** | Docker Compose project name using alphanumeric characters, dashes, and underscores only — min length 3; max length 64 |
| `content` | body | `string` | **yes** | URL pointing to docker-compose.yaml file, Github repository or raw YAML content of the compose file — max length 8192 |
| `environment` | body | `string` | no | Project environment variables — max length 8192 |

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
| `POST` | `/api/vps/v1/firewall/{firewallId}/sync/{virtualMachineId}` | `vpsSyncFirewallV1` | Sync firewall **(deprecated)** |
| `POST` | `/api/vps/v1/firewall/{firewallId}/sync` | `vpsSyncFirewallToAllAssignedVMsV1` | Sync firewall to all assigned VMs |
| `DELETE` | `/api/vps/v1/firewall/{firewallId}` | `vpsDeleteFirewallV1` | Delete firewall |
| `GET` | `/api/vps/v1/firewall/{firewallId}` | `vpsGetFirewallDetailsV1` | Get firewall details |
| `GET` | `/api/vps/v1/firewall` | `vpsGetFirewallListV1` | Get firewall list |
| `POST` | `/api/vps/v1/firewall` | `vpsCreateNewFirewallV1` | Create new firewall |

<details><summary><code>vpsActivateFirewallV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsDeactivateFirewallV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsDeleteFirewallRuleV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |
| `ruleId` | path | `integer` | **yes** | Firewall Rule ID |

</details>

<details><summary><code>vpsUpdateFirewallRuleV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |
| `ruleId` | path | `integer` | **yes** | Firewall Rule ID |
| `protocol` | body | `string` | **yes** | one of `TCP`, `UDP`, `ICMP`, `GRE`, `any`, `ESP`, `AH`, `ICMPv6`, `SSH`, `HTTP`, `HTTPS`, `MySQL`, `PostgreSQL` |
| `port` | body | `string` | **yes** | Port or port range, ex: 1024:2048 |
| `source` | body | `string` | **yes** | one of `any`, `custom` |
| `source_detail` | body | `string` | **yes** | IP range, CIDR, single IP or `any` |

</details>

<details><summary><code>vpsCreateFirewallRuleV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |
| `protocol` | body | `string` | **yes** | one of `TCP`, `UDP`, `ICMP`, `GRE`, `any`, `ESP`, `AH`, `ICMPv6`, `SSH`, `HTTP`, `HTTPS`, `MySQL`, `PostgreSQL` |
| `port` | body | `string` | **yes** | Port or port range, ex: 1024:2048 |
| `source` | body | `string` | **yes** | one of `any`, `custom` |
| `source_detail` | body | `string` | **yes** | IP range, CIDR, single IP or `any` |

</details>

<details><summary><code>vpsReplaceAllFirewallRulesInGroupV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |
| `rules` | body | `json` | **yes** | The complete set of firewall rules that atomically replaces all existing rules in the group |
| `sync` | body | `boolean` | no | Synchronize the firewall group to all its virtual machines after replacing the rules |

</details>

<details><summary><code>vpsSyncFirewallV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsSyncFirewallToAllAssignedVMsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |

</details>

<details><summary><code>vpsDeleteFirewallV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |

</details>

<details><summary><code>vpsGetFirewallDetailsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `firewallId` | path | `integer` | **yes** | Firewall ID |

</details>

<details><summary><code>vpsGetFirewallListV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |

</details>

<details><summary><code>vpsCreateNewFirewallV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `name` | body | `string` | **yes** |  |

</details>

### VPS · Malware scanner

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/vps/v1/virtual-machines/{virtualMachineId}/monarx` | `vpsUninstallMonarxV1` | Uninstall Monarx |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/monarx` | `vpsGetScanMetricsV1` | Get scan metrics |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/monarx` | `vpsInstallMonarxV1` | Install Monarx |

<details><summary><code>vpsUninstallMonarxV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsGetScanMetricsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsInstallMonarxV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

### VPS · OS Templates

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/vps/v1/templates/{templateId}` | `vpsGetTemplateDetailsV1` | Get template details |
| `GET` | `/api/vps/v1/templates` | `vpsGetTemplatesV1` | Get templates |

<details><summary><code>vpsGetTemplateDetailsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `templateId` | path | `integer` | **yes** | Template ID |

</details>

### VPS · Post-install scripts

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/vps/v1/post-install-scripts/{postInstallScriptId}` | `vpsDeletePostInstallScriptV1` | Delete post-install script |
| `GET` | `/api/vps/v1/post-install-scripts/{postInstallScriptId}` | `vpsGetPostInstallScriptV1` | Get post-install script |
| `PUT` | `/api/vps/v1/post-install-scripts/{postInstallScriptId}` | `vpsUpdatePostInstallScriptV1` | Update post-install script |
| `GET` | `/api/vps/v1/post-install-scripts` | `vpsGetPostInstallScriptsV1` | Get post-install scripts |
| `POST` | `/api/vps/v1/post-install-scripts` | `vpsCreatePostInstallScriptV1` | Create post-install script |

<details><summary><code>vpsDeletePostInstallScriptV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `postInstallScriptId` | path | `integer` | **yes** | Post-install script ID |

</details>

<details><summary><code>vpsGetPostInstallScriptV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `postInstallScriptId` | path | `integer` | **yes** | Post-install script ID |

</details>

<details><summary><code>vpsUpdatePostInstallScriptV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `postInstallScriptId` | path | `integer` | **yes** | Post-install script ID |
| `name` | body | `string` | **yes** | Name of the script |
| `content` | body | `string` | **yes** | Content of the script |

</details>

<details><summary><code>vpsGetPostInstallScriptsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |

</details>

<details><summary><code>vpsCreatePostInstallScriptV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `name` | body | `string` | **yes** | Name of the script |
| `content` | body | `string` | **yes** | Content of the script |

</details>

### VPS · PTR records

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/vps/v1/virtual-machines/{virtualMachineId}/ptr/{ipAddressId}` | `vpsDeletePTRRecordV1` | Delete PTR record |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/ptr/{ipAddressId}` | `vpsCreatePTRRecordV1` | Create PTR record |

<details><summary><code>vpsDeletePTRRecordV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `ipAddressId` | path | `integer` | **yes** | IP Address ID |

</details>

<details><summary><code>vpsCreatePTRRecordV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `ipAddressId` | path | `integer` | **yes** | IP Address ID |
| `domain` | body | `string` | **yes** | Pointer record domain |

</details>

### VPS · Public Keys

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/vps/v1/public-keys/{publicKeyId}` | `vpsDeletePublicKeyV1` | Delete public key |
| `POST` | `/api/vps/v1/public-keys/attach/{virtualMachineId}` | `vpsAttachPublicKeyV1` | Attach public key |
| `GET` | `/api/vps/v1/public-keys` | `vpsGetPublicKeysV1` | Get public keys |
| `POST` | `/api/vps/v1/public-keys` | `vpsCreatePublicKeyV1` | Create public key |

<details><summary><code>vpsDeletePublicKeyV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `publicKeyId` | path | `integer` | **yes** | Public Key ID |

</details>

<details><summary><code>vpsAttachPublicKeyV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `ids` | body | `array` | **yes** | Public Key IDs to attach |

</details>

<details><summary><code>vpsGetPublicKeysV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `page` | query | `integer` | no | Page number |

</details>

<details><summary><code>vpsCreatePublicKeyV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `name` | body | `string` | **yes** |  |
| `key` | body | `string` | **yes** |  |

</details>

### VPS · Recovery

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/vps/v1/virtual-machines/{virtualMachineId}/recovery` | `vpsStopRecoveryModeV1` | Stop recovery mode |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/recovery` | `vpsStartRecoveryModeV1` | Start recovery mode |

<details><summary><code>vpsStopRecoveryModeV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsStartRecoveryModeV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `root_password` | body | `string` | **yes** | Temporary root password for recovery mode |

</details>

### VPS · Snapshots

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/snapshot/restore` | `vpsRestoreSnapshotV1` | Restore snapshot |
| `DELETE` | `/api/vps/v1/virtual-machines/{virtualMachineId}/snapshot` | `vpsDeleteSnapshotV1` | Delete snapshot |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/snapshot` | `vpsGetSnapshotV1` | Get snapshot |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/snapshot` | `vpsCreateSnapshotV1` | Create snapshot |

<details><summary><code>vpsRestoreSnapshotV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsDeleteSnapshotV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsGetSnapshotV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsCreateSnapshotV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

### VPS · Virtual machine

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `DELETE` | `/api/vps/v1/virtual-machines/{virtualMachineId}/hostname` | `vpsResetHostnameV1` | Reset hostname |
| `PUT` | `/api/vps/v1/virtual-machines/{virtualMachineId}/hostname` | `vpsSetHostnameV1` | Set hostname |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/metrics` | `vpsGetMetricsV1` | Get metrics |
| `PUT` | `/api/vps/v1/virtual-machines/{virtualMachineId}/nameservers` | `vpsSetNameserversV1` | Set nameservers |
| `PUT` | `/api/vps/v1/virtual-machines/{virtualMachineId}/panel-password` | `vpsSetPanelPasswordV1` | Set panel password |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}/public-keys` | `vpsGetAttachedPublicKeysV1` | Get attached public keys |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/recreate` | `vpsRecreateVirtualMachineV1` | Recreate virtual machine |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/restart` | `vpsRestartVirtualMachineV1` | Restart virtual machine |
| `PUT` | `/api/vps/v1/virtual-machines/{virtualMachineId}/root-password` | `vpsSetRootPasswordV1` | Set root password |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/setup` | `vpsSetupPurchasedVirtualMachineV1` | Setup purchased virtual machine |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/start` | `vpsStartVirtualMachineV1` | Start virtual machine |
| `POST` | `/api/vps/v1/virtual-machines/{virtualMachineId}/stop` | `vpsStopVirtualMachineV1` | Stop virtual machine |
| `GET` | `/api/vps/v1/virtual-machines/{virtualMachineId}` | `vpsGetVirtualMachineDetailsV1` | Get virtual machine details |
| `GET` | `/api/vps/v1/virtual-machines` | `vpsGetVirtualMachinesV1` | Get virtual machines |
| `POST` | `/api/vps/v1/virtual-machines` | `vpsPurchaseNewVirtualMachineV1` | Purchase new virtual machine |

<details><summary><code>vpsResetHostnameV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsSetHostnameV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `hostname` | body | `string` | **yes** |  |

</details>

<details><summary><code>vpsGetMetricsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `date_from` | query | `string` | **yes** | default `null` |
| `date_to` | query | `string` | **yes** | default `null` |

</details>

<details><summary><code>vpsSetNameserversV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `ns1` | body | `string` | **yes** |  |
| `ns2` | body | `string` | no |  |
| `ns3` | body | `string` | no |  |

</details>

<details><summary><code>vpsSetPanelPasswordV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `password` | body | `string` | **yes** | Panel password for the virtual machine — min length 8 |

</details>

<details><summary><code>vpsGetAttachedPublicKeysV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `page` | query | `integer` | no | Page number |

</details>

<details><summary><code>vpsRecreateVirtualMachineV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `template_id` | body | `integer` | **yes** | Template ID |
| `password` | body | `string` | no | Root password for the virtual machine. If not provided, random password will be generated. Password will not be shown in the response. — min length 12 |
| `panel_password` | body | `string` | no | Panel password for the panel-based OS template. If not provided, random password will be generated. If OS does not support panel_password this field will be ignored. Password will not be shown in the… — min length 12 |
| `post_install_script_id` | body | `integer` | no | Post-install script to execute after virtual machine was recreated |

</details>

<details><summary><code>vpsRestartVirtualMachineV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsSetRootPasswordV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `password` | body | `string` | **yes** | Root password for the virtual machine — min length 12 |

</details>

<details><summary><code>vpsSetupPurchasedVirtualMachineV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |
| `template_id` | body | `integer` | **yes** | Template ID |
| `data_center_id` | body | `integer` | **yes** | Data center ID |
| `post_install_script_id` | body | `integer` | no | Post-install script ID |
| `password` | body | `string` | no | Password for the virtual machine. If not provided, random password will be generated. Password will not be shown in the response. — min length 12 |
| `hostname` | body | `string` | no | Override default hostname of the virtual machine |
| `install_monarx` | body | `boolean` | no | Install Monarx malware scanner (if supported) — default `false` |
| `enable_backups` | body | `boolean` | no | Enable weekly backup schedule — default `true` |
| `ns1` | body | `string` | no | Name server 1 |
| `ns2` | body | `string` | no | Name server 2 |
| `public_key` | body | `json` | no | Use SSH key |

</details>

<details><summary><code>vpsStartVirtualMachineV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsStopVirtualMachineV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsGetVirtualMachineDetailsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `virtualMachineId` | path | `integer` | **yes** | Virtual Machine ID |

</details>

<details><summary><code>vpsPurchaseNewVirtualMachineV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `item_id` | body | `string` | **yes** | Catalog price item ID |
| `payment_method_id` | body | `integer` | no | Payment method ID, default will be used if not provided |
| `setup` | body | `json` | **yes** |  |
| `coupons` | body | `array` | no | Discount coupon codes |

</details>

---

## WordPress

### WordPress · AI Tools

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/hostinger-plugins/ai-option/status` | `hostingShowAIOptionStatusV1` | Show AI option status |
| `PATCH` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/hostinger-plugins/ai-option/status` | `hostingSetAIOptionStatusV1` | Set AI option status |

<details><summary><code>hostingShowAIOptionStatusV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `option` | query | `string` | no | Filter the status by a single AI option. — one of `llmstxt`, `web2agent` |

</details>

<details><summary><code>hostingSetAIOptionStatusV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `option` | body | `string` | **yes** | AI option name — one of `llmstxt`, `web2agent` |
| `enable` | body | `boolean` | **yes** | Enable (true) or disable (false) the AI option. |

</details>

### WordPress · Installations

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/wordpress/import` | `hostingImportWordPressWebsiteV1` | Import WordPress website |
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/jwt-token` | `hostingGetInstallationJWTTokenV1` | Get installation JWT token |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/update` | `hostingUpdateWordPressCoreV1` | Update WordPress core |
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/updates` | `hostingListAvailableWordPressCoreUpdatesV1` | List available WordPress core updates |
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/version` | `hostingShowWordPressCoreVersionV1` | Show WordPress core version |
| `DELETE` | `/api/hosting/v1/accounts/{username}/wordpress/{software}` | `hostingDeleteWordPressInstallationV1` | Delete WordPress installation |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/installations/check-is-valid` | `hostingCheckIfWordPressInstallationsAreValidV1` | Check if WordPress installations are valid |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/installations/detect` | `hostingDetectWordPressInstallationsV1` | Detect WordPress installations |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/installations` | `hostingInstallWordPressV1` | Install WordPress |
| `GET` | `/api/hosting/v1/wordpress/installations` | `hostingListWordPressInstallationsV1` | List WordPress installations |

<details><summary><code>hostingImportWordPressWebsiteV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `archive_path` | body | `string` | **yes** | Path to the WordPress archive file (relative to website root) |
| `sql_path` | body | `string` | **yes** | Path to the database SQL file (relative to website root) |

</details>

<details><summary><code>hostingGetInstallationJWTTokenV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

</details>

<details><summary><code>hostingUpdateWordPressCoreV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `minor` | body | `boolean` | no | Update the minor version only. — default `false` |
| `version` | body | `string` | no | Update to a specific WordPress core version. |

</details>

<details><summary><code>hostingListAvailableWordPressCoreUpdatesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

</details>

<details><summary><code>hostingShowWordPressCoreVersionV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

</details>

<details><summary><code>hostingDeleteWordPressInstallationV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `delete_files` | body | `boolean` | no | Delete installation files from disk. — default `false` |
| `delete_database` | body | `boolean` | no | Delete the installation database. — default `false` |

</details>

<details><summary><code>hostingCheckIfWordPressInstallationsAreValidV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software_ids` | body | `array` | **yes** | WordPress installation (software) identifiers to validate. |
| `force` | body | `boolean` | no | Force fresh validation without cache. Preferable for troubleshooting purposes. — default `false` |

</details>

<details><summary><code>hostingDetectWordPressInstallationsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |

</details>

<details><summary><code>hostingInstallWordPressV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | body | `string` | **yes** | Domain of the existing website where WordPress will be installed |
| `site_title` | body | `string` | **yes** | Title of the WordPress site |
| `language` | body | `string` | no | WordPress locale. Defaults to en_US when omitted. |
| `directory` | body | `string` | no | Relative directory to install WordPress into. Defaults to the website root when omitted. |
| `overwrite` | body | `boolean` | no | When false (default), does not replace an existing installation. If WordPress is already installed on the domain/path, the async install job fails unless true. |
| `auto_updates` | body | `string` | no | WordPress core auto-update policy — one of `all`, `none`, `minor` |
| `version` | body | `string` | no | WordPress core version to install. If omitted, the latest core version compatible with the account vhost PHP version is selected. |
| `credentials` | body | `json` | **yes** | WordPress admin credentials |
| `database` | body | `json` | no | Optional. If the named database already exists, it will be used for this WordPress install. Otherwise a new database is created with a generated name and random credentials. |

</details>

<details><summary><code>hostingListWordPressInstallationsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | query | `string` | no | Filter by specific username |
| `domain` | query | `string` | no | Filter by domain name (case-insensitive substring match) |
| `ownership` | query | `string` | no | Filter by ownership type. Defaults to "owned". Use "all" to include both owned and managed installations. — one of `owned`, `managed`, `all` |

</details>

### WordPress · LiteSpeed Cache

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/litespeed-cache/purge` | `hostingPurgeLiteSpeedCacheV1` | Purge LiteSpeed Cache |
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/litespeed-cache/status` | `hostingShowLiteSpeedCacheStatusV1` | Show LiteSpeed Cache status |

<details><summary><code>hostingPurgeLiteSpeedCacheV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

</details>

<details><summary><code>hostingShowLiteSpeedCacheStatusV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

</details>

### WordPress · Login

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/login/links` | `hostingCreateLoginLinksV1` | Create login links |

<details><summary><code>hostingCreateLoginLinksV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

</details>

### WordPress · Maintenance

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/maintenance/status` | `hostingShowMaintenanceStatusV1` | Show maintenance status |
| `PATCH` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/maintenance/toggle` | `hostingToggleMaintenanceModeV1` | Toggle maintenance mode |

<details><summary><code>hostingShowMaintenanceStatusV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

</details>

<details><summary><code>hostingToggleMaintenanceModeV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `enabled` | body | `boolean` | **yes** | Enable (true) or disable (false) maintenance mode for the WordPress installation. |

</details>

### WordPress · Object Cache

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/memcached/status` | `hostingShowMemcachedObjectCacheStatusV1` | Show Memcached object cache status |
| `PATCH` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/memcached/toggle` | `hostingToggleMemcachedObjectCacheV1` | Toggle Memcached object cache |

<details><summary><code>hostingShowMemcachedObjectCacheStatusV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

</details>

<details><summary><code>hostingToggleMemcachedObjectCacheV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `enabled` | body | `boolean` | **yes** | Activate (true) or deactivate (false) the Memcached object cache for the WordPress installation. |

</details>

### WordPress · Plugins

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/wordpress/plugins/deploy` | `hostingDeployWordPressPluginV1` | Deploy WordPress plugin |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/activate` | `hostingActivateWordPressPluginV1` | Activate WordPress plugin |
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/available` | `hostingListAvailableWordPressPluginsV1` | List available WordPress plugins |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/deactivate` | `hostingDeactivateWordPressPluginV1` | Deactivate WordPress plugin |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/hostinger/update` | `hostingUpdateHostingerWordPressPluginV1` | Update Hostinger WordPress plugin |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/install` | `hostingInstallWordPressPluginsV1` | Install WordPress plugins |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/uninstall` | `hostingUninstallWordPressPluginsV1` | Uninstall WordPress plugins |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins/update` | `hostingUpdateWordPressPluginsV1` | Update WordPress plugins |
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/plugins` | `hostingListInstalledWordPressPluginsV1` | List installed WordPress plugins |
| `GET` | `/api/hosting/v1/wordpress/plugins/is-woocommerce-installed` | `hostingCheckIfWooCommerceIsInstalledV1` | Check if WooCommerce is installed |
| `GET` | `/api/hosting/v1/wordpress/plugins/suggested` | `hostingListSuggestedWordPressPluginsV1` | List suggested WordPress plugins |
| `GET` | `/api/hosting/v1/wordpress/plugins` | `hostingSearchWordPressPluginsV1` | Search WordPress plugins |

<details><summary><code>hostingDeployWordPressPluginV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `slug` | body | `string` | **yes** | Slug of the plugin |
| `plugin_path` | body | `string` | **yes** | Relative path to the plugin directory from wp-content/plugins |

</details>

<details><summary><code>hostingActivateWordPressPluginV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `plugin` | body | `string` | **yes** | Slug of the installed plugin to activate. — min length 1; max length 255 |

</details>

<details><summary><code>hostingListAvailableWordPressPluginsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

</details>

<details><summary><code>hostingDeactivateWordPressPluginV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `plugin` | body | `string` | **yes** | Slug of the installed plugin to deactivate. — min length 1; max length 255 |

</details>

<details><summary><code>hostingUpdateHostingerWordPressPluginV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `slug` | body | `string` | **yes** | Slug of the Hostinger plugin to update to its latest version. — one of `hostinger`, `hostinger-ai-assistant`, `hostinger-affiliate-plugin`, `hostinger-easy-onboarding`, `hostinger-reach` |

</details>

<details><summary><code>hostingInstallWordPressPluginsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `plugins` | body | `array` | **yes** | Plugin slugs to install. Use GET /api/hosting/v1/wordpress/plugins to discover available slugs. |

</details>

<details><summary><code>hostingUninstallWordPressPluginsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `plugins` | body | `array` | **yes** | Slugs of the installed plugins to uninstall. |

</details>

<details><summary><code>hostingUpdateWordPressPluginsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `plugins` | body | `array` | **yes** | Slugs of the installed plugins to update to their latest version. |

</details>

<details><summary><code>hostingListInstalledWordPressPluginsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `category` | query | `string` | no | Filter installed plugins by category. — one of `cache` |

</details>

<details><summary><code>hostingCheckIfWooCommerceIsInstalledV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `domain` | query | `string` | no | Filter by domain name (case-insensitive substring match) |

</details>

<details><summary><code>hostingListSuggestedWordPressPluginsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | query | `integer` | no | Optionally scope suggestions to a specific order. |

</details>

<details><summary><code>hostingSearchWordPressPluginsV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `search` | query | `string` | **yes** | Search term to match against plugin names. Minimum 3 characters. — min length 3 |

</details>

### WordPress · Themes

| Method | Endpoint | Client method | Description |
|---|---|---|---|
| `POST` | `/api/hosting/v1/accounts/{username}/websites/{domain}/wordpress/themes/deploy` | `hostingDeployWordPressThemeV1` | Deploy WordPress theme |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/themes/activate` | `hostingActivateWordPressThemeV1` | Activate WordPress theme |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/themes/install` | `hostingInstallWordPressThemeV1` | Install WordPress theme |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/themes/uninstall` | `hostingUninstallWordPressThemesV1` | Uninstall WordPress themes |
| `POST` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/themes/update` | `hostingUpdateWordPressThemesV1` | Update WordPress themes |
| `GET` | `/api/hosting/v1/accounts/{username}/wordpress/{software}/themes` | `hostingListInstalledWordPressThemesV1` | List installed WordPress themes |
| `GET` | `/api/hosting/v1/wordpress/themes` | `hostingListWordPressThemesV1` | List WordPress themes |

<details><summary><code>hostingDeployWordPressThemeV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `domain` | path | `string` | **yes** | Domain name |
| `slug` | body | `string` | **yes** | Slug of the theme |
| `theme_path` | body | `string` | **yes** | Relative path to the theme directory from wp-content/themes |
| `is_activated` | body | `boolean` | no | Whether to activate the theme after deployment — default `false` |

</details>

<details><summary><code>hostingActivateWordPressThemeV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `theme` | body | `string` | **yes** | Slug of the installed theme to activate. — min length 1; max length 50 |

</details>

<details><summary><code>hostingInstallWordPressThemeV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `theme` | body | `string` | **yes** | Slug of the theme to install. Hostinger theme slugs (hostinger-blog, hostinger-affiliate-theme, hostinger-ai-theme) trigger the custom installer and forward the optional palette/layout/font fields; a… — min length 1; max length 50 |
| `palette` | body | `string` | no | Palette identifier. Only applied when the theme is a Hostinger theme; the default is used when omitted. — default `"palette1"`; min length 1; max length 50 |
| `layout` | body | `string` | no | Layout identifier. Only applied when the theme is a Hostinger theme; the default is used when omitted. — default `"layout1"`; min length 1; max length 50 |
| `font` | body | `string` | no | Font identifier. Only applied when the theme is a Hostinger theme; the default is used when omitted. — one of `professional`, `modern`, `elegant`, `creative`, `dynamic`, `default`; default `"default"` |

</details>

<details><summary><code>hostingUninstallWordPressThemesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `themes` | body | `array` | **yes** | Slugs of the installed themes to uninstall. |

</details>

<details><summary><code>hostingUpdateWordPressThemesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |
| `themes` | body | `array` | **yes** | Slugs of the installed themes to update to their latest version. |

</details>

<details><summary><code>hostingListInstalledWordPressThemesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `username` | path | `string` | **yes** |  |
| `software` | path | `string` | **yes** | WordPress installation (software) identifier |

</details>

<details><summary><code>hostingListWordPressThemesV1</code> — parameters</summary>

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| `order_id` | query | `integer` | no | Optionally scope themes to a specific order. |
| `search` | query | `string` | no | Search term to match against theme names. |

</details>

---

## Coverage

All **378** operations are generated onto `HostingerClient` at module load and are dispatchable
through the single IPC channel in `src/main.js`. On top of them the client keeps a set of hand-written,
shape-tolerant convenience methods used by the VPS UI (`listVMs`, `getVM`, `getMetrics`, `listFirewalls`,
`getSnapshot`, …) which decode the loose response shapes into stable JS objects.

| Product | Operations |
|---|---:|
| Agency Hosting | 36 |
| Billing | 9 |
| DNS | 8 |
| Domain Access Verifier | 1 |
| Domains | 40 |
| Ecommerce | 29 |
| Horizons | 6 |
| Hosting | 57 |
| Mail | 38 |
| Reach | 52 |
| VPS | 64 |
| WordPress | 38 |
| **Total** | **378** |
