export const UI_SCRIPT_ACTIONS = String.raw`function setSessionKind(kind) {
  smKind = kind;
  document.querySelectorAll('#sm-kind-seg button').forEach(b => b.classList.toggle('active', b.dataset.kind === kind));
  document.getElementById('sm-instant-box').style.display = kind === 'instant' ? 'flex' : 'none';
  document.getElementById('sm-recurring-box').style.display = kind === 'recurring' ? 'flex' : 'none';
  document.getElementById('sm-save-btn').textContent = editingSessionId
    ? 'Save Changes'
    : (kind === 'instant' ? 'Start Session' : 'Save Session');
}
function setDurationPreset(mins, btn) {
  document.getElementById('sm-dur').value = String(mins);
  document.querySelectorAll('#sm-dur-chips .chip').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
}
function toggleAllWeb() {
  smAllWeb = !smAllWeb;
  renderSmLists();
}
function toggleSmBl(id) {
  if (smSelectedBlIds.has(id)) smSelectedBlIds.delete(id);
  else smSelectedBlIds.add(id);
  renderSmLists();
}
function renderSmLists() {
  const row = document.getElementById('sm-allweb-row');
  row.classList.toggle('checked', smAllWeb);
  document.getElementById('sm-allweb-box').textContent = smAllWeb ? '✓' : '';
  document.getElementById('sm-lists').innerHTML = (STATE.blocklists || []).map(b => {
    const on = smSelectedBlIds.has(b.id);
    const androidCnt = Array.isArray(b.android_packages) ? b.android_packages.length : 0;
    const cnt = b.domains.length + b.url_patterns.length + b.ios_bundle_ids.length + androidCnt + b.santa_rules.length;
    return '<div class="check-row ' + (on ? 'checked' : '') + '" onclick="toggleSmBl(\'' + esc(b.id) + '\')">' +
      '<div><div style="font-weight:500;">' + esc(b.name) + '</div><div class="item-sub">' + cnt + ' targets</div></div>' +
      '<span class="check-box">' + (on ? '✓' : '') + '</span></div>';
  }).join('') || '<div class="empty">Create a blocklist first.</div>';
}

function openSessionModal(existingId) {
  editingSessionId = existingId || null;
  const ex = existingId ? STATE.sessions.find(s => s.id === existingId) : null;
  const isActiveLocked = Boolean(ex && STATE.effective.locked_session_ids.includes(ex.id));

  document.getElementById('sm-heading').textContent = ex ? ('Edit ' + ex.name) : 'New Session';
  document.getElementById('sm-name').value = ex ? ex.name : 'Deep Work';
  smAllWeb = ex ? Boolean(ex.all_websites) : false;
  smSelectedBlIds = new Set(ex ? ex.blocklist_ids : (STATE.blocklists[0] ? [STATE.blocklists[0].id] : []));
  document.getElementById('sm-locked').classList.toggle('on', ex ? Boolean(ex.locked) : true);
  document.getElementById('sm-start').value = (ex && ex.start_hhmm) || '09:00';
  document.getElementById('sm-end').value = (ex && ex.end_hhmm === '24:00' ? '23:59' : (ex && ex.end_hhmm)) || '17:00';
  const daysSet = new Set((ex && ex.days) || ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']);
  document.querySelectorAll('#sm-days .chip').forEach(c => c.classList.toggle('active', daysSet.has(c.dataset.day)));

  const delBtn = document.getElementById('sm-delete-btn');
  delBtn.style.display = ex ? 'inline-flex' : 'none';
  delBtn.disabled = isActiveLocked;

  setSessionKind(ex ? ex.kind : 'instant');
  renderSmLists();
  openModal('modal-session');
}

async function submitSession() {
  const days = Array.from(document.querySelectorAll('#sm-days .chip.active')).map(c => c.dataset.day);
  const payload = {
    name: document.getElementById('sm-name').value.trim() || 'Focus Session',
    kind: smKind,
    duration_minutes: Number(document.getElementById('sm-dur').value || 60),
    days,
    start_hhmm: document.getElementById('sm-start').value || '09:00',
    end_hhmm: document.getElementById('sm-end').value || '17:00',
    all_websites: smAllWeb,
    blocklist_ids: Array.from(smSelectedBlIds),
    locked: document.getElementById('sm-locked').classList.contains('on'),
    enabled: true
  };
  if (editingSessionId) {
    await api('/api/sessions/' + encodeURIComponent(editingSessionId), 'PUT', payload);
    toast('Session updated');
  } else {
    await api('/api/sessions', 'POST', payload);
    toast(smKind === 'instant' ? 'Focus session started' : 'Session saved');
  }
  closeModal('modal-session');
  await refresh();
}

async function toggleSessionEnabled(id, enabled) {
  await api('/api/sessions/' + encodeURIComponent(id), 'PUT', { enabled });
  toast(enabled ? 'Session enabled' : 'Session paused');
  await refresh();
}

async function deleteEditingSession() {
  if (!editingSessionId) return;
  await api('/api/sessions/' + encodeURIComponent(editingSessionId), 'DELETE');
  closeModal('modal-session');
  toast('Session deleted');
  await refresh();
}

function openNewBlocklistModal() {
  document.getElementById('bm-name').value = '';
  document.getElementById('bm-desc').value = '';
  openModal('modal-blocklist');
  setTimeout(() => document.getElementById('bm-name').focus(), 40);
}

async function submitNewBlocklist() {
  const name = document.getElementById('bm-name').value.trim();
  if (!name) return toast('Enter a blocklist name', true);
  const res = await api('/api/blocklists', 'POST', { name, description: document.getElementById('bm-desc').value.trim() });
  selectedBlId = res.blocklist.id;
  closeModal('modal-blocklist');
  showView('blocklists');
  toast('Blocklist created');
  await refresh();
}

async function saveBlMeta() {
  const bl = STATE.blocklists.find(b => b.id === selectedBlId);
  if (!bl) return;
  await api('/api/blocklists/' + encodeURIComponent(bl.id), 'PUT', {
    name: document.getElementById('bl-edit-name').value.trim() || bl.name,
    description: document.getElementById('bl-edit-desc').value
  });
  toast('Saved list details');
  await refresh();
}

async function addBlItem() {
  const bl = STATE.blocklists.find(b => b.id === selectedBlId);
  if (!bl) return;
  const inp = document.getElementById('bl-add-input');
  const val = inp.value.trim();
  if (!val) return;
  const patch = {};
  if (blSubTab === 'santa_rules') {
    patch.santa_rules = [...bl.santa_rules, { rule_type: selectedSantaType, identifier: val, custom_msg: '' }];
  } else {
    const prev = Array.isArray(bl[blSubTab]) ? bl[blSubTab] : [];
    patch[blSubTab] = [...prev, val];
  }
  await api('/api/blocklists/' + encodeURIComponent(bl.id), 'PUT', patch);
  inp.value = '';
  toast('Added to ' + bl.name);
  await refresh();
}

async function quickAddIos(bundleId) {
  const bl = STATE.blocklists.find(b => b.id === selectedBlId);
  if (!bl) return;
  await api('/api/blocklists/' + encodeURIComponent(bl.id), 'PUT', { ios_bundle_ids: [...bl.ios_bundle_ids, bundleId] });
  toast('Added ' + bundleId);
  await refresh();
}

async function quickAddAndroid(pkg) {
  const bl = STATE.blocklists.find(b => b.id === selectedBlId);
  if (!bl) return;
  const prev = Array.isArray(bl.android_packages) ? bl.android_packages : [];
  if (prev.includes(pkg)) return;
  await api('/api/blocklists/' + encodeURIComponent(bl.id), 'PUT', { android_packages: [...prev, pkg] });
  toast('Added ' + pkg);
  await refresh();
}

async function removeBlItem(field, idx) {
  const bl = STATE.blocklists.find(b => b.id === selectedBlId);
  if (!bl) return;
  const copy = [...(bl[field] || [])];
  copy.splice(idx, 1);
  const patch = {};
  patch[field] = copy;
  await api('/api/blocklists/' + encodeURIComponent(bl.id), 'PUT', patch);
  toast('Removed item');
  await refresh();
}

async function deleteCurrentBlocklist() {
  if (!selectedBlId) return;
  await api('/api/blocklists/' + encodeURIComponent(selectedBlId), 'DELETE');
  selectedBlId = null;
  toast('Blocklist deleted');
  await refresh();
}

function openEnrollModal() {
  document.getElementById('em-name').value = '';
  const resBox = document.getElementById('em-android-result');
  if (resBox) {
    resBox.style.display = 'none';
    resBox.innerHTML = '';
  }
  lastAndroidEnroll = null;
  updateEnrollNote();
  openModal('modal-enroll');
}

function renderAndroidEnrollResult(data) {
  const box = document.getElementById('em-android-result');
  if (!box) return;
  lastAndroidEnroll = data;
  const devId = data.device.udid;
  const qrJson = JSON.stringify(data.provisioning_qr, null, 2);
  const host = (STATE && STATE.server_hostname) || location.host;
  const serverUrl = 'https://' + host;
  const adbSnippet =
    'adb install -r no-escape-dpc-release.apk\n' +
    'adb shell dpm set-device-owner com.noescape.dpc/.NoEscapeDeviceAdminReceiver\n' +
    'adb shell am broadcast -a com.noescape.dpc.CONFIGURE --es server_url "' + serverUrl + '" --es device_token "' + data.device_token + '" -p com.noescape.dpc';

  box.style.display = 'flex';
  box.innerHTML =
    '<div class="android-path-card">' +
      '<div class="android-path-head"><strong>Path A — Zero Wipe via ADB</strong>' +
        '<div style="display:flex;gap:8px;">' +
          '<button type="button" class="btn-ghost" style="padding:5px 10px;font-size:12px;" data-copy="' + esc(adbSnippet) + '" onclick="copyFromAttr(this, \'Copied ADB commands\')">Copy ADB</button>' +
          '<button type="button" class="btn-primary" style="padding:5px 10px;font-size:12px;" onclick="downloadAndroidSetupScript(\'' + esc(devId) + '\')">Download Script (.sh)</button>' +
        '</div>' +
      '</div>' +
      '<div class="item-sub">Remove Google/work accounts temporarily in Settings → Accounts, run the downloaded script over USB, then sign right back in.</div>' +
      '<pre class="code-block">' + esc(adbSnippet) + '</pre>' +
    '</div>' +
    '<div class="android-path-card">' +
      '<div class="android-path-head"><strong>Path B — Factory Reset 6-Tap QR Provisioning</strong>' +
        '<button type="button" class="btn-ghost" style="padding:5px 10px;font-size:12px;" data-copy="' + esc(qrJson) + '" onclick="copyFromAttr(this, \'Copied provisioning JSON\')">Copy JSON</button>' +
      '</div>' +
      '<div class="item-sub">On a factory-reset Android welcome screen, tap 6 times to open the QR scanner and scan a QR generated from this payload:</div>' +
      '<pre class="code-block">' + esc(qrJson) + '</pre>' +
    '</div>' +
    '<div class="android-path-card">' +
      '<div class="android-path-head"><strong>Fallback — Private DNS / DoH</strong>' +
        '<button type="button" class="btn-ghost" style="padding:5px 10px;font-size:12px;" data-copy="' + esc(data.private_dns_host || data.doh_url) + '" onclick="copyFromAttr(this, \'Copied DNS endpoint\')">Copy</button>' +
      '</div>' +
      '<div class="item-sub">DoH URL: <code>' + esc(data.doh_url) + '</code>' +
        (data.private_dns_host ? '<br/>Private DNS hostname: <code>' + esc(data.private_dns_host) + '</code>' : '') +
      '</div>' +
    '</div>';
}

async function downloadAndroidSetupScript(deviceId) {
  const headers = {};
  const tok = getToken();
  if (tok) headers['x-no-escape-token'] = tok;
  const r = await fetch('/api/android/setup-script/' + encodeURIComponent(deviceId), { headers });
  if (!r.ok) {
    const raw = await r.text();
    return toast(raw || ('Download failed (HTTP ' + r.status + ')'), true);
  }
  const blob = await r.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'no-escape-android-setup-' + deviceId + '.sh';
  a.click();
  toast('Android setup script downloaded');
}

async function loadAndroidQr(deviceId) {
  const data = await api('/api/android/provisioning-qr/' + encodeURIComponent(deviceId));
  const pretty = JSON.stringify(data, null, 2);
  const pre = document.getElementById('android-qr-preview');
  if (pre) {
    pre.textContent = pretty;
    pre.style.display = 'block';
  }
  await copyText(pretty, 'Copied provisioning QR JSON');
}

async function deleteDevice(deviceId) {
  await api('/api/devices/' + encodeURIComponent(deviceId), 'DELETE');
  selectedDevUdid = null;
  toast('Device removed');
  await refresh();
}

async function submitEnroll() {
  const name = document.getElementById('em-name').value.trim() || (enrollPlat === 'android' ? 'android-phone' : 'device');
  const headers = { 'content-type': 'application/json' };
  const tok = getToken();
  if (tok) headers['x-no-escape-token'] = tok;

  if (enrollPlat === 'android') {
    const data = await api('/api/devices/enroll', 'POST', { device_name: name, platform: 'android' });
    selectedDevUdid = data.device.udid;
    renderAndroidEnrollResult(data);
    toast('Android device registered');
    await refresh();
    return;
  }

  const r = await fetch('/api/devices/enroll', {
    method: 'POST', headers, body: JSON.stringify({ device_name: name, platform: enrollPlat })
  });
  if (!r.ok) {
    const raw = await r.text();
    let msg = raw;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.error) msg = parsed.error;
    } catch {}
    return toast(msg || ('Enroll failed (HTTP ' + r.status + ')'), true);
  }
  const blob = await r.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = enrollPlat === 'Windows' ? ('no-escape-windows-lockdown-' + name + '.ps1') : ('no-escape-mdm-enroll-' + name + '.mobileconfig');
  a.click();
  closeModal('modal-enroll');
  toast('Profile downloaded');
  await refresh();
}

async function discoverDeviceApps(udid) {
  const res = await api('/api/devices/' + encodeURIComponent(udid) + '/discover', 'POST', {});
  toast(res.woke ? 'APNs wake sent — check back in 5 seconds' : ('Queued command' + (res.wake_error ? ' (' + res.wake_error + ')' : '')));
  await refresh();
}

async function forceReconcile() {
  const res = await api('/api/reconcile?force=1', 'POST', {});
  toast('Synced ' + res.pushed + ' of ' + res.devices_checked + ' devices');
  await refresh();
}

function saveTokenOnly() {
  localStorage.setItem('ne_tok', document.getElementById('set-token').value.trim());
  toast('Admin token saved locally');
}

async function saveSettings() {
  localStorage.setItem('ne_tok', document.getElementById('set-token').value.trim());
  await api('/api/settings', 'PUT', {
    timezone: selectedTz,
    gateway_doh_url: document.getElementById('set-gateway').value.trim(),
    adult_shield_enabled: document.getElementById('sw-adult').classList.contains('on'),
    hive_loopback_vpn_enabled: document.getElementById('sw-hive').classList.contains('on')
  });
  toast('Settings saved');
  await refresh();
}

async function refresh() {
  try {
    STATE = await api('/api/status');
    renderSetupSurfaces();
    renderSessions();
    renderBlocklists();
    renderDevices();
    renderSettings();
  } catch (e) {
    document.getElementById('rail-status').textContent = 'Offline';
  }
}

refresh();
setInterval(refresh, 20000);`;
