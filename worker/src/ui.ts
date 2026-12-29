export const DASHBOARD_HTML = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>No Escape</title>
<style>
  :root {
    --bg: #090b10;
    --rail: #0d1017;
    --surface: #11151e;
    --surface-2: #171c28;
    --surface-3: #1e2434;
    --hairline: rgba(255,255,255,0.08);
    --hairline-strong: rgba(255,255,255,0.14);
    --fg: #eef2f8;
    --muted: #8a95aa;
    --accent: #6ea8fe;
    --accent-bg: #2563eb;
    --accent-hover: #3b82f6;
    --mint: #4ade80;
    --amber: #fbbf24;
    --red: #f87171;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; height: 100%;
    color-scheme: dark;
    background: var(--bg); color: var(--fg);
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", system-ui, sans-serif;
    font-size: 14px; line-height: 1.45;
    -webkit-font-smoothing: antialiased;
  }
  ::-webkit-scrollbar { width: 6px; height: 6px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.14); border-radius: 999px; }
  ::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.24); }
  button, input, textarea { font-family: inherit; }
  .app { display: grid; grid-template-columns: 224px 1fr; min-height: 100vh; }
  .rail {
    background: var(--rail);
    border-right: 1px solid var(--hairline);
    padding: 20px 14px;
    display: flex; flex-direction: column; justify-content: space-between; gap: 20px;
    position: sticky; top: 0; height: 100vh;
  }
  .brand-row {
    display: flex; align-items: center; gap: 10px;
    padding: 4px 10px 18px;
  }
  .brand-mark {
    width: 24px; height: 24px; border-radius: 7px;
    background: linear-gradient(135deg, #3b82f6, #8b5cf6);
    display: flex; align-items: center; justify-content: center;
    flex-shrink: 0;
  }
  .brand-name { font-size: 15px; font-weight: 600; letter-spacing: -0.015em; }
  .nav { display: flex; flex-direction: column; gap: 4px; }
  .nav-btn {
    display: flex; align-items: center; justify-content: space-between;
    background: transparent; border: none; color: var(--muted);
    padding: 9px 11px; border-radius: 9px; font-size: 13.5px; font-weight: 500;
    cursor: pointer; transition: background .15s, color .15s; text-align: left;
  }
  .nav-btn:hover { background: rgba(255,255,255,0.04); color: var(--fg); }
  .nav-btn.active { background: rgba(110,168,254,0.13); color: var(--fg); }
  .kbd {
    font-size: 11px; font-weight: 500; color: var(--muted);
    background: rgba(255,255,255,0.06); border: 1px solid var(--hairline);
    border-radius: 5px; padding: 1px 6px; line-height: 1.4;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
  .btn-primary .kbd { color: rgba(255,255,255,0.85); background: rgba(255,255,255,0.16); border-color: rgba(255,255,255,0.22); }
  .rail-foot {
    padding: 14px 10px 4px; border-top: 1px solid var(--hairline);
    display: flex; flex-direction: column; gap: 8px;
  }
  .status-line { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--muted); }
  .dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; background: var(--muted); }
  .dot.live { background: var(--mint); box-shadow: 0 0 8px rgba(74,222,128,0.55); }
  .dot.active { background: var(--accent); box-shadow: 0 0 8px rgba(110,168,254,0.65); }

  .main {
    min-width: 0;
    padding: 28px 36px 48px;
    background: radial-gradient(75% 45% at 50% 0%, rgba(59,130,246,0.08), transparent 65%), var(--bg);
  }
  .main-inner { max-width: 980px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px; }
  .view { display: none; flex-direction: column; gap: 24px; }
  .view.active { display: flex; }

  .view-head {
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
    padding-bottom: 16px; border-bottom: 1px solid var(--hairline);
  }
  .view-title { margin: 0; font-size: 22px; font-weight: 600; letter-spacing: -0.02em; }
  .head-actions { display: flex; align-items: center; gap: 10px; }

  .btn-primary {
    display: inline-flex; align-items: center; gap: 8px;
    background: var(--accent-bg); color: #fff; border: none;
    border-radius: 9px; padding: 8px 15px; font-size: 13px; font-weight: 600;
    cursor: pointer; transition: background .15s;
  }
  .btn-primary:hover { background: var(--accent-hover); }
  .btn-ghost {
    display: inline-flex; align-items: center; gap: 8px;
    background: var(--surface); color: var(--fg);
    border: 1px solid var(--hairline-strong);
    border-radius: 9px; padding: 8px 13px; font-size: 13px; font-weight: 500;
    cursor: pointer; transition: background .15s;
  }
  .btn-ghost:hover { background: var(--surface-2); }
  .btn-danger {
    display: inline-flex; align-items: center; gap: 6px;
    background: rgba(248,113,113,0.10); color: var(--red);
    border: 1px solid rgba(248,113,113,0.28);
    border-radius: 8px; padding: 7px 12px; font-size: 12.5px; font-weight: 500;
    cursor: pointer;
  }
  .btn-danger:hover { background: rgba(248,113,113,0.18); }
  button:disabled { opacity: 0.4; cursor: not-allowed; }

  /* Opal-inspired Focus Hero */
  .hero-band {
    display: flex; align-items: center; justify-content: space-between; gap: 28px;
    padding: 26px 30px;
    background: radial-gradient(90% 140% at 15% 10%, rgba(59,130,246,0.14), transparent 60%), var(--surface);
    border: 1px solid var(--hairline);
    border-radius: 18px;
  }
  .hero-left { display: flex; align-items: center; gap: 24px; min-width: 0; }
  .ring-wrap { position: relative; width: 112px; height: 112px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
  .ring-center { position: absolute; display: flex; flex-direction: column; align-items: center; text-align: center; }
  .ring-num { font-size: 22px; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .ring-cap { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
  .hero-copy { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .hero-kicker { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--accent); }
  .hero-kicker.free { color: var(--mint); }
  .hero-headline { font-size: 20px; font-weight: 600; letter-spacing: -0.015em; margin: 0; }
  .hero-meta { display: flex; flex-wrap: wrap; gap: 16px; font-size: 13px; color: var(--muted); }

  /* Sections & clean scannable rows */
  .sec-label {
    font-size: 11.5px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em;
    color: var(--muted); margin: 0 0 10px 2px;
  }
  .row-list { display: flex; flex-direction: column; border-top: 1px solid var(--hairline); }
  .row-item {
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
    padding: 14px 10px; border-bottom: 1px solid var(--hairline);
    cursor: pointer; border-radius: 8px; transition: background .12s;
  }
  .row-item:hover { background: rgba(255,255,255,0.03); }
  .row-item.selected { background: rgba(110,168,254,0.10); }
  .row-main { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .row-title { font-size: 14px; font-weight: 600; color: var(--fg); display: flex; align-items: center; gap: 10px; }
  .row-sub { display: flex; flex-wrap: wrap; gap: 14px; font-size: 12.5px; color: var(--muted); }
  .row-right { display: flex; align-items: center; gap: 14px; flex-shrink: 0; }
  .state-tag { font-size: 12px; font-weight: 600; color: var(--muted); }
  .state-tag.active { color: var(--accent); }
  .state-tag.live { color: var(--mint); }
  .state-tag.locked { color: var(--amber); }

  /* Toggle switch */
  .switch {
    position: relative; width: 38px; height: 22px; flex-shrink: 0;
    background: var(--surface-3); border: 1px solid var(--hairline-strong);
    border-radius: 999px; cursor: pointer; transition: background .15s;
    padding: 0;
  }
  .switch::after {
    content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px;
    border-radius: 50%; background: var(--fg); transition: transform .15s;
  }
  .switch.on { background: var(--accent-bg); border-color: var(--accent-bg); }
  .switch.on::after { transform: translateX(16px); }

  /* Master-Detail Split for Blocklists & Devices */
  .split {
    display: grid; grid-template-columns: 270px 1fr; gap: 24px; align-items: start;
  }
  .master-pane { display: flex; flex-direction: column; gap: 8px; }
  .detail-pane {
    background: var(--surface); border: 1px solid var(--hairline);
    border-radius: 14px; padding: 22px 24px;
    display: flex; flex-direction: column; gap: 18px; min-height: 440px;
  }
  .detail-head {
    display: flex; align-items: flex-start; justify-content: space-between; gap: 16px;
    padding-bottom: 14px; border-bottom: 1px solid var(--hairline);
  }
  .lock-banner {
    background: rgba(251,191,36,0.09); border: 1px solid rgba(251,191,36,0.26);
    color: #fde68a; border-radius: 10px; padding: 10px 14px; font-size: 12.5px;
  }

  /* Segmented control */
  .seg {
    display: inline-flex; background: var(--bg); border: 1px solid var(--hairline);
    border-radius: 9px; padding: 3px; gap: 2px; align-self: flex-start;
  }
  .seg button {
    background: transparent; border: none; color: var(--muted);
    padding: 6px 12px; border-radius: 6px; font-size: 12.5px; font-weight: 500;
    cursor: pointer; transition: background .15s, color .15s;
  }
  .seg button.active { background: var(--surface-2); color: var(--fg); }

  /* Inputs & forms */
  .input, .textarea {
    width: 100%; background: var(--bg); color: var(--fg);
    border: 1px solid var(--hairline-strong); border-radius: 9px;
    padding: 9px 12px; font-size: 13.5px; outline: none;
    transition: border-color .15s;
  }
  .input:focus, .textarea:focus { border-color: var(--accent); }
  .add-bar { display: flex; gap: 8px; align-items: center; }
  .item-rows { display: flex; flex-direction: column; border-top: 1px solid var(--hairline); max-height: 360px; overflow-y: auto; }
  .item-row {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 10px 4px; border-bottom: 1px solid var(--hairline);
  }
  .item-val { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; color: var(--fg); word-break: break-all; }
  .item-sub { font-size: 12px; color: var(--muted); }
  .icon-del {
    background: transparent; border: none; color: var(--muted);
    width: 28px; height: 28px; border-radius: 7px; cursor: pointer;
    font-size: 16px; line-height: 1; display: inline-flex; align-items: center; justify-content: center;
  }
  .icon-del:hover:not(:disabled) { background: rgba(248,113,113,0.14); color: var(--red); }

  /* Custom Dark Popover Dropdown (zero native <select>) */
  .dd { position: relative; display: inline-block; }
  .dd-trigger {
    display: inline-flex; align-items: center; justify-content: space-between; gap: 10px;
    min-width: 160px; background: var(--bg); color: var(--fg);
    border: 1px solid var(--hairline-strong); border-radius: 9px;
    padding: 8px 12px; font-size: 13px; cursor: pointer;
  }
  .dd-trigger:hover { border-color: var(--accent); }
  .dd-menu {
    display: none; position: absolute; top: calc(100% + 6px); left: 0; min-width: 100%;
    background: var(--surface-2); border: 1px solid var(--hairline-strong);
    border-radius: 10px; padding: 4px; z-index: 80;
    box-shadow: 0 14px 36px rgba(0,0,0,0.55); max-height: 240px; overflow-y: auto;
  }
  .dd.open .dd-menu { display: flex; flex-direction: column; gap: 2px; }
  .dd-opt {
    background: transparent; border: none; color: var(--fg); text-align: left;
    padding: 8px 10px; border-radius: 7px; font-size: 13px; cursor: pointer; white-space: nowrap;
  }
  .dd-opt:hover { background: rgba(255,255,255,0.07); }
  .dd-opt.selected { background: rgba(110,168,254,0.16); color: var(--accent); font-weight: 600; }

  /* Modal (click-outside dismissible) */
  .backdrop {
    display: none; position: fixed; inset: 0; z-index: 100;
    background: rgba(4,6,10,0.72); backdrop-filter: blur(6px);
    align-items: center; justify-content: center; padding: 20px;
  }
  .backdrop.open { display: flex; }
  .modal {
    width: 100%; max-width: 540px; max-height: 88vh; overflow-y: auto;
    background: var(--surface); border: 1px solid var(--hairline-strong);
    border-radius: 16px; padding: 24px;
    display: flex; flex-direction: column; gap: 18px;
    box-shadow: 0 24px 64px rgba(0,0,0,0.65);
  }
  .modal-head { display: flex; align-items: center; justify-content: space-between; }
  .modal-head h3 { margin: 0; font-size: 17px; font-weight: 600; }
  .field { display: flex; flex-direction: column; gap: 7px; }
  .field label { font-size: 12px; font-weight: 600; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; }
  .chip-row { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip {
    background: var(--bg); color: var(--muted);
    border: 1px solid var(--hairline-strong); border-radius: 8px;
    padding: 7px 12px; font-size: 12.5px; font-weight: 500; cursor: pointer;
  }
  .chip.active { background: rgba(110,168,254,0.15); border-color: rgba(110,168,254,0.5); color: var(--fg); }
  .check-list { display: flex; flex-direction: column; border-top: 1px solid var(--hairline); max-height: 200px; overflow-y: auto; }
  .check-row {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 10px 6px; border-bottom: 1px solid var(--hairline); cursor: pointer;
  }
  .check-row:hover { background: rgba(255,255,255,0.03); }
  .check-box {
    width: 18px; height: 18px; border-radius: 5px; border: 1.5px solid var(--hairline-strong);
    display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; font-size: 12px;
  }
  .check-row.checked .check-box { background: var(--accent-bg); border-color: var(--accent-bg); color: #fff; }
  .modal-foot { display: flex; align-items: center; justify-content: flex-end; gap: 10px; padding-top: 6px; }
  .time-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }

  .toast {
    position: fixed; bottom: 22px; right: 24px; z-index: 200;
    background: var(--surface-2); color: var(--fg);
    border: 1px solid var(--hairline-strong); border-radius: 10px;
    padding: 11px 16px; font-size: 13px; box-shadow: 0 12px 36px rgba(0,0,0,0.5);
    opacity: 0; pointer-events: none; transform: translateY(8px);
    transition: opacity .2s, transform .2s;
  }
  .toast.show { opacity: 1; transform: translateY(0); }
  .toast.err { border-color: rgba(248,113,113,0.45); color: #fecaca; }

  .empty { color: var(--muted); font-size: 13px; padding: 20px 4px; }
  .setup-strip {
    background: #0d1118;
    border: 1px solid var(--hairline);
    border-radius: 12px;
    padding: 14px 18px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .setup-strip-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    flex-wrap: wrap;
  }
  .setup-caps {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 14px;
    font-size: 12.5px;
    color: var(--muted);
  }
  .setup-cap {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }
  .setup-cap.ready { color: var(--fg); }
  .setup-cap-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
    background: var(--muted);
  }
  .setup-cap.ready .setup-cap-dot { background: var(--mint); }
  .setup-cap.notice .setup-cap-dot { background: var(--accent); }
  .setup-actions-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  .setup-cmd-wrap {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    min-width: 0;
  }
  .setup-cmd {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12.5px;
    color: var(--fg);
    background: #07090e;
    border: none;
    border-radius: 7px;
    padding: 6px 10px;
    word-break: break-all;
  }
  .setup-link-btn {
    background: transparent;
    border: none;
    color: var(--accent);
    padding: 4px 2px;
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
  }
  .setup-link-btn:hover { color: var(--fg); }
  .setup-dismiss-btn {
    background: transparent;
    border: none;
    color: var(--muted);
    padding: 4px 8px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
  }
  .setup-dismiss-btn:hover { background: rgba(255,255,255,0.05); color: var(--fg); }
  .enroll-note {
    background: #07090e;
    color: var(--muted);
    border-radius: 9px;
    padding: 10px 12px;
    font-size: 12.5px;
    line-height: 1.5;
  }
  .enroll-note code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    color: var(--fg);
  }
  details.log-box { border-top: 1px solid var(--hairline); padding-top: 12px; }
  details.log-box summary { cursor: pointer; color: var(--muted); font-size: 13px; font-weight: 500; }

  @media (max-width: 860px) {
    .app { grid-template-columns: 1fr; }
    .rail { position: static; height: auto; border-right: none; border-bottom: 1px solid var(--hairline); }
    .split { grid-template-columns: 1fr; }
    .hero-band { flex-direction: column; align-items: flex-start; }
  }
</style>
</head>
<body>
<div class="app">
  <aside class="rail">
    <div>
      <div class="brand-row">
        <div class="brand-mark">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
        </div>
        <span class="brand-name">No Escape</span>
      </div>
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
            <div class="empty">Select a blocklist to view or edit its sites, URL paths, iOS apps, and Mac apps.</div>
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
</div>

<!-- SESSION MODAL -->
<div class="backdrop" id="modal-session" onclick="backdropClose(event, 'modal-session')">
  <div class="modal" onclick="event.stopPropagation()">
    <div class="modal-head">
      <h3 id="sm-heading">New Session</h3>
      <button class="icon-del" onclick="closeModal('modal-session')" aria-label="Close">×</button>
    </div>

    <div class="field">
      <label>Session Name</label>
      <input id="sm-name" class="input" placeholder="Deep Work" />
    </div>

    <div class="field">
      <label>Mode</label>
      <div class="seg" id="sm-kind-seg">
        <button type="button" class="active" data-kind="instant" onclick="setSessionKind('instant')">Start Now</button>
        <button type="button" data-kind="recurring" onclick="setSessionKind('recurring')">Recurring</button>
        <button type="button" data-kind="permanent" onclick="setSessionKind('permanent')">Permanent</button>
      </div>
    </div>

    <div id="sm-instant-box" class="field">
      <label>Duration</label>
      <div class="chip-row" id="sm-dur-chips">
        <button type="button" class="chip" onclick="setDurationPreset(30, this)">30m</button>
        <button type="button" class="chip active" onclick="setDurationPreset(60, this)">60m</button>
        <button type="button" class="chip" onclick="setDurationPreset(90, this)">90m</button>
        <button type="button" class="chip" onclick="setDurationPreset(180, this)">3h</button>
        <input id="sm-dur" class="input" type="number" min="1" max="1440" value="60" style="width:92px;" />
      </div>
    </div>

    <div id="sm-recurring-box" class="field" style="display:none;">
      <label>Days &amp; Window</label>
      <div class="chip-row" id="sm-days">
        <button type="button" class="chip active" data-day="Mon" onclick="this.classList.toggle('active')">Mon</button>
        <button type="button" class="chip active" data-day="Tue" onclick="this.classList.toggle('active')">Tue</button>
        <button type="button" class="chip active" data-day="Wed" onclick="this.classList.toggle('active')">Wed</button>
        <button type="button" class="chip active" data-day="Thu" onclick="this.classList.toggle('active')">Thu</button>
        <button type="button" class="chip active" data-day="Fri" onclick="this.classList.toggle('active')">Fri</button>
        <button type="button" class="chip active" data-day="Sat" onclick="this.classList.toggle('active')">Sat</button>
        <button type="button" class="chip active" data-day="Sun" onclick="this.classList.toggle('active')">Sun</button>
      </div>
      <div class="time-row" style="margin-top:8px;">
        <div class="field"><label>Start</label><input id="sm-start" class="input" type="time" value="09:00" /></div>
        <div class="field"><label>End</label><input id="sm-end" class="input" type="time" value="17:00" /></div>
      </div>
    </div>

    <div class="field">
      <label>What This Session Blocks</label>
      <div class="check-row" id="sm-allweb-row" onclick="toggleAllWeb()">
        <div><div style="font-weight:600;">All Websites</div><div class="item-sub">Blocks the entire internet except Apple MDM &amp; clock infra</div></div>
        <span class="check-box" id="sm-allweb-box"></span>
      </div>
      <div class="check-list" id="sm-lists"></div>
    </div>

    <div class="row-item" style="cursor:default;padding:8px 0;">
      <div class="row-main">
        <div class="row-title">Locked Mode</div>
        <div class="row-sub"><span>Prevents stopping early or removing items from its blocklists while active</span></div>
      </div>
      <button type="button" class="switch on" id="sm-locked" onclick="toggleSwitch(this)"></button>
    </div>

    <div class="modal-foot">
      <button type="button" class="btn-danger" id="sm-delete-btn" style="display:none;margin-right:auto;" onclick="deleteEditingSession()">Delete</button>
      <button type="button" class="btn-ghost" onclick="closeModal('modal-session')">Cancel</button>
      <button type="button" class="btn-primary" id="sm-save-btn" onclick="submitSession()">Start Session</button>
    </div>
  </div>
</div>

<!-- NEW BLOCKLIST MODAL -->
<div class="backdrop" id="modal-blocklist" onclick="backdropClose(event, 'modal-blocklist')">
  <div class="modal" onclick="event.stopPropagation()">
    <div class="modal-head">
      <h3>New Blocklist</h3>
      <button class="icon-del" onclick="closeModal('modal-blocklist')" aria-label="Close">×</button>
    </div>
    <div class="field">
      <label>Name</label>
      <input id="bm-name" class="input" placeholder="Social Media" />
    </div>
    <div class="field">
      <label>Description</label>
      <input id="bm-desc" class="input" placeholder="Optional note" />
    </div>
    <div class="modal-foot">
      <button type="button" class="btn-ghost" onclick="closeModal('modal-blocklist')">Cancel</button>
      <button type="button" class="btn-primary" onclick="submitNewBlocklist()">Create List</button>
    </div>
  </div>
</div>

<!-- ENROLL DEVICE MODAL -->
<div class="backdrop" id="modal-enroll" onclick="backdropClose(event, 'modal-enroll')">
  <div class="modal" onclick="event.stopPropagation()">
    <div class="modal-head">
      <h3>Add Device</h3>
      <button class="icon-del" onclick="closeModal('modal-enroll')" aria-label="Close">×</button>
    </div>
    <div class="field">
      <label>Platform</label>
      <div class="dd" id="dd-plat">
        <button type="button" class="dd-trigger" onclick="toggleDd('dd-plat', event)"><span id="dd-plat-label">macOS</span><span>▾</span></button>
        <div class="dd-menu">
          <button type="button" class="dd-opt selected" onclick="selectPlat('macOS')">macOS</button>
          <button type="button" class="dd-opt" onclick="selectPlat('iOS')">iPhone / iPad</button>
          <button type="button" class="dd-opt" onclick="selectPlat('Windows')">Windows PC</button>
        </div>
      </div>
    </div>
    <div class="field">
      <label>Device Name</label>
      <input id="em-name" class="input" placeholder="macbook-pro" />
    </div>
    <div id="em-mdm-note" class="enroll-note" style="display:none;"></div>
    <div class="modal-foot">
      <button type="button" class="btn-ghost" onclick="closeModal('modal-enroll')">Cancel</button>
      <button type="button" class="btn-primary" onclick="submitEnroll()">Download Profile</button>
    </div>
  </div>
</div>

<div class="toast" id="toast"></div>

<script>
const TIMEZONES = [
  'America/Chicago','America/New_York','America/Denver','America/Los_Angeles',
  'America/Phoenix','UTC','Europe/London','Europe/Berlin','Asia/Taipei','Asia/Tokyo','Asia/Singapore'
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
          '<span class="setup-cap ready"><span class="setup-cap-dot"></span><span>Encrypted DNS, Santa, and Windows Ready</span></span>' +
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
          '<span class="setup-cap ready"><span class="setup-cap-dot"></span><span>Encrypted DNS, Santa, and Windows Ready</span></span>' +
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
          '<div class="row-title">Encrypted DNS, Santa, and Windows</div>' +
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
  if (!note) return;
  const ready = Boolean(STATE && STATE.setup_status && STATE.setup_status.apple_mdm_ready);
  if (!ready && enrollPlat !== 'Windows') {
    note.style.display = 'block';
    note.innerHTML = 'Apple MDM certificates are not configured yet. Run <code>./scripts/setup.sh --add-mdm</code> first, or switch Platform to Windows PC for immediate Quick Start lockdown.';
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
});

function fmtDuration(mins) {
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
  const metaParts = [
    eff.all_websites_blocked ? 'All websites blocked' : (eff.blocked_domains.length + ' websites blocked'),
    eff.blocked_ios_bundle_ids.length + ' iOS apps',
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
    const total = b.domains.length + b.url_patterns.length + b.ios_bundle_ids.length + b.santa_rules.length;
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
      if (dev.platform !== 'macOS' && Array.isArray(dev.installed_apps)) {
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
    '<div class="seg">' +
      '<button class="' + (blSubTab === 'domains' ? 'active' : '') + '" onclick="setBlTab(\'domains\')">Websites (' + bl.domains.length + ')</button>' +
      '<button class="' + (blSubTab === 'url_patterns' ? 'active' : '') + '" onclick="setBlTab(\'url_patterns\')">URL Paths (' + bl.url_patterns.length + ')</button>' +
      '<button class="' + (blSubTab === 'ios_bundle_ids' ? 'active' : '') + '" onclick="setBlTab(\'ios_bundle_ids\')">iOS Apps (' + bl.ios_bundle_ids.length + ')</button>' +
      '<button class="' + (blSubTab === 'santa_rules' ? 'active' : '') + '" onclick="setBlTab(\'santa_rules\')">Mac Apps (' + bl.santa_rules.length + ')</button>' +
    '</div>' +
    tabContent;
}

function renderDevices() {
  const master = document.getElementById('devices-master');
  if (!STATE.devices.length) {
    master.innerHTML = '<div class="empty">No enrolled devices yet.</div>';
    document.getElementById('device-detail').innerHTML = '<div class="empty">Click Add Device to generate an enrollment profile.</div>';
    return;
  }
  if (!selectedDevUdid || !STATE.devices.some(d => d.udid === selectedDevUdid)) {
    selectedDevUdid = STATE.devices[0].udid;
  }
  master.innerHTML = STATE.devices.map(d =>
    '<div class="row-item ' + (d.udid === selectedDevUdid ? 'selected' : '') + '" onclick="selectDevice(\'' + esc(d.udid) + '\')">' +
      '<div class="row-main">' +
        '<div class="row-title">' + esc(d.name || d.udid.slice(0, 10)) + '</div>' +
        '<div class="row-sub"><span>' + esc(d.platform) + '</span><span class="state-tag live">' + (d.has_push_token ? 'MDM Ready' : 'Pending') + '</span></div>' +
      '</div>' +
    '</div>'
  ).join('');

  const dev = STATE.devices.find(d => d.udid === selectedDevUdid);
  if (!dev) return;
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
  document.getElementById('dd-plat-label').textContent = p === 'iOS' ? 'iPhone / iPad' : p;
  document.getElementById('dd-plat').classList.remove('open');
  updateEnrollNote();
}
function selectSantaType(t) {
  selectedSantaType = t;
  document.getElementById('dd-santa-lbl').textContent = t;
  document.getElementById('dd-santa').classList.remove('open');
}

function setSessionKind(kind) {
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
    const cnt = b.domains.length + b.url_patterns.length + b.ios_bundle_ids.length + b.santa_rules.length;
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
    patch[blSubTab] = [...bl[blSubTab], val];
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

async function removeBlItem(field, idx) {
  const bl = STATE.blocklists.find(b => b.id === selectedBlId);
  if (!bl) return;
  const copy = [...bl[field]];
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
  updateEnrollNote();
  openModal('modal-enroll');
}

async function submitEnroll() {
  const name = document.getElementById('em-name').value.trim() || 'device';
  const headers = { 'content-type': 'application/json' };
  const tok = getToken();
  if (tok) headers['x-no-escape-token'] = tok;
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
setInterval(refresh, 20000);
</script>
</body>
</html>`;
