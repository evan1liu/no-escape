export interface Env {
  DB: D1Database;
  ASSETS?: R2Bucket;
  APNS_CERT?: Fetcher;
  APNS_TOPIC?: string;
  ADMIN_TOKEN?: string;
  MDM_CA_CERT?: string;
  MDM_CA_KEY?: string;
  CF_GATEWAY_ACCOUNT_ID?: string;
  CF_GATEWAY_API_TOKEN?: string;
  CF_GATEWAY_LIST_ID?: string;
  CF_GATEWAY_RULE_ID?: string;
  CF_GATEWAY_DOH_URL?: string;
}

export interface SantaRuleSpec {
  rule_type: string; // SIGNINGID | TEAMID | BINARY | CDHASH | CERTIFICATE
  identifier: string;
  custom_msg?: string;
}

export interface Blocklist {
  id: string;
  name: string;
  description: string;
  domains: string[];
  url_patterns: string[];
  ios_bundle_ids: string[];
  android_packages: string[];
  santa_rules: SantaRuleSpec[];
  created_at: number;
  updated_at: number;
}

export type SessionKind = 'instant' | 'recurring' | 'permanent';

export interface Session {
  id: string;
  name: string;
  kind: SessionKind;
  blocklist_ids: string[];
  all_websites: boolean;
  devices: string[]; // ['all'] or specific platforms/udids
  days: string[]; // ['Mon'..'Sun']
  start_hhmm: string; // 'HH:MM'
  end_hhmm: string; // 'HH:MM' or '24:00'
  starts_at: number; // unix sec (for instant)
  ends_at: number; // unix sec (for instant)
  locked: boolean;
  enabled: boolean;
  created_at: number;
  updated_at: number;
}

export interface AndroidRestrictions {
  disallow_config_private_dns: boolean;
  disallow_config_vpn: boolean;
  disallow_config_date_time: boolean;
  disallow_safe_boot: boolean;
  disallow_factory_reset: boolean;
  disallow_uninstall_dpc: boolean;
  disallow_install_unknown_sources: boolean;
  disallow_debugging_features: boolean;
}

export interface AndroidDeviceMeta {
  dpc_version?: string;
  device_owner_active?: boolean;
  hidden_packages_count?: number;
  private_dns_mode?: string;
  android_sdk?: number;
  last_checkin_at?: number; // unix ms
  android_packages?: string[];
  restrictions?: Partial<AndroidRestrictions>;
  poll_interval_seconds?: number;
}

export interface AndroidPolicyResponse {
  version: 1;
  device_id: string;
  server_host: string;
  locked: boolean;
  active_sessions: Array<{ id: string; name: string; ends_at: number | null }>;
  blocked_packages: string[];
  blocked_domains: string[];
  private_dns_host: string | null;
  doh_url: string;
  restrictions: AndroidRestrictions;
  poll_interval_seconds: number;
  updated_at: number;
}

export interface DeviceRecord {
  udid: string;
  name: string;
  platform: string; // macOS | iOS | iPadOS | Windows | android
  topic: string;
  token_hex: string;
  push_magic: string;
  last_seen: number;
  last_policy_hash: string;
  last_base_hash: string;
  installed_apps_json: string;
  android_meta_json?: string;
}

export interface MdmCommandRecord {
  command_uuid: string;
  udid: string;
  command_type: string;
  payload_plist: string;
  status: string;
  created_at: number;
  ack_at: number | null;
  response_plist: string | null;
}

export interface AuditEvent {
  id: number;
  ts: number;
  source: string;
  device: string;
  detail: string;
}

export interface ManagedAppFeed {
  bundle_id: string;
  feed_url: string;
  manifest_url: string;
  platforms?: string[];
  managed_config?: Record<string, string>;
  last_pushed_build?: number;
}

export interface AppSettings {
  server_hostname: string;
  timezone: string;
  upstream_doh: string;
  upstream_doh_fallback: string;
  gateway_doh_url: string;
  android_private_dns_host: string;
  android_apk_url: string;
  scheduled_domain_ttl_secs: number;
  append_only_mode: boolean;
  adult_shield_enabled: boolean;
  adult_ios_filter: boolean;
  adult_safesearch: boolean;
  adult_no_incognito: boolean;
  adult_safari_filter: boolean;
  adult_safari_deny_urls: string[];
  browser_extension_id: string;
  browser_extension_version: string;
  santa_team_id: string;
  santa_extension_bundle_id: string;
  hive_loopback_vpn_enabled: boolean;
  infra_allow_domains: string[];
  anti_bypass_domains: string[];
  anti_bypass_url_patterns: string[];
  anti_bypass_ios_bundles: string[];
  anti_bypass_android_packages: string[];
  anti_bypass_santa_rules: SantaRuleSpec[];
  managed_app_feeds: ManagedAppFeed[];
  managed_app_feeds_checked_at: number;
}

export interface ActiveSessionInfo {
  id: string;
  name: string;
  kind: SessionKind;
  locked: boolean;
  all_websites: boolean;
  blocklist_ids: string[];
  ends_at_iso: string | null;
  ends_at_ms: number | null;
  remaining_minutes: number | null;
}

export interface SetupStatus {
  admin_token_configured: boolean;
  mdm_ca_configured: boolean;
  apns_configured: boolean;
  gateway_configured: boolean;
  apple_mdm_ready: boolean;
}

export interface EffectiveState {
  evaluated_at_iso: string;
  local_time_str: string;
  timezone: string;
  active_sessions: ActiveSessionInfo[];
  locked_session_ids: string[];
  locked_blocklist_ids: string[];
  all_websites_blocked: boolean;
  blocked_domains: string[];
  blocked_url_patterns: string[];
  blocked_ios_bundle_ids: string[];
  blocked_android_packages: string[];
  blocked_santa_rules: SantaRuleSpec[];
  all_scheduled_domains: string[];
  infra_allow_domains: string[];
  next_transition_local: string | null;
  next_transition_in_minutes: number | null;
  ios_policy_hash: string;
  android_policy_hash: string;
  santa_policy_hash: string;
  overall_policy_hash: string;
}
