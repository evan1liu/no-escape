use crate::policy::{PolicyConfig, domain_matches_any, normalize_domain};
use anyhow::{Context, Result};
use std::collections::{BTreeSet, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, RwLock};
use std::time::Duration;
use tracing::{info, warn};

/// In-memory auto-refreshed domain blocklist feed (e.g. OISD NSFW / StevenBlack porn-only).
/// Supports wildcard domain lists (`example.com` per line) and hosts files (`0.0.0.0 example.com`).
#[derive(Clone)]
pub struct DomainFeedStore {
    domains: Arc<RwLock<HashSet<Box<str>>>>,
    count: Arc<AtomicUsize>,
    cache_path: Option<PathBuf>,
}

impl Default for DomainFeedStore {
    fn default() -> Self {
        Self::new(None)
    }
}

impl DomainFeedStore {
    pub fn new(cache_path: Option<PathBuf>) -> Self {
        Self {
            domains: Arc::new(RwLock::new(HashSet::new())),
            count: Arc::new(AtomicUsize::new(0)),
            cache_path,
        }
    }

    pub fn len(&self) -> usize {
        self.count.load(Ordering::Relaxed)
    }

    /// Loads previously cached feed domains from disk so blocking is active immediately on boot.
    pub fn load_cache_if_present(&self, infra_allow: &BTreeSet<String>) -> usize {
        let Some(ref path) = self.cache_path else {
            return 0;
        };
        let Ok(raw) = std::fs::read_to_string(path) else {
            return 0;
        };
        let mut set = HashSet::new();
        parse_feed_into(&raw, infra_allow, &mut set);
        let n = set.len();
        if n > 0 {
            self.swap(set);
            info!("Loaded {} cached adult-filter domains from {}", n, path.display());
        }
        n
    }

    pub fn swap(&self, new_set: HashSet<Box<str>>) {
        let n = new_set.len();
        if let Ok(mut guard) = self.domains.write() {
            *guard = new_set;
            self.count.store(n, Ordering::Relaxed);
        }
    }

    /// Checks exact host or any parent domain label (`a.b.example.com` -> `b.example.com` -> `example.com`).
    pub fn contains_domain(&self, qname: &str) -> bool {
        if self.count.load(Ordering::Relaxed) == 0 {
            return false;
        }
        let host = normalize_domain(qname);
        if host.is_empty() {
            return false;
        }
        let Ok(guard) = self.domains.read() else {
            return false;
        };
        if guard.contains(host.as_str()) {
            return true;
        }
        let mut rem = host.as_str();
        while let Some(idx) = rem.find('.') {
            rem = &rem[idx + 1..];
            if guard.contains(rem) {
                return true;
            }
        }
        false
    }

    /// Fetches all configured feed URLs, merges them (excluding `infra_allow`), persists cache, and swaps atomically.
    pub async fn refresh_once(
        &self,
        http: &reqwest::Client,
        urls: &[String],
        infra_allow: &BTreeSet<String>,
    ) -> Result<usize> {
        let mut merged: HashSet<Box<str>> = HashSet::new();
        let mut succeeded = 0usize;

        for url in urls {
            let trimmed = url.trim();
            if trimmed.is_empty() {
                continue;
            }
            match http
                .get(trimmed)
                .timeout(Duration::from_secs(45))
                .send()
                .await
            {
                Ok(resp) if resp.status().is_success() => match resp.text().await {
                    Ok(body) => {
                        let before = merged.len();
                        parse_feed_into(&body, infra_allow, &mut merged);
                        let added = merged.len().saturating_sub(before);
                        info!("Adult feed fetched {} (+{} unique domains)", trimmed, added);
                        succeeded += 1;
                    }
                    Err(e) => warn!("Failed reading adult feed body {}: {}", trimmed, e),
                },
                Ok(resp) => warn!("Adult feed {} returned HTTP {}", trimmed, resp.status()),
                Err(e) => warn!("Adult feed fetch failed {}: {}", trimmed, e),
            }
        }

        if succeeded == 0 || merged.is_empty() {
            anyhow::bail!("no adult-filter feeds fetched successfully");
        }

        let total = merged.len();
        if let Some(ref path) = self.cache_path
            && let Err(e) = write_cache_atomic(path, &merged)
        {
            warn!("Failed writing adult feed cache {}: {}", path.display(), e);
        }
        self.swap(merged);
        info!("Adult-filter domain feed active: {} unique domains", total);
        Ok(total)
    }
}

pub fn build_infra_allow_set(policy: &PolicyConfig) -> BTreeSet<String> {
    let mut set = BTreeSet::new();
    for d in &policy.anti_bypass.infra_allow_domains {
        let n = normalize_domain(d);
        if !n.is_empty() {
            set.insert(n);
        }
    }
    if !policy.server_hostname.trim().is_empty() {
        set.insert(normalize_domain(&policy.server_hostname));
    }
    set
}

pub async fn run_feed_refresh_loop(
    feeds: DomainFeedStore,
    http: reqwest::Client,
    policy: Arc<PolicyConfig>,
) {
    if !policy.adult_block.enabled || policy.adult_block.feed_urls.is_empty() {
        return;
    }
    let infra_allow = build_infra_allow_set(&policy);
    let hours = policy.adult_block.refresh_hours.max(1);
    let interval = Duration::from_secs(hours * 3600);

    loop {
        if let Err(e) = feeds
            .refresh_once(&http, &policy.adult_block.feed_urls, &infra_allow)
            .await
        {
            warn!("Adult feed refresh cycle failed (keeping cached set of {}): {}", feeds.len(), e);
        }
        tokio::time::sleep(interval).await;
    }
}

/// Parses both plain wildcard-domain lists (`example.com`) and hosts files (`0.0.0.0 example.com`).
pub fn parse_feed_into(
    raw: &str,
    infra_allow: &BTreeSet<String>,
    out: &mut HashSet<Box<str>>,
) {
    for line in raw.lines() {
        let trimmed = line.split('#').next().unwrap_or("").trim();
        if trimmed.is_empty() {
            continue;
        }
        let candidate = {
            let mut parts = trimmed.split_whitespace();
            let first = parts.next().unwrap_or("");
            if first == "0.0.0.0" || first == "127.0.0.1" || first == "::1" || first == "::" {
                parts.next().unwrap_or("")
            } else {
                first
            }
        };
        let cleaned = candidate
            .trim_start_matches("*.")
            .trim_start_matches("||")
            .trim_end_matches('^');
        let norm = normalize_domain(cleaned);
        if norm.is_empty()
            || !norm.contains('.')
            || norm == "localhost"
            || norm == "localhost.localdomain"
            || norm.starts_with('.')
            || norm.ends_with('.')
            || norm.bytes().any(|b| !(b.is_ascii_alphanumeric() || b == b'.' || b == b'-' || b == b'_'))
        {
            continue;
        }
        if domain_matches_any(&norm, infra_allow) {
            continue;
        }
        out.insert(norm.into_boxed_str());
    }
}

fn write_cache_atomic(path: &Path, set: &HashSet<Box<str>>) -> Result<()> {
    if let Some(parent) = path.parent()
        && !parent.as_os_str().is_empty()
    {
        std::fs::create_dir_all(parent)?;
    }
    let tmp = path.with_extension("tmp");
    let mut buf = String::with_capacity(set.len() * 20);
    for d in set {
        buf.push_str(d);
        buf.push('\n');
    }
    std::fs::write(&tmp, buf).with_context(|| format!("write temp cache {}", tmp.display()))?;
    std::fs::rename(&tmp, path).with_context(|| format!("rename cache {}", path.display()))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_wildcard_and_hosts_and_infra_guard() {
        let raw = "
# comment
0.0.0.0 localhost
0.0.0.0 pornhub.com
127.0.0.1 www.xvideos.com # inline comment
*.onlyfans.com
push.apple.com
sub.push.apple.com
stripchat.com
";
        let mut infra = BTreeSet::new();
        infra.insert("push.apple.com".to_string());

        let mut set = HashSet::new();
        parse_feed_into(raw, &infra, &mut set);

        let store = DomainFeedStore::default();
        store.swap(set);

        assert!(store.contains_domain("pornhub.com"));
        assert!(store.contains_domain("cdn.pornhub.com"));
        assert!(store.contains_domain("www.xvideos.com"));
        assert!(store.contains_domain("api.onlyfans.com"));
        assert!(store.contains_domain("stripchat.com"));
        // Infra allowlist must NEVER be blocked even if present in a third-party feed
        assert!(!store.contains_domain("push.apple.com"));
        assert!(!store.contains_domain("sub.push.apple.com"));
        assert!(!store.contains_domain("github.com"));
    }
}
