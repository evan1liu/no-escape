import { sha256Hex } from './crypto.ts';
import { buildPlistXml, type PlistValue } from './plist.ts';
import type { AppSettings, EffectiveState } from './types.ts';

export const IOS_BASE_PROFILE_ID = 'dev.noescape.ios.base';
export const IOS_ADULT_PROFILE_ID = 'dev.noescape.ios.adult';
export const IOS_APPS_PROFILE_ID = 'dev.noescape.ios.apps';
export const IOS_HIVE_VPN_PROFILE_ID = 'dev.noescape.ios.hive-loopback';
export const MACOS_BASE_PROFILE_ID = 'dev.noescape.macos.base';
export const MACOS_BROWSER_PROFILE_ID = 'dev.noescape.macos.browsers';
export const MACOS_SAFARI_PROFILE_ID = 'dev.noescape.macos.safari';
export const MDM_ENROLL_PROFILE_ID = 'dev.noescape.mdm.enroll';

/**
 * Legacy updatable session/filter profile identifiers only — NEVER base or enrollment profiles.
 * Used during MDM sync/removal so already-enrolled devices upgrading to No Escape never keep
 * orphaned session or content-filter profiles.
 */
export const LEGACY_MANAGED_PROFILE_IDS = [
  'dev.focusfortress.ios.apps',
  'dev.focusfortress.ios.adult',
  'dev.focusfortress.macos.browsers',
  'dev.focusfortress.macos.safari',
] as const;

const LEGACY_PROFILE_ID_MAP: Record<string, (typeof LEGACY_MANAGED_PROFILE_IDS)[number]> = {
  [IOS_APPS_PROFILE_ID]: LEGACY_MANAGED_PROFILE_IDS[0],
  [IOS_ADULT_PROFILE_ID]: LEGACY_MANAGED_PROFILE_IDS[1],
  [MACOS_BROWSER_PROFILE_ID]: LEGACY_MANAGED_PROFILE_IDS[2],
  [MACOS_SAFARI_PROFILE_ID]: LEGACY_MANAGED_PROFILE_IDS[3],
};

export function getLegacyProfileId(profileId: string): string | null {
  return LEGACY_PROFILE_ID_MAP[profileId] ?? null;
}

export function isLegacyManagedProfileId(profileId: string): boolean {
  return (LEGACY_MANAGED_PROFILE_IDS as readonly string[]).includes(profileId);
}

function uuidUpper(): string {
  return crypto.randomUUID().toUpperCase();
}

function baseProfile(
  identifier: string,
  displayName: string,
  desc: string,
  nonRemovable: boolean,
  scope?: 'System',
): Record<string, PlistValue> {
  const d: Record<string, PlistValue> = {
    PayloadType: 'Configuration',
    PayloadVersion: 1,
    PayloadIdentifier: identifier,
    PayloadUUID: uuidUpper(),
    PayloadDisplayName: displayName,
    PayloadDescription: desc,
    PayloadOrganization: 'No Escape',
    PayloadRemovalDisallowed: nonRemovable,
  };
  if (scope) d.PayloadScope = scope;
  return d;
}

function dnsSettingsPayload(dohUrl: string, identifier: string): Record<string, PlistValue> {
  return {
    PayloadType: 'com.apple.dnsSettings.managed',
    PayloadVersion: 1,
    PayloadIdentifier: identifier,
    PayloadUUID: uuidUpper(),
    PayloadDisplayName: 'No Escape Encrypted DNS',
    ProhibitDisablement: true,
    DNSSettings: {
      DNSProtocol: 'HTTPS',
      ServerURL: dohUrl,
    },
    OnDemandRules: [{ Action: 'Connect' }],
  };
}

export async function baseProfileHash(
  settings: AppSettings,
  host: string,
  platform: string,
): Promise<string> {
  const lines = ['base-v4', platform, host];
  if (platform === 'macOS') {
    lines.push('macos-base-immutable');
    lines.push(`safari_adult=${settings.adult_shield_enabled && settings.adult_safari_filter ? 1 : 0}`);
    for (const u of settings.adult_safari_deny_urls) lines.push(u);
  } else {
    lines.push(`adult=${settings.adult_shield_enabled ? 1 : 0}`);
    lines.push(`webfilter=${settings.adult_ios_filter ? 1 : 0}`);
    lines.push(`hive_vpn=${settings.hive_loopback_vpn_enabled ? 1 : 0}`);
  }
  return sha256Hex(lines.join('\n') + '\n');
}

export function resolveDohUrl(settings: AppSettings, host: string, deviceTag: string): string {
  if (settings.gateway_doh_url?.trim()) {
    return settings.gateway_doh_url.trim();
  }
  return `https://${host}/dns-query/${deviceTag}`;
}

export function buildIosBaseProfile(settings: AppSettings, host: string, deviceTag: string): string {
  const dohUrl = resolveDohUrl(settings, host, deviceTag);
  const root = baseProfile(
    IOS_BASE_PROFILE_ID,
    'No Escape — iOS Base Lockdown',
    'Supervised encrypted DoH DNS + anti-bypass OS restrictions.',
    true,
  );
  root.PayloadContent = [
    dnsSettingsPayload(dohUrl, `${IOS_BASE_PROFILE_ID}.dns`),
    {
      PayloadType: 'com.apple.applicationaccess',
      PayloadVersion: 1,
      PayloadIdentifier: `${IOS_BASE_PROFILE_ID}.restrictions`,
      PayloadUUID: uuidUpper(),
      PayloadDisplayName: 'No Escape Anti-Bypass Restrictions',
      allowVPNCreation: false,
      forceAutomaticDateAndTime: true,
      allowEraseContentAndSettings: false,
      allowCloudPrivateRelay: false,
      allowUIConfigurationProfileInstallation: false,
      allowSafari: true,
    },
  ];
  return buildPlistXml(root);
}

/**
 * MDM-managed device-local loopback VPN specifically for Hive Phone (`app.hive.xctrunner.loopback`).
 * Routes ONLY 10.7.0.1/32 (zero internet or DNS traffic), allowing Hive Phone control to run
 * seamlessly while `allowVPNCreation = false` blocks 100% of third-party internet VPNs.
 */
export function buildIosHiveLoopbackVpnProfile(): string {
  const root = baseProfile(
    IOS_HIVE_VPN_PROFILE_ID,
    'No Escape — Hive Local Loopback',
    'MDM-whitelisted 10.7.0.1 device-local loopback for Hive Phone control (zero internet routing).',
    true,
  );
  root.PayloadContent = [
    {
      PayloadType: 'com.apple.vpn.managed',
      PayloadVersion: 1,
      PayloadIdentifier: `${IOS_HIVE_VPN_PROFILE_ID}.vpn`,
      PayloadUUID: uuidUpper(),
      PayloadDisplayName: 'Hive Phone Control',
      UserDefinedName: 'Hive Phone Control',
      VPNType: 'VPN',
      VPNSubType: 'app.hive.xctrunner.loopback',
      VPN: {
        AuthenticationMethod: 'Password',
        ProviderBundleIdentifier: 'app.hive.xctrunner.loopback',
        ProviderType: 'packet-tunnel',
        RemoteAddress: '10.7.0.1',
        IncludeAllNetworks: 0,
        ExcludeLocalNetworks: 1,
      },
      IPv4: {
        OverridePrimary: 0,
      },
      VendorConfig: {},
    },
  ];
  return buildPlistXml(root);
}

export function buildIosAdultFilterProfile(settings: AppSettings): string {
  const payloads: PlistValue[] = [
    {
      PayloadType: 'com.apple.applicationaccess',
      PayloadVersion: 1,
      PayloadIdentifier: `${IOS_ADULT_PROFILE_ID}.restrictions`,
      PayloadUUID: uuidUpper(),
      PayloadDisplayName: 'No Escape Explicit Content Restrictions',
      allowExplicitContent: false,
      allowBookstoreErotica: false,
    },
  ];
  if (settings.adult_ios_filter) {
    payloads.push({
      PayloadType: 'com.apple.webcontent-filter',
      PayloadVersion: 1,
      PayloadIdentifier: `${IOS_ADULT_PROFILE_ID}.webfilter`,
      PayloadUUID: uuidUpper(),
      PayloadDisplayName: 'No Escape Adult Content Filter',
      FilterType: 'BuiltIn',
      AutoFilterEnabled: true,
    });
  }
  const root = baseProfile(
    IOS_ADULT_PROFILE_ID,
    'No Escape — Adult Content Shield',
    'Apple Built-In Adult Web Filter + explicit content restrictions.',
    true,
  );
  root.PayloadContent = payloads;
  return buildPlistXml(root);
}

export function buildIosAppBlockProfile(bundleIds: string[]): string {
  const root = baseProfile(
    IOS_APPS_PROFILE_ID,
    'No Escape — Scheduled iOS App Restrictions',
    'Dynamically updated by No Escape MDM schedule engine.',
    true,
  );
  root.PayloadContent = [
    {
      PayloadType: 'com.apple.applicationaccess',
      PayloadVersion: 1,
      PayloadIdentifier: `${IOS_APPS_PROFILE_ID}.bundleids`,
      PayloadUUID: uuidUpper(),
      PayloadDisplayName: 'No Escape Scheduled App Block',
      blockedAppBundleIDs: bundleIds,
    },
  ];
  return buildPlistXml(root);
}

export function buildMacosBaseProfile(settings: AppSettings, host: string): string {
  const dohUrl = resolveDohUrl(settings, host, 'mac');
  const santaUrl = `https://${host}/santa/`;
  const santaExts = [settings.santa_extension_bundle_id, 'com.northpolesec.santa.netd'];

  const content: PlistValue[] = [
    dnsSettingsPayload(dohUrl, `${MACOS_BASE_PROFILE_ID}.dns`),
    {
      PayloadType: 'com.apple.system-extension-policy',
      PayloadVersion: 1,
      PayloadIdentifier: `${MACOS_BASE_PROFILE_ID}.sysext`,
      PayloadUUID: uuidUpper(),
      PayloadDisplayName: 'Santa Non-Removable System Extension',
      AllowUserOverrides: false,
      AllowedSystemExtensions: { [settings.santa_team_id]: santaExts },
      NonRemovableSystemExtensions: { [settings.santa_team_id]: santaExts },
    },
    {
      PayloadType: 'com.apple.TCC.configuration-profile-policy',
      PayloadVersion: 1,
      PayloadIdentifier: `${MACOS_BASE_PROFILE_ID}.pppc`,
      PayloadUUID: uuidUpper(),
      PayloadDisplayName: 'Santa Full Disk Access (PPPC)',
      Services: {
        SystemPolicyAllFiles: [
          {
            Allowed: true,
            CodeRequirement: `identifier "${settings.santa_extension_bundle_id}" and anchor apple generic and certificate 1[field.1.2.840.113635.100.6.2.6] /* exists */ and certificate leaf[field.1.2.840.113635.100.6.1.13] /* exists */ and certificate leaf[subject.OU] = ${settings.santa_team_id}`,
            Comment: 'Allow No Escape Santa daemon Full Disk Access',
            Identifier: settings.santa_extension_bundle_id,
            IdentifierType: 'bundleID',
          },
        ],
      },
    },
    {
      PayloadType: 'com.apple.applicationaccess',
      PayloadVersion: 1,
      PayloadIdentifier: `${MACOS_BASE_PROFILE_ID}.restrictions`,
      PayloadUUID: uuidUpper(),
      PayloadDisplayName: 'macOS Anti-Bypass Restrictions',
      allowCloudPrivateRelay: false,
      allowUIConfigurationProfileInstallation: false,
    },
    {
      PayloadType: 'com.northpolesec.santa',
      PayloadVersion: 1,
      PayloadIdentifier: `${MACOS_BASE_PROFILE_ID}.santa`,
      PayloadUUID: uuidUpper(),
      PayloadDisplayName: 'No Escape Santa Configuration',
      SyncBaseURL: santaUrl,
      SyncEnableProtoTransfer: false,
      SyncClientContentEncoding: 'none',
      ClientMode: 1,
      FullSyncInterval: 60,
      EnableBundles: true,
      FailClosed: false,
    },
  ];

  for (const [domain, label] of [
    ['com.google.Chrome', 'Chrome Anti-Bypass Policy'],
    ['com.brave.Browser', 'Brave Anti-Bypass Policy'],
    ['com.microsoft.edgemac', 'Edge Anti-Bypass Policy'],
  ] as const) {
    content.push({
      PayloadType: domain,
      PayloadVersion: 1,
      PayloadIdentifier: `${MACOS_BASE_PROFILE_ID}.browser.${domain}`,
      PayloadUUID: uuidUpper(),
      PayloadDisplayName: label,
      DnsOverHttpsMode: 'off',
    });
  }

  content.push({
    PayloadType: 'org.mozilla.firefox',
    PayloadVersion: 1,
    PayloadIdentifier: `${MACOS_BASE_PROFILE_ID}.browser.org.mozilla.firefox`,
    PayloadUUID: uuidUpper(),
    PayloadDisplayName: 'Firefox Anti-Bypass Policy',
    EnterprisePoliciesEnabled: true,
    DNSOverHttps: { Enabled: false, Locked: true },
  });

  const root = baseProfile(
    MACOS_BASE_PROFILE_ID,
    'No Escape — macOS SIP-Locked Base',
    'SIP-protected DoH DNS + Non-Removable North Pole Security Santa + Browser Policy.',
    true,
    'System',
  );
  root.PayloadContent = content;
  return buildPlistXml(root);
}

export function buildMacosBrowserProfile(
  settings: AppSettings,
  eff: EffectiveState,
  host: string,
): string {
  const extId = settings.browser_extension_id.trim();
  const updateUrl = `https://${host}/ext/updates.xml`;
  const content: PlistValue[] = [];

  for (const [domain, label] of [
    ['com.google.Chrome', 'Chrome Focus & ML NSFW Shield Policy'],
    ['com.brave.Browser', 'Brave Focus & ML NSFW Shield Policy'],
    ['com.microsoft.edgemac', 'Edge Focus & ML NSFW Shield Policy'],
  ] as const) {
    const bp: Record<string, PlistValue> = {
      PayloadType: domain,
      PayloadVersion: 1,
      PayloadIdentifier: `${MACOS_BROWSER_PROFILE_ID}.${domain}`,
      PayloadUUID: uuidUpper(),
      PayloadDisplayName: label,
      URLBlocklist: eff.blocked_url_patterns,
    };
    if (settings.adult_shield_enabled && settings.adult_safesearch) {
      bp.ForceGoogleSafeSearch = true;
    }
    if (settings.adult_shield_enabled && settings.adult_no_incognito) {
      bp.IncognitoModeAvailability = 1;
    }
    if (settings.adult_shield_enabled && extId && host) {
      bp.ExtensionInstallForcelist = [`${extId};${updateUrl}`];
      bp.ExtensionSettings = {
        [extId]: {
          installation_mode: 'force_installed',
          update_url: updateUrl,
        },
      };
    }
    content.push(bp);
  }

  const root = baseProfile(
    MACOS_BROWSER_PROFILE_ID,
    'No Escape — macOS Browser & ML NSFW Shield',
    'Dynamically updated browser URLBlocklist + SafeSearch + local ML NSFW Shield.',
    true,
    'System',
  );
  root.PayloadContent = content;
  return buildPlistXml(root);
}

export function buildMacosSafariFilterProfile(settings: AppSettings): string {
  const cf: Record<string, PlistValue> = {
    PayloadType: 'com.apple.familycontrols.contentfilter',
    PayloadVersion: 1,
    PayloadIdentifier: `${MACOS_SAFARI_PROFILE_ID}.contentfilter`,
    PayloadUUID: uuidUpper(),
    PayloadDisplayName: 'No Escape Safari Adult Filter',
    restrictWeb: true,
    useContentFilter: true,
    whiteListEnabled: false,
  };
  if (settings.adult_safari_deny_urls.length > 0) {
    cf.filterBlacklist = settings.adult_safari_deny_urls;
    cf.filterDenyList = settings.adult_safari_deny_urls;
  }
  const root = baseProfile(
    MACOS_SAFARI_PROFILE_ID,
    'No Escape — macOS Safari Adult Shield',
    'Apple built-in macOS adult web filter + denies unfiltered social feeds in Safari.',
    true,
    'System',
  );
  root.PayloadContent = [cf];
  return buildPlistXml(root);
}

export function buildMdmEnrollmentProfile(
  host: string,
  apnsTopic: string,
  p12Bytes: Uint8Array,
  p12Password: string,
  deviceLabel: string,
): string {
  const certUuid = uuidUpper();
  const isMac = deviceLabel.toLowerCase().includes('mac');

  const mdm: Record<string, PlistValue> = {
    PayloadType: 'com.apple.mdm',
    PayloadVersion: 1,
    PayloadIdentifier: `${MDM_ENROLL_PROFILE_ID}.mdm`,
    PayloadUUID: uuidUpper(),
    PayloadDisplayName: 'No Escape MDM',
    ServerURL: `https://${host}/mdm/connect`,
    CheckInURL: `https://${host}/mdm/checkin`,
    Topic: apnsTopic,
    SignMessage: true,
    CheckOutWhenRemoved: true,
    IdentityCertificateUUID: certUuid,
    AccessRights: 8191,
  };
  if (isMac) {
    mdm.ServerCapabilities = ['com.apple.mdm.per-user-connections'];
  }

  const root = baseProfile(
    MDM_ENROLL_PROFILE_ID,
    `No Escape MDM Enrollment (${deviceLabel})`,
    'Enrolls this device into your personal $0 Cloudflare No Escape MDM server.',
    false,
    isMac ? 'System' : undefined,
  );
  root.PayloadContent = [
    {
      PayloadType: 'com.apple.security.pkcs12',
      PayloadVersion: 1,
      PayloadIdentifier: `${MDM_ENROLL_PROFILE_ID}.identity.${deviceLabel}`,
      PayloadUUID: certUuid,
      PayloadDisplayName: `No Escape Identity (${deviceLabel})`,
      PayloadCertificateFileName: `${deviceLabel}.p12`,
      Password: p12Password,
      PayloadContent: p12Bytes,
    },
    mdm,
  ];
  return buildPlistXml(root);
}

export function buildInstallProfileCommand(commandUuid: string, profileXml: string): string {
  return buildPlistXml({
    CommandUUID: commandUuid,
    Command: {
      RequestType: 'InstallProfile',
      Payload: new TextEncoder().encode(profileXml),
    },
  });
}

export function buildRemoveProfileCommand(commandUuid: string, identifier: string): string {
  return buildPlistXml({
    CommandUUID: commandUuid,
    Command: {
      RequestType: 'RemoveProfile',
      Identifier: identifier,
    },
  });
}

export function buildInstallApplicationCommand(
  commandUuid: string,
  manifestUrl: string,
  adoptOnly = false,
): string {
  const cmd: Record<string, PlistValue> = {
    RequestType: 'InstallApplication',
    ManifestURL: manifestUrl,
    ManagementFlags: 0,
  };
  if (adoptOnly) {
    cmd.InstallAsManaged = true;
    cmd.ChangeManagementState = 'Managed';
  }
  return buildPlistXml({
    CommandUUID: commandUuid,
    Command: cmd,
  });
}

export function buildAppConfigCommand(
  commandUuid: string,
  bundleId: string,
  config: Record<string, string>,
): string {
  return buildPlistXml({
    CommandUUID: commandUuid,
    Command: {
      RequestType: 'Settings',
      Settings: [
        {
          Item: 'ApplicationConfiguration',
          Identifier: bundleId,
          Configuration: config,
        },
      ],
    },
  });
}

export function buildInstalledAppsCommand(commandUuid: string): string {
  return buildPlistXml({
    CommandUUID: commandUuid,
    Command: {
      RequestType: 'InstalledApplicationList',
      ManagedAppsOnly: false,
    },
  });
}

export function buildProfileListCommand(commandUuid: string): string {
  return buildPlistXml({
    CommandUUID: commandUuid,
    Command: {
      RequestType: 'ProfileList',
      ManagedOnly: true,
    },
  });
}

export function buildDeviceInfoCommand(commandUuid: string): string {
  return buildPlistXml({
    CommandUUID: commandUuid,
    Command: {
      RequestType: 'DeviceInformation',
      Queries: ['DeviceName', 'ProductName', 'OSVersion', 'ModelName', 'IsSupervised'],
    },
  });
}

export function buildWindowsScript(settings: AppSettings, host: string, extraUrls: string[]): string {
  const dohUrl = resolveDohUrl(settings, host, 'windows');
  const extId = settings.browser_extension_id.trim();
  const updateUrl = `https://${host}/ext/updates.xml`;
  const urls = Array.from(
    new Set(['youtube.com/shorts*', 'm.youtube.com/shorts*', ...extraUrls]),
  );
  const urlLines = urls.map((u) => `  "${u.replace(/"/g, '')}"`).join(',\n');
  const extBlock = extId
    ? `  $ForcePath = Join-Path $BrowserPath "ExtensionInstallForcelist"
  New-Item -Path $ForcePath -Force | Out-Null
  New-ItemProperty -Path $ForcePath -Name "1" -Value "${extId};${updateUrl}" -PropertyType String -Force | Out-Null
  $ExtSettings = '{"${extId}":{"installation_mode":"force_installed","update_url":"${updateUrl}"}}'
  New-ItemProperty -Path $BrowserPath -Name "ExtensionSettings" -Value $ExtSettings -PropertyType String -Force | Out-Null`
    : '';

  return `#Requires -RunAsAdministrator
$ErrorActionPreference = "Stop"
$DohUrl = "${dohUrl}"

$PermanentUrls = @(
${urlLines}
)

foreach ($BrowserPath in @(
  "HKLM:\\SOFTWARE\\Policies\\Google\\Chrome",
  "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Edge",
  "HKLM:\\SOFTWARE\\Policies\\BraveSoftware\\Brave"
)) {
  New-Item -Path $BrowserPath -Force | Out-Null
  New-ItemProperty -Path $BrowserPath -Name "DnsOverHttpsMode" -Value "off" -PropertyType String -Force | Out-Null
  New-ItemProperty -Path $BrowserPath -Name "ForceGoogleSafeSearch" -Value 1 -PropertyType DWord -Force | Out-Null
  New-ItemProperty -Path $BrowserPath -Name "IncognitoModeAvailability" -Value 1 -PropertyType DWord -Force | Out-Null
${extBlock}

  $BlockPath = Join-Path $BrowserPath "URLBlocklist"
  New-Item -Path $BlockPath -Force | Out-Null
  $i = 1
  foreach ($u in $PermanentUrls) {
    New-ItemProperty -Path $BlockPath -Name "$i" -Value $u -PropertyType String -Force | Out-Null
    $i++
  }
}

New-Item -Path "HKLM:\\SOFTWARE\\Policies\\Mozilla\\Firefox\\DNSOverHttps" -Force | Out-Null
New-ItemProperty -Path "HKLM:\\SOFTWARE\\Policies\\Mozilla\\Firefox\\DNSOverHttps" -Name "Enabled" -Value 0 -PropertyType DWord -Force | Out-Null
New-ItemProperty -Path "HKLM:\\SOFTWARE\\Policies\\Mozilla\\Firefox\\DNSOverHttps" -Name "Locked" -Value 1 -PropertyType DWord -Force | Out-Null

foreach ($Rule in @(
  @{ Name = "NoEscape-Block-UDP-53"; Proto = "UDP"; Port = 53 },
  @{ Name = "NoEscape-Block-TCP-53"; Proto = "TCP"; Port = 53 },
  @{ Name = "NoEscape-Block-TCP-853"; Proto = "TCP"; Port = 853 }
)) {
  Remove-NetFirewallRule -DisplayName $Rule.Name -ErrorAction SilentlyContinue
  New-NetFirewallRule -DisplayName $Rule.Name -Direction Outbound -Action Block -Protocol $Rule.Proto -RemotePort $Rule.Port | Out-Null
}

Write-Host "Applied No Escape browser policies and DNS firewall rules."
Write-Host "Point Windows Encrypted DNS (DoH) to: $DohUrl"
`;
}
