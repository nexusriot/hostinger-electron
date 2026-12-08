'use strict';

// Hostinger API client — a JS port of the Go `internal/hostinger` package.
// Same shape-tolerant decoders, same OpenAPI-aligned endpoints and quirks
// (VM uses `state`; memory/disk are MB; snapshot is singular per VM; hostname /
// root-password use PUT; PTR needs the IPv4 address ID; metrics v2 takes a
// trailing `period`; root SSH keys are managed per VM). Bearer auth. `429` is
// always retried (honouring Retry-After); `5xx` and network failures are
// retried only for idempotent verbs, so a POST that may already have been
// processed (a purchase, a send) is never repeated. Only network seam.

const { OPERATIONS, findOperation, SPEC_VERSION, BASE_URL } = require('./api-catalog');

const DEFAULT_BASE = BASE_URL;
// Page size asked for wherever the API accepts `per_page` (its documented max).
const PAGE_SIZE = 100;
const MAX_RETRIES = 3;
const REQUEST_TIMEOUT_MS = 20000;
// Longest Retry-After the client will sit out before giving the error back.
const MAX_RETRY_AFTER_MS = 15000;
// Verbs that are safe to repeat after a failure whose outcome is unknown.
const IDEMPOTENT = new Set(['GET', 'HEAD', 'PUT', 'DELETE']);
// Metrics v2 trailing ranges (and their resolution): daily 5m, weekly/monthly 1h, 6months 1d.
const METRIC_PERIODS = ['daily', 'weekly', 'monthly', '6months'];
// A VPS action is finished once it reaches one of these states.
const ACTION_FINAL = ['success', 'error', 'cancelled'];
// How long a rate-limit reading stays meaningful: the API counts per minute.
const RATE_WINDOW_MS = 60000;

class HError extends Error {
  constructor(message, status, method, path, extra) {
    super(message);
    this.name = 'HError';
    this.status = status; this.method = method; this.path = path;
    // correlationId identifies the request in Hostinger's logs (quote it to
    // support); errors is the per-field map a 422 carries.
    this.correlationId = (extra && extra.correlationId) || '';
    this.errors = (extra && extra.errors) || null;
  }
}

class HostingerClient {
  constructor({ tokenProvider, baseURLProvider }) {
    this._token = tokenProvider;
    this._base = baseURLProvider;
    this._rate = null;
    this._sleep = sleep;   // seam for tests
  }

  // rateLimit is the budget the API reported on the most recent response:
  // `{ limit, remaining, at }` (requests per minute, epoch ms), or null before
  // the first authenticated answer.
  get rateLimit() { return this._rate ? { ...this._rate } : null; }

  _noteRate(resp) {
    const limit = parseInt(headerOf(resp, 'x-ratelimit-limit'), 10);
    const remaining = parseInt(headerOf(resp, 'x-ratelimit-remaining'), 10);
    if (Number.isFinite(limit) && Number.isFinite(remaining)) this._rate = { limit, remaining, at: Date.now() };
  }

  // _pace slows a multi-page walk down once the budget runs low, to the rate
  // the limit allows, instead of racing into a 429 (and, repeated, an IP block).
  async _pace() {
    const wait = paceDelayMS(this._rate);
    if (wait > 0) await this._sleep(wait);
  }
  get token() { return (this._token() || '').trim(); }
  get baseURL() { return ((this._base() || '').trim() || DEFAULT_BASE).replace(/\/+$/, ''); }

  async _do(method, path, body) {
    const token = this.token;
    if (!token) throw new HError('Hostinger API token is empty', 0, method, path);
    const url = this.baseURL + path;
    const headers = { Authorization: 'Bearer ' + token, Accept: 'application/json' };
    const opts = { method, headers };
    if (body !== undefined && body !== null) {
      headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const canRepeat = IDEMPOTENT.has(method);
    let lastErr = null;
    let wait = 0;
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      if (attempt > 0) await sleep(wait || 500 * (1 << (attempt - 1)));
      wait = 0;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
      opts.signal = ctrl.signal;
      let resp, text;
      try { resp = await fetch(url, opts); text = await resp.text(); }
      catch (e) {
        clearTimeout(timer);
        const why = e && e.name === 'AbortError' ? `timed out after ${REQUEST_TIMEOUT_MS / 1000}s` : (e && e.message) || 'network error';
        lastErr = new HError(`http ${method} ${path}: ${why}`, 0, method, path);
        // The request may have reached the server: only repeat what is safe to.
        if (canRepeat) continue;
        throw lastErr;
      }
      clearTimeout(timer);
      this._noteRate(resp);
      if (resp.status < 200 || resp.status >= 300) {
        const err = apiError(method, path, resp.status, text, headerOf(resp, 'x-correlation-id'));
        // 429 means the request was refused before it ran, so any verb may
        // retry it; a 5xx says nothing about what the server already did.
        if (resp.status === 429) { lastErr = err; wait = retryAfterMS(headerOf(resp, 'retry-after')); continue; }
        if (resp.status >= 500 && canRepeat) { lastErr = err; continue; }
        throw err;
      }
      if (!text) return null;
      try { return JSON.parse(text); } catch { return text; }
    }
    throw lastErr || new HError('request failed', 0, method, path);
  }

  // ===== Virtual machines =====
  async listVMs() { return (await this._listPaged('/api/vps/v1/virtual-machines')).map(decodeVM); }
  async getVM(id) { return decodeSingle(await this._do('GET', `/api/vps/v1/virtual-machines/${seg(id)}`), decodeVM); }
  async startVM(id) { return decodeAction(await this._do('POST', `/api/vps/v1/virtual-machines/${seg(id)}/start`)); }
  async stopVM(id) { return decodeAction(await this._do('POST', `/api/vps/v1/virtual-machines/${seg(id)}/stop`)); }
  async restartVM(id) { return decodeAction(await this._do('POST', `/api/vps/v1/virtual-machines/${seg(id)}/restart`)); }
  async startRecovery(id, rootPassword) { return decodeAction(await this._do('POST', `/api/vps/v1/virtual-machines/${seg(id)}/recovery`, { root_password: rootPassword })); }
  async stopRecovery(id) { return decodeAction(await this._do('DELETE', `/api/vps/v1/virtual-machines/${seg(id)}/recovery`)); }
  async recreateVM(id, templateID, password, sshKeys) {
    const body = { template_id: Number(templateID) };
    if (password) body.password = password;
    if (cleanKeys(sshKeys).length) body.ssh_keys = cleanKeys(sshKeys);
    return decodeAction(await this._do('POST', `/api/vps/v1/virtual-machines/${seg(id)}/recreate`, body));
  }
  setRootPassword(id, password) { return this._do('PUT', `/api/vps/v1/virtual-machines/${seg(id)}/root-password`, { password }); }
  setHostname(id, hostname) { return this._do('PUT', `/api/vps/v1/virtual-machines/${seg(id)}/hostname`, { hostname }); }
  resetHostname(id) { return this._do('DELETE', `/api/vps/v1/virtual-machines/${seg(id)}/hostname`); }
  setPTR(id, ipAddressID, domain) { return this._do('POST', `/api/vps/v1/virtual-machines/${seg(id)}/ptr/${seg(ipAddressID)}`, { domain }); }
  deletePTR(id, ipAddressID) { return this._do('DELETE', `/api/vps/v1/virtual-machines/${seg(id)}/ptr/${seg(ipAddressID)}`); }
  async updateNameservers(id, ns1, ns2, ns3) {
    const body = { ns1, ns2 };
    if (ns3) body.ns3 = ns3;
    return decodeAction(await this._do('PUT', `/api/vps/v1/virtual-machines/${seg(id)}/nameservers`, body));
  }
  setPanelPassword(id, password) { return this._do('PUT', `/api/vps/v1/virtual-machines/${seg(id)}/panel-password`, { password }); }
  // purchaseVM SPENDS REAL MONEY. setup = {templateID, dataCenterID, postInstallScriptID?, password?, hostname?, installMonarx?, enableBackups?, ns1?, ns2?}
  async purchaseVM(itemID, paymentMethodID, setup) {
    const body = { item_id: itemID, setup: vmSetupBody(setup) };
    if (paymentMethodID) body.payment_method_id = Number(paymentMethodID);
    const r = await this._do('POST', '/api/vps/v1/virtual-machines', body);
    return isObj(r) && isObj(r.data) ? r.data : asObj(r);
  }
  // setupVM provisions an already-purchased (unconfigured) VM.
  async setupVM(id, setup) { return decodeAction(await this._do('POST', `/api/vps/v1/virtual-machines/${seg(id)}/setup`, vmSetupBody(setup))); }

  // snapshot (singular, one per VM) — returns null if none (404)
  async getSnapshot(vmID) {
    let resp;
    try { resp = await this._do('GET', `/api/vps/v1/virtual-machines/${seg(vmID)}/snapshot`); }
    catch (e) { if (e.status === 404) return null; throw e; }
    return decodeSingle(resp, decodeSnapshot);
  }
  createSnapshot(vmID) { return this._do('POST', `/api/vps/v1/virtual-machines/${seg(vmID)}/snapshot`); }
  deleteSnapshot(vmID) { return this._do('DELETE', `/api/vps/v1/virtual-machines/${seg(vmID)}/snapshot`); }
  async restoreSnapshot(vmID) { return decodeAction(await this._do('POST', `/api/vps/v1/virtual-machines/${seg(vmID)}/snapshot/restore`)); }

  // backups
  async listBackups(vmID) { return extractItems(await this._do('GET', `/api/vps/v1/virtual-machines/${seg(vmID)}/backups`)).map(decodeBackup); }
  async restoreBackup(vmID, backupID) { return decodeAction(await this._do('POST', `/api/vps/v1/virtual-machines/${seg(vmID)}/backups/${seg(backupID)}/restore`)); }

  // metrics (v2) — `period` is a trailing range: daily | weekly | monthly | 6months.
  async getMetrics(vmID, period) {
    const p = METRIC_PERIODS.includes(period) ? period : 'daily';
    return decodeMetrics(unwrapObj(await this._do('GET', `/api/vps/v2/virtual-machines/${seg(vmID)}/metrics?period=${p}`)));
  }

  // actions
  async getAction(vmID, actionID) { return decodeAction(await this._do('GET', `/api/vps/v1/virtual-machines/${seg(vmID)}/actions/${seg(actionID)}`)); }
  // waitForAction polls a VPS action until it is final (`success`, `error`,
  // `cancelled`) and resolves with the last record. Like waitForJob it gives up
  // after `timeoutMS`, marking the record `timedOut`, rather than poll forever.
  async waitForAction(vmID, actionID, { intervalMS = 3000, timeoutMS = 300000 } = {}) {
    const deadline = Date.now() + timeoutMS;
    for (;;) {
      const act = await this.getAction(vmID, actionID);
      if (ACTION_FINAL.includes(act.state)) return act;
      if (Date.now() + intervalMS > deadline) return { ...act, timedOut: true };
      await this._sleep(intervalMS);
    }
  }
  async listActions(vmID) { return (await this._listPaged(`/api/vps/v1/virtual-machines/${seg(vmID)}/actions`)).map(decodeActionRecord); }

  // ===== Firewalls =====
  async listFirewalls() { return (await this._listPaged('/api/vps/v1/firewall')).map(decodeFirewallGroup); }
  async getFirewall(id) { return decodeSingle(await this._do('GET', `/api/vps/v1/firewall/${seg(id)}`), decodeFirewallGroup); }
  async createFirewall(name) { return decodeSingle(await this._do('POST', '/api/vps/v1/firewall', { name }), decodeFirewallGroup); }
  deleteFirewall(id) { return this._do('DELETE', `/api/vps/v1/firewall/${seg(id)}`); }
  async attachFirewall(firewallID, vmID) { return decodeAction(await this._do('POST', `/api/vps/v1/firewall/${seg(firewallID)}/activate/${seg(vmID)}`)); }
  async detachFirewall(firewallID, vmID) { return decodeAction(await this._do('POST', `/api/vps/v1/firewall/${seg(firewallID)}/deactivate/${seg(vmID)}`)); }
  async createFirewallRule(firewallID, protocol, port, source, sourceDetail) {
    [protocol, source] = normalizeFirewallRule(protocol, source);
    const body = { protocol, port, source };
    if (sourceDetail) body.source_detail = sourceDetail;
    return decodeSingle(await this._do('POST', `/api/vps/v1/firewall/${seg(firewallID)}/rules`, body), decodeFirewallRule);
  }
  async updateFirewallRule(firewallID, ruleID, protocol, port, source, sourceDetail) {
    [protocol, source] = normalizeFirewallRule(protocol, source);
    const body = { protocol, port, source };
    if (sourceDetail) body.source_detail = sourceDetail;
    return decodeSingle(await this._do('PUT', `/api/vps/v1/firewall/${seg(firewallID)}/rules/${seg(ruleID)}`, body), decodeFirewallRule);
  }
  deleteFirewallRule(firewallID, ruleID) { return this._do('DELETE', `/api/vps/v1/firewall/${seg(firewallID)}/rules/${seg(ruleID)}`); }
  // syncFirewall re-pushes a group (is_synced=false) to every VM it is assigned to.
  syncFirewall(firewallID) { return this._do('POST', `/api/vps/v1/firewall/${seg(firewallID)}/sync`); }

  // ===== Public keys (account-level; deprecated by the API, no replacement) =====
  async listPublicKeys() { return (await this._listPaged('/api/vps/v1/public-keys')).map(decodePublicKey); }
  async createPublicKey(name, key) { return decodeSingle(await this._do('POST', '/api/vps/v1/public-keys', { name, key }), decodePublicKey); }
  deletePublicKey(id) { return this._do('DELETE', `/api/vps/v1/public-keys/${seg(id)}`); }

  // ===== Root SSH keys (per VM) =====
  // `keys` are public keys in OpenSSH format; add/remove answer with the VM's
  // resulting key list.
  async listVMSSHKeys(vmID) { return extractItems(await this._do('GET', `/api/vps/v1/virtual-machines/${seg(vmID)}/ssh-keys`)).map(decodeSSHKey); }
  async addVMSSHKeys(vmID, keys) { return extractItems(await this._do('POST', `/api/vps/v1/virtual-machines/${seg(vmID)}/ssh-keys`, { keys: cleanKeys(keys) })).map(decodeSSHKey); }
  async removeVMSSHKeys(vmID, keys) { return extractItems(await this._do('DELETE', `/api/vps/v1/virtual-machines/${seg(vmID)}/ssh-keys`, { keys: cleanKeys(keys) })).map(decodeSSHKey); }

  // ===== Docker (per VM) =====
  async listDockerProjects(vmID) { return extractItems(await this._do('GET', `/api/vps/v1/virtual-machines/${seg(vmID)}/docker`)).map(decodeDockerProject); }
  async getDockerProject(vmID, name) { return decodeSingle(await this._do('GET', `/api/vps/v1/virtual-machines/${seg(vmID)}/docker/${seg(name)}`), decodeDockerProject); }
  async listDockerContainers(vmID, name) { return extractItems(await this._do('GET', `/api/vps/v1/virtual-machines/${seg(vmID)}/docker/${seg(name)}/containers`)).map(decodeDockerContainer); }
  async getDockerLogs(vmID, name) { return extractLogLines(await this._do('GET', `/api/vps/v1/virtual-machines/${seg(vmID)}/docker/${seg(name)}/logs`)); }
  startDockerProject(vmID, name) { return this._do('POST', `/api/vps/v1/virtual-machines/${seg(vmID)}/docker/${seg(name)}/start`); }
  stopDockerProject(vmID, name) { return this._do('POST', `/api/vps/v1/virtual-machines/${seg(vmID)}/docker/${seg(name)}/stop`); }
  restartDockerProject(vmID, name) { return this._do('POST', `/api/vps/v1/virtual-machines/${seg(vmID)}/docker/${seg(name)}/restart`); }
  updateDockerProject(vmID, name) { return this._do('POST', `/api/vps/v1/virtual-machines/${seg(vmID)}/docker/${seg(name)}/update`); }
  downDockerProject(vmID, name) { return this._do('DELETE', `/api/vps/v1/virtual-machines/${seg(vmID)}/docker/${seg(name)}/down`); }
  // createDockerProject — content is the compose YAML; environment is optional.
  async createDockerProject(vmID, name, content, environment) {
    const body = { project_name: name, content };
    if (environment) body.environment = environment;
    return decodeAction(await this._do('POST', `/api/vps/v1/virtual-machines/${seg(vmID)}/docker`, body));
  }

  // ===== Post-install scripts =====
  async listPostInstallScripts() { return (await this._listPaged('/api/vps/v1/post-install-scripts')).map(decodePostInstallScript); }
  async getPostInstallScript(id) { return decodeSingle(await this._do('GET', `/api/vps/v1/post-install-scripts/${seg(id)}`), decodePostInstallScript); }
  async createPostInstallScript(name, content) { return decodeSingle(await this._do('POST', '/api/vps/v1/post-install-scripts', { name, content }), decodePostInstallScript); }
  async updatePostInstallScript(id, name, content) { return decodeSingle(await this._do('PUT', `/api/vps/v1/post-install-scripts/${seg(id)}`, { name, content }), decodePostInstallScript); }
  deletePostInstallScript(id) { return this._do('DELETE', `/api/vps/v1/post-install-scripts/${seg(id)}`); }

  // ===== Malware scanner (Monarx) =====
  // getMonarx returns {installed:false} on 404 (agent not installed).
  async getMonarx(vmID) {
    let resp;
    try { resp = await this._do('GET', `/api/vps/v1/virtual-machines/${seg(vmID)}/monarx`); }
    catch (e) { if (e.status === 404) return { installed: false, raw: {} }; throw e; }
    const m = isObj(resp) && isObj(resp.data) ? resp.data : asObj(resp);
    return {
      installed: true,
      records: mapInt(m, 'records'), malicious: mapInt(m, 'malicious'), compromised: mapInt(m, 'compromised'),
      scannedFiles: mapInt(m, 'scanned_files'),
      scanStartedAt: mapTimeStr(m, 'scan_started_at'), scanEndedAt: mapTimeStr(m, 'scan_ended_at'), raw: m,
    };
  }
  async installMonarx(vmID) { return decodeAction(await this._do('POST', `/api/vps/v1/virtual-machines/${seg(vmID)}/monarx`)); }
  async uninstallMonarx(vmID) { return decodeAction(await this._do('DELETE', `/api/vps/v1/virtual-machines/${seg(vmID)}/monarx`)); }

  // ===== Billing =====
  async listSubscriptions() { return (await this._listPaged('/api/billing/v1/subscriptions')).map(decodeSubscription); }
  enableAutoRenewal(subID) { return this._do('PATCH', `/api/billing/v1/subscriptions/${seg(subID)}/auto-renewal/enable`); }
  disableAutoRenewal(subID) { return this._do('DELETE', `/api/billing/v1/subscriptions/${seg(subID)}/auto-renewal/disable`); }
  async listPaymentMethods() { return (await this._listPaged('/api/billing/v1/payment-methods')).map(decodePaymentMethod); }
  setDefaultPaymentMethod(id) { return this._do('POST', `/api/billing/v1/payment-methods/${seg(id)}`); }
  deletePaymentMethod(id) { return this._do('DELETE', `/api/billing/v1/payment-methods/${seg(id)}`); }
  async listCatalog() { return (await this._listPaged('/api/billing/v1/catalog')).map(decodeCatalogItem); }

  // ===== DNS =====
  async getDNSRecords(domain) { return extractItems(await this._do('GET', `/api/dns/v1/zones/${seg(domain)}`)).map(decodeDNSRecord); }
  // updateDNSRecords: zone = [{name,type,ttl,records:[{content}]}]. `overwrite`
  // replaces the records matching each given name+type (not the whole zone);
  // without it TTLs are updated and the given records appended.
  updateDNSRecords(domain, zone, overwrite) { return this._do('PUT', `/api/dns/v1/zones/${seg(domain)}`, { overwrite: !!overwrite, zone: encodeZone(zone) }); }
  // deleteDNSRecords: filters = [{name,type}]
  deleteDNSRecords(domain, filters) { return this._do('DELETE', `/api/dns/v1/zones/${seg(domain)}`, { filters: (filters || []).map((r) => ({ name: r.name, type: r.type })) }); }
  resetDNS(domain) { return this._do('POST', `/api/dns/v1/zones/${seg(domain)}/reset`); }
  validateDNSRecords(domain, zone, overwrite) { return this._do('POST', `/api/dns/v1/zones/${seg(domain)}/validate`, { overwrite: !!overwrite, zone: encodeZone(zone) }); }
  async listDNSSnapshots(domain) { return extractItems(await this._do('GET', `/api/dns/v1/snapshots/${seg(domain)}`)).map(decodeDNSSnapshot); }
  restoreDNSSnapshot(domain, snapshotID) { return this._do('POST', `/api/dns/v1/snapshots/${seg(domain)}/${seg(snapshotID)}/restore`); }

  // ===== Domains =====
  async listDomains() { return (await this._listPaged('/api/domains/v1/portfolio')).map(decodeDomain); }
  async getDomain(domain) { return decodeDomainDetail(await this._do('GET', `/api/domains/v1/portfolio/${seg(domain)}`)); }
  enableDomainLock(domain) { return this._do('PUT', `/api/domains/v1/portfolio/${seg(domain)}/domain-lock`); }
  disableDomainLock(domain) { return this._do('DELETE', `/api/domains/v1/portfolio/${seg(domain)}/domain-lock`); }
  enableDomainPrivacy(domain) { return this._do('PUT', `/api/domains/v1/portfolio/${seg(domain)}/privacy-protection`); }
  disableDomainPrivacy(domain) { return this._do('DELETE', `/api/domains/v1/portfolio/${seg(domain)}/privacy-protection`); }
  updateDomainNameservers(domain, ns1, ns2, ns3, ns4) {
    const body = { ns1, ns2 };
    if (ns3) body.ns3 = ns3;
    if (ns4) body.ns4 = ns4;
    return this._do('PUT', `/api/domains/v1/portfolio/${seg(domain)}/nameservers`, body);
  }
  async checkDomainAvailability(name, tlds, withAlternatives) {
    const body = { domain: name, tlds: tlds || [], with_alternatives: !!withAlternatives };
    return extractItems(await this._do('POST', '/api/domains/v1/availability', body)).map((it) => ({
      domain: mapStr(it, 'domain'), isAvailable: mapBool(it, 'is_available'),
      isAlternative: mapBool(it, 'is_alternative'), restriction: mapStr(it, 'restriction'),
    }));
  }

  // ===== Reference =====
  async listTemplates() { return extractItems(await this._do('GET', '/api/vps/v1/templates')).map((it) => ({ id: mapInt(it, 'id'), name: mapStr(it, 'name'), description: mapStr(it, 'description'), documentation: mapStr(it, 'documentation'), raw: it })); }
  async getTemplate(id) { const m = unwrapObj(await this._do('GET', `/api/vps/v1/templates/${seg(id)}`)); return { id: mapInt(m, 'id'), name: mapStr(m, 'name'), description: mapStr(m, 'description'), documentation: mapStr(m, 'documentation'), raw: m }; }
  async listDataCenters() { return extractItems(await this._do('GET', '/api/vps/v1/data-centers')).map((it) => ({ id: mapInt(it, 'id'), name: mapStr(it, 'name'), city: mapStr(it, 'city'), location: mapStr(it, 'location'), continent: mapStr(it, 'continent'), raw: it })); }

  // listPaged walks ?page=N over a literal path. The page size is never
  // assumed — see collectPages.
  _listPaged(path) {
    const sep = path.includes('?') ? '&' : '?';
    return collectPages((page) => this._do('GET', `${path}${sep}page=${page}`), 100, () => this._pace());
  }

  // ===== catalogue-driven surface (every documented operation) =====

  // request runs any catalogued operation by client method name or OpenAPI
  // operationId. `params` is one flat object: path parameters, query
  // parameters and body fields are routed by the catalogue, so callers never
  // have to remember which is which. The `{ path, query, body }` shape is
  // accepted too, for the rare field that collides across sections.
  async request(key, params) {
    return unwrapData(await this.requestRaw(key, params));
  }

  // requestRaw is request() without envelope unwrapping — it hands back the
  // literal response body, so callers can read `meta` (pagination) or a bare
  // success payload.
  async requestRaw(key, params) {
    const op = findOperation(key);
    if (!op) throw new HError('unknown API operation: ' + key, 0, '', '');
    const { path, body } = buildRequest(op, params);
    return this._do(op.method, path, body);
  }

  // listAll walks every page of a paginated operation and concatenates the
  // items. Non-paginated operations fall back to a single request.
  async listAll(key, params) {
    const op = findOperation(key);
    if (!op) throw new HError('unknown API operation: ' + key, 0, '', '');
    if (!op.paged) return extractItems(await this.requestRaw(key, params));
    const wantsPerPage = op.params.some((p) => p.in === 'query' && p.name === 'per_page');
    return collectPages((page) => {
      const args = { ...(params || {}), page };
      if (wantsPerPage) args.per_page = PAGE_SIZE;
      return this.requestRaw(key, args);
    }, 100, () => this._pace());
  }

  // waitForJob polls a queued hosting operation (the `job_id` a `202 Accepted`
  // answers with) until it is `succeeded` or `failed`, and resolves with the
  // final job record. It gives up — resolving with the last record seen, marked
  // `timedOut` — rather than polling forever.
  async waitForJob(jobID, { intervalMS = 2000, timeoutMS = 180000 } = {}) {
    const deadline = Date.now() + timeoutMS;
    for (;;) {
      const job = unwrapObj(await this._do('GET', `/api/hosting/v1/jobs/${seg(jobID)}`));
      if (job.status === 'succeeded' || job.status === 'failed') return job;
      if (Date.now() + intervalMS > deadline) return { ...job, timedOut: true };
      await sleep(intervalMS);
    }
  }
}

// collectPages walks a paginated endpoint to the end. The page size is a
// property of the server, not of this client: endpoints answer with 15, 25, 50
// or 100 items depending on the collection, and an endpoint that accepts
// `per_page` may still clamp it. So the walk is driven by the `meta` block
// (`total` / `per_page`) when the API sends one, and otherwise by the size of
// the first page — never by a hard-coded guess, which would silently drop
// everything past the assumed page boundary.
async function collectPages(fetchPage, maxPages = 100, pace) {
  let all = [];
  let observedSize = 0;
  let prevKey = '';
  for (let page = 1; page <= maxPages; page++) {
    if (page > 1 && pace) await pace();
    const resp = await fetchPage(page);
    const items = extractItems(resp);

    // Some endpoints are paginated in the spec but ignore `page` and keep
    // answering with the first page. Detect the repeat, drop it, and stop —
    // otherwise the walk would loop to the cap and duplicate every row.
    const key = pageKey(items);
    if (items.length && key === prevKey) break;
    prevKey = key;

    all = all.concat(items);
    if (!items.length) break;

    const meta = isObj(resp) && isObj(resp.meta) ? resp.meta : null;
    const total = meta ? toInt(meta.total) : 0;
    const perPage = meta ? toInt(meta.per_page) : 0;
    if (total > 0 && all.length >= total) break;
    if (perPage > 0) { if (items.length < perPage) break; continue; }
    if (total > 0) continue;

    if (!observedSize) observedSize = items.length;
    if (items.length < observedSize) break;
  }
  return all;
}

// pageKey fingerprints a page cheaply: identifiers when the records carry any,
// the records themselves otherwise.
function pageKey(items) {
  if (!items.length) return '';
  return JSON.stringify(items.map((it) => {
    if (!isObj(it)) return it;
    for (const k of ['id', 'uuid', 'uid', 'name', 'domain', 'email']) if (it[k] !== undefined) return it[k];
    return it;
  })).slice(0, 8000);
}

function toInt(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.trunc(v);
  if (typeof v === 'string') { const n = parseInt(v, 10); return Number.isFinite(n) ? n : 0; }
  return 0;
}

// buildRequest resolves an operation + flat params object into the concrete
// path (with path params substituted and query string appended) and JSON body.
// Exported for tests; throws HError when a required input is missing.
function buildRequest(op, params) {
  const src = params && typeof params === 'object' && !Array.isArray(params) ? params : {};
  const structured = isObj(src.path) || isObj(src.query) || isObj(src.body);
  const fromPath = structured ? asObj(src.path) : src;
  const fromQuery = structured ? asObj(src.query) : src;
  const fromBody = structured ? asObj(src.body) : src;

  const pathParams = op.params.filter((p) => p.in === 'path');
  const queryParams = op.params.filter((p) => p.in === 'query');
  const bodyFields = (op.body && op.body.fields) || [];
  const claimed = new Set([...pathParams, ...queryParams].map((p) => p.name));

  let path = op.path;
  for (const p of pathParams) {
    const v = fromPath[p.name];
    if (v === undefined || v === null || v === '') {
      throw new HError(`${op.name}: missing required path parameter "${p.name}"`, 0, op.method, op.path);
    }
    path = path.replace('{' + p.name + '}', encodeURIComponent(String(v)));
  }

  const query = [];
  for (const p of queryParams) {
    const v = fromQuery[p.name];
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v)) {
      if (!v.length) continue;
      // `explode: false` in the spec means a single comma-separated value;
      // otherwise the parameter repeats once per item.
      if (p.explode === false) query.push(`${encodeURIComponent(p.name)}=${encodeURIComponent(v.join(','))}`);
      else for (const item of v) query.push(`${encodeURIComponent(p.name)}=${encodeURIComponent(String(item))}`);
    } else query.push(`${encodeURIComponent(p.name)}=${encodeURIComponent(String(v))}`);
  }
  if (query.length) path += (path.includes('?') ? '&' : '?') + query.join('&');

  let body;
  if (op.body) {
    body = {};
    if (structured) {
      for (const [k, v] of Object.entries(fromBody)) if (v !== undefined) body[k] = v;
    } else {
      // flat mode: everything that is not a path/query parameter is body. Known
      // body fields are copied by name; unknown extras pass through so the app
      // keeps working if the API gains a field before the spec is refreshed.
      for (const f of bodyFields) if (fromBody[f.name] !== undefined) body[f.name] = fromBody[f.name];
      for (const [k, v] of Object.entries(fromBody)) {
        if (v === undefined || claimed.has(k) || k in body) continue;
        if (bodyFields.some((f) => f.name === k)) continue;
        body[k] = v;
      }
    }
    for (const f of bodyFields) {
      if (!f.required) continue;
      const v = body[f.name];
      if (v === undefined || v === null || v === '') {
        throw new HError(`${op.name}: missing required body field "${f.name}"`, 0, op.method, op.path);
      }
    }
    if (!Object.keys(body).length && !(op.body.required && bodyFields.length)) body = undefined;
  }
  // A GET cannot carry a body through fetch (and proxies drop one anyway). The
  // one operation documented that way — the domain-verification lookup — gets
  // its fields as bracketed query parameters instead, which the API reads from
  // the same input bag.
  if (body && (op.method === 'GET' || op.method === 'HEAD')) {
    const extra = bracketQuery(body);
    if (extra.length) path += (path.includes('?') ? '&' : '?') + extra.join('&');
    body = undefined;
  }
  return { path, body };
}

// bracketQuery serialises an object the way PHP/Laravel parse a query string:
// `{ domains: ['a', 'b'], f: { x: 1 } }` → `domains[]=a&domains[]=b&f[x]=1`.
function bracketQuery(value, prefix) {
  const out = [];
  const put = (key, v) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) for (const item of v) put(`${key}[]`, item);
    else if (isObj(v)) for (const [k, x] of Object.entries(v)) put(`${key}[${k}]`, x);
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  };
  for (const [k, v] of Object.entries(value || {})) put(prefix ? `${prefix}[${k}]` : k, v);
  return out;
}

// unwrapData strips the `{ data: … }` envelope the API wraps most payloads in.
function unwrapData(resp) {
  if (isObj(resp) && 'data' in resp && (Array.isArray(resp.data) || isObj(resp.data))) return resp.data;
  return resp;
}

// Install one method per catalogued operation. Generated names never collide
// with the hand-written convenience methods above (they all carry a product
// prefix: vps…, hosting…, dns…, mail…, reach…), and a collision would be a
// generator bug, so it throws loudly rather than silently shadowing.
for (const op of OPERATIONS) {
  if (Object.prototype.hasOwnProperty.call(HostingerClient.prototype, op.name)) {
    throw new Error('generated method collides with a hand-written one: ' + op.name);
  }
  Object.defineProperty(HostingerClient.prototype, op.name, {
    value: function (params) { return this.request(op.name, params); },
    writable: true, configurable: true, enumerable: false,
  });
}

// ============================ helpers ============================
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// seg encodes one path segment, so an id or domain can never reshape the URL.
const seg = (v) => encodeURIComponent(String(v));
const cleanKeys = (keys) => (Array.isArray(keys) ? keys : [keys]).map((k) => String(k || '').trim()).filter(Boolean);
const headerOf = (resp, name) => (resp && resp.headers && typeof resp.headers.get === 'function' ? resp.headers.get(name) || '' : '');

// paceDelayMS says how long to wait before the next request of a page walk.
// While more than a tenth of the per-minute budget (at least 5 calls) is left
// there is no wait; below that the walk drops to the pace the limit sustains.
// A reading older than the rate window says nothing about the present.
function paceDelayMS(rate, now = Date.now()) {
  if (!rate || !(rate.limit > 0) || now - rate.at > RATE_WINDOW_MS) return 0;
  if (rate.remaining > Math.max(5, Math.floor(rate.limit / 10))) return 0;
  return Math.ceil(RATE_WINDOW_MS / rate.limit);
}

// retryAfterMS reads a Retry-After header (seconds, or an HTTP date) into a
// bounded delay; 0 means "use the default back-off".
function retryAfterMS(value) {
  if (!value) return 0;
  const secs = Number(value);
  const ms = Number.isFinite(secs) ? secs * 1000 : Date.parse(value) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.min(ms, MAX_RETRY_AFTER_MS);
}

// apiError turns a failed response into an HError. Hostinger errors are JSON:
// `{ message, correlation_id }`, plus an `errors` map (field → messages) on a
// 422. Older responses used `error`; anything else is quoted as-is.
function apiError(method, path, status, text, headerCorrelationID) {
  let detail = String(text || '').trim().slice(0, 300);
  let correlationId = headerCorrelationID || '';
  let errors = null;
  try {
    const j = JSON.parse(text);
    if (isObj(j)) {
      const msg = typeof j.message === 'string' ? j.message : (typeof j.error === 'string' ? j.error : '');
      if (msg) detail = msg;
      if (typeof j.correlation_id === 'string' && j.correlation_id) correlationId = j.correlation_id;
      if (isObj(j.errors)) {
        errors = j.errors;
        const fields = Object.entries(j.errors)
          .map(([k, v]) => `${k}: ${(Array.isArray(v) ? v : [v]).join(' ')}`).join('; ');
        if (fields) detail += ` [${fields.slice(0, 400)}]`;
      }
    }
  } catch { /* not JSON — keep the raw text */ }
  const tail = correlationId ? ` (correlation_id ${correlationId})` : '';
  return new HError(`api ${method} ${path} => ${status}: ${detail}${tail}`, status, method, path, { correlationId, errors });
}
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const asObj = (v) => (isObj(v) ? v : {});
const unwrapObj = (resp) => (isObj(resp) && isObj(resp.data) ? resp.data : asObj(resp));

// normalizeFirewallRule maps loose protocol/source values onto the enums the
// API requires: protocol → TCP|UDP|ICMP|GRE|ESP|AH|ICMPv6|SSH|HTTP|HTTPS|MySQL|
// PostgreSQL|any ; source → any|custom. Returns [protocol, source].
function normalizeFirewallRule(protocol, source) {
  const p = String(protocol || '').trim().toLowerCase();
  const protoMap = {
    tcp: 'TCP', udp: 'UDP', icmp: 'ICMP', icmpv6: 'ICMPv6', gre: 'GRE', esp: 'ESP',
    ah: 'AH', ssh: 'SSH', http: 'HTTP', https: 'HTTPS', mysql: 'MySQL',
    postgresql: 'PostgreSQL', postgres: 'PostgreSQL', any: 'any', '': 'any',
  };
  const proto = protoMap[p] || String(protocol || '').toUpperCase();
  const s = String(source || '').trim().toLowerCase();
  const src = (s === 'any' || s === 'anywhere' || s === '') ? 'any' : 'custom';
  return [proto, src];
}

// vmSetupBody builds the {template_id, data_center_id, ...} setup object shared
// by purchaseVM and setupVM.
function vmSetupBody(s) {
  s = s || {};
  const b = { template_id: Number(s.templateID || 0), data_center_id: Number(s.dataCenterID || 0) };
  if (s.postInstallScriptID) b.post_install_script_id = Number(s.postInstallScriptID);
  if (s.password) b.password = s.password;
  if (s.hostname) b.hostname = s.hostname;
  if (s.installMonarx) b.install_monarx = true;
  if (s.enableBackups) b.enable_backups = true;
  if (s.ns1) b.ns1 = s.ns1;
  if (s.ns2) b.ns2 = s.ns2;
  return b;
}

// encodeZone turns the JS zone shape into the API request payload.
function encodeZone(zone) {
  return (zone || []).map((r) => {
    const entry = { name: r.name, type: r.type, records: (r.records || []).map((v) => ({ content: v.content })) };
    if (r.ttl > 0) entry.ttl = r.ttl;
    return entry;
  });
}

function extractItems(resp) {
  if (Array.isArray(resp)) return resp.filter(isObj);
  if (isObj(resp) && Array.isArray(resp.data)) return resp.data.filter(isObj);
  return [];
}
function decodeSingle(resp, decode) {
  if (isObj(resp) && isObj(resp.data)) return decode(resp.data);
  if (isObj(resp)) return decode(resp);
  return decode({});
}
function decodeAction(resp) {
  if (!isObj(resp)) return { id: 0, raw: {} };
  if (isObj(resp.data)) return decodeActionRecord(resp.data);
  return decodeActionRecord(resp);
}

// ---- map helpers ----
function mapStr(m, ...keys) {
  if (!isObj(m)) return '';
  for (const k of keys) {
    const v = m[k];
    if (typeof v === 'string') { if (v !== '') return v; }
    else if (typeof v === 'number') { if (v !== 0) return String(Math.trunc(v)); }
    else if (typeof v === 'boolean') return String(v);
  }
  return '';
}
function mapInt(m, ...keys) { if (!isObj(m)) return 0; for (const k of keys) { const v = m[k]; if (typeof v === 'number') return Math.trunc(v); if (typeof v === 'string') { const n = parseInt(v, 10); if (n) return n; } } return 0; }
function mapBool(m, k) { return isObj(m) && m[k] === true; }
function mapTimeStr(m, ...keys) { if (!isObj(m)) return ''; for (const k of keys) { const v = m[k]; if (typeof v === 'string' && v) return v; if (typeof v === 'number' && v > 0) return new Date(v * 1000).toISOString(); } return ''; }

function decodeIPArray(m, key) {
  if (!isObj(m) || !Array.isArray(m[key])) return [];
  return m[key].filter(isObj).map((o) => ({ id: mapInt(o, 'id'), address: mapStr(o, 'address'), ptr: mapStr(o, 'ptr') }));
}

function decodeVM(m) {
  const state = (mapStr(m, 'state', 'status', 'powerState') || '').toLowerCase();
  const v = {
    id: mapStr(m, 'id', 'virtualMachineId', 'vmId'),
    hostname: mapStr(m, 'hostname', 'name', 'label'),
    state, status: state,
    plan: mapStr(m, 'plan'),
    vcpu: mapInt(m, 'cpus', 'vcpu'), ramMB: mapInt(m, 'memory', 'ram'), diskMB: mapInt(m, 'disk'), bandwidthMB: mapInt(m, 'bandwidth'),
    templateID: mapInt(m, 'template_id'), dataCenterID: mapInt(m, 'data_center_id'),
    ns1: mapStr(m, 'ns1'), ns2: mapStr(m, 'ns2'),
    createdAt: mapTimeStr(m, 'created_at', 'createdAt'),
    ipv4: decodeIPArray(m, 'ipv4'), ipv6: decodeIPArray(m, 'ipv6'),
    template: '', region: '', raw: m,
  };
  if (v.ipv4.length) v.ip = v.ipv4[0].address;
  else {
    v.ip = mapStr(m, 'ip', 'ipAddress', 'publicIp');
    if (!v.ip && Array.isArray(m.ipAddresses) && isObj(m.ipAddresses[0])) v.ip = mapStr(m.ipAddresses[0], 'address', 'ip');
  }
  if (isObj(m.template)) { v.template = mapStr(m.template, 'name'); const id = mapInt(m.template, 'id'); if (id) v.templateID = id; }
  if (isObj(m.data_center)) v.region = mapStr(m.data_center, 'city', 'name');
  return v;
}
function primaryIPv4ID(vm) { return (vm.ipv4 && vm.ipv4[0] && vm.ipv4[0].id) || 0; }

function decodeSnapshot(m) { return { id: mapInt(m, 'id'), restoreSeconds: mapInt(m, 'restore_time'), createdAt: mapTimeStr(m, 'created_at'), expiresAt: mapTimeStr(m, 'expires_at'), raw: m }; }
function decodeBackup(m) { return { id: mapInt(m, 'id'), sizeKB: mapInt(m, 'size'), restoreSeconds: mapInt(m, 'restore_time'), location: mapStr(m, 'location'), createdAt: mapTimeStr(m, 'created_at'), raw: m }; }
function decodeActionRecord(m) { return { id: mapInt(m, 'id'), name: mapStr(m, 'name'), state: mapStr(m, 'state'), createdAt: mapTimeStr(m, 'created_at'), updatedAt: mapTimeStr(m, 'updated_at'), raw: m }; }
function decodeFirewallGroup(m) {
  const g = { id: mapInt(m, 'id'), name: mapStr(m, 'name'), isSynced: mapBool(m, 'is_synced'), createdAt: mapTimeStr(m, 'created_at'), updatedAt: mapTimeStr(m, 'updated_at'), rules: [], raw: m };
  if (Array.isArray(m.rules)) g.rules = m.rules.filter(isObj).map(decodeFirewallRule);
  return g;
}
function decodeFirewallRule(m) { return { id: mapInt(m, 'id'), action: mapStr(m, 'action'), protocol: mapStr(m, 'protocol'), port: mapStr(m, 'port'), source: mapStr(m, 'source'), sourceDetail: mapStr(m, 'source_detail'), raw: m }; }
function decodeSSHKey(m) { return { key: mapStr(m, 'key'), type: mapStr(m, 'type'), name: mapStr(m, 'name'), raw: m }; }
function decodePublicKey(m) { return { id: mapInt(m, 'id'), name: mapStr(m, 'name'), key: mapStr(m, 'key'), raw: m }; }
function decodePostInstallScript(m) { return { id: mapInt(m, 'id'), name: mapStr(m, 'name'), content: mapStr(m, 'content'), createdAt: mapTimeStr(m, 'created_at'), updatedAt: mapTimeStr(m, 'updated_at'), raw: m }; }
function decodeCatalogItem(m) {
  const item = { id: mapStr(m, 'id'), name: mapStr(m, 'name'), category: mapStr(m, 'category'), prices: [], raw: m };
  if (Array.isArray(m.prices)) item.prices = m.prices.filter(isObj).map((p) => ({
    id: mapStr(p, 'id'), name: mapStr(p, 'name'), currency: mapStr(p, 'currency', 'currency_code'),
    price: mapInt(p, 'price'), firstPrice: mapInt(p, 'first_period_price', 'first_price'),
    period: mapInt(p, 'period'), periodUnit: mapStr(p, 'period_unit'), raw: p,
  }));
  return item;
}
function decodeDNSRecord(m) {
  const r = { name: mapStr(m, 'name'), type: mapStr(m, 'type'), ttl: mapInt(m, 'ttl'), records: [], raw: m };
  if (Array.isArray(m.records)) r.records = m.records.filter(isObj).map((v) => ({ content: mapStr(v, 'content'), isDisabled: mapBool(v, 'is_disabled') }));
  return r;
}
function decodeDNSSnapshot(m) { return { id: mapInt(m, 'id'), reason: mapStr(m, 'reason'), createdAt: mapTimeStr(m, 'created_at'), raw: m }; }
function decodeDomain(m) { return { id: mapInt(m, 'id'), domain: mapStr(m, 'domain'), type: mapStr(m, 'type'), status: mapStr(m, 'status'), createdAt: mapTimeStr(m, 'created_at'), expiresAt: mapTimeStr(m, 'expires_at'), raw: m }; }
function decodeDomainDetail(resp) {
  const m = unwrapObj(resp);
  const d = {
    domain: mapStr(m, 'domain'), status: mapStr(m, 'status'),
    isPrivacyAllowed: mapBool(m, 'is_privacy_protection_allowed'), isPrivacyProtected: mapBool(m, 'is_privacy_protected'),
    isLockable: mapBool(m, 'is_lockable'), isLocked: mapBool(m, 'is_locked'), ns1: '', ns2: '', raw: m,
  };
  if (isObj(m.name_servers)) { d.ns1 = mapStr(m.name_servers, 'ns1'); d.ns2 = mapStr(m.name_servers, 'ns2'); }
  return d;
}
function decodeSubscription(m) { return { id: mapStr(m, 'id'), name: mapStr(m, 'name'), status: mapStr(m, 'status'), billingPeriod: mapInt(m, 'billing_period'), billingPeriodUnit: mapStr(m, 'billing_period_unit'), currencyCode: mapStr(m, 'currency_code'), totalPrice: mapInt(m, 'total_price'), renewalPrice: mapInt(m, 'renewal_price'), isAutoRenewed: mapBool(m, 'is_auto_renewed'), createdAt: mapTimeStr(m, 'created_at'), expiresAt: mapTimeStr(m, 'expires_at'), nextBillingAt: mapTimeStr(m, 'next_billing_at'), raw: m }; }
function decodePaymentMethod(m) { return { id: mapInt(m, 'id'), name: mapStr(m, 'name'), identifier: mapStr(m, 'identifier'), paymentMethod: mapStr(m, 'payment_method'), isDefault: mapBool(m, 'is_default'), isExpired: mapBool(m, 'is_expired'), isSuspended: mapBool(m, 'is_suspended'), createdAt: mapTimeStr(m, 'created_at'), expiresAt: mapTimeStr(m, 'expires_at'), raw: m }; }
function decodeDockerProject(m) { return { name: mapStr(m, 'name'), state: mapStr(m, 'state', 'status'), services: mapInt(m, 'services', 'services_count'), createdAt: mapTimeStr(m, 'created_at'), raw: m }; }
function decodeDockerContainer(m) {
  const c = { name: mapStr(m, 'name'), image: mapStr(m, 'image'), state: mapStr(m, 'state'), status: mapStr(m, 'status'), ports: [], raw: m };
  if (Array.isArray(m.ports)) for (const p of m.ports) { if (typeof p === 'string') c.ports.push(p); else if (isObj(p)) { const s = mapStr(p, 'binding', 'port', 'value'); if (s) c.ports.push(s); } }
  return c;
}
function extractLogLines(resp) {
  if (resp == null) return [];
  if (typeof resp === 'string') return resp.split('\n');
  if (isObj(resp)) {
    for (const key of ['output', 'logs', 'data', 'content']) {
      const raw = resp[key];
      if (typeof raw === 'string') return raw.split('\n');
      if (Array.isArray(raw)) return raw.map((l) => (typeof l === 'string' ? l : mapStr(l, 'line', 'message', 'output')));
    }
  }
  if (Array.isArray(resp)) return resp.map((l) => (typeof l === 'string' ? l : mapStr(l, 'line', 'message', 'output')));
  return [];
}

// Metrics v2: `{ period, resolution, points: [{ timestamp, cpu_usage: {avg,min,max},
// memory: {used_avg,used_max,total}, disk: {used_avg,used_max},
// bandwidth: {in,out,total}, uptime (s), cpu_limit }] }`. Any field may be null.
function decodeMetrics(m) {
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const sub = (p, key, field) => (isObj(p[key]) ? num(p[key][field]) : 0);
  const points = (Array.isArray(m.points) ? m.points : []).filter(isObj)
    .filter((p) => typeof p.timestamp === 'number')
    .sort((a, b) => a.timestamp - b.timestamp);
  const series = (pick) => points.map((p) => ({ t: new Date(p.timestamp * 1000).toISOString(), v: pick(p) }));
  const last = points[points.length - 1] || {};
  return {
    period: mapStr(m, 'period'), resolution: mapStr(m, 'resolution'), samples: points.length,
    cpuPercent: sub(last, 'cpu_usage', 'avg'), cpuMaxPercent: sub(last, 'cpu_usage', 'max'),
    cpuThrottledPercent: sub(last, 'cpu_usage_throttled', 'avg'), cpuLimitPercent: num(last.cpu_limit),
    ramBytes: Math.trunc(sub(last, 'memory', 'used_avg')), ramTotalBytes: Math.trunc(sub(last, 'memory', 'total')),
    diskBytes: Math.trunc(sub(last, 'disk', 'used_avg')),
    incomingBytes: Math.trunc(sub(last, 'bandwidth', 'in')), outgoingBytes: Math.trunc(sub(last, 'bandwidth', 'out')),
    uptimeMS: Math.trunc(num(last.uptime) * 1000),
    lastSampleAt: last.timestamp ? new Date(last.timestamp * 1000).toISOString() : '',
    // full series for sparkline rendering
    cpuSeries: series((p) => sub(p, 'cpu_usage', 'avg')), ramSeries: series((p) => sub(p, 'memory', 'used_avg')),
    diskSeries: series((p) => sub(p, 'disk', 'used_avg')),
    netInSeries: series((p) => sub(p, 'bandwidth', 'in')), netOutSeries: series((p) => sub(p, 'bandwidth', 'out')),
    raw: m,
  };
}

module.exports = {
  HostingerClient, HError, DEFAULT_BASE, SPEC_VERSION, OPERATIONS,
  primaryIPv4ID, normalizeFirewallRule, buildRequest, unwrapData, extractItems, collectPages,
  apiError, retryAfterMS, decodeMetrics, METRIC_PERIODS, paceDelayMS, ACTION_FINAL,
};
