CREATE TABLE IF NOT EXISTS blocklists (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  domains_json TEXT NOT NULL DEFAULT '[]',
  url_patterns_json TEXT NOT NULL DEFAULT '[]',
  ios_bundle_ids_json TEXT NOT NULL DEFAULT '[]',
  android_packages_json TEXT NOT NULL DEFAULT '[]',
  santa_rules_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'recurring', -- instant | recurring | permanent
  blocklist_ids_json TEXT NOT NULL DEFAULT '[]',
  all_websites INTEGER NOT NULL DEFAULT 0,
  devices_json TEXT NOT NULL DEFAULT '["all"]',
  days_json TEXT NOT NULL DEFAULT '["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]',
  start_hhmm TEXT NOT NULL DEFAULT '00:00',
  end_hhmm TEXT NOT NULL DEFAULT '24:00',
  starts_at INTEGER NOT NULL DEFAULT 0,
  ends_at INTEGER NOT NULL DEFAULT 0,
  locked INTEGER NOT NULL DEFAULT 1,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS devices (
  udid TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT 'iOS',
  topic TEXT NOT NULL DEFAULT '',
  token_hex TEXT NOT NULL DEFAULT '',
  push_magic TEXT NOT NULL DEFAULT '',
  last_seen INTEGER NOT NULL DEFAULT 0,
  last_policy_hash TEXT NOT NULL DEFAULT '',
  last_base_hash TEXT NOT NULL DEFAULT '',
  installed_apps_json TEXT NOT NULL DEFAULT '[]',
  android_meta_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS mdm_commands (
  command_uuid TEXT PRIMARY KEY,
  udid TEXT NOT NULL,
  command_type TEXT NOT NULL,
  payload_plist TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  created_at INTEGER NOT NULL,
  ack_at INTEGER,
  response_plist TEXT
);
CREATE INDEX IF NOT EXISTS idx_mdm_cmd_udid_status ON mdm_commands(udid, status, created_at);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  source TEXT NOT NULL,
  device TEXT NOT NULL,
  detail TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_ts ON audit_events(id DESC);
