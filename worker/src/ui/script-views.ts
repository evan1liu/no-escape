export const UI_SCRIPT_VIEWS = String.raw`function fmtDuration(mins) {
  if (mins == null) return '24/7';
  if (mins >= 60) {
    const h = Math.floor(mins / 60), m = mins % 60;
    return m ? (h + 'h ' + m + 'm left') : (h + 'h left');
  }
  return mins + 'm left';
}

function sessionSubtitle(s) {
  const blMap = new Map((STATE.blocklists || []).map(b => [b.id, b.name]));
  const parts = [];
  if (s.all_websites) parts.push('All Websites');
  const names = (s.blocklist_ids || []).map(id => blMap.get(id) || id);
  if (names.length) parts.push(names.join(', '));
  if (s.kind === 'permanent') parts.push('Always on');
  else if (s.kind === 'recurring') {
    const days = (s.days || []).length === 7 ? 'Daily' : (s.days || []).join(' ');
    parts.push(days + ' ' + s.start_hhmm + '–' + s.end_hhmm);
  } else {
    parts.push('One-time');
  }
  return parts;
}

function renderSessions() {
  const eff = STATE.effective;
  const activeMap = new Map(eff.active_sessions.map(a => [a.id, a]));
  const activeCount = eff.active_sessions.length;

  document.getElementById('hero-count').textContent = String(activeCount);
  const ringOffset = activeCount > 0 ? 52 : 289;
  document.getElementById('hero-ring').setAttribute('stroke-dashoffset', String(ringOffset));

  const kicker = document.getElementById('hero-kicker');
  const headline = document.getElementById('hero-headline');
  if (activeCount > 0) {
    kicker.textContent = 'Focus Active';
    kicker.className = 'hero-kicker';
    headline.textContent = eff.active_sessions.map(a => a.name).join(', ');
  } else {
    kicker.textContent = 'Free Window';
    kicker.className = 'hero-kicker free';
    headline.textContent = 'No active blocks right now';
  }
  const androidCnt = (eff.blocked_android_packages || []).length;
  const metaParts = [
    eff.all_websites_blocked ? 'All websites blocked' : (eff.blocked_domains.length + ' websites blocked'),
    eff.blocked_ios_bundle_ids.length + ' iOS apps',
    androidCnt + ' Android apps',
    eff.blocked_santa_rules.length + ' Mac apps',
    eff.next_transition_local ? ('Next change ' + eff.next_transition_local) : eff.local_time_str
  ];
  document.getElementById('hero-meta').innerHTML = metaParts.map(x => '<span>' + esc(x) + '</span>').join('');

  const railDot = document.getElementById('rail-dot');
  railDot.className = 'dot ' + (activeCount > 0 ? 'active' : 'live');
  document.getElementById('rail-status').textContent = activeCount > 0 ? (activeCount + ' active') : 'Free window';
  document.getElementById('rail-devices').textContent = STATE.devices.length + ' devices synced';

  const activeRows = [];
  const otherRows = [];
  for (const s of STATE.sessions) {
    if (activeMap.has(s.id)) activeRows.push({ s, info: activeMap.get(s.id) });
    else otherRows.push({ s, info: null });
  }

  function buildRow(s, info) {
    const isLockedActive = Boolean(info && s.locked);
    const sub = sessionSubtitle(s);
    const badge = info
      ? '<span class="state-tag active">' + esc(fmtDuration(info.remaining_minutes)) + '</span>' + (s.locked ? '<span class="state-tag locked">Locked</span>' : '')
      : '<span class="state-tag">' + (s.enabled ? 'Scheduled' : 'Off') + '</span>';
    return '<div class="row-item" onclick="openSessionModal(\'' + esc(s.id) + '\')">' +
      '<div class="row-main">' +
        '<div class="row-title">' + esc(s.name) + '</div>' +
        '<div class="row-sub">' + sub.map(p => '<span>' + esc(p) + '</span>').join('') + '</div>' +
      '</div>' +
      '<div class="row-right">' +
        badge +
        '<button type="button" class="switch ' + (s.enabled ? 'on' : '') + '"' +
          (isLockedActive ? ' disabled title="Locked while active"' : '') +
          ' onclick="event.stopPropagation();toggleSessionEnabled(\'' + esc(s.id) + '\',' + (!s.enabled) + ')"></button>' +
      '</div>' +
    '</div>';
  }

  document.getElementById('active-sessions-list').innerHTML = activeRows.length
    ? activeRows.map(x => buildRow(x.s, x.info)).join('')
    : '<div class="empty">No sessions currently active. Click New Session to start blocking immediately or enable a schedule below.</div>';

  document.getElementById('other-sessions-list').innerHTML = otherRows.length
    ? otherRows.map(x => buildRow(x.s, null)).join('')
    : '<div class="empty">No scheduled sessions saved yet.</div>';
}

function renderBlocklists() {
  const lockedSet = new Set(STATE.effective.locked_blocklist_ids || []);
  const master = document.getElementById('blocklists-master');
  if (!STATE.blocklists.length) {
    master.innerHTML = '<div class="empty">No blocklists yet.</div>';
    document.getElementById('blocklist-detail').innerHTML = '<div class="empty">Create your first blocklist to get started.</div>';
    return;
  }
  if (!selectedBlId || !STATE.blocklists.some(b => b.id === selectedBlId)) {
    selectedBlId = STATE.blocklists[0].id;
  }

  master.innerHTML = STATE.blocklists.map(b => {
    const androidPkgs = Array.isArray(b.android_packages) ? b.android_packages : [];
    const total = b.domains.length + b.url_patterns.length + b.ios_bundle_ids.length + androidPkgs.length + b.santa_rules.length;
    const isLocked = lockedSet.has(b.id);
    return '<div class="row-item ' + (b.id === selectedBlId ? 'selected' : '') + '" onclick="selectBlocklist(\'' + esc(b.id) + '\')">' +
      '<div class="row-main">' +
        '<div class="row-title">' + esc(b.name) + '</div>' +
        '<div class="row-sub"><span>' + total + ' targets</span>' + (isLocked ? '<span class="state-tag locked">Locked</span>' : '') + '</div>' +
      '</div>' +
    '</div>';
  }).join('');

  const bl = STATE.blocklists.find(b => b.id === selectedBlId);
  if (!bl) return;
  const androidPkgs = Array.isArray(bl.android_packages) ? bl.android_packages : [];
  const isLocked = lockedSet.has(bl.id) || STATE.settings.append_only_mode;
  const detail = document.getElementById('blocklist-detail');

  let tabContent = '';
  if (blSubTab === 'domains') {
    tabContent =
      '<div class="add-bar">' +
        '<input id="bl-add-input" class="input" placeholder="Add website domain (e.g. x.com, reddit.com)" onkeydown="if(event.key===\'Enter\')addBlItem()" />' +
        '<button class="btn-ghost" onclick="addBlItem()">Add</button>' +
      '</div>' +
      '<div class="item-rows">' +
        (bl.domains.length ? bl.domains.map((d, i) =>
          '<div class="item-row"><span class="item-val">' + esc(d) + '</span>' +
          '<button class="icon-del" ' + (isLocked ? 'disabled title="Locked by active session"' : '') + ' onclick="removeBlItem(\'domains\',' + i + ')">×</button></div>'
        ).join('') : '<div class="empty">No websites in this list yet.</div>') +
      '</div>';
  } else if (blSubTab === 'url_patterns') {
    tabContent =
      '<div class="add-bar">' +
        '<input id="bl-add-input" class="input" placeholder="Add browser URL path (e.g. youtube.com/shorts*, instagram.com/reel*)" onkeydown="if(event.key===\'Enter\')addBlItem()" />' +
        '<button class="btn-ghost" onclick="addBlItem()">Add</button>' +
      '</div>' +
      '<div class="item-rows">' +
        (bl.url_patterns.length ? bl.url_patterns.map((u, i) =>
          '<div class="item-row"><span class="item-val">' + esc(u) + '</span>' +
          '<button class="icon-del" ' + (isLocked ? 'disabled title="Locked by active session"' : '') + ' onclick="removeBlItem(\'url_patterns\',' + i + ')">×</button></div>'
        ).join('') : '<div class="empty">No URL path patterns yet.</div>') +
      '</div>';
  } else if (blSubTab === 'ios_bundle_ids') {
    const discovered = [];
    for (const dev of STATE.devices) {
      const p = String(dev.platform || '').toLowerCase();
      if ((p === 'ios' || p === 'ipados') && Array.isArray(dev.installed_apps)) {
        for (const a of dev.installed_apps) {
          if (a.identifier && !bl.ios_bundle_ids.includes(a.identifier) && !discovered.some(x => x.identifier === a.identifier)) {
            discovered.push(a);
          }
        }
      }
    }
    tabContent =
      '<div class="add-bar">' +
        '<input id="bl-add-input" class="input" placeholder="Add iOS Bundle ID (e.g. com.burbn.instagram)" onkeydown="if(event.key===\'Enter\')addBlItem()" />' +
        '<button class="btn-ghost" onclick="addBlItem()">Add</button>' +
      '</div>' +
      '<div class="item-rows">' +
        (bl.ios_bundle_ids.length ? bl.ios_bundle_ids.map((b, i) =>
          '<div class="item-row"><span class="item-val">' + esc(b) + '</span>' +
          '<button class="icon-del" ' + (isLocked ? 'disabled title="Locked by active session"' : '') + ' onclick="removeBlItem(\'ios_bundle_ids\',' + i + ')">×</button></div>'
        ).join('') : '<div class="empty">No iOS apps in this list yet.</div>') +
      '</div>' +
      (discovered.length ? '<details style="margin-top:8px;"><summary style="cursor:pointer;color:var(--muted);font-size:12.5px;">Quick-add from discovered iOS apps (' + discovered.length + ')</summary><div class="item-rows" style="margin-top:8px;max-height:180px;">' +
        discovered.slice(0, 80).map(a =>
          '<div class="item-row"><div><div style="font-size:13px;font-weight:500;">' + esc(a.name || a.identifier) + '</div><div class="item-sub">' + esc(a.identifier) + '</div></div>' +
          '<button class="btn-ghost" style="padding:5px 10px;font-size:12px;" onclick="quickAddIos(\'' + esc(a.identifier) + '\')">Add</button></div>'
        ).join('') + '</div></details>' : '');
  } else if (blSubTab === 'android_packages') {
    const pkgSet = new Set(androidPkgs);
    tabContent =
      '<div class="add-bar">' +
        '<input id="bl-add-input" class="input" placeholder="Add Android Package ID (e.g. com.zhiliaoapp.musically)" onkeydown="if(event.key===\'Enter\')addBlItem()" />' +
        '<button class="btn-ghost" onclick="addBlItem()">Add</button>' +
      '</div>' +
      '<div class="field" style="gap:6px;">' +
        '<label>1-Click Social &amp; Video Presets</label>' +
        '<div class="chip-row">' +
          ANDROID_PRESETS.map(p => {
            const added = pkgSet.has(p.pkg);
            return '<button type="button" class="chip ' + (added ? 'active' : '') + '" ' +
              (added ? 'disabled title="Already in blocklist"' : '') +
              ' onclick="quickAddAndroid(\'' + esc(p.pkg) + '\')">' + (added ? '✓ ' : '+ ') + esc(p.label) + '</button>';
          }).join('') +
        '</div>' +
      '</div>' +
      '<div class="item-rows">' +
        (androidPkgs.length ? androidPkgs.map((pkg, i) => {
          const preset = ANDROID_PRESETS.find(p => p.pkg === pkg);
          return '<div class="item-row"><div><div class="item-val">' + esc(pkg) + '</div>' +
            (preset ? '<div class="item-sub">' + esc(preset.label) + '</div>' : '') + '</div>' +
            '<button class="icon-del" ' + (isLocked ? 'disabled title="Locked by active session"' : '') + ' onclick="removeBlItem(\'android_packages\',' + i + ')">×</button></div>';
        }).join('') : '<div class="empty">No Android apps in this list yet. Click any preset above or enter a package ID.</div>') +
      '</div>';
  } else {
    tabContent =
      '<div class="add-bar">' +
        '<div class="dd" id="dd-santa">' +
          '<button type="button" class="dd-trigger" style="min-width:128px;" onclick="toggleDd(\'dd-santa\', event)"><span id="dd-santa-lbl">' + esc(selectedSantaType) + '</span><span>▾</span></button>' +
          '<div class="dd-menu">' +
            ['SIGNINGID','TEAMID','BINARY','CDHASH'].map(t =>
              '<button type="button" class="dd-opt ' + (t === selectedSantaType ? 'selected' : '') + '" onclick="selectSantaType(\'' + t + '\')">' + t + '</button>'
            ).join('') +
          '</div>' +
        '</div>' +
        '<input id="bl-add-input" class="input" placeholder="Identifier (e.g. 53Q6R32WPB:com.hnc.Discord)" onkeydown="if(event.key===\'Enter\')addBlItem()" />' +
        '<button class="btn-ghost" onclick="addBlItem()">Add</button>' +
      '</div>' +
      '<div class="item-rows">' +
        (bl.santa_rules.length ? bl.santa_rules.map((r, i) =>
          '<div class="item-row"><div><div class="item-val">' + esc(r.rule_type + ':' + r.identifier) + '</div>' +
          (r.custom_msg ? '<div class="item-sub">' + esc(r.custom_msg) + '</div>' : '') + '</div>' +
          '<button class="icon-del" ' + (isLocked ? 'disabled title="Locked by active session"' : '') + ' onclick="removeBlItem(\'santa_rules\',' + i + ')">×</button></div>'
        ).join('') : '<div class="empty">No Mac desktop app rules yet.</div>') +
      '</div>';
  }

  detail.innerHTML =
    '<div class="detail-head">' +
      '<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;">' +
        '<input id="bl-edit-name" class="input" style="font-size:17px;font-weight:600;padding:6px 10px;" value="' + esc(bl.name) + '" onchange="saveBlMeta()" />' +
        '<input id="bl-edit-desc" class="input" style="font-size:12.5px;color:var(--muted);padding:6px 10px;" value="' + esc(bl.description) + '" placeholder="Description" onchange="saveBlMeta()" />' +
      '</div>' +
      '<button class="btn-danger" ' + (isLocked ? 'disabled title="Locked by active session"' : '') + ' onclick="deleteCurrentBlocklist()">Delete List</button>' +
    '</div>' +
    (isLocked ? '<div class="lock-banner">Enforced by an active locked session. Adding new targets applies immediately; removing existing targets unlocks once the session finishes.</div>' : '') +
    '<div class="seg" style="flex-wrap:wrap;">' +
      '<button class="' + (blSubTab === 'domains' ? 'active' : '') + '" onclick="setBlTab(\'domains\')">Websites (' + bl.domains.length + ')</button>' +
      '<button class="' + (blSubTab === 'url_patterns' ? 'active' : '') + '" onclick="setBlTab(\'url_patterns\')">URL Paths (' + bl.url_patterns.length + ')</button>' +
      '<button class="' + (blSubTab === 'ios_bundle_ids' ? 'active' : '') + '" onclick="setBlTab(\'ios_bundle_ids\')">iOS Apps (' + bl.ios_bundle_ids.length + ')</button>' +
      '<button class="' + (blSubTab === 'android_packages' ? 'active' : '') + '" onclick="setBlTab(\'android_packages\')">Android Apps (' + androidPkgs.length + ')</button>' +
      '<button class="' + (blSubTab === 'santa_rules' ? 'active' : '') + '" onclick="setBlTab(\'santa_rules\')">Mac Apps (' + bl.santa_rules.length + ')</button>' +
    '</div>' +
    tabContent;
}

function renderDevices() {
  const master = document.getElementById('devices-master');
  if (!STATE.devices.length) {
    master.innerHTML = '<div class="empty">No enrolled devices yet.</div>';
    document.getElementById('device-detail').innerHTML = '<div class="empty">Click Add Device to enroll Mac, iPhone/iPad, Android (Device Owner), or Windows.</div>';
    return;
  }
  if (!selectedDevUdid || !STATE.devices.some(d => d.udid === selectedDevUdid)) {
    selectedDevUdid = STATE.devices[0].udid;
  }
  master.innerHTML = STATE.devices.map(d => {
    const isAndroid = String(d.platform || '').toLowerCase() === 'android';
    const meta = d.android_meta || {};
    let statusTag = '';
    if (isAndroid) {
      statusTag = meta.device_owner_active
        ? '<span class="state-tag live">Device Owner</span>' + (meta.hidden_packages_count ? '<span>' + meta.hidden_packages_count + ' hidden</span>' : '')
        : '<span class="state-tag">Pending Setup</span>';
    } else {
      statusTag = '<span class="state-tag ' + (d.has_push_token ? 'live' : '') + '">' + (d.has_push_token ? 'MDM Ready' : 'Pending') + '</span>';
    }
    return '<div class="row-item ' + (d.udid === selectedDevUdid ? 'selected' : '') + '" onclick="selectDevice(\'' + esc(d.udid) + '\')">' +
      '<div class="row-main">' +
        '<div class="row-title">' + esc(d.name || d.udid.slice(0, 10)) + '</div>' +
        '<div class="row-sub"><span>' + esc(isAndroid ? 'Android' : d.platform) + '</span>' + statusTag + '</div>' +
      '</div>' +
    '</div>';
  }).join('');

  const dev = STATE.devices.find(d => d.udid === selectedDevUdid);
  if (!dev) return;
  const isAndroid = String(dev.platform || '').toLowerCase() === 'android';
  const host = (STATE && STATE.server_hostname) || location.host;

  if (isAndroid) {
    const meta = dev.android_meta || {};
    const lastCheckinMs = meta.last_checkin_at || (dev.last_seen ? dev.last_seen * 1000 : 0);
    const seen = lastCheckinMs ? new Date(lastCheckinMs).toLocaleString() : 'Never';
    const dohUrl = 'https://' + host + '/dns-query/' + encodeURIComponent(dev.udid);
    const gwUrl = (STATE.settings && STATE.settings.gateway_doh_url) || '';
    let dotHost = (STATE.settings && STATE.settings.android_private_dns_host) || '';
    if (!dotHost && gwUrl) {
      try { dotHost = new URL(gwUrl).hostname; } catch {}
    }
    const lockedActive = (STATE.effective && STATE.effective.locked_session_ids && STATE.effective.locked_session_ids.length > 0) || Boolean(STATE.settings && STATE.settings.append_only_mode);
    document.getElementById('device-detail').innerHTML =
      '<div class="detail-head">' +
        '<div><div style="font-size:18px;font-weight:600;">' + esc(dev.name || dev.udid) + '</div>' +
        '<div class="item-sub" style="margin-top:4px;">Android (Device Owner) · ID <code>' + esc(dev.udid) + '</code> · Last check-in ' + esc(seen) + '</div></div>' +
        '<button class="btn-danger" ' + (lockedActive ? 'disabled title="Locked by active session"' : '') + ' onclick="deleteDevice(\'' + esc(dev.udid) + '\')">Remove</button>' +
      '</div>' +
      '<div class="stat-grid">' +
        '<div class="stat-card"><span class="stat-lbl">Device Owner</span><span class="stat-val ' + (meta.device_owner_active ? 'live' : '') + '">' + (meta.device_owner_active ? 'Active' : 'Pending') + '</span></div>' +
        '<div class="stat-card"><span class="stat-lbl">Hidden Apps</span><span class="stat-val">' + esc(meta.hidden_packages_count ?? 0) + '</span></div>' +
        '<div class="stat-card"><span class="stat-lbl">DPC Version</span><span class="stat-val">' + esc(meta.dpc_version || '—') + '</span></div>' +
        '<div class="stat-card"><span class="stat-lbl">Android SDK / DNS</span><span class="stat-val">' + esc((meta.android_sdk ? 'API ' + meta.android_sdk : '—') + (meta.private_dns_mode ? ' · ' + meta.private_dns_mode : '')) + '</span></div>' +
      '</div>' +
      '<div class="android-path-card">' +
        '<div class="android-path-head"><strong>Path A — Zero Wipe via ADB</strong><button type="button" class="btn-ghost" style="padding:5px 10px;font-size:12px;" onclick="downloadAndroidSetupScript(\'' + esc(dev.udid) + '\')">Download Setup Script (.sh)</button></div>' +
        '<div class="item-sub">Installs No Escape DPC, runs <code>adb shell dpm set-device-owner com.noescape.dpc/.NoEscapeDeviceAdminReceiver</code>, and broadcasts your server URL + device token.</div>' +
      '</div>' +
      '<div class="android-path-card">' +
        '<div class="android-path-head"><strong>Path B — Factory Reset 6-Tap QR Provisioning</strong><button type="button" class="btn-ghost" style="padding:5px 10px;font-size:12px;" onclick="loadAndroidQr(\'' + esc(dev.udid) + '\')">Copy Provisioning JSON</button></div>' +
        '<div class="item-sub">Tap the Android Welcome screen 6 times on a fresh device and scan the QR encoded from <code>/api/android/provisioning-qr/' + esc(dev.udid) + '</code>.</div>' +
        '<pre id="android-qr-preview" class="code-block" style="display:none;margin-top:8px;"></pre>' +
      '</div>' +
      '<div class="android-path-card">' +
        '<div class="android-path-head"><strong>Fallback — Private DNS / DoH</strong><button type="button" class="btn-ghost" style="padding:5px 10px;font-size:12px;" data-copy="' + esc(dotHost || dohUrl) + '" onclick="copyFromAttr(this, \'Copied DNS address\')">Copy</button></div>' +
        '<div class="item-sub">DoH URL: <code>' + esc(dohUrl) + '</code>' + (dotHost ? '<br/>Private DNS hostname (Settings → Network → Private DNS): <code>' + esc(dotHost) + '</code>' : '<br/>Configure Cloudflare Gateway in Settings for an Android Private DNS (DoT) hostname.') + '</div>' +
      '</div>';
    return;
  }

  const seen = dev.last_seen ? new Date(dev.last_seen * 1000).toLocaleString() : 'Never';
  const apps = Array.isArray(dev.installed_apps) ? dev.installed_apps : [];
  document.getElementById('device-detail').innerHTML =
    '<div class="detail-head">' +
      '<div><div style="font-size:18px;font-weight:600;">' + esc(dev.name || dev.udid) + '</div>' +
      '<div class="item-sub" style="margin-top:4px;">' + esc(dev.platform) + ' — Last check-in ' + esc(seen) + '</div></div>' +
      '<button class="btn-ghost" onclick="discoverDeviceApps(\'' + esc(dev.udid) + '\')">Refresh Apps</button>' +
    '</div>' +
    '<div class="row-sub"><span>Policy Hash: ' + esc(dev.last_policy_hash || 'none') + '</span><span>Base Hash: ' + esc(dev.last_base_hash || 'none') + '</span></div>' +
    '<div><div class="sec-label">Discovered Apps (' + apps.length + ')</div>' +
    '<div class="item-rows">' +
      (apps.length ? apps.slice(0, 120).map(a =>
        '<div class="item-row"><div><div style="font-size:13px;font-weight:500;">' + esc(a.name || a.identifier) + '</div><div class="item-sub">' + esc(a.identifier) + '</div></div></div>'
      ).join('') : '<div class="empty">No apps indexed yet. Click Refresh Apps to wake the device over APNs.</div>') +
    '</div></div>';
}

function renderSettings() {
  const s = STATE.settings;
  document.getElementById('set-token').value = getToken();
  selectedTz = s.timezone || 'America/Chicago';
  document.getElementById('dd-tz-label').textContent = selectedTz;
  document.getElementById('dd-tz-menu').innerHTML = TIMEZONES.map(tz =>
    '<button type="button" class="dd-opt ' + (tz === selectedTz ? 'selected' : '') + '" onclick="selectTz(\'' + tz + '\')">' + tz + '</button>'
  ).join('');
  document.getElementById('set-gateway').value = s.gateway_doh_url || '';
  document.getElementById('sw-adult').classList.toggle('on', Boolean(s.adult_shield_enabled));
  document.getElementById('sw-hive').classList.toggle('on', Boolean(s.hive_loopback_vpn_enabled));

  document.getElementById('audit-rows').innerHTML = (STATE.recent_events || []).slice(0, 20).map(ev =>
    '<div class="item-row"><div><div style="font-size:12.5px;">' + esc(ev.detail) + '</div>' +
    '<div class="item-sub">' + esc(ev.source) + ' — ' + esc(ev.device) + '</div></div>' +
    '<span class="item-sub">' + new Date(ev.ts * 1000).toLocaleTimeString() + '</span></div>'
  ).join('') || '<div class="empty">No recent events.</div>';
}

function selectBlocklist(id) { selectedBlId = id; renderBlocklists(); }
function setBlTab(tab) { blSubTab = tab; renderBlocklists(); }
function selectDevice(udid) { selectedDevUdid = udid; renderDevices(); }
function selectTz(tz) {
  selectedTz = tz;
  document.getElementById('dd-tz-label').textContent = tz;
  document.getElementById('dd-tz').classList.remove('open');
}
function selectPlat(p) {
  enrollPlat = p;
  const lbl = p === 'iOS' ? 'iPhone / iPad' : p === 'android' ? 'Android (Device Owner)' : p === 'Windows' ? 'Windows PC' : p;
  document.getElementById('dd-plat-label').textContent = lbl;
  document.getElementById('dd-plat').classList.remove('open');
  updateEnrollNote();
}
function selectSantaType(t) {
  selectedSantaType = t;
  document.getElementById('dd-santa-lbl').textContent = t;
  document.getElementById('dd-santa').classList.remove('open');
}`;
