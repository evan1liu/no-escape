export const UI_STYLES = String.raw`  :root {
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
    padding: 4px 10px 6px;
  }
  .brand-mark {
    width: 24px; height: 24px; border-radius: 7px;
    display: flex; align-items: center; justify-content: center;
    flex-shrink: 0;
  }
  .brand-name { font-size: 15px; font-weight: 600; letter-spacing: -0.015em; }
  .brand-motto { margin: 0; padding: 0 10px 16px; font-size: 12px; line-height: 1.4; color: var(--muted); }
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
  .stat-grid {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;
  }
  .stat-card {
    background: var(--bg); border: 1px solid var(--hairline); border-radius: 10px;
    padding: 10px 12px; display: flex; flex-direction: column; gap: 3px;
  }
  .stat-lbl { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); font-weight: 600; }
  .stat-val { font-size: 14px; font-weight: 600; color: var(--fg); }
  .stat-val.live { color: var(--mint); }
  .android-path-card {
    background: var(--bg); border: 1px solid var(--hairline); border-radius: 10px;
    padding: 12px 14px; display: flex; flex-direction: column; gap: 8px;
  }
  .android-path-head {
    display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    font-size: 13px; color: var(--fg);
  }
  .code-block {
    margin: 0; padding: 10px 12px; border-radius: 8px;
    background: #07090e; border: 1px solid var(--hairline);
    color: var(--fg); font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11.5px; line-height: 1.45; overflow-x: auto; max-height: 180px; white-space: pre-wrap; word-break: break-all;
  }
  .chip:disabled { opacity: 0.72; cursor: default; }
  details.log-box { border-top: 1px solid var(--hairline); padding-top: 12px; }
  details.log-box summary { cursor: pointer; color: var(--muted); font-size: 13px; font-weight: 500; }

  @media (max-width: 860px) {
    .app { grid-template-columns: 1fr; }
    .rail { position: static; height: auto; border-right: none; border-bottom: 1px solid var(--hairline); }
    .split { grid-template-columns: 1fr; }
    .hero-band { flex-direction: column; align-items: flex-start; }
  }`;
