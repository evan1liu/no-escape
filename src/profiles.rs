use crate::policy::{EffectiveState, PolicyConfig};
use anyhow::{Context, Result};
use plist::{Dictionary, Value};
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;
use std::path::Path;
use uuid::Uuid;

pub const IOS_BASE_PROFILE_ID: &str = "dev.focusfortress.ios.base";
pub const IOS_ADULT_PROFILE_ID: &str = "dev.focusfortress.ios.adult";
pub const IOS_APPS_PROFILE_ID: &str = "dev.focusfortress.ios.apps";
pub const MACOS_BASE_PROFILE_ID: &str = "dev.focusfortress.macos.base";
pub const MACOS_BROWSER_PROFILE_ID: &str = "dev.focusfortress.macos.browsers";
pub const MACOS_SAFARI_PROFILE_ID: &str = "dev.focusfortress.macos.safari";
pub const MDM_ENROLL_PROFILE_ID: &str = "dev.focusfortress.mdm.enroll";

fn dict_to_xml(dict: &Dictionary) -> Result<String> {
    let mut buf = Vec::new();
    plist::to_writer_xml(&mut buf, &Value::Dictionary(dict.clone()))
        .context("failed to serialize Apple plist XML")?;
    Ok(String::from_utf8(buf)?)
}

fn base_profile(identifier: &str, display_name: &str, desc: &str, non_removable: bool) -> Dictionary {
    let mut d = Dictionary::new();
    d.insert("PayloadType".into(), Value::String("Configuration".into()));
    d.insert("PayloadVersion".into(), Value::Integer(1.into()));
    d.insert("PayloadIdentifier".into(), Value::String(identifier.into()));
    d.insert("PayloadUUID".into(), Value::String(Uuid::new_v4().to_string().to_uppercase()));
    d.insert("PayloadDisplayName".into(), Value::String(display_name.into()));
    d.insert("PayloadDescription".into(), Value::String(desc.into()));
    d.insert("PayloadOrganization".into(), Value::String("Focus Fortress".into()));
    d.insert("PayloadRemovalDisallowed".into(), Value::Boolean(non_removable));
    d
}

fn dns_settings_payload(doh_url: &str, identifier: &str) -> Value {
    let mut dns_settings = Dictionary::new();
    dns_settings.insert("DNSProtocol".into(), Value::String("HTTPS".into()));
    dns_settings.insert("ServerURL".into(), Value::String(doh_url.into()));

    let mut connect_rule = Dictionary::new();
    connect_rule.insert("Action".into(), Value::String("Connect".into()));

    let mut p = Dictionary::new();
    p.insert("PayloadType".into(), Value::String("com.apple.dnsSettings.managed".into()));
    p.insert("PayloadVersion".into(), Value::Integer(1.into()));
    p.insert("PayloadIdentifier".into(), Value::String(identifier.into()));
    p.insert("PayloadUUID".into(), Value::String(Uuid::new_v4().to_string().to_uppercase()));
    p.insert("PayloadDisplayName".into(), Value::String("Focus Fortress Encrypted DNS".into()));
    p.insert("ProhibitDisablement".into(), Value::Boolean(true));
    p.insert("DNSSettings".into(), Value::Dictionary(dns_settings));
    p.insert("OnDemandRules".into(), Value::Array(vec![Value::Dictionary(connect_rule)]));
    Value::Dictionary(p)
}

/// Deterministic fingerprint of the base profile configuration for a platform.
/// Bumping any base-profile hardening field automatically pushes updated base profiles
/// to already-enrolled Mac/iPhone/iPad devices over MDM.
pub fn base_profile_hash(policy: &PolicyConfig, platform: &str) -> String {
    let mut h = Sha256::new();
    h.update(b"base-v3\n");
    h.update(platform.as_bytes());
    h.update(b"\n");
    h.update(policy.server_hostname.as_bytes());
    h.update(b"\n");
    if platform == "macOS" {
        // macOSBase contains com.apple.system-extension-policy and stays immutable after initial
        // enrollment; updatable Safari adult filter lives in separate dev.focusfortress.macos.safari.
        h.update(b"macos-base-immutable\n");
        h.update(if policy.adult_block.enabled && policy.adult_block.macos_safari_adult_filter {
            b"safari_adult=1\n"
        } else {
            b"safari_adult=0\n"
        });
        for u in &policy.adult_block.macos_safari_deny_urls {
            h.update(u.as_bytes());
            h.update(b"\n");
        }
    } else {
        h.update(if policy.adult_block.enabled { b"adult=1\n" } else { b"adult=0\n" });
        h.update(if policy.adult_block.ios_builtin_adult_filter {
            b"webfilter=1\n"
        } else {
            b"webfilter=0\n"
        });
    }
    hex::encode(h.finalize())[..16].to_string()
}

/// Supervised iOS / iPadOS hardened base profile (installed via USB Configurator or initial MDM):
/// - Non-removable encrypted DoH DNS across Wi-Fi + 5G/LTE (`ProhibitDisablement = true`)
/// - Blocks creating/enabling third-party VPNs (`allowVPNCreation = false`)
/// - Locks automatic date & time (`forceAutomaticDateAndTime = true`)
/// - Disables iCloud Private Relay (`allowCloudPrivateRelay = false`)
/// - Disables "Erase All Content & Settings" in Settings (`allowEraseContentAndSettings = false`)
pub fn build_ios_base_profile(host: &str, device_tag: &str) -> Result<String> {
    let doh_url = format!("https://{}/dns-query/{}", host, device_tag);

    let mut restrict = Dictionary::new();
    restrict.insert("PayloadType".into(), Value::String("com.apple.applicationaccess".into()));
    restrict.insert("PayloadVersion".into(), Value::Integer(1.into()));
    restrict.insert(
        "PayloadIdentifier".into(),
        Value::String(format!("{}.restrictions", IOS_BASE_PROFILE_ID)),
    );
    restrict.insert("PayloadUUID".into(), Value::String(Uuid::new_v4().to_string().to_uppercase()));
    restrict.insert(
        "PayloadDisplayName".into(),
        Value::String("Focus Fortress Anti-Bypass Restrictions".into()),
    );
    restrict.insert("allowVPNCreation".into(), Value::Boolean(false));
    restrict.insert("forceAutomaticDateAndTime".into(), Value::Boolean(true));
    restrict.insert("allowEraseContentAndSettings".into(), Value::Boolean(false));
    restrict.insert("allowCloudPrivateRelay".into(), Value::Boolean(false));
    restrict.insert("allowUIConfigurationProfileInstallation".into(), Value::Boolean(false));
    restrict.insert("allowSafari".into(), Value::Boolean(true));

    let mut root = base_profile(
        IOS_BASE_PROFILE_ID,
        "Focus Fortress — iOS Base Lockdown",
        "Supervised encrypted DoH DNS + anti-bypass OS restrictions (non-removable).",
        true,
    );
    root.insert(
        "PayloadContent".into(),
        Value::Array(vec![
            dns_settings_payload(&doh_url, &format!("{}.dns", IOS_BASE_PROFILE_ID)),
            Value::Dictionary(restrict),
        ]),
    );
    dict_to_xml(&root)
}

/// Separate MDM-managed iOS / iPadOS Adult Content Filter profile (`dev.focusfortress.ios.adult`).
/// Kept separate from the USB-installed base profile so MDM can push and update it over-the-air
/// via APNs without colliding with USB-owned `dev.focusfortress.ios.base` (MCMDMErrorDomain 12013).
pub fn build_ios_adult_filter_profile(policy: &PolicyConfig) -> Result<String> {
    let mut restrict = Dictionary::new();
    restrict.insert("PayloadType".into(), Value::String("com.apple.applicationaccess".into()));
    restrict.insert("PayloadVersion".into(), Value::Integer(1.into()));
    restrict.insert(
        "PayloadIdentifier".into(),
        Value::String(format!("{}.restrictions", IOS_ADULT_PROFILE_ID)),
    );
    restrict.insert("PayloadUUID".into(), Value::String(Uuid::new_v4().to_string().to_uppercase()));
    restrict.insert(
        "PayloadDisplayName".into(),
        Value::String("Focus Fortress Explicit Content Restrictions".into()),
    );
    restrict.insert("allowExplicitContent".into(), Value::Boolean(false));
    restrict.insert("allowBookstoreErotica".into(), Value::Boolean(false));

    let mut payloads = vec![Value::Dictionary(restrict)];

    if policy.adult_block.ios_builtin_adult_filter {
        let mut webfilter = Dictionary::new();
        webfilter.insert(
            "PayloadType".into(),
            Value::String("com.apple.webcontent-filter".into()),
        );
        webfilter.insert("PayloadVersion".into(), Value::Integer(1.into()));
        webfilter.insert(
            "PayloadIdentifier".into(),
            Value::String(format!("{}.webfilter", IOS_ADULT_PROFILE_ID)),
        );
        webfilter.insert(
            "PayloadUUID".into(),
            Value::String(Uuid::new_v4().to_string().to_uppercase()),
        );
        webfilter.insert(
            "PayloadDisplayName".into(),
            Value::String("Focus Fortress Adult Content Filter".into()),
        );
        webfilter.insert("FilterType".into(), Value::String("BuiltIn".into()));
        webfilter.insert("AutoFilterEnabled".into(), Value::Boolean(true));
        payloads.push(Value::Dictionary(webfilter));
    }

    let mut root = base_profile(
        IOS_ADULT_PROFILE_ID,
        "Focus Fortress — Adult Content Shield",
        "Apple Built-In Adult Web Filter + explicit content restrictions (non-removable).",
        true,
    );
    root.insert("PayloadContent".into(), Value::Array(payloads));
    dict_to_xml(&root)
}

/// Dynamic Supervised iOS / iPadOS scheduled app-blocking profile (`blockedAppBundleIDs`).
/// Uses a fixed `PayloadIdentifier` so every MDM `InstallProfile` atomically replaces
/// the previous blocklist with zero downtime — hiding blocked apps without deleting data.
pub fn build_ios_app_block_profile(bundle_ids: &BTreeSet<String>) -> Result<String> {
    let mut restrict = Dictionary::new();
    restrict.insert("PayloadType".into(), Value::String("com.apple.applicationaccess".into()));
    restrict.insert("PayloadVersion".into(), Value::Integer(1.into()));
    restrict.insert(
        "PayloadIdentifier".into(),
        Value::String(format!("{}.bundleids", IOS_APPS_PROFILE_ID)),
    );
    restrict.insert("PayloadUUID".into(), Value::String(Uuid::new_v4().to_string().to_uppercase()));
    restrict.insert(
        "PayloadDisplayName".into(),
        Value::String("Focus Fortress Scheduled App Block".into()),
    );
    restrict.insert(
        "blockedAppBundleIDs".into(),
        Value::Array(bundle_ids.iter().cloned().map(Value::String).collect()),
    );

    let mut root = base_profile(
        IOS_APPS_PROFILE_ID,
        "Focus Fortress — Scheduled iOS App Restrictions",
        "Dynamically updated by Focus Fortress MDM schedule engine.",
        true,
    );
    root.insert("PayloadContent".into(), Value::Array(vec![Value::Dictionary(restrict)]));
    dict_to_xml(&root)
}

/// macOS SIP-locked base profile:
/// - Non-removable encrypted DoH DNS (`ProhibitDisablement = true`)
/// - System Extension approval + `NonRemovableSystemExtensions` for North Pole Security Santa
/// - Managed Santa preferences (`SyncBaseURL`, `ClientMode = 1` [MONITOR: enforces explicit blocks while keeping Rust/Cargo/dev tools working!])
/// - Managed Chrome/Brave/Edge `DnsOverHttpsMode = off` + always-on `URLBlocklist` (`youtube.com/shorts*`, etc.)
pub fn build_macos_base_profile(policy: &PolicyConfig, host: &str) -> Result<String> {
    let doh_url = format!("https://{}/dns-query/mac", host);
    let santa_url = format!("https://{}/santa/", host);

    // 1. System Extension Policy (NonRemovableSystemExtensions for Santa daemon + netd).
    // Any legitimate non-VPN extensions configured under `[allowed_system_extensions]` in
    // policy.toml are pre-allowed so AllowUserOverrides=false blocks rogue VPN extensions
    // without breaking user-approved audio/dev tools.
    let santa_exts = vec![
        Value::String(policy.santa_extension_bundle_id.clone()),
        Value::String("com.northpolesec.santa.netd".into()),
    ];
    let mut allowed_exts = Dictionary::new();
    for (team_id, bundle_ids) in &policy.allowed_system_extensions {
        if !team_id.trim().is_empty() && !bundle_ids.is_empty() {
            allowed_exts.insert(
                team_id.trim().to_string(),
                Value::Array(bundle_ids.iter().cloned().map(Value::String).collect()),
            );
        }
    }
    let mut santa_allowed = santa_exts.clone();
    if let Some(Value::Array(extra)) = allowed_exts.get(&policy.santa_team_id) {
        for item in extra {
            if !santa_allowed.contains(item) {
                santa_allowed.push(item.clone());
            }
        }
    }
    allowed_exts.insert(policy.santa_team_id.clone(), Value::Array(santa_allowed));
    let mut non_removable_exts = Dictionary::new();
    non_removable_exts.insert(policy.santa_team_id.clone(), Value::Array(santa_exts));

    let mut sysext = Dictionary::new();
    sysext.insert("PayloadType".into(), Value::String("com.apple.system-extension-policy".into()));
    sysext.insert("PayloadVersion".into(), Value::Integer(1.into()));
    sysext.insert("PayloadIdentifier".into(), Value::String(format!("{}.sysext", MACOS_BASE_PROFILE_ID)));
    sysext.insert("PayloadUUID".into(), Value::String(Uuid::new_v4().to_string().to_uppercase()));
    sysext.insert("PayloadDisplayName".into(), Value::String("Santa Non-Removable System Extension".into()));
    sysext.insert("AllowUserOverrides".into(), Value::Boolean(false));
    sysext.insert("AllowedSystemExtensions".into(), Value::Dictionary(allowed_exts));
    sysext.insert("NonRemovableSystemExtensions".into(), Value::Dictionary(non_removable_exts));

    // 1b. PPPC Full Disk Access for Santa EndpointSecurity daemon (zero manual TCC prompt)
    let mut santa_fda_entry = Dictionary::new();
    santa_fda_entry.insert("Allowed".into(), Value::Boolean(true));
    santa_fda_entry.insert(
        "CodeRequirement".into(),
        Value::String(format!(
            "identifier \"{}\" and anchor apple generic and certificate 1[field.1.2.840.113635.100.6.2.6] /* exists */ and certificate leaf[field.1.2.840.113635.100.6.1.13] /* exists */ and certificate leaf[subject.OU] = {}",
            policy.santa_extension_bundle_id, policy.santa_team_id
        )),
    );
    santa_fda_entry.insert("Comment".into(), Value::String("Allow Focus Fortress Santa daemon Full Disk Access".into()));
    santa_fda_entry.insert("Identifier".into(), Value::String(policy.santa_extension_bundle_id.clone()));
    santa_fda_entry.insert("IdentifierType".into(), Value::String("bundleID".into()));

    let mut pppc_services = Dictionary::new();
    pppc_services.insert("SystemPolicyAllFiles".into(), Value::Array(vec![Value::Dictionary(santa_fda_entry)]));

    let mut pppc = Dictionary::new();
    pppc.insert("PayloadType".into(), Value::String("com.apple.TCC.configuration-profile-policy".into()));
    pppc.insert("PayloadVersion".into(), Value::Integer(1.into()));
    pppc.insert("PayloadIdentifier".into(), Value::String(format!("{}.pppc", MACOS_BASE_PROFILE_ID)));
    pppc.insert("PayloadUUID".into(), Value::String(Uuid::new_v4().to_string().to_uppercase()));
    pppc.insert("PayloadDisplayName".into(), Value::String("Santa Full Disk Access (PPPC)".into()));
    pppc.insert("Services".into(), Value::Dictionary(pppc_services));

    // 1c. macOS Anti-Bypass OS Restrictions (block iCloud Private Relay + manual rogue profiles)
    let mut mac_restrict = Dictionary::new();
    mac_restrict.insert("PayloadType".into(), Value::String("com.apple.applicationaccess".into()));
    mac_restrict.insert("PayloadVersion".into(), Value::Integer(1.into()));
    mac_restrict.insert("PayloadIdentifier".into(), Value::String(format!("{}.restrictions", MACOS_BASE_PROFILE_ID)));
    mac_restrict.insert("PayloadUUID".into(), Value::String(Uuid::new_v4().to_string().to_uppercase()));
    mac_restrict.insert("PayloadDisplayName".into(), Value::String("macOS Anti-Bypass Restrictions".into()));
    mac_restrict.insert("allowCloudPrivateRelay".into(), Value::Boolean(false));
    mac_restrict.insert("allowUIConfigurationProfileInstallation".into(), Value::Boolean(false));

    // 2. Managed Santa Preferences (`com.northpolesec.santa`)
    let mut santa_prefs = Dictionary::new();
    santa_prefs.insert("PayloadType".into(), Value::String("com.northpolesec.santa".into()));
    santa_prefs.insert("PayloadVersion".into(), Value::Integer(1.into()));
    santa_prefs.insert("PayloadIdentifier".into(), Value::String(format!("{}.santa", MACOS_BASE_PROFILE_ID)));
    santa_prefs.insert("PayloadUUID".into(), Value::String(Uuid::new_v4().to_string().to_uppercase()));
    santa_prefs.insert("PayloadDisplayName".into(), Value::String("Focus Fortress Santa Configuration".into()));
    santa_prefs.insert("SyncBaseURL".into(), Value::String(santa_url));
    santa_prefs.insert("SyncEnableProtoTransfer".into(), Value::Boolean(false));
    santa_prefs.insert("SyncClientContentEncoding".into(), Value::String("none".into()));
    // ClientMode 1 = MONITOR: blocks every explicit BLOCKLIST rule while allowing all dev binaries!
    santa_prefs.insert("ClientMode".into(), Value::Integer(1.into()));
    santa_prefs.insert("FullSyncInterval".into(), Value::Integer(60.into()));
    santa_prefs.insert("EnableBundles".into(), Value::Boolean(true));
    santa_prefs.insert("FailClosed".into(), Value::Boolean(false));

    // 3. Managed Browser DoH disablement (force Chrome/Brave/Edge to use our SIP-locked system DoH)
    let mut browser_payloads = Vec::new();
    for (domain, label) in [
        ("com.google.Chrome", "Chrome Anti-Bypass Policy"),
        ("com.brave.Browser", "Brave Anti-Bypass Policy"),
        ("com.microsoft.edgemac", "Edge Anti-Bypass Policy"),
    ] {
        let mut bp = Dictionary::new();
        bp.insert("PayloadType".into(), Value::String(domain.into()));
        bp.insert("PayloadVersion".into(), Value::Integer(1.into()));
        bp.insert(
            "PayloadIdentifier".into(),
            Value::String(format!("{}.browser.{}", MACOS_BASE_PROFILE_ID, domain)),
        );
        bp.insert("PayloadUUID".into(), Value::String(Uuid::new_v4().to_string().to_uppercase()));
        bp.insert("PayloadDisplayName".into(), Value::String(label.into()));
        // Prevent browser's internal DoH from bypassing our locked OS DoH!
        // (Dynamic URLBlocklist + ForceGoogleSafeSearch live in 02-macos-browsers-current to avoid cfprefsd overlap
        // and so browser updates never bounce macOSBase's com.apple.system-extension-policy.)
        bp.insert("DnsOverHttpsMode".into(), Value::String("off".into()));
        browser_payloads.push(Value::Dictionary(bp));
    }

    // 3b. Managed Firefox Anti-Bypass Policy (force Firefox onto system DoH)
    let mut ff_doh = Dictionary::new();
    ff_doh.insert("Enabled".into(), Value::Boolean(false));
    ff_doh.insert("Locked".into(), Value::Boolean(true));
    let mut ff_payload = Dictionary::new();
    ff_payload.insert("PayloadType".into(), Value::String("org.mozilla.firefox".into()));
    ff_payload.insert("PayloadVersion".into(), Value::Integer(1.into()));
    ff_payload.insert(
        "PayloadIdentifier".into(),
        Value::String(format!("{}.browser.org.mozilla.firefox", MACOS_BASE_PROFILE_ID)),
    );
    ff_payload.insert("PayloadUUID".into(), Value::String(Uuid::new_v4().to_string().to_uppercase()));
    ff_payload.insert("PayloadDisplayName".into(), Value::String("Firefox Anti-Bypass Policy".into()));
    ff_payload.insert("EnterprisePoliciesEnabled".into(), Value::Boolean(true));
    ff_payload.insert("DNSOverHttps".into(), Value::Dictionary(ff_doh));
    browser_payloads.push(Value::Dictionary(ff_payload));

    let mut content = vec![
        dns_settings_payload(&doh_url, &format!("{}.dns", MACOS_BASE_PROFILE_ID)),
        Value::Dictionary(sysext),
        Value::Dictionary(pppc),
        Value::Dictionary(mac_restrict),
        Value::Dictionary(santa_prefs),
    ];
    content.extend(browser_payloads);

    let mut root = base_profile(
        MACOS_BASE_PROFILE_ID,
        "Focus Fortress — macOS SIP-Locked Base",
        "SIP-protected DoH DNS + Non-Removable North Pole Security Santa + Browser Policy.",
        true,
    );
    root.insert("PayloadScope".into(), Value::String("System".into()));
    root.insert("PayloadContent".into(), Value::Array(content));
    dict_to_xml(&root)
}

/// Dynamic macOS browser URLBlocklist + SafeSearch + Force-Installed Local ML NSFW Shield profile
/// (pushed safely on schedule/policy changes via MDM).
pub fn build_macos_browser_profile(policy: &PolicyConfig, eff: &EffectiveState) -> Result<String> {
    let patterns: Vec<Value> = eff
        .blocked_url_patterns
        .iter()
        .cloned()
        .map(Value::String)
        .collect();

    let ext_id = policy.adult_block.browser_extension_id.trim();
    let update_url = format!("https://{}/ext/updates.xml", policy.server_hostname.trim());

    let mut content = Vec::new();
    for (domain, label) in [
        ("com.google.Chrome", "Chrome Focus & ML NSFW Shield Policy"),
        ("com.brave.Browser", "Brave Focus & ML NSFW Shield Policy"),
        ("com.microsoft.edgemac", "Edge Focus & ML NSFW Shield Policy"),
    ] {
        let mut bp = Dictionary::new();
        bp.insert("PayloadType".into(), Value::String(domain.into()));
        bp.insert("PayloadVersion".into(), Value::Integer(1.into()));
        bp.insert(
            "PayloadIdentifier".into(),
            Value::String(format!("{}.{}", MACOS_BROWSER_PROFILE_ID, domain)),
        );
        bp.insert("PayloadUUID".into(), Value::String(Uuid::new_v4().to_string().to_uppercase()));
        bp.insert("PayloadDisplayName".into(), Value::String(label.into()));
        bp.insert("URLBlocklist".into(), Value::Array(patterns.clone()));
        if policy.adult_block.enabled && policy.adult_block.force_google_safesearch {
            bp.insert("ForceGoogleSafeSearch".into(), Value::Boolean(true));
        }
        if policy.adult_block.enabled && policy.adult_block.disable_incognito {
            // 1 = Incognito mode disabled (prevents dodging forced ML extension or SafeSearch)
            bp.insert("IncognitoModeAvailability".into(), Value::Integer(1.into()));
        }
        if policy.adult_block.enabled && !ext_id.is_empty() && !policy.server_hostname.trim().is_empty() {
            bp.insert(
                "ExtensionInstallForcelist".into(),
                Value::Array(vec![Value::String(format!("{};{}", ext_id, update_url))]),
            );
            let mut ext_cfg = Dictionary::new();
            ext_cfg.insert("installation_mode".into(), Value::String("force_installed".into()));
            ext_cfg.insert("update_url".into(), Value::String(update_url.clone()));
            let mut ext_settings = Dictionary::new();
            ext_settings.insert(ext_id.to_string(), Value::Dictionary(ext_cfg));
            bp.insert("ExtensionSettings".into(), Value::Dictionary(ext_settings));
        }
        content.push(Value::Dictionary(bp));
    }

    let mut root = base_profile(
        MACOS_BROWSER_PROFILE_ID,
        "Focus Fortress — macOS Browser & ML NSFW Shield",
        "Dynamically updated browser URLBlocklist + SafeSearch + non-removable local ML NSFW Shield.",
        true,
    );
    root.insert("PayloadScope".into(), Value::String("System".into()));
    root.insert("PayloadContent".into(), Value::Array(content));
    dict_to_xml(&root)
}

/// Separate macOS Safari Adult Content Filter profile (`dev.focusfortress.macos.safari`).
/// Enables Apple's built-in macOS adult web filter (`com.apple.familycontrols.contentfilter`),
/// and denies NSFW-heavy social sites inside Safari so they can only be opened in ML-filtered
/// Chrome/Brave during free windows — while keeping Safari 100% functional for normal work.
pub fn build_macos_safari_filter_profile(policy: &PolicyConfig) -> Result<String> {
    let mut cf = Dictionary::new();
    cf.insert(
        "PayloadType".into(),
        Value::String("com.apple.familycontrols.contentfilter".into()),
    );
    cf.insert("PayloadVersion".into(), Value::Integer(1.into()));
    cf.insert(
        "PayloadIdentifier".into(),
        Value::String(format!("{}.contentfilter", MACOS_SAFARI_PROFILE_ID)),
    );
    cf.insert("PayloadUUID".into(), Value::String(Uuid::new_v4().to_string().to_uppercase()));
    cf.insert(
        "PayloadDisplayName".into(),
        Value::String("Focus Fortress Safari Adult Filter".into()),
    );
    cf.insert("restrictWeb".into(), Value::Boolean(true));
    cf.insert("useContentFilter".into(), Value::Boolean(true));
    cf.insert("whiteListEnabled".into(), Value::Boolean(false));
    if !policy.adult_block.macos_safari_deny_urls.is_empty() {
        let deny: Vec<Value> = policy
            .adult_block
            .macos_safari_deny_urls
            .iter()
            .cloned()
            .map(Value::String)
            .collect();
        // Set both modern (macOS 15.2+) and legacy keys for full compatibility
        cf.insert("filterBlacklist".into(), Value::Array(deny.clone()));
        cf.insert("filterDenyList".into(), Value::Array(deny));
    }

    let mut root = base_profile(
        MACOS_SAFARI_PROFILE_ID,
        "Focus Fortress — macOS Safari Adult Shield",
        "Apple built-in macOS adult web filter + blocks unfiltered social feeds in Safari.",
        true,
    );
    root.insert("PayloadScope".into(), Value::String("System".into()));
    root.insert("PayloadContent".into(), Value::Array(vec![Value::Dictionary(cf)]));
    dict_to_xml(&root)
}

/// Generates an Apple MDM Enrollment `.mobileconfig` with embedded PKCS#12 device identity
/// and `SignMessage = true` so it works cleanly over standard HTTPS / Cloudflare Tunnel.
pub fn build_mdm_enrollment_profile(
    host: &str,
    apns_topic: &str,
    p12_bytes: &[u8],
    p12_password: &str,
    device_label: &str,
) -> Result<String> {
    let cert_uuid = Uuid::new_v4().to_string().to_uppercase();

    let mut pkcs12 = Dictionary::new();
    pkcs12.insert("PayloadType".into(), Value::String("com.apple.security.pkcs12".into()));
    pkcs12.insert("PayloadVersion".into(), Value::Integer(1.into()));
    pkcs12.insert(
        "PayloadIdentifier".into(),
        Value::String(format!("{}.identity.{}", MDM_ENROLL_PROFILE_ID, device_label)),
    );
    pkcs12.insert("PayloadUUID".into(), Value::String(cert_uuid.clone()));
    pkcs12.insert(
        "PayloadDisplayName".into(),
        Value::String(format!("Focus Fortress Identity ({})", device_label)),
    );
    pkcs12.insert("PayloadCertificateFileName".into(), Value::String(format!("{}.p12", device_label)));
    pkcs12.insert("Password".into(), Value::String(p12_password.into()));
    pkcs12.insert("PayloadContent".into(), Value::Data(p12_bytes.to_vec()));

    let mut mdm = Dictionary::new();
    mdm.insert("PayloadType".into(), Value::String("com.apple.mdm".into()));
    mdm.insert("PayloadVersion".into(), Value::Integer(1.into()));
    mdm.insert(
        "PayloadIdentifier".into(),
        Value::String(format!("{}.mdm", MDM_ENROLL_PROFILE_ID)),
    );
    mdm.insert("PayloadUUID".into(), Value::String(Uuid::new_v4().to_string().to_uppercase()));
    mdm.insert("PayloadDisplayName".into(), Value::String("Focus Fortress MDM".into()));
    mdm.insert("ServerURL".into(), Value::String(format!("https://{}/mdm/connect", host)));
    mdm.insert("CheckInURL".into(), Value::String(format!("https://{}/mdm/checkin", host)));
    mdm.insert("Topic".into(), Value::String(apns_topic.into()));
    mdm.insert("SignMessage".into(), Value::Boolean(true));
    mdm.insert("CheckOutWhenRemoved".into(), Value::Boolean(true));
    mdm.insert("IdentityCertificateUUID".into(), Value::String(cert_uuid));
    mdm.insert("AccessRights".into(), Value::Integer(8191.into()));
    let is_mac = device_label.to_ascii_lowercase().contains("mac");
    if is_mac {
        mdm.insert(
            "ServerCapabilities".into(),
            Value::Array(vec![Value::String("com.apple.mdm.per-user-connections".into())]),
        );
    }

    // Manual (non-DEP/ABM) Apple MDM enrollment rejects PayloadRemovalDisallowed=true on the outer
    // enrollment profile across both macOS and iOS/iPadOS (MCProfileErrorDomain 1000 on iOS).
    // Anti-bypass lock is enforced via PayloadRemovalDisallowed=true on the Supervised USB base
    // profile (01-iphone/ipad-supervised-base) and SIP-locked MDM profiles (01-macos-sip-locked-base).
    let mut root = base_profile(
        MDM_ENROLL_PROFILE_ID,
        &format!("Focus Fortress MDM Enrollment ({})", device_label),
        "Enrolls this device into your personal $0 Focus Fortress MDM server.",
        false,
    );
    if is_mac {
        root.insert("PayloadScope".into(), Value::String("System".into()));
    }
    root.insert(
        "PayloadContent".into(),
        Value::Array(vec![Value::Dictionary(pkcs12), Value::Dictionary(mdm)]),
    );
    dict_to_xml(&root)
}

/// Wraps an XML `.mobileconfig` inside an Apple MDM `InstallProfile` command plist.
pub fn build_install_profile_command(command_uuid: &str, profile_xml: &str) -> Result<String> {
    let mut cmd = Dictionary::new();
    cmd.insert("RequestType".into(), Value::String("InstallProfile".into()));
    cmd.insert("Payload".into(), Value::Data(profile_xml.as_bytes().to_vec()));

    let mut root = Dictionary::new();
    root.insert("CommandUUID".into(), Value::String(command_uuid.into()));
    root.insert("Command".into(), Value::Dictionary(cmd));
    dict_to_xml(&root)
}

/// Builds an Apple MDM `RemoveProfile` command plist for a managed profile identifier.
pub fn build_remove_profile_command(command_uuid: &str, identifier: &str) -> Result<String> {
    let mut cmd = Dictionary::new();
    cmd.insert("RequestType".into(), Value::String("RemoveProfile".into()));
    cmd.insert("Identifier".into(), Value::String(identifier.into()));

    let mut root = Dictionary::new();
    root.insert("CommandUUID".into(), Value::String(command_uuid.into()));
    root.insert("Command".into(), Value::Dictionary(cmd));
    dict_to_xml(&root)
}

/// Builds an Apple MDM `InstalledApplicationList` command plist to auto-discover
/// every exact app Bundle ID installed on your enrolled iPhone / iPad.
pub fn build_installed_apps_command(command_uuid: &str) -> Result<String> {
    let mut cmd = Dictionary::new();
    cmd.insert("RequestType".into(), Value::String("InstalledApplicationList".into()));
    cmd.insert("ManagedAppsOnly".into(), Value::Boolean(false));

    let mut root = Dictionary::new();
    root.insert("CommandUUID".into(), Value::String(command_uuid.into()));
    root.insert("Command".into(), Value::Dictionary(cmd));
    dict_to_xml(&root)
}

/// Builds an Apple MDM `DeviceInformation` command plist.
pub fn build_device_info_command(command_uuid: &str) -> Result<String> {
    let mut cmd = Dictionary::new();
    cmd.insert("RequestType".into(), Value::String("DeviceInformation".into()));
    cmd.insert(
        "Queries".into(),
        Value::Array(
            ["DeviceName", "OSVersion", "ModelName", "ProductName", "IsSupervised"]
                .into_iter()
                .map(|s| Value::String(s.into()))
                .collect(),
        ),
    );

    let mut root = Dictionary::new();
    root.insert("CommandUUID".into(), Value::String(command_uuid.into()));
    root.insert("Command".into(), Value::Dictionary(cmd));
    dict_to_xml(&root)
}

/// Generates an ephemeral per-device PKCS#12 certificate using an existing read-only MDM CA
/// (`ca.crt` + `ca.key`) writing all temp artifacts strictly into `temp_dir` (compatible with
/// systemd `ProtectSystem=strict` + `PrivateTmp=true`).
pub fn generate_ephemeral_device_p12(
    ca_crt: &Path,
    ca_key: &Path,
    device_name: &str,
    password: &str,
) -> Result<Vec<u8>> {
    use std::process::Command;
    anyhow::ensure!(ca_crt.exists() && ca_key.exists(), "MDM CA cert/key not found");
    let work = std::env::temp_dir().join(format!("ff-enroll-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&work)?;
    let dev_key = work.join("dev.key");
    let dev_csr = work.join("dev.csr");
    let dev_crt = work.join("dev.crt");
    let dev_p12 = work.join("dev.p12");
    let serial_file = work.join("ca.srl");

    let s1 = Command::new("openssl")
        .args(["req", "-newkey", "rsa:2048", "-nodes", "-subj", &format!("/CN=focus-fortress-{}", device_name), "-keyout"])
        .arg(&dev_key)
        .arg("-out")
        .arg(&dev_csr)
        .status()?;
    anyhow::ensure!(s1.success(), "openssl device CSR failed");

    let s2 = Command::new("openssl")
        .args(["x509", "-req", "-days", "1825", "-CAcreateserial", "-CAserial"])
        .arg(&serial_file)
        .arg("-in")
        .arg(&dev_csr)
        .arg("-CA")
        .arg(ca_crt)
        .arg("-CAkey")
        .arg(ca_key)
        .arg("-out")
        .arg(&dev_crt)
        .status()?;
    anyhow::ensure!(s2.success(), "openssl device cert signing failed");

    let s3 = Command::new("openssl")
        .args(["pkcs12", "-export", "-legacy", "-in"])
        .arg(&dev_crt)
        .arg("-inkey")
        .arg(&dev_key)
        .arg("-certfile")
        .arg(ca_crt)
        .arg("-passout")
        .arg(format!("pass:{}", password))
        .arg("-out")
        .arg(&dev_p12)
        .status();
    let ok = match s3 {
        Ok(st) if st.success() => true,
        _ => Command::new("openssl")
            .args(["pkcs12", "-export", "-in"])
            .arg(&dev_crt)
            .arg("-inkey")
            .arg(&dev_key)
            .arg("-certfile")
            .arg(ca_crt)
            .arg("-passout")
            .arg(format!("pass:{}", password))
            .arg("-out")
            .arg(&dev_p12)
            .status()?
            .success(),
    };
    let bytes = if ok {
        std::fs::read(&dev_p12)
    } else {
        Err(std::io::Error::other("openssl pkcs12 export failed"))
    };
    let _ = std::fs::remove_dir_all(&work);
    Ok(bytes?)
}

/// Generates a local private CA (if missing) and a per-device PKCS#12 certificate via `openssl`.
pub fn generate_device_p12(ca_dir: &Path, device_name: &str, password: &str) -> Result<Vec<u8>> {
    use std::process::Command;
    std::fs::create_dir_all(ca_dir)?;
    let ca_key = ca_dir.join("ca.key");
    let ca_crt = ca_dir.join("ca.crt");

    if !ca_key.exists() || !ca_crt.exists() {
        let status = Command::new("openssl")
            .args([
                "req",
                "-x509",
                "-newkey",
                "rsa:2048",
                "-nodes",
                "-days",
                "3650",
                "-subj",
                "/CN=Focus Fortress Private MDM CA",
                "-keyout",
            ])
            .arg(&ca_key)
            .arg("-out")
            .arg(&ca_crt)
            .status()
            .context("failed to run openssl to create MDM CA")?;
        anyhow::ensure!(status.success(), "openssl CA generation failed");
    }

    let dev_key = ca_dir.join(format!("{}.key", device_name));
    let dev_csr = ca_dir.join(format!("{}.csr", device_name));
    let dev_crt = ca_dir.join(format!("{}.crt", device_name));
    let dev_p12 = ca_dir.join(format!("{}.p12", device_name));

    let s1 = Command::new("openssl")
        .args([
            "req",
            "-newkey",
            "rsa:2048",
            "-nodes",
            "-subj",
            &format!("/CN=focus-fortress-{}", device_name),
            "-keyout",
        ])
        .arg(&dev_key)
        .arg("-out")
        .arg(&dev_csr)
        .status()?;
    anyhow::ensure!(s1.success(), "openssl device CSR failed");

    let s2 = Command::new("openssl")
        .args(["x509", "-req", "-days", "1825", "-CAcreateserial", "-in"])
        .arg(&dev_csr)
        .arg("-CA")
        .arg(&ca_crt)
        .arg("-CAkey")
        .arg(&ca_key)
        .arg("-out")
        .arg(&dev_crt)
        .status()?;
    anyhow::ensure!(s2.success(), "openssl device cert signing failed");

    let s3 = Command::new("openssl")
        .args(["pkcs12", "-export", "-legacy", "-in"])
        .arg(&dev_crt)
        .arg("-inkey")
        .arg(&dev_key)
        .arg("-certfile")
        .arg(&ca_crt)
        .arg("-passout")
        .arg(format!("pass:{}", password))
        .arg("-out")
        .arg(&dev_p12)
        .status();
    // Fallback without -legacy on older OpenSSL 1.1
    let ok = match s3 {
        Ok(st) if st.success() => true,
        _ => Command::new("openssl")
            .args(["pkcs12", "-export", "-in"])
            .arg(&dev_crt)
            .arg("-inkey")
            .arg(&dev_key)
            .arg("-certfile")
            .arg(&ca_crt)
            .arg("-passout")
            .arg(format!("pass:{}", password))
            .arg("-out")
            .arg(&dev_p12)
            .status()?
            .success(),
    };
    anyhow::ensure!(ok, "openssl pkcs12 export failed");

    Ok(std::fs::read(&dev_p12)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::policy::RuntimeOverrides;
    use chrono::Utc;

    #[test]
    fn test_profiles_are_valid_apple_xml_plists() {
        let p = PolicyConfig::load(Path::new("config/policy.example.toml")).unwrap();
        let eff = p.evaluate(Utc::now(), &RuntimeOverrides::default());

        let ios_base = build_ios_base_profile("focus.example.com", "iphone").unwrap();
        let v1: Value = plist::from_bytes(ios_base.as_bytes()).unwrap();
        assert!(ios_base.contains("ProhibitDisablement"));
        assert!(ios_base.contains("allowVPNCreation"));
        assert!(ios_base.contains("PayloadRemovalDisallowed"));
        assert!(v1.as_dictionary().is_some());

        // Verify separate MDM-managed adult filter profile + macOS SafeSearch when enabled
        let mut p_adult = p.clone();
        p_adult.adult_block.enabled = true;
        p_adult.adult_block.ios_builtin_adult_filter = true;
        p_adult.adult_block.force_google_safesearch = true;
        let ios_adult = build_ios_adult_filter_profile(&p_adult).unwrap();
        let v_adult: Value = plist::from_bytes(ios_adult.as_bytes()).unwrap();
        assert!(v_adult.as_dictionary().is_some());
        assert!(ios_adult.contains("dev.focusfortress.ios.adult"));
        assert!(ios_adult.contains("com.apple.webcontent-filter"));
        assert!(ios_adult.contains("AutoFilterEnabled"));
        assert!(ios_adult.contains("allowExplicitContent"));
        let mac_browsers_adult = build_macos_browser_profile(&p_adult, &eff).unwrap();
        assert!(mac_browsers_adult.contains("ForceGoogleSafeSearch"));
        assert_ne!(
            base_profile_hash(&p, "iOS"),
            base_profile_hash(&p_adult, "iOS")
        );

        let ios_apps = build_ios_app_block_profile(&eff.blocked_ios_bundle_ids).unwrap();
        let v2: Value = plist::from_bytes(ios_apps.as_bytes()).unwrap();
        assert!(ios_apps.contains("blockedAppBundleIDs"));
        assert!(v2.as_dictionary().is_some());

        let mac_base = build_macos_base_profile(&p, "focus.example.com").unwrap();
        let v3: Value = plist::from_bytes(mac_base.as_bytes()).unwrap();
        assert!(mac_base.contains("NonRemovableSystemExtensions"));
        assert!(!mac_base.contains("NonRemovableFromUISystemExtensions"));
        assert!(mac_base.contains("ZMCG7MLDV9"));
        assert!(mac_base.contains("SyncEnableProtoTransfer"));
        assert!(mac_base.contains("allowUIConfigurationProfileInstallation"));
        assert!(v3.as_dictionary().is_some());

        let mac_browsers = build_macos_browser_profile(&p, &eff).unwrap();
        assert!(mac_browsers.contains("youtube.com/shorts*"));

        let cmd = build_install_profile_command("CMD-123", &ios_apps).unwrap();
        let v4: Value = plist::from_bytes(cmd.as_bytes()).unwrap();
        assert!(cmd.contains("InstallProfile"));
        assert!(v4.as_dictionary().is_some());

        let ios_enroll = build_mdm_enrollment_profile(
            "focus.example.com",
            "com.apple.mgmt.External.test",
            b"dummy-p12",
            "pw",
            "iphone",
        )
        .unwrap();
        let v5: Value = plist::from_bytes(ios_enroll.as_bytes()).unwrap();
        assert_eq!(
            v5.as_dictionary()
                .and_then(|d| d.get("PayloadRemovalDisallowed"))
                .and_then(|v| v.as_boolean()),
            Some(false)
        );
        assert!(!ios_enroll.contains("per-user-connections"));

        let mac_enroll = build_mdm_enrollment_profile(
            "focus.example.com",
            "com.apple.mgmt.External.test",
            b"dummy-p12",
            "pw",
            "macos",
        )
        .unwrap();
        assert!(mac_enroll.contains("per-user-connections"));
        assert!(mac_enroll.contains("PayloadScope"));

        // Verify optional user-configured allowed_system_extensions are included in macOS base profile
        let mut p_ext = p.clone();
        p_ext.allowed_system_extensions.insert(
            "EXAMPLE123".to_string(),
            vec!["com.example.camera.extension".to_string()],
        );
        let mac_base_ext = build_macos_base_profile(&p_ext, "focus.example.com").unwrap();
        assert!(mac_base_ext.contains("EXAMPLE123"));
        assert!(mac_base_ext.contains("com.example.camera.extension"));

        // Verify local ML extension force-install + no incognito + Safari adult filter
        let mut p_ml = p_adult.clone();
        p_ml.adult_block.disable_incognito = true;
        p_ml.adult_block.browser_extension_id = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa".to_string();
        p_ml.adult_block.macos_safari_adult_filter = true;
        p_ml.adult_block.macos_safari_deny_urls = vec!["https://*.x.com".to_string()];
        let mac_browsers_ml = build_macos_browser_profile(&p_ml, &eff).unwrap();
        assert!(mac_browsers_ml.contains("ExtensionInstallForcelist"));
        assert!(mac_browsers_ml.contains("ExtensionSettings"));
        assert!(mac_browsers_ml.contains("IncognitoModeAvailability"));
        assert!(mac_browsers_ml.contains("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"));
        let mac_safari = build_macos_safari_filter_profile(&p_ml).unwrap();
        let v_saf: Value = plist::from_bytes(mac_safari.as_bytes()).unwrap();
        assert!(v_saf.as_dictionary().is_some());
        assert!(mac_safari.contains("com.apple.familycontrols.contentfilter"));
        assert!(mac_safari.contains("useContentFilter"));
        assert!(mac_safari.contains("filterDenyList"));
        assert_ne!(base_profile_hash(&p, "macOS"), base_profile_hash(&p_ml, "macOS"));
    }
}
