export const UI_VIEWS = String.raw`<div class="app">
  <aside class="rail">
    <div>
      <div class="brand-row">
        <div class="brand-mark">
          <svg width="24" height="24" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="#0d1118" stroke="#223552" stroke-width="1"/><path d="M16 5.5L24.5 9.2V15.4C24.5 20.6 20.9 24.9 16 26.5C11.1 24.9 7.5 20.6 7.5 15.4V9.2L16 5.5Z" fill="#152236" stroke="#6ea8fe" stroke-width="2" stroke-linejoin="round"/><path d="M12.5 12L19.5 19M19.5 12L12.5 19" stroke="#f3f6fc" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </div>
        <span class="brand-name">No Escape</span>
      </div>
      <p class="brand-motto">Spend more time on the valuable things in life.</p>
      <nav class="nav">
        <button class="nav-btn active" data-view="sessions" onclick="showView('sessions')"><span>Sessions</span><span class="kbd">1</span></button>
        <button class="nav-btn" data-view="blocklists" onclick="showView('blocklists')"><span>Blocklists</span><span class="kbd">2</span></button>
        <button class="nav-btn" data-view="devices" onclick="showView('devices')"><span>Devices</span><span class="kbd">3</span></button>
        <button class="nav-btn" data-view="settings" onclick="showView('settings')"><span>Settings</span><span class="kbd">4</span></button>
      </nav>
    </div>
    <div class="rail-foot">
      <div class="status-line"><span class="dot" id="rail-dot"></span><span id="rail-status">Connecting</span></div>
      <div class="status-line" id="rail-devices">0 devices</div>
    </div>
  </aside>

  <main class="main">
    <div class="main-inner">

      <!-- UNIFIED SESSIONS VIEW -->
      <section id="view-sessions" class="view active">
        <div class="view-head">
          <h1 class="view-title">Sessions</h1>
          <div class="head-actions">
            <button class="btn-ghost" onclick="refresh()"><span>Refresh</span><span class="kbd">R</span></button>
            <button class="btn-primary" onclick="openSessionModal()"><span>New Session</span><span class="kbd">N</span></button>
          </div>
        </div>

        <div class="hero-band">
          <div class="hero-left">
            <div class="ring-wrap">
              <svg viewBox="0 0 112 112" width="112" height="112">
                <defs>
                  <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stop-color="#60a5fa"/>
                    <stop offset="100%" stop-color="#a78bfa"/>
                  </linearGradient>
                </defs>
                <circle cx="56" cy="56" r="46" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="8"/>
                <circle id="hero-ring" cx="56" cy="56" r="46" fill="none" stroke="url(#ringGrad)" stroke-width="8" stroke-linecap="round" stroke-dasharray="289" stroke-dashoffset="289" transform="rotate(-90 56 56)"/>
              </svg>
              <div class="ring-center">
                <span class="ring-num" id="hero-count">0</span>
                <span class="ring-cap">Active</span>
              </div>
            </div>
            <div class="hero-copy">
              <div class="hero-kicker" id="hero-kicker">Loading</div>
              <h2 class="hero-headline" id="hero-headline">Checking focus status</h2>
              <div class="hero-meta" id="hero-meta"></div>
            </div>
          </div>
        </div>

        <div id="sessions-setup-strip" class="setup-strip" style="display:none;"></div>

        <div>
          <div class="sec-label">Active Now</div>
          <div class="row-list" id="active-sessions-list"></div>
        </div>

        <div>
          <div class="sec-label">Scheduled &amp; Saved</div>
          <div class="row-list" id="other-sessions-list"></div>
        </div>
      </section>

      <!-- EDITABLE BLOCKLISTS VIEW -->
      <section id="view-blocklists" class="view">
        <div class="view-head">
          <h1 class="view-title">Blocklists</h1>
          <div class="head-actions">
            <button class="btn-primary" onclick="openNewBlocklistModal()"><span>New List</span><span class="kbd">L</span></button>
          </div>
        </div>

        <div class="split">
          <div class="master-pane">
            <div class="row-list" id="blocklists-master"></div>
          </div>
          <div class="detail-pane" id="blocklist-detail">
            <div class="empty">Select a blocklist to view or edit its sites, URL paths, iOS apps, Android apps, and Mac apps.</div>
          </div>
        </div>
      </section>

      <!-- DEVICES VIEW -->
      <section id="view-devices" class="view">
        <div class="view-head">
          <h1 class="view-title">Devices</h1>
          <div class="head-actions">
            <button class="btn-ghost" onclick="forceReconcile()"><span>Sync All</span></button>
            <button class="btn-primary" onclick="openEnrollModal()"><span>Add Device</span></button>
          </div>
        </div>

        <div id="devices-setup-strip" class="setup-strip" style="display:none;"></div>

        <div class="split">
          <div class="master-pane">
            <div class="row-list" id="devices-master"></div>
          </div>
          <div class="detail-pane" id="device-detail">
            <div class="empty">Select a device to inspect MDM status and installed apps.</div>
          </div>
        </div>
      </section>

      <!-- SETTINGS VIEW -->
      <section id="view-settings" class="view">
        <div class="view-head">
          <h1 class="view-title">Settings</h1>
          <div class="head-actions">
            <button class="btn-primary" onclick="saveSettings()"><span>Save Settings</span></button>
          </div>
        </div>

        <div class="detail-pane" style="min-height:auto;">
          <div class="field">
            <label>Admin Token (stored locally in this browser)</label>
            <div class="add-bar">
              <input id="set-token" class="input" type="password" placeholder="Leave blank if no admin token is set" />
              <button class="btn-ghost" onclick="saveTokenOnly()">Save Token</button>
            </div>
          </div>

          <div class="field">
            <label>Timezone</label>
            <div class="dd" id="dd-tz">
              <button type="button" class="dd-trigger" onclick="toggleDd('dd-tz', event)"><span id="dd-tz-label">America/Chicago</span><span>▾</span></button>
              <div class="dd-menu" id="dd-tz-menu"></div>
            </div>
          </div>

          <div class="field">
            <label>Cloudflare Gateway DoH URL (Optional — unlimited DNS on Free plan)</label>
            <input id="set-gateway" class="input" placeholder="https://your-id.cloudflare-gateway.com/dns-query" />
          </div>

          <div class="row-list">
            <div class="row-item" style="cursor:default;">
              <div class="row-main">
                <div class="row-title">Adult Content Shield</div>
                <div class="row-sub"><span>Enables adult DNS filtering, Apple Built-In Web Filter, SafeSearch, and forced local ML shield</span></div>
              </div>
              <button type="button" class="switch" id="sw-adult" onclick="toggleSwitch(this)"></button>
            </div>
            <div class="row-item" style="cursor:default;">
              <div class="row-main">
                <div class="row-title">Hive Local Loopback VPN (iOS)</div>
                <div class="row-sub"><span>MDM-whitelists 10.7.0.1 loopback for Hive Phone while blocking all third-party VPNs</span></div>
              </div>
              <button type="button" class="switch" id="sw-hive" onclick="toggleSwitch(this)"></button>
            </div>
          </div>

          <div class="row-list" id="settings-setup-rows"></div>

          <details class="log-box">
            <summary>Recent Enforcement Activity</summary>
            <div class="item-rows" id="audit-rows" style="margin-top:10px;"></div>
          </details>
        </div>
      </section>

    </div>
  </main>
</div>`;
