export const UI_SCRIPT_CORE = String.raw`const TIMEZONES = [
  'America/Chicago','America/New_York','America/Denver','America/Los_Angeles',
  'America/Phoenix','UTC','Europe/London','Europe/Berlin','Asia/Taipei','Asia/Tokyo','Asia/Singapore'
];
const ANDROID_PRESETS = [
  { label: 'TikTok', pkg: 'com.zhiliaoapp.musically' },
  { label: 'Instagram', pkg: 'com.instagram.android' },
  { label: 'X', pkg: 'com.twitter.android' },
  { label: 'YouTube', pkg: 'com.google.android.youtube' },
  { label: 'Reddit', pkg: 'com.reddit.frontpage' },
  { label: 'Discord', pkg: 'com.discord' },
  { label: 'Twitch', pkg: 'tv.twitch.android.app' },
  { label: 'Snapchat', pkg: 'com.snapchat.android' },
  { label: 'Facebook', pkg: 'com.facebook.katana' },
  { label: 'Chrome', pkg: 'com.android.chrome' }
];
let STATE = null;
let selectedBlId = null;
let blSubTab = 'domains';
let selectedDevUdid = null;
let editingSessionId = null;
let smKind = 'instant';
let smAllWeb = false;
let smSelectedBlIds = new Set();
let enrollPlat = 'macOS';
let selectedTz = 'America/Chicago';
let selectedSantaType = 'SIGNINGID';
let lastAndroidEnroll = null;

function getToken() { return (localStorage.getItem('ne_tok') || localStorage.getItem('ff_tok') || '').trim(); }
function setupDismissKey(setup) {
  const host = (STATE && STATE.server_hostname) || location.host || 'default';
  const sig = (setup.apple_mdm_ready ? '1' : '0') + (setup.admin_token_configured ? '1' : '0');
  return 'ne_setup_dismiss_v1:' + host + ':' + sig;
}
function dismissSetupStrip() {
  if (!STATE || !STATE.setup_status) return;
  localStorage.setItem(setupDismissKey(STATE.setup_status), '1');
  renderSetupSurfaces();
}
async function copyText(text, label) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    toast(label || 'Copied to clipboard');
  } catch {
    toast('Copy failed', true);
  }
}
function copyFromAttr(btn, label) {
  const val = btn && btn.getAttribute('data-copy');
  if (val) copyText(val, label);
}
function renderSetupSurfaces() {
  const setup = (STATE && STATE.setup_status) || {
    admin_token_configured: Boolean(STATE && STATE.auth_required),
    mdm_ca_configured: false,
    apns_configured: false,
    gateway_configured: false,
    apple_mdm_ready: false
  };
  const host = (STATE && STATE.server_hostname) || location.host;
  const dohUrl = 'https://' + host + '/dns-query/device';
  const addMdmCmd = './scripts/setup.sh --add-mdm';

  const sessStrip = document.getElementById('sessions-setup-strip');
  const needsAttention = !setup.apple_mdm_ready || !setup.admin_token_configured;
  const dismissed = localStorage.getItem(setupDismissKey(setup)) === '1';
  if (!needsAttention || dismissed) {
    sessStrip.style.display = 'none';
    sessStrip.innerHTML = '';
  } else {
    sessStrip.style.display = 'flex';
    sessStrip.innerHTML =
      '<div class="setup-strip-head">' +
        '<div class="setup-caps">' +
          '<span class="setup-cap ready"><span class="setup-cap-dot"></span><span>Encrypted DNS, Android DPC, Santa &amp; Windows Ready</span></span>' +
          (!setup.apple_mdm_ready ? '<span class="setup-cap"><span class="setup-cap-dot"></span><span>Apple MDM Pending</span></span>' : '') +
          (!setup.admin_token_configured ? '<span class="setup-cap notice"><span class="setup-cap-dot"></span><span>Admin Token Unset</span></span>' : '') +
        '</div>' +
        '<button type="button" class="setup-dismiss-btn" onclick="dismissSetupStrip()">Dismiss</button>' +
      '</div>' +
      (!setup.apple_mdm_ready
        ? '<div class="setup-actions-row">' +
            '<div class="setup-cmd-wrap">' +
              '<span class="item-sub">Add iPhone, iPad, and Mac MDM anytime:</span>' +
              '<code class="setup-cmd">' + esc(addMdmCmd) + '</code>' +
            '</div>' +
            '<button type="button" class="setup-link-btn" onclick="copyText(\'' + addMdmCmd + '\', \'Copied setup command\')">Copy command</button>' +
          '</div>'
        : '') +
      (!setup.admin_token_configured
        ? '<div class="setup-actions-row">' +
            '<span class="item-sub">ADMIN_TOKEN is not set yet. Set it in Cloudflare Workers secrets or run ./scripts/setup.sh to require authentication for edits.</span>' +
            '<button type="button" class="setup-link-btn" onclick="showView(\'settings\')">Open Settings</button>' +
          '</div>'
        : '');
  }

  const devStrip = document.getElementById('devices-setup-strip');
  if (!setup.apple_mdm_ready) {
    devStrip.style.display = 'flex';
    devStrip.innerHTML =
      '<div class="setup-strip-head">' +
        '<div class="setup-caps">' +
          '<span class="setup-cap ready"><span class="setup-cap-dot"></span><span>Encrypted DNS, Android DPC, Santa &amp; Windows Ready</span></span>' +
          '<span class="setup-cap"><span class="setup-cap-dot"></span><span>Apple MDM Pending</span></span>' +
        '</div>' +
      '</div>' +
      '<div class="setup-actions-row">' +
        '<div class="setup-cmd-wrap">' +
          '<span class="item-sub">Encrypted DNS endpoint</span>' +
          '<code class="setup-cmd">' + esc(dohUrl) + '</code>' +
        '</div>' +
        '<button type="button" class="setup-link-btn" data-copy="' + esc(dohUrl) + '" onclick="copyFromAttr(this, \'Copied DoH URL\')">Copy URL</button>' +
      '</div>' +
      '<div class="setup-actions-row">' +
        '<div class="setup-cmd-wrap">' +
          '<span class="item-sub">Enable Apple MDM for iPhone, iPad, and Mac</span>' +
          '<code class="setup-cmd">' + esc(addMdmCmd) + '</code>' +
        '</div>' +
        '<button type="button" class="setup-link-btn" onclick="copyText(\'' + addMdmCmd + '\', \'Copied setup command\')">Copy command</button>' +
      '</div>';
  } else {
    devStrip.style.display = 'none';
    devStrip.innerHTML = '';
  }

  const setRows = document.getElementById('settings-setup-rows');
  if (setRows) {
    setRows.innerHTML =
      '<div class="row-item" style="cursor:default;">' +
        '<div class="row-main">' +
          '<div class="row-title">Encrypted DNS, Android DPC, Santa &amp; Windows</div>' +
          '<div class="row-sub"><span>' + esc(dohUrl) + '</span></div>' +
        '</div>' +
        '<div class="row-right">' +
          '<span class="state-tag live">Ready</span>' +
          '<button type="button" class="setup-link-btn" data-copy="' + esc(dohUrl) + '" onclick="copyFromAttr(this, \'Copied DoH URL\')">Copy URL</button>' +
        '</div>' +
      '</div>' +
      '<div class="row-item" style="cursor:default;">' +
        '<div class="row-main">' +
          '<div class="row-title">Apple MDM</div>' +
          '<div class="row-sub"><span>' + (setup.apple_mdm_ready ? 'Private MDM CA and APNs push certificate configured' : 'Run ./scripts/setup.sh --add-mdm to enable iPhone, iPad, and Mac enrollment') + '</span></div>' +
        '</div>' +
        '<div class="row-right">' +
          '<span class="state-tag ' + (setup.apple_mdm_ready ? 'live' : '') + '">' + (setup.apple_mdm_ready ? 'Ready' : 'Pending') + '</span>' +
          (!setup.apple_mdm_ready ? '<button type="button" class="setup-link-btn" onclick="copyText(\'' + addMdmCmd + '\', \'Copied setup command\')">Copy command</button>' : '') +
        '</div>' +
      '</div>' +
      '<div class="row-item" style="cursor:default;">' +
        '<div class="row-main">' +
          '<div class="row-title">Admin Authentication</div>' +
          '<div class="row-sub"><span>' + (setup.admin_token_configured ? 'ADMIN_TOKEN secret is active on this Worker' : 'ADMIN_TOKEN is unset — add it in Cloudflare Workers secrets to protect edits') + '</span></div>' +
        '</div>' +
        '<div class="row-right"><span class="state-tag ' + (setup.admin_token_configured ? 'live' : '') + '">' + (setup.admin_token_configured ? 'Configured' : 'Unset') + '</span></div>' +
      '</div>' +
      '<div class="row-item" style="cursor:default;">' +
        '<div class="row-main">' +
          '<div class="row-title">Cloudflare Zero Trust Gateway</div>' +
          '<div class="row-sub"><span>' + (setup.gateway_configured ? 'Gateway DNS or API sync is configured' : 'Optional unlimited DNS tier on Cloudflare Free') + '</span></div>' +
        '</div>' +
        '<div class="row-right"><span class="state-tag ' + (setup.gateway_configured ? 'live' : '') + '">' + (setup.gateway_configured ? 'Configured' : 'Optional') + '</span></div>' +
      '</div>';
  }
  updateEnrollNote();
}
function updateEnrollNote() {
  const note = document.getElementById('em-mdm-note');
  const submitBtn = document.getElementById('em-submit-btn');
  const nameInput = document.getElementById('em-name');
  const resBox = document.getElementById('em-android-result');
  if (!note) return;
  const ready = Boolean(STATE && STATE.setup_status && STATE.setup_status.apple_mdm_ready);

  if (nameInput) {
    nameInput.placeholder =
      enrollPlat === 'android' ? 'pixel-9' :
      enrollPlat === 'Windows' ? 'workstation' :
      enrollPlat === 'iOS' ? 'iphone' : 'macbook-pro';
  }
  if (submitBtn) {
    submitBtn.textContent =
      enrollPlat === 'android' ? 'Register Android Device' :
      enrollPlat === 'Windows' ? 'Download Script' : 'Download Profile';
  }
  if (resBox && enrollPlat !== 'android') {
    resBox.style.display = 'none';
    resBox.innerHTML = '';
    lastAndroidEnroll = null;
  }

  if (enrollPlat === 'android') {
    note.style.display = 'block';
    note.innerHTML = '<strong>Android Enterprise Device Owner (DPC)</strong> works immediately with zero Apple certificates. Register your device to get <strong>Path A (Zero-Wipe ADB Script)</strong>, <strong>Path B (Factory 6-Tap QR Provisioning)</strong>, and <strong>Fallback (Private DNS / DoH)</strong>.';
  } else if (!ready && enrollPlat !== 'Windows') {
    note.style.display = 'block';
    note.innerHTML = 'Apple MDM certificates are not configured yet. Run <code>./scripts/setup.sh --add-mdm</code> first, or switch Platform to Android (Device Owner) or Windows PC for immediate Quick Start lockdown.';
  } else {
    note.style.display = 'none';
    note.innerHTML = '';
  }
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function toast(msg, isErr) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast show' + (isErr ? ' err' : '');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 3200);
}
async function api(path, method = 'GET', body = null) {
  const headers = {};
  const tok = getToken();
  if (tok) headers['x-no-escape-token'] = tok;
  if (body !== null) headers['content-type'] = 'application/json';
  const r = await fetch(path, { method, headers, body: body !== null ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = { error: text }; }
  if (!r.ok) {
    const errMsg = (data && data.error) || ('HTTP ' + r.status);
    toast(errMsg, true);
    throw new Error(errMsg);
  }
  return data;
}

function showView(id) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-' + id).classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === id));
}

function toggleSwitch(btn) { btn.classList.toggle('on'); }
function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }
function backdropClose(e, id) { if (e.target.id === id) closeModal(id); }

function toggleDd(id, ev) {
  if (ev) ev.stopPropagation();
  document.querySelectorAll('.dd').forEach(d => { if (d.id !== id) d.classList.remove('open'); });
  document.getElementById(id).classList.toggle('open');
}
document.addEventListener('click', () => {
  document.querySelectorAll('.dd.open').forEach(d => d.classList.remove('open'));
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.backdrop.open').forEach(b => b.classList.remove('open'));
    document.querySelectorAll('.dd.open').forEach(d => d.classList.remove('open'));
    return;
  }
  const tag = (e.target && e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === '1') showView('sessions');
  else if (e.key === '2') showView('blocklists');
  else if (e.key === '3') showView('devices');
  else if (e.key === '4') showView('settings');
  else if (e.key.toLowerCase() === 'n') openSessionModal();
  else if (e.key.toLowerCase() === 'l') openNewBlocklistModal();
  else if (e.key.toLowerCase() === 'r') refresh();
});`;
