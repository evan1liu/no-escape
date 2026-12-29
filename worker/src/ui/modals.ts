export const UI_MODALS = String.raw`<!-- SESSION MODAL -->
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
  <div class="modal" style="max-width:600px;" onclick="event.stopPropagation()">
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
          <button type="button" class="dd-opt" onclick="selectPlat('android')">Android (Device Owner)</button>
          <button type="button" class="dd-opt" onclick="selectPlat('Windows')">Windows PC</button>
        </div>
      </div>
    </div>
    <div class="field">
      <label>Device Name</label>
      <input id="em-name" class="input" placeholder="macbook-pro" />
    </div>
    <div id="em-mdm-note" class="enroll-note" style="display:none;"></div>
    <div id="em-android-result" style="display:none;flex-direction:column;gap:12px;"></div>
    <div class="modal-foot">
      <button type="button" class="btn-ghost" onclick="closeModal('modal-enroll')">Close</button>
      <button type="button" class="btn-primary" id="em-submit-btn" onclick="submitEnroll()">Download Profile</button>
    </div>
  </div>
</div>

<div class="toast" id="toast"></div>`;
