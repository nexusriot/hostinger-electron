'use strict';

/* ============================================================================
 * Product tab descriptors.
 *
 * Each entry is one sidebar tab. `contexts` are the parent-resource pickers a
 * product needs (a website, a mail order, a store, a Reach profile); `sections`
 * are the curated screens; everything else in the product is still one click
 * away under "All operations", which the engine renders from the catalogue.
 * Nothing here hard-codes an endpoint shape — only which operation to call and
 * which columns are worth showing.
 * ==========================================================================*/

const col = (key, label, cls) => ({ key, label: label || key, cls });
const boolCol = (key, label) => ({ label: label || key, render: (r) => (r[key] ? 'yes' : '—') });
const timeCol = (key, label) => ({ label: label || key, cls: 'mono', render: (r) => fmtTime(r[key]) });

const HOSTING_WEBSITE_CTX = {
  id: 'website', label: 'Website', list: 'hostingListWebsitesV1',
  keys: ['username', 'domain'],
  value: (r) => `${r.username || ''}|${r.domain || ''}`,
  text: (r) => `${r.domain || '(no domain)'}${r.username ? ' · ' + r.username : ''}`,
  set: (r) => ({ username: r.username, domain: r.domain }),
};

const PRODUCT_TABS = [
  {
    id: 'hosting', label: 'Hosting', icon: '🌐', product: 'Hosting',
    contexts: [HOSTING_WEBSITE_CTX],
    sections: [
      {
        id: 'websites', label: 'Websites', list: 'hostingListWebsitesV1',
        columns: [col('domain', 'Domain'), col('website_type', 'Type'), col('vhost_type', 'Vhost'),
          boolCol('is_enabled', 'Enabled'), col('username', 'Account', 'mono'), col('order_id', 'Order', 'mono'), timeCol('created_at', 'Created')],
        detail: true, detailTitle: (r) => r.domain || 'Website',
        toolbarOps: [
          { op: 'hostingStartWebsiteSetupV1', label: '+ Set up website', primary: true },
          { op: 'hostingListWebsiteSetupsV1', label: 'Website setups' },
          { op: 'hostingListAvailableDatacentersV1', label: 'Datacenters' },
          { op: 'hostingGenerateAFreeSubdomainV1', label: 'Free subdomain' },
          { op: 'hostingVerifyDomainOwnershipV1', label: 'Verify ownership' },
          { op: 'hostingListOrdersV1', label: 'Hosting orders' },
          { op: 'hostingGenerateUploadURLV1', label: 'Upload URL' },
        ],
        rowOps: [
          { op: 'hostingDeployStaticSiteArchiveV2', label: 'Deploy', params: (r) => ({ username: r.username, domain: r.domain }) },
          { op: 'hostingDeleteWebsiteV1', label: 'Delete', danger: true, params: (r) => ({ domain: r.domain }) },
        ],
        empty: 'No websites on this account.',
      },
      {
        id: 'domains', label: 'Subdomains', needs: ['username', 'domain'],
        list: 'hostingListWebsiteSubdomainsV1',
        toolbarOps: [
          { op: 'hostingCreateWebsiteSubdomainV1', label: '+ Subdomain', primary: true },
          { op: 'hostingListWebsiteParkedDomainsV1', label: 'Parked domains' },
          { op: 'hostingCreateWebsiteParkedDomainV1', label: '+ Parked domain' },
          { op: 'hostingDeleteWebsiteParkedDomainV1', label: 'Delete parked domain' },
        ],
        rowOps: [{ op: 'hostingDeleteWebsiteSubdomainV2', label: 'Delete', danger: true, params: (r) => ({ subdomain: r.subdomain || r.domain || r.name }) }],
        empty: 'No subdomains.',
      },
      {
        id: 'databases', label: 'Databases', needs: ['username'],
        list: 'hostingListAccountDatabasesV1',
        toolbarOps: [
          { op: 'hostingCreateAccountDatabaseV1', label: '+ Database', primary: true },
          { op: 'hostingSetupWebsiteDatabaseV1', label: 'Set up website database' },
          { op: 'hostingListDatabaseRemoteConnectionsV1', label: 'Remote connections' },
          { op: 'hostingCreateDatabaseRemoteConnectionV1', label: '+ Remote connection' },
        ],
        rowOps: [
          { op: 'hostingGetPhpMyAdminLinkV1', label: 'phpMyAdmin', params: (r) => ({ name: r.name }) },
          { op: 'hostingChangeDatabasePasswordV1', label: 'Password', params: (r) => ({ name: r.name }) },
          { op: 'hostingRepairDatabaseV1', label: 'Repair', params: (r) => ({ name: r.name }) },
          { op: 'hostingDeleteDatabaseRemoteConnectionV1', label: 'Drop remote', danger: true, params: (r) => ({ name: r.name }) },
          { op: 'hostingDeleteAccountDatabaseV1', label: 'Delete', danger: true, params: (r) => ({ name: r.name }) },
        ],
        empty: 'No databases.',
      },
      {
        id: 'cron', label: 'Cron jobs', needs: ['username'],
        list: 'hostingListAccountCronJobsV1',
        toolbarOps: [{ op: 'hostingCreateAccountCronJobV1', label: '+ Cron job', primary: true }],
        rowOps: [
          { op: 'hostingGetCronJobOutputV1', label: 'Output', params: (r) => ({ uid: r.uid }) },
          { op: 'hostingDeleteAccountCronJobV1', label: 'Delete', danger: true, params: (r) => ({ uid: r.uid }) },
        ],
        empty: 'No cron jobs.',
      },
      {
        id: 'php', label: 'PHP', needs: ['username', 'domain'],
        list: 'hostingGetPHPDetailsV1', all: false,
        toolbarOps: [
          { op: 'hostingUpdatePHPVersionV2', label: 'Change version' },
          { op: 'hostingUpdatePHPOptionsV1', label: 'Update options' },
          { op: 'hostingUpdatePHPExtensionsV1', label: 'Update extensions' },
          { op: 'hostingResetPHPExtensionsV1', label: 'Reset extensions' },
          { op: 'hostingGetPHPInfoV1', label: 'phpinfo' },
        ],
      },
      {
        id: 'nodejs', label: 'Node.js', needs: ['username', 'domain'],
        list: 'hostingListNodeJSBuildsV1',
        toolbarOps: [
          { op: 'hostingStartNodeJsBuildV1', label: 'Start build', primary: true },
          { op: 'hostingGetNodeJsBuildSettingsV1', label: 'Build settings' },
          { op: 'hostingUpdateNodeJsBuildSettingsV1', label: 'Update settings' },
          { op: 'hostingGetNodeJsBuildSettingsFromArchiveV1', label: 'Settings from archive' },
          { op: 'hostingGetNodeJsBuildSettingsFromRepositoryV1', label: 'Settings from repository' },
          { op: 'hostingListNodeJsEnvironmentVariablesV1', label: 'Env vars' },
          { op: 'hostingReplaceNodeJsEnvironmentVariablesV1', label: 'Replace env' },
          { op: 'hostingGetNodeJsRuntimeLogsV1', label: 'Runtime logs' },
          { op: 'hostingClearNodeJsRuntimeLogsV1', label: 'Clear logs' },
          { op: 'hostingRestartNodeJsApplicationV1', label: 'Restart app' },
          { op: 'hostingListNodeJsVulnerabilitiesV1', label: 'Vulnerabilities' },
          { op: 'hostingPatchNodeJsVulnerabilitiesV1', label: 'Patch vulnerabilities' },
        ],
        rowOps: [
          { op: 'hostingGetNodeJsBuildDetailsV1', label: 'Details', params: (r) => ({ uuid: r.uuid || r.id }) },
          { op: 'hostingGetNodeJSBuildLogsV1', label: 'Logs', params: (r) => ({ uuid: r.uuid || r.id }) },
          { op: 'hostingAnalyseFailedNodeJsBuildV1', label: 'Analyse', params: (r) => ({ uuid: r.uuid || r.id }) },
        ],
        empty: 'No Node.js builds for this website.',
      },
      {
        id: 'redirects', label: 'Redirects', needs: ['username', 'domain'],
        list: 'hostingListWebsiteRedirectsV1',
        toolbarOps: [{ op: 'hostingCreateWebsiteRedirectV1', label: '+ Redirect', primary: true }],
        rowOps: [{ op: 'hostingDeleteWebsiteRedirectV1', label: 'Delete', danger: true, params: (r) => ({ from: r.from }) }],
        empty: 'No redirects.',
      },
      {
        id: 'files', label: 'Files', needs: ['username', 'domain'],
        list: 'hostingListWebsiteFilesAndDirectoriesV1', all: false,
        toolbarOps: [
          { op: 'hostingGetWebsiteFileContentV1', label: 'Read file' },
          { op: 'hostingGenerateUploadURLV1', label: 'Upload URL' },
        ],
        note: 'Lists the website root; pass a directory in the operation form to browse deeper.',
      },
      {
        id: 'cache', label: 'Cache & CDN', needs: ['username', 'domain'],
        list: 'hostingGetCacheStatusV1', all: false,
        toolbarOps: [
          { op: 'hostingToggleWebsiteCacheV1', label: 'Toggle cache' },
          { op: 'hostingToggleCachelessModeV1', label: 'Toggle cacheless mode' },
          { op: 'hostingClearWebsiteCacheV1', label: 'Clear cache' },
          { op: 'hostingGetCDNStatusV1', label: 'CDN status' },
          { op: 'hostingEnableCDNV1', label: 'Enable CDN' },
          { op: 'hostingDisableCDNV1', label: 'Disable CDN' },
          { op: 'hostingPurgeCDNCacheV1', label: 'Purge CDN' },
        ],
        note: 'Server-side cache and CDN controls for the selected website.',
      },
      {
        id: 'ssl', label: 'SSL', needs: ['username', 'domain'],
        list: 'hostingGetSSLStatusV1', all: false,
        toolbarOps: [
          { op: 'hostingInstallSSLV1', label: 'Install SSL', primary: true },
          { op: 'hostingToggleHTTPSRedirectV1', label: 'HTTPS redirect' },
          { op: 'hostingUninstallSSLV1', label: 'Uninstall SSL' },
        ],
      },
      {
        id: 'git', label: 'Git', needs: ['username', 'domain'],
        list: 'hostingListWebsiteGitRepositoriesV1',
        columns: [col('repository_url', 'Repository', 'mono'), col('branch', 'Branch'), col('directory', 'Directory', 'mono')],
        detail: true, detailTitle: (r) => r.repository_url || 'Repository',
        toolbarOps: [
          { op: 'hostingDeployWebsiteGitRepositoryV1', label: 'Deploy repository', primary: true },
          { op: 'hostingGetGitAutoDeploymentSettingsV1', label: 'Auto-deploy settings' },
          { op: 'hostingUpdateGitAutoDeploymentSettingsV1', label: 'Set auto-deploy' },
          { op: 'hostingDeleteGitAutoDeploymentSettingsV1', label: 'Remove auto-deploy' },
          { op: 'hostingGetGitSSHPublicKeyV1', label: 'Deploy key' },
          { op: 'hostingGenerateGitSSHKeyV1', label: 'New deploy key' },
          { op: 'hostingListGitInstallationsV1', label: 'Git installations' },
          { op: 'hostingListGitInstallationRepositoriesV1', label: 'Installation repositories' },
        ],
        empty: 'No Git repositories deployed to this website.',
      },
      {
        id: 'pocketbase', label: 'PocketBase', needs: ['username'],
        list: 'hostingListAccountPocketBaseBackendsV1',
        columns: [col('domain', 'Domain'), { label: 'State', render: (r) => statusCell(r.state) }, col('version', 'Version'),
          col('api_url', 'API URL', 'mono'), col('admin_url', 'Admin URL', 'mono')],
        detail: true, detailTitle: (r) => r.domain || 'PocketBase backend',
        toolbarOps: [{ op: 'hostingCreatePocketBaseBackendV1', label: '+ PocketBase backend', primary: true }],
        rowOps: [
          { op: 'hostingGetPocketBaseBackendV1', label: 'Details', params: (r) => ({ domain: r.domain }) },
          { op: 'hostingSetPocketBaseSuperuserV1', label: 'Superuser', params: (r) => ({ domain: r.domain }) },
          { op: 'hostingDeletePocketBaseBackendV1', label: 'Delete', danger: true, params: (r) => ({ domain: r.domain }) },
        ],
        empty: 'No PocketBase backends on this account.',
      },
      {
        id: 'tools', label: 'Jobs & AI', needs: ['username', 'domain'],
        toolbarOps: [
          { op: 'hostingGetJobStatusV1', label: 'Job status' },
          { op: 'hostingGenerateWebsiteImagesV1', label: 'Generate images' },
          { op: 'hostingGetWebsiteImageGenerationResultV1', label: 'Generation result' },
        ],
        note: 'Operations that answer 202 Accepted return a job_id — look it up here. Image generation is asynchronous too: poll its generation_id.',
      },
    ],
  },

  {
    id: 'wordpress', label: 'WordPress', icon: '📝', product: 'WordPress',
    contexts: [{
      id: 'install', label: 'Installation', list: 'hostingListWordPressInstallationsV1',
      keys: ['username', 'software', 'domain'],
      value: (r) => `${r.username || ''}|${r.id || ''}`,
      text: (r) => `${r.domain || r.url || 'site'} · ${r.site_title || r.id}`,
      set: (r) => ({ username: r.username, software: r.id, domain: r.domain }),
    }],
    sections: [
      {
        id: 'installations', label: 'Installations', list: 'hostingListWordPressInstallationsV1',
        columns: [col('id', 'Software', 'mono'), col('domain', 'Domain'), col('site_title', 'Title'), col('url', 'URL'),
          col('directory', 'Directory', 'mono'), col('language', 'Locale'), col('login', 'Admin')],
        detail: true, detailTitle: (r) => r.domain || 'Installation',
        toolbarOps: [
          { op: 'hostingInstallWordPressV1', label: '+ Install WordPress', primary: true },
          { op: 'hostingDetectWordPressInstallationsV1', label: 'Detect installations' },
          { op: 'hostingCheckIfWordPressInstallationsAreValidV1', label: 'Check validity' },
          { op: 'hostingImportWordPressWebsiteV1', label: 'Import site' },
        ],
        rowOps: [
          { op: 'hostingShowWordPressCoreVersionV1', label: 'Version', params: (r) => ({ username: r.username, software: r.id }) },
          { op: 'hostingListAvailableWordPressCoreUpdatesV1', label: 'Updates', params: (r) => ({ username: r.username, software: r.id }) },
          { op: 'hostingUpdateWordPressCoreV1', label: 'Update core', params: (r) => ({ username: r.username, software: r.id }) },
          { op: 'hostingCreateLoginLinksV1', label: 'Login link', params: (r) => ({ username: r.username, software: r.id }) },
          { op: 'hostingGetInstallationJWTTokenV1', label: 'JWT', params: (r) => ({ username: r.username, software: r.id }) },
          { op: 'hostingDeleteWordPressInstallationV2', label: 'Delete', danger: true, params: (r) => ({ username: r.username, software: r.id }) },
        ],
        empty: 'No WordPress installations.',
      },
      {
        id: 'plugins', label: 'Plugins', needs: ['username', 'software'],
        list: 'hostingListInstalledWordPressPluginsV1',
        toolbarOps: [
          { op: 'hostingInstallWordPressPluginsV1', label: '+ Install plugins', primary: true },
          { op: 'hostingSearchWordPressPluginsV1', label: 'Search directory' },
          { op: 'hostingListSuggestedWordPressPluginsV1', label: 'Suggested' },
          { op: 'hostingListAvailableWordPressPluginsV1', label: 'Available updates' },
          { op: 'hostingUpdateWordPressPluginsV1', label: 'Update plugins' },
          { op: 'hostingUpdateHostingerWordPressPluginV2', label: 'Update Hostinger plugin' },
          { op: 'hostingDeployWordPressPluginV2', label: 'Deploy plugin (zip)' },
          { op: 'hostingCheckIfWooCommerceIsInstalledV1', label: 'WooCommerce?' },
        ],
        columns: [col('name', 'Slug', 'mono'), col('title', 'Plugin'), col('version', 'Version'),
          { label: 'Status', render: (r) => statusCell(r.status) }, col('update', 'Update')],
        rowOps: [
          // The installed-plugin record carries the slug in `name`.
          { op: 'hostingActivateWordPressPluginV2', label: 'Activate', params: (r) => ({ plugin: r.name }) },
          { op: 'hostingDeactivateWordPressPluginV1', label: 'Deactivate', params: (r) => ({ plugin: r.name }) },
          { op: 'hostingUninstallWordPressPluginsV2', label: 'Uninstall', danger: true, params: (r) => ({ plugins: [r.name] }) },
        ],
        empty: 'No plugins installed.',
      },
      {
        id: 'themes', label: 'Themes', needs: ['username', 'software'],
        list: 'hostingListInstalledWordPressThemesV1',
        toolbarOps: [
          { op: 'hostingInstallWordPressThemeV1', label: '+ Install theme', primary: true },
          { op: 'hostingListWordPressThemesV1', label: 'Theme directory' },
          { op: 'hostingUpdateWordPressThemesV1', label: 'Update themes' },
          { op: 'hostingDeployWordPressThemeV2', label: 'Deploy theme (zip)' },
        ],
        columns: [col('name', 'Slug', 'mono'), col('title', 'Theme'), col('version', 'Version'),
          { label: 'Status', render: (r) => statusCell(r.status) }],
        rowOps: [
          { op: 'hostingActivateWordPressThemeV1', label: 'Activate', params: (r) => ({ theme: r.name }) },
          { op: 'hostingUninstallWordPressThemesV2', label: 'Uninstall', danger: true, params: (r) => ({ themes: [r.name] }) },
        ],
        empty: 'No themes installed.',
      },
      {
        id: 'siteops', label: 'Site tools', needs: ['username', 'software'],
        toolbarOps: [
          { op: 'hostingShowMaintenanceStatusV1', label: 'Maintenance status' },
          { op: 'hostingToggleMaintenanceModeV1', label: 'Toggle maintenance' },
          { op: 'hostingShowLiteSpeedCacheStatusV1', label: 'LiteSpeed status' },
          { op: 'hostingPurgeLiteSpeedCacheV1', label: 'Purge LiteSpeed' },
          { op: 'hostingShowMemcachedObjectCacheStatusV1', label: 'Object cache status' },
          { op: 'hostingToggleMemcachedObjectCacheV2', label: 'Toggle object cache' },
          { op: 'hostingShowAIOptionStatusV1', label: 'AI tools status' },
          { op: 'hostingSetAIOptionStatusV1', label: 'Set AI tools option' },
          { op: 'hostingGenerateImagesV1', label: 'Generate images' },
          { op: 'hostingGetGenerationResultV1', label: 'Generation result' },
          { op: 'hostingGetJobStatusV1', label: 'Job status' },
        ],
        note: 'Maintenance, caching and AI switches for the selected installation. Queued operations (202 Accepted) return a job_id.',
      },
    ],
  },

  {
    id: 'domains', label: 'Domains', icon: '🔗', product: 'Domains',
    sections: [
      {
        id: 'portfolio', label: 'Portfolio', list: 'domainsGetDomainListV1',
        columns: [col('domain', 'Domain'), col('type', 'Type'), col('status', 'Status'), timeCol('created_at', 'Created'), timeCol('expires_at', 'Expires')],
        detail: true, detailTitle: (r) => r.domain,
        toolbarOps: [
          { op: 'domainsPurchaseNewDomainV1', label: 'Purchase domain', primary: true },
          { op: 'domainsClaimFreeDomainV1', label: 'Claim free domain' },
          { op: 'domainsCheckDomainAvailabilityV1', label: 'Check availability' },
          { op: 'domainsSuggestDomainNamesFromADomainV1', label: 'Suggest from domain' },
          { op: 'domainsSuggestDomainNamesFromADescriptionV1', label: 'Suggest from description' },
        ],
        rowOps: [
          { op: 'domainsGetDomainDetailsV1', label: 'Details', params: (r) => ({ domain: r.domain }) },
          { op: 'domainsCompleteDomainSetupV1', label: 'Complete setup', params: (r) => ({ domain: r.domain }) },
          { op: 'domainsUpdateDomainNameserversV1', label: 'Nameservers', params: (r) => ({ domain: r.domain }) },
          { op: 'domainsEnableDomainLockV1', label: 'Lock', params: (r) => ({ domain: r.domain }) },
          { op: 'domainsDisableDomainLockV1', label: 'Unlock', danger: true, params: (r) => ({ domain: r.domain }) },
          { op: 'domainsEnablePrivacyProtectionV1', label: 'Privacy on', params: (r) => ({ domain: r.domain }) },
          { op: 'domainsDisablePrivacyProtectionV1', label: 'Privacy off', danger: true, params: (r) => ({ domain: r.domain }) },
          { op: 'domainsGetDomainAuthorizationCodeV1', label: 'Auth code', params: (r) => ({ domain: r.domain }) },
          { op: 'domainsGetDomainRenewalInformationV1', label: 'Renewal', params: (r) => ({ domain: r.domain }) },
        ],
        empty: 'No domains in the portfolio.',
      },
      {
        id: 'whois', label: 'WHOIS profiles', list: 'domainsGetWHOISProfileListV1',
        toolbarOps: [
          { op: 'domainsCreateWHOISProfileV1', label: '+ WHOIS profile', primary: true },
          { op: 'domainsChangeWHOISProfileForDomainV1', label: 'Assign to domain' },
        ],
        rowOps: [
          { op: 'domainsGetWHOISProfileV1', label: 'Details', params: (r) => ({ whoisId: r.id }) },
          { op: 'domainsGetWHOISProfileUsageV1', label: 'Usage', params: (r) => ({ whoisId: r.id }) },
          { op: 'domainsSetWHOISProfileAsDefaultV1', label: 'Set default', params: (r) => ({ whoisId: r.id }) },
          { op: 'domainsUnsetDefaultWHOISProfileV1', label: 'Unset default', params: (r) => ({ whoisId: r.id }) },
          { op: 'domainsDeleteWHOISProfileV1', label: 'Delete', danger: true, params: (r) => ({ whoisId: r.id }) },
        ],
        empty: 'No WHOIS profiles.',
      },
      {
        id: 'transfers', label: 'Transfers', list: 'domainsGetTransferListV1',
        toolbarOps: [
          { op: 'domainsStartDomainTransferV1', label: 'Start transfer', primary: true },
          { op: 'domainsClaimFreeDomainTransferV1', label: 'Claim free transfer' },
        ],
        rowOps: [{ op: 'domainsGetTransferV1', label: 'Details', params: (r) => ({ domain: r.domain }) }],
        empty: 'No transfers.',
      },
      {
        id: 'moves', label: 'Moves', list: 'domainsGetIncomingDomainMoveListV1',
        note: 'Incoming moves. Outgoing moves and IRTP verifications are in the operations below.',
        toolbarOps: [
          { op: 'domainsGetOutgoingDomainMoveListV1', label: 'Outgoing moves' },
          { op: 'domainsGetOutgoingDomainMoveV1', label: 'Outgoing move details' },
          { op: 'domainsStartOutgoingDomainMoveV1', label: 'Start outgoing move' },
          { op: 'domainsCancelOutgoingDomainMoveV1', label: 'Cancel outgoing', showResult: false },
          { op: 'domainsGetPendingIRTPVerificationV1', label: 'IRTP status' },
          { op: 'domainsCancelPendingIRTPVerificationV1', label: 'Cancel IRTP' },
        ],
        rowOps: [
          { op: 'domainsGetIncomingDomainMoveV1', label: 'Details', params: (r) => ({ domain: r.domain }) },
          { op: 'domainsAcceptIncomingDomainMoveV1', label: 'Accept', params: (r) => ({ domain: r.domain }) },
          { op: 'domainsRejectIncomingDomainMoveV1', label: 'Reject', danger: true, params: (r) => ({ domain: r.domain }) },
        ],
        empty: 'No incoming moves.',
      },
      {
        id: 'folders', label: 'Folders', list: 'domainsGetDomainFolderListV1',
        columns: [col('id', 'ID', 'mono'), col('name', 'Folder'), col('domains_count', 'Domains', 'num'), col('sort_order', 'Order', 'num'), timeCol('updated_at', 'Updated')],
        toolbarOps: [{ op: 'domainsCreateDomainFolderV1', label: '+ Folder', primary: true }],
        rowOps: [
          { op: 'domainsUpdateDomainFolderV1', label: 'Edit', params: (r) => ({ folderId: r.id, name: r.name, sort_order: r.sort_order }) },
          { op: 'domainsAddDomainsToFolderV1', label: 'Add domains', params: (r) => ({ folderId: r.id }) },
          { op: 'domainsRemoveDomainsFromFolderV1', label: 'Remove domains', danger: true, params: (r) => ({ folderId: r.id }) },
          { op: 'domainsDeleteDomainFolderV1', label: 'Delete', danger: true, params: (r) => ({ folderId: r.id }) },
        ],
        empty: 'No domain folders.',
      },
      {
        id: 'forwarding', label: 'Forwarding',
        toolbarOps: [
          { op: 'domainsCreateDomainForwardingV1', label: '+ Forwarding', primary: true },
          { op: 'domainsGetDomainForwardingV1', label: 'Get forwarding' },
          { op: 'domainsUpdateDomainForwardingV1', label: 'Update forwarding' },
          { op: 'domainsDeleteDomainForwardingV1', label: 'Delete forwarding' },
        ],
        note: 'Domain forwarding is per-domain — pick the domain inside each operation.',
      },
    ],
  },

  {
    id: 'dns', label: 'DNS', icon: '🧭', product: 'DNS',
    contexts: [{
      id: 'domain', label: 'Domain', list: 'domainsGetDomainListV1',
      keys: ['domain'], value: (r) => r.domain, text: (r) => r.domain, set: (r) => ({ domain: r.domain }),
    }],
    sections: [
      {
        // Rendered by the staged zone editor (dns-editor.js); the columns below
        // are the fallback table.
        id: 'zone', label: 'Zone records', needs: ['domain'], list: 'dnsGetDNSRecordsV1', editor: 'dnsZone',
        columns: [col('name', 'Name', 'mono'), col('type', 'Type'), col('ttl', 'TTL', 'num'),
          { label: 'Content', cls: 'mono', render: (r) => (r.records || []).map((x) => x.content).join(', ') }],
        toolbarOps: [
          { op: 'dnsUpdateDNSRecordsV1', label: 'Raw update (JSON)' },
          { op: 'dnsValidateDNSRecordsV1', label: 'Raw validate (JSON)' },
          { op: 'dnsDeleteDNSRecordsV1', label: 'Delete by name + type' },
          { op: 'dnsResetDNSRecordsV1', label: 'Reset zone' },
          { op: 'dnsCheckDNSRecordPropagationV1', label: 'Check propagation' },
        ],
        empty: 'No DNS records (or the zone is not hosted here).',
      },
      {
        id: 'snapshots', label: 'Snapshots', needs: ['domain'], list: 'dnsGetDNSSnapshotListV1',
        rowOps: [
          { op: 'dnsGetDNSSnapshotV1', label: 'View', params: (r) => ({ snapshotId: r.id }) },
          { op: 'dnsRestoreDNSSnapshotV1', label: 'Restore', params: (r) => ({ snapshotId: r.id }) },
        ],
        empty: 'No DNS snapshots.',
      },
    ],
  },

  {
    id: 'mail', label: 'Email', icon: '✉', product: 'Mail',
    contexts: [
      {
        id: 'order', label: 'Mail order', list: 'mailListOrdersV1',
        keys: ['orderId'], value: (r) => r.id,
        text: (r) => `${(r.domain && (r.domain.domain || r.domain.name)) || r.id} · ${r.status || ''}`,
        set: (r) => ({ orderId: r.id }),
      },
      {
        id: 'mailbox', label: 'Mailbox', list: 'mailListMailboxesV1',
        params: (ctx) => ({ orderId: ctx.orderId }),
        keys: ['mailboxId'], value: (r) => r.id, text: (r) => r.address || r.email || r.id, set: (r) => ({ mailboxId: r.id }),
      },
    ],
    sections: [
      {
        id: 'orders', label: 'Orders', list: 'mailListOrdersV1',
        columns: [col('id', 'Order', 'mono'), { label: 'Domain', render: (r) => (r.domain && (r.domain.domain || r.domain.name)) || '—' },
          col('status', 'Status'), col('seats', 'Seats', 'num'), boolCol('is_trial', 'Trial')],
        detail: true,
        rowOps: [{ op: 'mailGetOrderPlanV1', label: 'Plan', params: (r) => ({ orderId: r.id }) }],
        empty: 'No email orders.',
      },
      {
        id: 'mailboxes', label: 'Mailboxes', needs: ['orderId'], list: 'mailListMailboxesV1',
        toolbarOps: [{ op: 'mailCreateMailboxV1', label: '+ Mailbox', primary: true }],
        rowOps: [
          { op: 'mailChangeMailboxPasswordV1', label: 'Password', params: (r) => ({ mailboxId: r.id }) },
          { op: 'mailDeleteMailboxV1', label: 'Delete', danger: true, params: (r) => ({ mailboxId: r.id }) },
        ],
        empty: 'No mailboxes on this order.',
      },
      {
        id: 'forwarders', label: 'Forwarders', needs: ['orderId'], list: 'mailListForwardersV1',
        toolbarOps: [{ op: 'mailCreateForwarderV1', label: '+ Forwarder', primary: true }],
        rowOps: [
          { op: 'mailUpdateForwarderKeepCopySettingV1', label: 'Keep copy', params: (r) => ({ forwarderId: r.id }) },
          { op: 'mailResendForwarderConfirmationV1', label: 'Resend', params: (r) => ({ forwarderId: r.id }) },
          { op: 'mailDeleteForwarderV1', label: 'Delete', danger: true, params: (r) => ({ forwarderId: r.id }) },
        ],
        empty: 'No forwarders.',
      },
      {
        id: 'aliases', label: 'Aliases', needs: ['orderId'], list: 'mailListAliasesV1',
        toolbarOps: [{ op: 'mailCreateAliasV1', label: '+ Alias', primary: true }],
        rowOps: [{ op: 'mailDeleteAliasV1', label: 'Delete', danger: true, params: (r) => ({ aliasId: r.id }) }],
        empty: 'No aliases.',
      },
      {
        id: 'autoreplies', label: 'Auto-replies', needs: ['orderId'], list: 'mailListAutorepliesV1',
        toolbarOps: [{ op: 'mailCreateAutoreplyV1', label: '+ Auto-reply', primary: true }],
        rowOps: [
          { op: 'mailUpdateAutoreplyV1', label: 'Edit', params: (r) => ({ autoreplyId: r.id }) },
          { op: 'mailDeleteAutoreplyV1', label: 'Delete', danger: true, params: (r) => ({ autoreplyId: r.id }) },
        ],
        empty: 'No auto-replies.',
      },
      {
        id: 'catchalls', label: 'Catch-alls', needs: ['orderId'], list: 'mailListCatchAllsV1',
        toolbarOps: [{ op: 'mailCreateCatchAllV1', label: '+ Catch-all', primary: true }],
        rowOps: [
          { op: 'mailResendCatchAllConfirmationV1', label: 'Resend', params: (r) => ({ catchallId: r.id }) },
          { op: 'mailDeleteCatchAllV1', label: 'Delete', danger: true, params: (r) => ({ catchallId: r.id }) },
        ],
        empty: 'No catch-alls.',
      },
      {
        id: 'webhooks', label: 'Webhooks', needs: ['orderId'], list: 'mailListWebhooksV1',
        toolbarOps: [
          { op: 'mailCreateWebhookV1', label: '+ Webhook', primary: true },
          { op: 'mailListWebhookDeliveryLogsV1', label: 'Delivery logs' },
        ],
        rowOps: [
          { op: 'mailGetWebhookV1', label: 'Details', params: (r) => ({ webhookId: r.id }) },
          { op: 'mailUpdateWebhookV1', label: 'Edit', params: (r) => ({ webhookId: r.id }) },
          { op: 'mailTestWebhookV1', label: 'Test', params: (r) => ({ webhookId: r.id }) },
          { op: 'mailRegenerateWebhookSecretV1', label: 'New secret', params: (r) => ({ webhookId: r.id }) },
          { op: 'mailDeleteWebhookV1', label: 'Delete', danger: true, params: (r) => ({ webhookId: r.id }) },
        ],
        empty: 'No webhooks.',
      },
      {
        id: 'tokens', label: 'API tokens', list: 'mailListAPITokensV1',
        toolbarOps: [{ op: 'mailCreateAPITokenV1', label: '+ API token', primary: true }],
        rowOps: [{ op: 'mailRevokeAPITokenV1', label: 'Revoke', danger: true, params: (r) => ({ tokenId: r.id }) }],
        empty: 'No mail API tokens.',
      },
      {
        id: 'logs', label: 'Logs', needs: ['orderId'], list: 'mailListInboundLogsV1',
        note: 'Inbound delivery log. The other four log streams are one click away.',
        toolbarOps: [
          { op: 'mailListOutboundLogsV1', label: 'Outbound' },
          { op: 'mailListAccessLogsV1', label: 'Access' },
          { op: 'mailListActionLogsV1', label: 'Actions' },
          { op: 'mailListMailboxActionLogsV1', label: 'Mailbox actions' },
        ],
        empty: 'No inbound log entries.',
      },
    ],
  },

  {
    id: 'ecommerce', label: 'Ecommerce', icon: '🛒', product: 'Ecommerce',
    contexts: [{
      id: 'store', label: 'Store', list: 'ecommerceGetStoresV1',
      keys: ['store_id'], value: (r) => r.id, text: (r) => r.name || r.id, set: (r) => ({ store_id: r.id }),
    }],
    sections: [
      {
        id: 'stores', label: 'Stores', list: 'ecommerceGetStoresV1',
        columns: [col('id', 'Store', 'mono'), col('name', 'Name'), col('company_name', 'Company'), col('version', 'Version'), timeCol('created_at', 'Created')],
        detail: true,
        toolbarOps: [
          { op: 'ecommerceCreateStoreV1', label: '+ Store', primary: true },
          { op: 'ecommerceGetCustomStorefrontSetupInstructionsV1', label: 'Storefront setup' },
        ],
        rowOps: [
          { op: 'ecommerceGetStoreMetadataV1', label: 'Metadata', params: (r) => ({ store_id: r.id }) },
          { op: 'ecommerceSetStoreShippingV1', label: 'Shipping', params: (r) => ({ store_id: r.id }) },
          { op: 'ecommerceDeleteStoreV1', label: 'Delete', danger: true, params: (r) => ({ store_id: r.id }) },
        ],
        empty: 'No stores.',
      },
      {
        id: 'products', label: 'Products', needs: ['store_id'], list: 'ecommerceListProductsV1',
        toolbarOps: [
          { op: 'ecommerceCreatePhysicalProductV1', label: '+ Physical product', primary: true },
          { op: 'ecommerceCreateDigitalProductV1', label: '+ Digital product' },
        ],
        rowOps: [
          { op: 'ecommerceUpdateAProductV1', label: 'Edit', params: (r) => ({ product_id: r.id }) },
          { op: 'ecommerceListProductVariantsV1', label: 'Variants', params: (r) => ({ product_id: r.id }) },
          { op: 'ecommerceCreateAProductVariantV1', label: '+ Variant', params: (r) => ({ product_id: r.id }) },
          { op: 'ecommerceUpdateProductVariantsInBatchV1', label: 'Batch variants', params: (r) => ({ product_id: r.id }) },
          { op: 'ecommerceDeleteAProductVariantV1', label: 'Del variant', danger: true, params: (r) => ({ product_id: r.id }) },
          { op: 'ecommerceCreateAProductImageUploadURLV1', label: 'Image URL', params: (r) => ({ product_id: r.id }) },
          { op: 'ecommerceUploadAndAttachAProductImageV1', label: 'Attach image', params: (r) => ({ product_id: r.id }) },
          { op: 'ecommerceDeleteAProductV1', label: 'Delete', danger: true, params: (r) => ({ product_id: r.id }) },
        ],
        empty: 'No products.',
      },
      {
        id: 'orders', label: 'Orders', needs: ['store_id'], list: 'ecommerceListStoreOrdersV1',
        rowOps: [
          { op: 'ecommerceRetrieveAnOrderV1', label: 'Details', params: (r) => ({ order_id: r.id }) },
          { op: 'ecommerceFulfilAnOrderV1', label: 'Fulfil', params: (r) => ({ order_id: r.id }) },
          { op: 'ecommerceCancelAnOrderV1', label: 'Cancel', danger: true, params: (r) => ({ order_id: r.id }) },
        ],
        empty: 'No orders.',
      },
      {
        id: 'discounts', label: 'Discounts', needs: ['store_id'], list: 'ecommerceListDiscountsV1',
        toolbarOps: [{ op: 'ecommerceCreateADiscountV1', label: '+ Discount', primary: true }],
        empty: 'No discounts.',
      },
      {
        // Answers with `{sales_channels: [...]}`, not a bare collection, so the
        // section shows the payload itself rather than paging it.
        id: 'channels', label: 'Sales channels', needs: ['store_id'], list: 'ecommerceListSalesChannelsV1', all: false,
        toolbarOps: [
          { op: 'ecommerceCreateASalesChannelV1', label: '+ Sales channel', primary: true },
          { op: 'ecommerceUpdateSalesChannelV1', label: 'Edit a channel' },
        ],
        empty: 'No sales channels.',
      },
      {
        // Answers with `{data: {connected: [...], available: [...]}}`.
        id: 'payments', label: 'Payments', needs: ['store_id'], list: 'ecommerceListStorePaymentProvidersV1', all: false,
        toolbarOps: [
          { op: 'ecommerceEnableManualPaymentMethodV1', label: 'Enable manual payments', primary: true },
          { op: 'ecommerceCreateAPaymentProviderConnectLinkV1', label: 'Connect a provider' },
        ],
        empty: 'No payment providers.',
      },
      {
        // Answers with `{endpoints: [...]}`.
        id: 'webhooks', label: 'Webhooks', needs: ['store_id'], list: 'ecommerceListEcommerceWebhooksV1', all: false,
        toolbarOps: [
          { op: 'ecommerceCreateAnEcommerceWebhookV1', label: '+ Webhook', primary: true },
          { op: 'ecommerceGetAnEcommerceWebhookV1', label: 'Details' },
          { op: 'ecommerceUpdateAnEcommerceWebhookV1', label: 'Edit' },
          { op: 'ecommerceRotateAnEcommerceWebhookSecretV1', label: 'Rotate secret' },
          { op: 'ecommerceDeleteAnEcommerceWebhookV1', label: 'Delete' },
        ],
        note: 'The signing secret is shown once, when a webhook is created or its secret rotated.',
        empty: 'No webhooks.',
      },
    ],
  },

  {
    id: 'reach', label: 'Reach', icon: '📣', product: 'Reach',
    contexts: [{
      id: 'profile', label: 'Profile', list: 'reachListProfilesV1',
      expand: (r) => (Array.isArray(r.profiles) ? r.profiles : [r]),
      keys: ['profileUuid'], value: (r) => r.uuid, text: (r) => r.domain || r.uuid, set: (r) => ({ profileUuid: r.uuid }),
    }],
    sections: [
      {
        id: 'profiles', label: 'Profiles', list: 'reachListProfilesV1',
        detail: true,
        toolbarOps: [
          { op: 'reachCreateProfileV1', label: '+ Profile', primary: true },
          { op: 'reachRenameProfileV1', label: 'Rename' },
          { op: 'reachGetProfileSettingsV1', label: 'Settings' },
          { op: 'reachUpdateProfileSettingsV1', label: 'Edit settings' },
          { op: 'reachConnectSendingDomainV1', label: 'Connect domain' },
          { op: 'reachDeleteSendingDomainV1', label: 'Disconnect domain' },
          { op: 'reachGetConnectedSendingDomainV1', label: 'Sending domain' },
          { op: 'reachGetProfileDomainDNSStatusV1', label: 'DNS status' },
          { op: 'reachListPlanFeatureAccessV1', label: 'Plan features' },
          { op: 'reachGetRemainingPlanLimitsV1', label: 'Plan limits' },
        ],
        empty: 'No Reach profiles.',
      },
      {
        id: 'contacts', label: 'Contacts', needs: ['profileUuid'], list: 'reachListProfileContactsV1',
        toolbarOps: [
          { op: 'reachCreateNewContactsV1', label: '+ Contacts', primary: true },
          { op: 'reachCreateContactsInBulkV1', label: 'Bulk import' },
        ],
        rowOps: [
          { op: 'reachGetContactDetailsV1', label: 'Details', params: (r) => ({ contactUuid: r.uuid }) },
          { op: 'reachUpdateAContactV1', label: 'Edit', params: (r) => ({ contactUuid: r.uuid }) },
          { op: 'reachDeleteAProfileContactV1', label: 'Delete', danger: true, params: (r) => ({ contactUuid: r.uuid }) },
        ],
        empty: 'No contacts.',
      },
      {
        id: 'fields', label: 'Contact fields', needs: ['profileUuid'], list: 'reachListContactFieldsV1',
        toolbarOps: [{ op: 'reachCreateAContactFieldV1', label: '+ Field', primary: true }],
        rowOps: [
          { op: 'reachUpdateAContactFieldV1', label: 'Edit', params: (r) => ({ fieldUuid: r.uuid }) },
          { op: 'reachDeleteAContactFieldV1', label: 'Delete', danger: true, params: (r) => ({ fieldUuid: r.uuid }) },
        ],
        empty: 'No custom contact fields.',
      },
      {
        id: 'segments', label: 'Segments', needs: ['profileUuid'], list: 'reachListProfileSegmentsV1',
        toolbarOps: [
          { op: 'reachCreateAProfileSegmentV1', label: '+ Segment', primary: true },
          { op: 'reachListSegmentFilterAttributesV1', label: 'Filter attributes' },
          { op: 'reachPreviewContactsMatchingConditionsV1', label: 'Preview conditions' },
        ],
        rowOps: [
          { op: 'reachGetProfileSegmentDetailsV1', label: 'Details', params: (r) => ({ segmentUuid: r.uuid }) },
          { op: 'reachListProfileSegmentContactsV1', label: 'Contacts', params: (r) => ({ segmentUuid: r.uuid }) },
          { op: 'reachCountProfileSegmentContactsV1', label: 'Count', params: (r) => ({ segmentUuid: r.uuid }) },
          { op: 'reachUpdateAProfileSegmentV1', label: 'Edit', params: (r) => ({ segmentUuid: r.uuid }) },
          { op: 'reachDeleteAProfileSegmentV1', label: 'Delete', danger: true, params: (r) => ({ segmentUuid: r.uuid }) },
        ],
        empty: 'No segments.',
      },
      {
        id: 'tags', label: 'Tags', needs: ['profileUuid'], list: 'reachListProfileTagsV1',
        toolbarOps: [{ op: 'reachCreateOrFindTagsV1', label: '+ Tags', primary: true }],
        rowOps: [
          { op: 'reachRenameATagV1', label: 'Rename', params: (r) => ({ tagUuid: r.uuid }) },
          { op: 'reachAssignContactsToATagV1', label: 'Assign contacts', params: (r) => ({ tagUuid: r.uuid }) },
          { op: 'reachRemoveContactsFromATagV1', label: 'Remove contacts', params: (r) => ({ tagUuid: r.uuid }) },
          { op: 'reachAssignAContactToATagV1', label: 'Assign one', params: (r) => ({ tagUuid: r.uuid }) },
          { op: 'reachRemoveAContactFromATagV1', label: 'Remove one', params: (r) => ({ tagUuid: r.uuid }) },
          { op: 'reachDeleteATagV1', label: 'Delete', danger: true, params: (r) => ({ tagUuid: r.uuid }) },
        ],
        empty: 'No tags.',
      },
      {
        id: 'campaigns', label: 'Campaigns', needs: ['profileUuid'], list: 'reachListCampaignsV1',
        toolbarOps: [
          { op: 'reachCreateADraftCampaignV1', label: '+ Draft campaign', primary: true },
          { op: 'reachListEmailTemplatesV1', label: 'Templates' },
          { op: 'reachCreateAnEmailTemplateV1', label: '+ Template' },
          { op: 'reachGetEmailTemplateV1', label: 'View template' },
        ],
        rowOps: [
          { op: 'reachGetCampaignDetailsV1', label: 'Details', params: (r) => ({ campaignUuid: r.uuid }) },
          { op: 'reachGetCampaignPerformanceV1', label: 'Stats', params: (r) => ({ campaignUuid: r.uuid }) },
          { op: 'reachUpdateCampaignV1', label: 'Edit', params: (r) => ({ campaignUuid: r.uuid }) },
          { op: 'reachSendCampaignV1', label: 'Send', danger: true, confirm: 'Sends this campaign to its audience. This cannot be undone.', params: (r) => ({ campaignUuid: r.uuid }) },
        ],
        empty: 'No campaigns.',
      },
      {
        id: 'automations', label: 'Automations', needs: ['profileUuid'], list: 'reachListAutomationsV1',
        rowOps: [
          { op: 'reachGetAutomationDetailsV1', label: 'Details', params: (r) => ({ automationUuid: r.uuid }) },
          { op: 'reachListAutomationStepsV1', label: 'Steps', params: (r) => ({ automationUuid: r.uuid }) },
        ],
        empty: 'No automations.',
      },
      {
        id: 'forms', label: 'Forms', needs: ['profileUuid'], list: 'reachListFormsV1',
        toolbarOps: [{ op: 'reachCreateFormV1', label: '+ Form', primary: true }],
        rowOps: [
          { op: 'reachGetFormDetailsV1', label: 'Details', params: (r) => ({ formUuid: r.uuid }) },
          { op: 'reachUpdateFormV1', label: 'Edit', params: (r) => ({ formUuid: r.uuid, name: r.name }) },
          { op: 'reachUpdateFormTemplateV1', label: 'Template', params: (r) => ({ formUuid: r.uuid }) },
          { op: 'reachDuplicateFormV1', label: 'Duplicate', params: (r) => ({ formUuid: r.uuid }) },
          { op: 'reachAddFormSubmitterTagsV1', label: 'Add tags', params: (r) => ({ formUuid: r.uuid }) },
          { op: 'reachRemoveFormSubmitterTagV1', label: 'Remove tag', params: (r) => ({ formUuid: r.uuid }) },
          { op: 'reachDeleteFormV1', label: 'Delete', danger: true, params: (r) => ({ formUuid: r.uuid }) },
        ],
        empty: 'No forms.',
      },
      {
        id: 'integrations', label: 'Integrations', needs: ['profileUuid'], list: 'reachListConnectedWebsitesV1',
        columns: [col('domain', 'Website'), col('platform_type', 'Platform')],
        toolbarOps: [
          { op: 'reachConnectAIWebsiteBuilderSiteV1', label: 'Connect builder site', primary: true },
          { op: 'reachDisconnectAIWebsiteBuilderSiteV1', label: 'Disconnect builder site' },
          { op: 'reachDisconnectWordPressSiteV1', label: 'Disconnect WordPress site' },
          { op: 'reachListEcommerceStoresV1', label: 'Ecommerce stores' },
          { op: 'reachConnectEcommerceStoreV1', label: 'Connect store' },
          { op: 'reachDisconnectEcommerceStoreV1', label: 'Disconnect store' },
        ],
        empty: 'No websites connected to this profile.',
      },
    ],
  },

  {
    id: 'agency', label: 'Agency', icon: '🏢', product: 'Agency Hosting',
    contexts: [
      {
        id: 'website', label: 'Website', list: 'agencyHostingListAgencyPlanWebsitesV1',
        keys: ['website_uid'], value: (r) => r.id || r.uid,
        // Agency websites are identified by their UID; the readable name lives
        // in the platform-specific `details` block.
        text: (r) => [r.id, (r.details && (r.details.preview_domain || r.details.vhost)) || r.platform].filter(Boolean).join(' · '),
        set: (r) => ({ website_uid: r.id || r.uid }),
      },
      {
        id: 'order', label: 'Order', list: 'agencyHostingListOrdersV1',
        keys: ['order_id'], value: (r) => r.id, text: (r) => `${r.id}${r.plan ? ' · ' + r.plan : ''}`, set: (r) => ({ order_id: r.id }),
      },
    ],
    sections: [
      {
        id: 'websites', label: 'Websites', list: 'agencyHostingListAgencyPlanWebsitesV1',
        detail: true,
        toolbarOps: [
          { op: 'agencyHostingCreateANewWebsiteV1', label: '+ Website', primary: true },
          { op: 'agencyHostingGetWebsiteSetupStatusV1', label: 'Setup status' },
          { op: 'agencyHostingListAvailableDatacentersV1', label: 'Datacenters' },
        ],
        rowOps: [
          { op: 'agencyHostingGetWebsiteDetailsV1', label: 'Details', params: (r) => ({ website_uid: r.id || r.uid }) },
          { op: 'agencyHostingListWebsiteProcessesV1', label: 'Processes', params: (r) => ({ website_uid: r.id || r.uid }) },
          { op: 'agencyHostingBuildWebsiteNodeJSAssetsV1', label: 'Build assets', params: (r) => ({ website_uid: r.id || r.uid }) },
          { op: 'agencyHostingClearWebsiteCacheV1', label: 'Clear cache', params: (r) => ({ website_uid: r.id || r.uid }) },
          { op: 'agencyHostingDeleteWebsiteV1', label: 'Delete', danger: true, params: (r) => ({ website_uid: r.id || r.uid }) },
        ],
        empty: 'No agency websites.',
      },
      {
        id: 'databases', label: 'Databases', needs: ['website_uid'], list: 'agencyHostingListWebsiteDatabasesV1',
        toolbarOps: [
          { op: 'agencyHostingCreateWebsiteDatabaseV1', label: '+ Database', primary: true },
          { op: 'agencyHostingCreateWebsiteDatabaseUserV1', label: '+ DB user' },
          { op: 'agencyHostingDeleteWebsiteDatabaseUserV1', label: 'Delete DB user' },
        ],
        rowOps: [{ op: 'agencyHostingDeleteWebsiteDatabaseV1', label: 'Delete', danger: true, params: (r) => ({ database_name: r.name || r.database_name }) }],
        empty: 'No databases.',
      },
      {
        id: 'cron', label: 'Cron jobs', needs: ['website_uid'], list: 'agencyHostingListWebsiteCronJobsV1',
        toolbarOps: [{ op: 'agencyHostingCreateWebsiteCronJobV1', label: '+ Cron job', primary: true }],
        rowOps: [{ op: 'agencyHostingDeleteWebsiteCronJobV1', label: 'Delete', danger: true, params: (r) => ({ uuid: r.uuid || r.id }) }],
        empty: 'No cron jobs.',
      },
      {
        id: 'domains', label: 'Domains', list: 'agencyHostingListDomainsV1',
        toolbarOps: [
          { op: 'agencyHostingLinkDomainToWebsiteV1', label: 'Link domain', primary: true },
          { op: 'agencyHostingChangeWebsiteDomainV1', label: 'Change domain' },
          { op: 'agencyHostingUnlinkDomainFromWebsiteV1', label: 'Unlink domain' },
        ],
        empty: 'No agency domains.',
      },
      {
        id: 'php', label: 'PHP', needs: ['website_uid'], list: 'agencyHostingListPHPOptionsForAWebsiteV1', all: false,
        toolbarOps: [
          { op: 'agencyHostingListPHPExtensionsForAWebsiteV1', label: 'Extensions' },
          { op: 'agencyHostingReplaceWebsitePHPExtensionsV1', label: 'Replace extensions' },
          { op: 'agencyHostingReplaceWebsitePHPOptionsV1', label: 'Replace options' },
          { op: 'agencyHostingListAvailablePHPVersionsForAWebsiteV1', label: 'Versions' },
          { op: 'agencyHostingUpdateWebsitePHPVersionV1', label: 'Change version' },
          { op: 'agencyHostingListAvailablePHPVersionsForAnOrderV1', label: 'Order versions' },
        ],
      },
      {
        id: 'wordpress', label: 'WordPress', needs: ['website_uid'], list: 'agencyHostingGetWordPressSettingsV1', all: false,
        toolbarOps: [
          { op: 'agencyHostingListAvailableWordPressVersionsV1', label: 'Available versions' },
          { op: 'agencyHostingChangeWordPressVersionV1', label: 'Change version' },
        ],
      },
      {
        id: 'orders', label: 'Orders & metrics', list: 'agencyHostingListOrdersV1',
        toolbarOps: [
          { op: 'agencyHostingListAgencyPlanOrderDiskUsageMetricsV1', label: 'Disk usage' },
          { op: 'agencyHostingListOrderResourceUsageMetricsV1', label: 'Resource usage' },
        ],
        rowOps: [{ op: 'agencyHostingListAvailableDatacentersV1', label: 'Datacenters', params: (r) => ({ order_id: r.id }) }],
        empty: 'No agency orders.',
      },
      {
        id: 'ssl', label: 'SSL', needs: ['website_uid'],
        toolbarOps: [
          { op: 'agencyHostingGetWebsiteSSLStatusV1', label: 'SSL status', primary: true },
          { op: 'agencyHostingInstallWebsiteSSLV1', label: 'Install SSL' },
          { op: 'agencyHostingReinstallWebsiteSSLV1', label: 'Reinstall SSL' },
          { op: 'agencyHostingUninstallWebsiteSSLV1', label: 'Uninstall SSL' },
        ],
        note: 'Certificates are per domain — name the domain of the selected website inside each operation.',
      },
      {
        id: 'files', label: 'Files', needs: ['website_uid'],
        toolbarOps: [
          { op: 'agencyHostingGenerateUploadURLV1', label: 'Upload URL', primary: true },
          { op: 'agencyHostingImportWebsiteFromArchiveV1', label: 'Import archive' },
        ],
        note: 'Generate a signed upload URL, then import the uploaded archive into the website.',
      },
    ],
  },

  {
    id: 'vpsextras', label: 'VPS catalogue', icon: '📦', product: 'VPS',
    sub: 'OS templates, data centers and post-install scripts',
    // The bulk of the VPS surface has its own hand-built tabs (Virtual
    // Machines, Firewalls, Public Keys) with charts, action polling and the SSH
    // helper; this tab adds the pieces those screens do not own.
    bespoke: true,
    sections: [
      {
        id: 'templates', label: 'OS templates', list: 'vpsGetTemplatesV1',
        columns: [col('id', 'ID', 'mono'), col('name', 'Template'), col('description', 'Description')],
        detail: true, detailTitle: (r) => r.name,
        rowOps: [{ op: 'vpsGetTemplateDetailsV1', label: 'Details', params: (r) => ({ templateId: r.id }) }],
        empty: 'No OS templates.',
      },
      {
        id: 'datacenters', label: 'Data centers', list: 'vpsGetDataCenterListV1',
        columns: [col('id', 'ID', 'mono'), col('name', 'Name'), col('city', 'City'), col('location', 'Location'), col('continent', 'Continent')],
        detail: true,
        empty: 'No data centers.',
      },
      {
        id: 'scripts', label: 'Post-install scripts', list: 'vpsGetPostInstallScriptsV1',
        columns: [col('id', 'ID', 'mono'), col('name', 'Name'), timeCol('created_at', 'Created'), timeCol('updated_at', 'Updated')],
        detail: true, detailTitle: (r) => r.name,
        toolbarOps: [{ op: 'vpsCreatePostInstallScriptV1', label: '+ Script', primary: true }],
        rowOps: [
          { op: 'vpsGetPostInstallScriptV1', label: 'View', params: (r) => ({ postInstallScriptId: r.id }) },
          { op: 'vpsUpdatePostInstallScriptV1', label: 'Edit', params: (r) => ({ postInstallScriptId: r.id, name: r.name, content: r.content }) },
          { op: 'vpsDeletePostInstallScriptV1', label: 'Delete', danger: true, params: (r) => ({ postInstallScriptId: r.id }) },
        ],
        empty: 'No post-install scripts.',
      },
      {
        id: 'purchase', label: 'Purchase & setup',
        toolbarOps: [
          { op: 'vpsPurchaseNewVirtualMachineV1', label: 'Purchase VPS (spends money)' },
          { op: 'vpsSetupPurchasedVirtualMachineV1', label: 'Set up purchased VPS' },
        ],
        note: 'Purchasing charges the payment method on file. The catalogue item id comes from Billing → Catalog.',
      },
    ],
  },

  {
    id: 'gpu', label: 'GPU', icon: '⚡', product: 'GPU',
    contexts: [{
      id: 'instance', label: 'Instance', list: 'gpuGetInstancesV1',
      keys: ['instanceId'], value: (r) => r.id, text: (r) => `${r.name || r.id} · ${r.status || ''}`, set: (r) => ({ instanceId: r.id }),
    }],
    sections: [
      {
        id: 'instances', label: 'Instances', list: 'gpuGetInstancesV1',
        columns: [col('id', 'ID', 'mono'), col('name', 'Name'), { label: 'Status', render: (r) => statusCell(r.status) },
          { label: 'Pool', render: (r) => (r.pool && r.pool.name) || '—' },
          { label: 'Type', render: (r) => (r.pool_instance && r.pool_instance.name) || '—' },
          col('action_lock_reason', 'Locked by')],
        detail: true, detailTitle: (r) => r.name || 'GPU instance',
        toolbarOps: [{ op: 'gpuCreateInstanceV1', label: '+ GPU instance (billed hourly)', primary: true }],
        rowOps: [
          { op: 'gpuGetInstanceDetailsV1', label: 'Details', params: (r) => ({ instanceId: r.id }) },
          { op: 'gpuGetInstanceCredentialsV1', label: 'Credentials', params: (r) => ({ instanceId: r.id }) },
          { op: 'gpuGetInstanceMetricsV1', label: 'Metrics', params: (r) => ({ instanceId: r.id }) },
          { op: 'gpuDeleteInstanceV1', label: 'Delete', danger: true, params: (r) => ({ instanceId: r.id }) },
        ],
        note: 'Creating an instance starts hourly billing. Pick a pool and instance type under Catalog first.',
        empty: 'No GPU instances.',
      },
      {
        id: 'services', label: 'Exposed services', needs: ['instanceId'], list: 'gpuGetExposedServicesV1',
        columns: [col('id', 'ID', 'mono'), col('name', 'Name'), col('hostname', 'Hostname', 'mono'),
          col('internal_port', 'Internal', 'num'), col('external_port', 'External', 'num'), col('protocol', 'Protocol'), col('type', 'Type')],
        toolbarOps: [{ op: 'gpuCreateExposedServiceV1', label: '+ Exposed service', primary: true }],
        rowOps: [{ op: 'gpuDeleteExposedServiceV1', label: 'Delete', danger: true, params: (r) => ({ exposedServiceId: r.id }) }],
        empty: 'No services exposed on this instance.',
      },
      {
        id: 'catalog', label: 'Catalog', list: 'gpuGetPoolListV1',
        columns: [col('id', 'Pool', 'mono'), col('name', 'Name'), col('gpus', 'GPUs', 'num'), col('vram', 'VRAM', 'num'), boolCol('is_available', 'Available')],
        detail: true, detailTitle: (r) => r.name || 'GPU pool',
        toolbarOps: [{ op: 'gpuGetPoolOSTemplatesV1', label: 'OS templates' }],
        rowOps: [{ op: 'gpuGetPoolInstanceTypesV1', label: 'Instance types', params: (r) => ({ poolId: r.id }) }],
        empty: 'No GPU pools available.',
      },
    ],
  },

  {
    id: 'managedapps', label: 'Managed Apps', icon: '🧩', product: 'Managed Apps',
    sections: [
      {
        id: 'vms', label: 'Virtual machines', list: 'managedAppsListVirtualMachinesV1',
        columns: [col('id', 'ID', 'mono'), col('hostname', 'Hostname'), { label: 'State', render: (r) => statusCell(r.state) },
          col('cpu_count', 'vCPU', 'num'), { label: 'RAM', cls: 'num', render: (r) => fmtBytes(r.memory_bytes) },
          { label: 'Disk', cls: 'num', render: (r) => fmtBytes(r.disk_bytes) },
          { label: 'Apps', render: (r) => (r.applications || []).map((a) => a.name || a.slug || a.id).filter(Boolean).join(', ') || '—' },
          timeCol('created_at', 'Created')],
        detail: true, detailTitle: (r) => r.hostname || 'Managed VM',
        rowOps: [{ op: 'managedAppsGetVirtualMachineV1', label: 'Details', params: (r) => ({ virtualMachineId: r.id }) }],
        empty: 'No managed-app virtual machines.',
      },
      {
        id: 'datacenters', label: 'Data centers', list: 'managedAppsListDataCentersV1',
        columns: [col('id', 'ID', 'mono'), col('code', 'Code', 'mono'), col('name', 'Name'), col('city', 'City'), col('location', 'Location'), col('continent', 'Continent')],
        empty: 'No data centers.',
      },
    ],
  },

  {
    id: 'readiness', label: 'Agent Readiness', icon: '🤖', product: 'Agent Readiness',
    sections: [
      {
        id: 'scans', label: 'Scans',
        toolbarOps: [
          { op: 'agentReadinessRunAgentReadinessScanV1', label: 'Run scan', primary: true },
          { op: 'agentReadinessGetAgentReadinessScanV1', label: 'Latest scan' },
        ],
        note: 'Scores how well a public website can be read and used by AI agents. Run a scan for a domain, or fetch its latest result.',
      },
      {
        id: 'checks', label: 'Checks', list: 'agentReadinessListChecksV1',
        columns: [col('id', 'Check', 'mono'), col('name', 'Name'), col('category_label', 'Category'), col('weight', 'Weight', 'num')],
        empty: 'No checks defined.',
      },
    ],
  },

  {
    id: 'verifier', label: 'Verifications', icon: '✔', product: 'Domain Access Verifier',
    sections: [
      {
        // The lookup needs the domains to check, so it is a form rather than a
        // list; results come back grouped by status and domain.
        id: 'active', label: 'Active verifications',
        toolbarOps: [{ op: 'v2GetDomainVerificationsDIRECT', label: 'Look up verifications', primary: true }],
        note: 'Name the domains to check — pending and completed access verifications are returned per domain.',
      },
    ],
  },

  {
    id: 'billing', label: 'Billing', icon: '💳', product: 'Billing',
    sections: [
      {
        id: 'subscriptions', label: 'Subscriptions', list: 'billingGetSubscriptionListV1',
        columns: [col('name', 'Subscription'), { label: 'Status', render: (r) => statusCell(r.status) },
          { label: 'Renewal', cls: 'num', render: (r) => fmtMoneyCents(r.renewal_price, r.currency_code) },
          { label: 'Period', render: (r) => `${r.billing_period || ''} ${r.billing_period_unit || ''}`.trim() || '—' },
          { label: 'Auto-renew', render: (r) => (r.is_auto_renewed ? 'on' : 'off') },
          timeCol('next_billing_at', 'Next billing')],
        detail: true, detailTitle: (r) => r.name,
        rowOps: [
          { op: 'billingEnableAutoRenewalV1', label: 'Auto-renew on', params: (r) => ({ subscriptionId: r.id }) },
          { op: 'billingDisableAutoRenewalV1', label: 'Auto-renew off', danger: true, params: (r) => ({ subscriptionId: r.id }) },
          { op: 'billingRenewSubscriptionV1', label: 'Renew now', params: (r) => ({ subscriptionId: r.id }) },
        ],
        empty: 'No subscriptions.',
      },
      {
        id: 'payment', label: 'Payment methods', list: 'billingGetPaymentMethodListV1',
        columns: [col('id', 'ID', 'mono'), col('name', 'Name'), col('payment_method', 'Type'), col('identifier', 'Identifier', 'mono'),
          boolCol('is_default', 'Default'), boolCol('is_expired', 'Expired'), boolCol('is_suspended', 'Suspended')],
        rowOps: [
          { op: 'billingSetDefaultPaymentMethodV1', label: 'Set default', params: (r) => ({ paymentMethodId: r.id }) },
          { op: 'billingDeletePaymentMethodV1', label: 'Delete', danger: true, params: (r) => ({ paymentMethodId: r.id }) },
        ],
        empty: 'No payment methods.',
      },
      {
        id: 'catalog', label: 'Catalog', list: 'billingGetCatalogItemListV1',
        columns: [col('id', 'Item', 'mono'), col('name', 'Name'), col('category', 'Category'),
          { label: 'Prices', render: (r) => (r.prices || []).slice(0, 3).map((p) => `${p.name || p.id}: ${fmtMoneyCents(p.price, p.currency)}`).join(' · ') || '—' }],
        detail: true, detailTitle: (r) => r.name,
        toolbarOps: [{ op: 'billingCreatePurchaseOrderV1', label: 'Create purchase order (spends money)' }],
        empty: 'Catalog is empty.',
      },
      {
        id: 'promotions', label: 'Promotions', list: 'billingGetClaimablePromotionListV1',
        columns: [col('code', 'Code', 'mono'), col('name', 'Promotion'), col('type', 'Type'), col('trial_type', 'Trial'),
          col('trial_duration_days', 'Trial days', 'num'), timeCol('expires_at', 'Expires')],
        detail: true, detailTitle: (r) => r.name || r.code,
        rowOps: [{ op: 'billingClaimPromotionV1', label: 'Claim', params: (r) => ({ promotionCode: r.code }) }],
        empty: 'No promotions to claim.',
      },
    ],
  },
];
