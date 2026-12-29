use crate::AppState;
use crate::mdm;
use crate::policy::SantaRuleSpec;
use crate::profiles;
use axum::{
    Json,
    extract::{Path, State},
    http::{HeaderMap, StatusCode, header},
    response::{Html, IntoResponse},
};
use chrono::Utc;
use serde::Deserialize;
use uuid::Uuid;

fn is_valid_tighten_target(state: &AppState, blocklist: &str) -> bool {
    blocklist == "permanent" || state.policy.blocklists.contains_key(blocklist)
}

fn check_admin_auth(state: &AppState, headers: &HeaderMap) -> Result<(), (StatusCode, String)> {
    let Some(ref expected) = state.admin_token else {
        return Ok(());
    };
    let supplied = headers
        .get("x-no-escape-token")
        .or_else(|| headers.get("x-fortress-token"))
        .and_then(|v| v.to_str().ok())
        .or_else(|| {
            headers
                .get("authorization")
                .and_then(|v| v.to_str().ok())
                .and_then(|v| v.strip_prefix("Bearer "))
        });
    if supplied == Some(expected.as_str()) {
        Ok(())
    } else {
        Err((
            StatusCode::UNAUTHORIZED,
            "missing or invalid X-No-Escape-Token / Authorization Bearer token".to_string(),
        ))
    }
}

pub async fn api_status(State(state): State<AppState>) -> impl IntoResponse {
    let overrides = state.store.load_overrides().unwrap_or_default();
    let eff = state.policy.evaluate(Utc::now(), &overrides);
    let devices = state.store.list_devices().unwrap_or_default();
    let loosen_requests = state.store.list_loosen_requests().unwrap_or_default();
    let recent_events = state.store.recent_events(30).unwrap_or_default();

    Json(serde_json::json!({
        "effective": eff,
        "adult_block_enabled": state.policy.adult_block.enabled,
        "adult_feed_domains_count": state.adult_feeds.len(),
        "browser_extension_id": state.policy.adult_block.browser_extension_id,
        "browser_extension_version": state.policy.adult_block.browser_extension_version,
        "append_only_mode": state.policy.lock.append_only_mode,
        "cooldown_hours": state.policy.lock.cooldown_hours,
        "weekly_edit_window": state.policy.lock.weekly_edit_window,
        "blocklist_names": state.policy.blocklists.keys().collect::<Vec<_>>(),
        "devices": devices,
        "loosen_requests": loosen_requests,
        "recent_events": recent_events,
    }))
}

#[derive(Deserialize)]
pub struct StartSessionReq {
    pub name: String,
    pub duration_minutes: i64,
    #[serde(default)]
    pub all_websites: bool,
    #[serde(default)]
    pub blocklists: Vec<String>,
}

/// Immediate Tighten-Only: starts a locked ad-hoc focus session (cannot be stopped early!).
pub async fn api_tighten_session(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<StartSessionReq>,
) -> impl IntoResponse {
    if let Err(e) = check_admin_auth(&state, &headers) {
        return e.into_response();
    }
    if req.duration_minutes < 1 || req.duration_minutes > 1440 {
        return (StatusCode::BAD_REQUEST, "duration_minutes must be 1..=1440").into_response();
    }
    let bls = if req.blocklists.is_empty() {
        vec!["checks".to_string(), "x".to_string()]
    } else {
        req.blocklists
    };
    match state
        .store
        .add_ad_hoc_session(&req.name, req.duration_minutes, req.all_websites, &bls)
    {
        Ok(sess) => {
            state.store.record_event(
                "tighten",
                "owner",
                &format!(
                    "Started locked ad-hoc session '{}' for {}m",
                    sess.name, req.duration_minutes
                ),
            );
            let _ = mdm::reconcile_all_devices(&state, false).await;
            (StatusCode::OK, Json(sess)).into_response()
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

#[derive(Deserialize)]
pub struct AddDomainReq {
    pub blocklist: String,
    pub domain: String,
}

pub async fn api_tighten_domain(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<AddDomainReq>,
) -> impl IntoResponse {
    if let Err(e) = check_admin_auth(&state, &headers) {
        return e.into_response();
    }
    if !is_valid_tighten_target(&state, &req.blocklist) {
        return (StatusCode::BAD_REQUEST, "unknown blocklist (use a blocklist name or 'permanent')").into_response();
    }
    match state.store.add_tighten_domain(&req.blocklist, &req.domain) {
        Ok(()) => {
            state.store.record_event(
                "tighten",
                "owner",
                &format!("Added domain '{}' to '{}'", req.domain, req.blocklist),
            );
            let pushed = mdm::reconcile_all_devices(&state, false).await.unwrap_or(0);
            (
                StatusCode::OK,
                Json(serde_json::json!({ "ok": true, "applied": "immediate", "mdm_devices_notified": pushed })),
            )
                .into_response()
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

#[derive(Deserialize)]
pub struct AddUrlPatternReq {
    pub blocklist: String,
    pub pattern: String,
}

pub async fn api_tighten_url_pattern(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<AddUrlPatternReq>,
) -> impl IntoResponse {
    if let Err(e) = check_admin_auth(&state, &headers) {
        return e.into_response();
    }
    if !is_valid_tighten_target(&state, &req.blocklist) {
        return (StatusCode::BAD_REQUEST, "unknown blocklist (use a blocklist name or 'permanent')").into_response();
    }
    if req.pattern.trim().is_empty() {
        return (StatusCode::BAD_REQUEST, "pattern cannot be empty").into_response();
    }
    match state.store.add_tighten_url_pattern(&req.blocklist, &req.pattern) {
        Ok(()) => {
            state.store.record_event(
                "tighten",
                "owner",
                &format!("Added URL pattern '{}' to '{}'", req.pattern, req.blocklist),
            );
            let pushed = mdm::reconcile_all_devices(&state, false).await.unwrap_or(0);
            (
                StatusCode::OK,
                Json(serde_json::json!({ "ok": true, "applied": "immediate", "mdm_devices_notified": pushed })),
            )
                .into_response()
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

#[derive(Deserialize)]
pub struct AddIosBundleReq {
    pub blocklist: String,
    pub bundle_id: String,
}

pub async fn api_tighten_ios_bundle(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<AddIosBundleReq>,
) -> impl IntoResponse {
    if let Err(e) = check_admin_auth(&state, &headers) {
        return e.into_response();
    }
    if !is_valid_tighten_target(&state, &req.blocklist) {
        return (StatusCode::BAD_REQUEST, "unknown blocklist (use a blocklist name or 'permanent')").into_response();
    }
    match state
        .store
        .add_tighten_ios_bundle(&req.blocklist, &req.bundle_id)
    {
        Ok(()) => {
            state.store.record_event(
                "tighten",
                "owner",
                &format!("Added iOS app '{}' to '{}'", req.bundle_id, req.blocklist),
            );
            let pushed = mdm::reconcile_all_devices(&state, false).await.unwrap_or(0);
            (
                StatusCode::OK,
                Json(serde_json::json!({ "ok": true, "mdm_devices_notified": pushed })),
            )
                .into_response()
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

#[derive(Deserialize)]
pub struct AddSantaRuleReq {
    pub blocklist: String,
    pub rule_type: String,
    pub identifier: String,
    #[serde(default)]
    pub custom_msg: String,
}

pub async fn api_tighten_santa_rule(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<AddSantaRuleReq>,
) -> impl IntoResponse {
    if let Err(e) = check_admin_auth(&state, &headers) {
        return e.into_response();
    }
    if !is_valid_tighten_target(&state, &req.blocklist) {
        return (StatusCode::BAD_REQUEST, "unknown blocklist (use a blocklist name or 'permanent')").into_response();
    }
    let rule = SantaRuleSpec {
        rule_type: req.rule_type.to_ascii_uppercase(),
        identifier: req.identifier,
        custom_msg: req.custom_msg,
    };
    match state.store.add_tighten_santa_rule(&req.blocklist, &rule) {
        Ok(()) => {
            state.store.record_event(
                "tighten",
                "owner",
                &format!(
                    "Added Santa rule {}:{} to '{}'",
                    rule.rule_type, rule.identifier, req.blocklist
                ),
            );
            (
                StatusCode::OK,
                Json(serde_json::json!({ "ok": true, "applied": "immediate" })),
            )
                .into_response()
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

#[derive(Deserialize)]
pub struct LoosenReqBody {
    pub kind: String, // remove_domain | remove_ios_bundle
    pub target: String,
}

/// Time-Locked Loosen Endpoint:
/// NEVER unlocks immediately during a locked session — queues a mandatory 48h cooldown
/// unless the server's clock is inside `weekly_edit_window` (e.g. Sun 16:00-16:30 CST).
pub async fn api_loosen_request(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<LoosenReqBody>,
) -> impl IntoResponse {
    if let Err(e) = check_admin_auth(&state, &headers) {
        return e.into_response();
    }
    if state.policy.lock.append_only_mode {
        return (
            StatusCode::FORBIDDEN,
            "Append-only mode is active: you can add new blocks, sessions, and devices anytime, but removing blocks is disabled.",
        )
            .into_response();
    }
    if req.kind != "remove_domain" && req.kind != "remove_ios_bundle" {
        return (
            StatusCode::LOCKED,
            "Only remove_domain / remove_ios_bundle can be queued; active locked sessions cannot be stopped early.",
        )
            .into_response();
    }
    let overrides = state.store.load_overrides().unwrap_or_default();
    let eff = state.policy.evaluate(Utc::now(), &overrides);

    // Permanent anti-bypass / adult shield targets can NEVER be loosened via API
    if req.kind == "remove_domain" {
        let norm = crate::policy::normalize_domain(&req.target);
        if eff.always_block_domains.contains(&norm) || state.adult_feeds.contains_domain(&norm) {
            return (
                StatusCode::FORBIDDEN,
                "Permanent anti-bypass and adult-shield domains cannot be removed via the loosen API.",
            )
                .into_response();
        }
    } else if req.kind == "remove_ios_bundle" {
        let t = req.target.trim();
        let is_perm = state
            .policy
            .anti_bypass
            .always_block_ios_bundle_ids
            .iter()
            .any(|b| b == t)
            || overrides
                .added_ios_bundles
                .get("permanent")
                .is_some_and(|v| v.iter().any(|b| b == t));
        if is_perm {
            return (
                StatusCode::FORBIDDEN,
                "Permanent anti-bypass iOS app blocks cannot be removed via the loosen API.",
            )
                .into_response();
        }
    }

    match state.store.request_loosen(
        &req.kind,
        &req.target,
        state.policy.lock.cooldown_hours,
        eff.in_edit_window,
    ) {
        Ok(lr) => {
            state.store.record_event(
                "loosen_request",
                "owner",
                &format!("{} '{}' -> status={}", lr.kind, lr.target, lr.status),
            );
            let code = if lr.status == "applied" {
                StatusCode::OK
            } else {
                StatusCode::ACCEPTED
            };
            (code, Json(lr)).into_response()
        }
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

pub async fn api_loosen_cancel(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> impl IntoResponse {
    if let Err(e) = check_admin_auth(&state, &headers) {
        return e.into_response();
    }
    match state.store.cancel_loosen(&id) {
        Ok(ok) => (StatusCode::OK, Json(serde_json::json!({ "cancelled": ok }))).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

/// Triggers `InstalledApplicationList` + profile reconcile on an enrolled MDM device.
pub async fn api_mdm_discover_apps(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(udid): Path<String>,
) -> impl IntoResponse {
    if let Err(e) = check_admin_auth(&state, &headers) {
        return e.into_response();
    }
    let cmd_uuid = Uuid::new_v4().to_string().to_uppercase();
    let plist = match profiles::build_installed_apps_command(&cmd_uuid) {
        Ok(p) => p,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    };
    if let Err(e) = state
        .store
        .queue_mdm_command(&udid, &cmd_uuid, "InstalledApplicationList", &plist)
    {
        return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response();
    }
    if let Ok(Some(dev)) = state.store.get_device(&udid)
        && let Some(ref apns) = state.apns
    {
        let _ = apns
            .wake_device(&dev.token_hex, &dev.push_magic, &dev.topic)
            .await;
    }
    (
        StatusCode::OK,
        Json(serde_json::json!({ "queued": cmd_uuid, "udid": udid })),
    )
        .into_response()
}

#[derive(Deserialize)]
pub struct EnrollDeviceReq {
    pub device_name: String,
    pub platform: String, // macOS | iOS | iPadOS | Windows
}

/// Append-only device enrollment generator: allows adding brand-new Macs, iPhones, iPads,
/// or Windows PCs from the web dashboard even after Stage 2 locks the VM SSH key.
/// There is intentionally NO unenroll / delete-device endpoint.
pub async fn api_enroll_device(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<EnrollDeviceReq>,
) -> impl IntoResponse {
    if let Err(e) = check_admin_auth(&state, &headers) {
        return e.into_response();
    }
    let slug: String = req
        .device_name
        .to_ascii_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .trim_matches('-')
        .chars()
        .take(36)
        .collect();
    let slug = if slug.is_empty() { "device".to_string() } else { slug };
    let plat = req.platform.trim();
    let host = state.policy.server_hostname.trim();

    if plat.eq_ignore_ascii_case("windows") {
        let ext_id = state.policy.adult_block.browser_extension_id.trim();
        let update_url = format!("https://{}/ext/updates.xml", host);
        let ps1 = build_windows_script(host, ext_id, &update_url, &state.policy.anti_bypass.always_block_url_patterns);
        state.store.record_event("enroll", "owner", &format!("Generated Windows lockdown script for '{}'", slug));
        let mut h = HeaderMap::new();
        h.insert(header::CONTENT_TYPE, "text/plain; charset=utf-8".parse().unwrap());
        h.insert(
            header::CONTENT_DISPOSITION,
            format!("attachment; filename=\"no-escape-windows-lockdown-{}.ps1\"", slug).parse().unwrap(),
        );
        return (StatusCode::OK, h, ps1).into_response();
    }

    let Some(ref topic) = state.apns_topic else {
        return (StatusCode::SERVICE_UNAVAILABLE, "APNs topic not configured on server").into_response();
    };
    let Some(ref ca_crt) = state.mdm_ca_cert else {
        return (StatusCode::SERVICE_UNAVAILABLE, "MDM CA cert not configured on server").into_response();
    };
    let ca_key = ca_crt.with_extension("key");
    let label = if plat.eq_ignore_ascii_case("macos") && !slug.contains("mac") {
        format!("mac-{}", slug)
    } else {
        slug.clone()
    };
    let p12 = match profiles::generate_ephemeral_device_p12(ca_crt, &ca_key, &label, "no-escape-enroll") {
        Ok(b) => b,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    };
    let xml = match profiles::build_mdm_enrollment_profile(host, topic, &p12, "no-escape-enroll", &label) {
        Ok(x) => x,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    };
    state.store.record_event("enroll", "owner", &format!("Generated {} MDM enrollment profile for '{}'", plat, label));
    let mut h = HeaderMap::new();
    h.insert(header::CONTENT_TYPE, "application/x-apple-aspen-config".parse().unwrap());
    h.insert(
        header::CONTENT_DISPOSITION,
        format!("attachment; filename=\"no-escape-mdm-enroll-{}.mobileconfig\"", label).parse().unwrap(),
    );
    (StatusCode::OK, h, xml).into_response()
}

pub fn build_windows_script(host: &str, ext_id: &str, update_url: &str, extra_urls: &[String]) -> String {
    let mut urls = vec![
        "youtube.com/shorts*".to_string(),
        "m.youtube.com/shorts*".to_string(),
        "instagram.com/*".to_string(),
        "tiktok.com/*".to_string(),
    ];
    for u in extra_urls {
        if !urls.contains(u) {
            urls.push(u.clone());
        }
    }
    let url_lines: String = urls
        .iter()
        .map(|u| format!("  \"{}\"", u.replace('"', "")))
        .collect::<Vec<_>>()
        .join(",\n");
    let ext_block = if !ext_id.is_empty() {
        format!(
            r#"  $ForcePath = Join-Path $BrowserPath "ExtensionInstallForcelist"
  New-Item -Path $ForcePath -Force | Out-Null
  New-ItemProperty -Path $ForcePath -Name "1" -Value "{ext_id};{update_url}" -PropertyType String -Force | Out-Null
  $ExtSettings = '{{"{ext_id}":{{"installation_mode":"force_installed","update_url":"{update_url}"}}}}'
  New-ItemProperty -Path $BrowserPath -Name "ExtensionSettings" -Value $ExtSettings -PropertyType String -Force | Out-Null"#
        )
    } else {
        String::new()
    };
    format!(
        r#"#Requires -RunAsAdministrator
$ErrorActionPreference = "Stop"
$DohUrl = "https://{host}/dns-query/windows"

$PermanentUrls = @(
{url_lines}
)

foreach ($BrowserPath in @(
  "HKLM:\SOFTWARE\Policies\Google\Chrome",
  "HKLM:\SOFTWARE\Policies\Microsoft\Edge",
  "HKLM:\SOFTWARE\Policies\BraveSoftware\Brave"
)) {{
  New-Item -Path $BrowserPath -Force | Out-Null
  New-ItemProperty -Path $BrowserPath -Name "DnsOverHttpsMode" -Value "off" -PropertyType String -Force | Out-Null
  New-ItemProperty -Path $BrowserPath -Name "ForceGoogleSafeSearch" -Value 1 -PropertyType DWord -Force | Out-Null
  New-ItemProperty -Path $BrowserPath -Name "IncognitoModeAvailability" -Value 1 -PropertyType DWord -Force | Out-Null
{ext_block}

  $BlockPath = Join-Path $BrowserPath "URLBlocklist"
  New-Item -Path $BlockPath -Force | Out-Null
  $i = 1
  foreach ($u in $PermanentUrls) {{
    New-ItemProperty -Path $BlockPath -Name "$i" -Value $u -PropertyType String -Force | Out-Null
    $i++
  }}
}}

New-Item -Path "HKLM:\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHttps" -Force | Out-Null
New-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHttps" -Name "Enabled" -Value 0 -PropertyType DWord -Force | Out-Null
New-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHttps" -Name "Locked" -Value 1 -PropertyType DWord -Force | Out-Null

foreach ($Rule in @(
  @{{ Name = "NoEscape-Block-UDP-53"; Proto = "UDP"; Port = 53 }},
  @{{ Name = "NoEscape-Block-TCP-53"; Proto = "TCP"; Port = 53 }},
  @{{ Name = "NoEscape-Block-TCP-853"; Proto = "TCP"; Port = 853 }}
)) {{
  Remove-NetFirewallRule -DisplayName $Rule.Name -ErrorAction SilentlyContinue
  New-NetFirewallRule -DisplayName $Rule.Name -Direction Outbound -Action Block -Protocol $Rule.Proto -RemotePort $Rule.Port | Out-Null
}}

Write-Host "Applied No Escape Chrome/Edge/Brave/Firefox policies (No Escape Vision Shield + SafeSearch + No Incognito + URLBlocklist) and DNS firewall rules."
Write-Host "Point Windows Encrypted DNS (DoH) to: $DohUrl"
"#
    )
}

/// Chrome/Brave/Edge Extension Update Manifest XML (`GET /ext/updates.xml`).
pub async fn ext_updates_xml(State(state): State<AppState>) -> impl IntoResponse {
    let ext_id = state.policy.adult_block.browser_extension_id.trim();
    let ver = state.policy.adult_block.browser_extension_version.trim();
    let host = state.policy.server_hostname.trim();
    if ext_id.is_empty() || host.is_empty() {
        return (StatusCode::NOT_FOUND, "browser extension not configured").into_response();
    }
    let xml = format!(
        "<?xml version='1.0' encoding='UTF-8'?>\n<gupdate xmlns='http://www.google.com/update2/response' protocol='2.0'>\n  <app appid='{ext_id}'>\n    <updatecheck codebase='https://{host}/ext/no-escape-shield.crx' version='{ver}' />\n  </app>\n</gupdate>\n"
    );
    let mut h = HeaderMap::new();
    h.insert(header::CONTENT_TYPE, "application/xml; charset=utf-8".parse().unwrap());
    h.insert(header::CACHE_CONTROL, "public, max-age=300".parse().unwrap());
    (StatusCode::OK, h, xml).into_response()
}

/// Self-hosted signed CRX3 binary (`GET /ext/no-escape-shield.crx`).
pub async fn ext_crx(State(state): State<AppState>) -> impl IntoResponse {
    let path = state.ext_dir.join("no-escape-shield.crx");
    match tokio::fs::read(&path).await {
        Ok(bytes) => {
            let mut h = HeaderMap::new();
            h.insert(
                header::CONTENT_TYPE,
                "application/x-chrome-extension".parse().unwrap(),
            );
            h.insert(header::CACHE_CONTROL, "public, max-age=300".parse().unwrap());
            (StatusCode::OK, h, bytes).into_response()
        }
        Err(_) => (StatusCode::NOT_FOUND, "CRX package not found").into_response(),
    }
}

pub async fn dashboard_html() -> Html<&'static str> {
    Html(DASHBOARD_HTML)
}

const DASHBOARD_HTML: &str = r#"<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>No Escape — Tighten-Only Control Plane</title>
<style>
  :root { --bg:#0c0d10; --s1:#14161c; --s2:#1b1e27; --line:#272c38; --fg:#eceff4; --muted:#9aa3b2; --accent:#f5bf42; --ok:#44d18a; --bad:#f06565; }
  * { box-sizing:border-box; }
  body { margin:0; padding:20px; background:var(--bg); color:var(--fg); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif; font-size:14px; }
  .wrap { max-width:1100px; margin:0 auto; display:flex; flex-direction:column; gap:14px; }
  .bar { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:14px 16px; background:var(--s1); border:1px solid var(--line); border-radius:10px; }
  .kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:10px; }
  .kpi { background:var(--s1); border:1px solid var(--line); border-radius:10px; padding:12px 14px; }
  .kpi .k { font-size:11px; color:var(--muted); text-transform:uppercase; letter-spacing:.05em; }
  .kpi .v { font-size:19px; font-weight:700; margin-top:4px; }
  .grid { display:grid; grid-template-columns:1.2fr 1fr; gap:14px; }
  @media (max-width:860px){ .grid { grid-template-columns:1fr; } }
  .card { background:var(--s1); border:1px solid var(--line); border-radius:10px; padding:14px; }
  h3 { margin:0 0 10px 0; font-size:12px; text-transform:uppercase; letter-spacing:.06em; color:var(--muted); }
  .pill { display:inline-block; padding:3px 8px; margin:2px; border-radius:6px; background:var(--s2); border:1px solid var(--line); font-size:12px; font-family:ui-monospace,Menlo,monospace; }
  .badge { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; }
  .badge.ok { background:rgba(68,209,138,.12); color:var(--ok); border:1px solid rgba(68,209,138,.35); }
  .badge.bad { background:rgba(240,101,101,.12); color:var(--bad); border:1px solid rgba(240,101,101,.35); }
  .badge.warn { background:rgba(245,191,66,.12); color:var(--accent); border:1px solid rgba(245,191,66,.35); }
  input, select { background:var(--s2); color:var(--fg); border:1px solid var(--line); border-radius:7px; padding:7px 10px; font-size:13px; }
  button { background:var(--accent); color:#111; border:none; border-radius:7px; padding:7px 12px; font-weight:700; cursor:pointer; font-size:12px; }
  button.sec { background:var(--s2); color:var(--fg); border:1px solid var(--line); }
  .row { display:flex; gap:8px; flex-wrap:wrap; margin-top:8px; }
  .muted { color:var(--muted); font-size:12px; }
  table { width:100%; border-collapse:collapse; font-size:12px; }
  th, td { text-align:left; padding:7px 6px; border-bottom:1px solid var(--line); }
  th { color:var(--muted); font-size:11px; text-transform:uppercase; }
</style>
</head>
<body>
<div class="wrap">
  <div class="bar">
    <div>
      <div style="font-size:17px;font-weight:800;">No Escape — $0 Self-Hosted Control Plane</div>
      <div class="muted" id="clock">Loading...</div>
    </div>
    <div class="row" style="margin:0;">
      <input id="tok" type="password" placeholder="Admin token (for tighten/queue)" style="width:220px;" />
      <button class="sec" onclick="saveTok()">Save Token</button>
      <button class="sec" onclick="refresh()">Refresh</button>
    </div>
  </div>

  <div class="kpis" id="kpis"></div>

  <div class="grid">
    <div style="display:flex;flex-direction:column;gap:14px;">
      <div class="card">
        <h3>Active Focus Sessions &amp; Blocked Targets</h3>
        <div id="sessions"></div>
        <div style="margin-top:10px;" id="domains"></div>
      </div>

      <div class="card">
        <h3>Enrolled Apple MDM Devices</h3>
        <div id="devices"></div>
      </div>

      <div class="card">
        <h3>Recent Enforcement Audit Log</h3>
        <div id="events"></div>
      </div>
    </div>

    <div style="display:flex;flex-direction:column;gap:14px;">
      <div class="card">
        <h3>Tighten Immediately (Cannot Be Cancelled Early)</h3>
        <div class="muted">Start a locked instant session right now:</div>
        <div class="row">
          <input id="s-name" placeholder="Session name" value="Deep Work" style="flex:1;" />
          <input id="s-min" type="number" value="90" min="5" max="1440" style="width:80px;" />
          <label class="muted" style="display:flex;align-items:center;gap:4px;"><input id="s-all" type="checkbox" />All Web</label>
          <button onclick="startSession()">Lock Now</button>
        </div>
        <div class="muted" style="margin-top:12px;">Add a blocked domain immediately:</div>
        <div class="row">
          <select id="d-bl"><option value="permanent">permanent (24/7, non-deletable)</option><option value="checks">checks</option><option value="short_form_videos">short_form_videos</option><option value="x">x</option></select>
          <input id="d-val" placeholder="example.com" style="flex:1;" />
          <button onclick="addDomain()">Block Domain</button>
        </div>
        <div class="muted" style="margin-top:12px;">Add a browser URL path pattern immediately:</div>
        <div class="row">
          <select id="u-bl"><option value="permanent">permanent (24/7, non-deletable)</option><option value="checks">checks</option><option value="short_form_videos">short_form_videos</option></select>
          <input id="u-val" placeholder="site.com/nsfw*" style="flex:1;" />
          <button onclick="addUrlPattern()">Block URL</button>
        </div>
        <div class="muted" style="margin-top:12px;">Add an iOS App Bundle ID immediately:</div>
        <div class="row">
          <select id="b-bl"><option value="permanent">permanent (24/7, non-deletable)</option><option value="checks">checks</option><option value="short_form_videos">short_form_videos</option></select>
          <input id="b-val" placeholder="com.company.app" style="flex:1;" />
          <button onclick="addBundle()">Hide iOS App</button>
        </div>
      </div>

      <div class="card">
        <h3>Add New Device (Append-Only · Always Available)</h3>
        <div class="muted">Generate a signed enrollment profile for any new Mac, iPhone, iPad, or Windows PC — works even after Stage 2 locks the VM key.</div>
        <div class="row">
          <select id="e-plat"><option value="macOS">macOS</option><option value="iOS">iPhone / iPad</option><option value="Windows">Windows PC</option></select>
          <input id="e-name" placeholder="old-macbook" style="flex:1;" />
          <button onclick="enrollDevice()">Download Profile</button>
        </div>
      </div>

      <div class="card" id="loosen-card">
        <h3>Loosen Queue</h3>
        <div id="loosen-body">
          <div class="muted">Removing a domain or iOS app never happens immediately during locked hours — it waits 48 hours so impulses cool down.</div>
          <div class="row">
            <select id="l-kind"><option value="remove_domain">remove_domain</option><option value="remove_ios_bundle">remove_ios_bundle</option></select>
            <input id="l-target" placeholder="domain or bundle ID" style="flex:1;" />
            <button class="sec" onclick="reqLoosen()">Queue Loosen</button>
          </div>
          <div id="loosen-list" style="margin-top:10px;"></div>
        </div>
      </div>
    </div>
  </div>
</div>
<script>
const tokEl = document.getElementById('tok');
tokEl.value = localStorage.getItem('ne_tok') || localStorage.getItem('ff_tok') || '';
function saveTok(){ localStorage.setItem('ne_tok', tokEl.value.trim()); alert('Saved token locally.'); }
async function api(path, body){
  const opts = body ? { method:'POST', headers:{'content-type':'application/json','x-no-escape-token':tokEl.value.trim()}, body:JSON.stringify(body) } : {};
  const r = await fetch(path, opts);
  const t = await r.text();
  if(!r.ok) { alert('HTTP '+r.status+': '+t); throw new Error(t); }
  return JSON.parse(t);
}
async function startSession(){
  await api('/api/tighten/session', { name:document.getElementById('s-name').value, duration_minutes:+document.getElementById('s-min').value, all_websites:document.getElementById('s-all').checked, blocklists:['checks','x'] });
  refresh();
}
async function addDomain(){
  await api('/api/tighten/domain', { blocklist:document.getElementById('d-bl').value, domain:document.getElementById('d-val').value });
  document.getElementById('d-val').value=''; refresh();
}
async function addUrlPattern(){
  await api('/api/tighten/url-pattern', { blocklist:document.getElementById('u-bl').value, pattern:document.getElementById('u-val').value });
  document.getElementById('u-val').value=''; refresh();
}
async function addBundle(){
  await api('/api/tighten/ios-bundle', { blocklist:document.getElementById('b-bl').value, bundle_id:document.getElementById('b-val').value });
  document.getElementById('b-val').value=''; refresh();
}
async function enrollDevice(){
  const name = document.getElementById('e-name').value.trim() || 'new-device';
  const plat = document.getElementById('e-plat').value;
  const r = await fetch('/api/enroll/device', { method:'POST', headers:{'content-type':'application/json','x-no-escape-token':tokEl.value.trim()}, body:JSON.stringify({device_name:name, platform:plat}) });
  if(!r.ok){ alert('HTTP '+r.status+': '+await r.text()); return; }
  const blob = await r.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = plat==='Windows' ? `no-escape-windows-lockdown-${name}.ps1` : `no-escape-mdm-enroll-${name}.mobileconfig`;
  a.click();
  refresh();
}
async function reqLoosen(){
  const res = await api('/api/loosen/request', { kind:document.getElementById('l-kind').value, target:document.getElementById('l-target').value });
  alert('Status: ' + res.status + (res.status==='pending' ? ' (activates ' + new Date(res.activates_at*1000).toLocaleString() + ')' : ''));
  document.getElementById('l-target').value=''; refresh();
}
async function cancelLoosen(id){ await api('/api/loosen/cancel/'+id, {}); refresh(); }
async function refresh(){
  const d = await api('/api/status');
  const e = d.effective;
  document.getElementById('clock').textContent = e.local_time_str + ' · Next transition: ' + (e.next_transition_local || 'none') + (e.next_transition_in_minutes ? ' ('+e.next_transition_in_minutes+' min)' : '');
  document.getElementById('kpis').innerHTML = `
    <div class="kpi"><div class="k">Active Sessions</div><div class="v">${e.active_sessions.length}</div></div>
    <div class="kpi"><div class="k">Blocked Domains</div><div class="v">${e.all_websites_blocked ? 'ALL WEB' : e.blocked_domains.length}</div></div>
    <div class="kpi"><div class="k">Hidden iOS Apps</div><div class="v">${e.blocked_ios_bundle_ids.length}</div></div>
    <div class="kpi"><div class="k">Blocked Mac Apps</div><div class="v">${e.blocked_santa_rules.length}</div></div>
    <div class="kpi"><div class="k">Lock Mode</div><div class="v">${d.append_only_mode ? '<span class="badge bad">APPEND-ONLY</span>' : (e.in_edit_window ? '<span class="badge ok">OPEN</span>' : '<span class="badge bad">LOCKED ('+d.cooldown_hours+'h)</span>')}</div></div>`;
  document.getElementById('sessions').innerHTML = e.active_sessions.map(s=>`<span class="badge warn" style="margin:2px;">${s}</span>`).join('') || '<span class="badge ok">Free Window</span>';
  document.getElementById('domains').innerHTML = '<div class="muted" style="margin-bottom:4px;">Active blocked domains:</div>' + e.blocked_domains.map(x=>`<span class="pill">${x}</span>`).join('');
  document.getElementById('devices').innerHTML = d.devices.length ? `<table><thead><tr><th>Name</th><th>OS</th><th>Policy Hash</th><th>Apps Found</th></tr></thead><tbody>${d.devices.map(x=>`<tr><td>${x.name||x.udid.slice(0,8)}</td><td>${x.platform}</td><td><code>${x.last_policy_hash}</code></td><td>${JSON.parse(x.installed_apps_json||'[]').length}</td></tr>`).join('')}</tbody></table>` : '<div class="muted">No Apple devices enrolled yet — enroll your Mac / iPhone / iPad using your generated .mobileconfig profiles.</div>';
  if(d.append_only_mode){
    document.getElementById('loosen-body').innerHTML = '<div class="badge bad">APPEND-ONLY ACTIVE</div><div class="muted" style="margin-top:8px;">You can add new blocks, sessions, and devices anytime above. Deleting or subtracting blocks is disabled.</div>';
  } else {
    const ll = document.getElementById('loosen-list');
    if(ll) ll.innerHTML = d.loosen_requests.length ? d.loosen_requests.map(r=>`<div style="padding:6px 0;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;gap:6px;"><span><b>${r.target}</b> <span class="muted">(${r.status})</span></span>${r.status==='pending'?`<button class="sec" onclick="cancelLoosen('${r.id}')">Cancel</button>`:''}</div>`).join('') : '<div class="muted">No pending cooldown requests.</div>';
  }
  document.getElementById('events').innerHTML = d.recent_events.slice(0,12).map(ev=>`<div class="muted" style="padding:3px 0;border-bottom:1px solid var(--line);"><b>[${ev.source}]</b> ${ev.device}: ${ev.detail}</div>`).join('') || '<div class="muted">No events yet.</div>';
}
refresh();
setInterval(refresh, 15000);
</script>
</body>
</html>
"#;
