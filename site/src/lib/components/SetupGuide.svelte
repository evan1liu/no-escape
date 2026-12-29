<script lang="ts">
	import { onMount } from 'svelte';
	import CopyCommand from './CopyCommand.svelte';
	import Icon from './Icon.svelte';

	type PathMode = 'quick' | 'mdm';
	type DeviceTab = 'mac' | 'ios' | 'android' | 'windows' | 'stage2';

	const VALID_PATHS: PathMode[] = ['quick', 'mdm'];
	const VALID_DEVICES: DeviceTab[] = ['mac', 'ios', 'android', 'windows', 'stage2'];

	const DEPLOY_URL =
		'https://deploy.workers.cloudflare.com/?url=https://github.com/evan1liu/no-escape/tree/main/worker';

	let activePath = $state<PathMode>('quick');
	let activeDevice = $state<DeviceTab>('mac');

	function readUrlState() {
		if (typeof window === 'undefined') return;
		const params = new URLSearchParams(window.location.search);
		const p = params.get('path') as PathMode | null;
		const d = params.get('device') as DeviceTab | null;
		if (p && VALID_PATHS.includes(p)) activePath = p;
		if (d && VALID_DEVICES.includes(d)) activeDevice = d;
	}

	function syncUrlState(path: PathMode, device: DeviceTab) {
		if (typeof window === 'undefined') return;
		const url = new URL(window.location.href);
		url.searchParams.set('path', path);
		url.searchParams.set('device', device);
		window.history.replaceState({}, '', url.toString());
	}

	function selectPath(next: PathMode) {
		activePath = next;
		syncUrlState(activePath, activeDevice);
	}

	function selectDevice(next: DeviceTab) {
		activeDevice = next;
		syncUrlState(activePath, activeDevice);
	}

	onMount(() => {
		readUrlState();
		const onPopState = () => readUrlState();
		window.addEventListener('popstate', onPopState);
		return () => window.removeEventListener('popstate', onPopState);
	});
</script>

<div class="setup-stack">
	<!-- Starting Path Selector -->
	<div class="setup-block">
		<div class="block-head">
			<h3 class="block-title">1. Deploy your Cloudflare Worker</h3>
			<p class="block-desc">Free Cloudflare account · D1, R2, and mTLS APNs · zero VPS.</p>
		</div>

		<div class="segmented" role="tablist" aria-label="Deployment path">
			<button
				type="button"
				role="tab"
				aria-selected={activePath === 'quick'}
				class={['seg-btn', { active: activePath === 'quick' }]}
				onclick={() => selectPath('quick')}
			>
				<span class="seg-label">2-Minute Quick Start</span>
				<span class="seg-meta">DNS, Android, Santa, Windows</span>
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={activePath === 'mdm'}
				class={['seg-btn', { active: activePath === 'mdm' }]}
				onclick={() => selectPath('mdm')}
			>
				<span class="seg-label">Full Apple MDM</span>
				<span class="seg-meta">iPhone, iPad, Mac</span>
			</button>
		</div>

		<div class="surface-card" role="tabpanel">
			{#if activePath === 'quick'}
				<div class="panel-header">
					<h4 class="panel-title">Start without Apple certificates</h4>
					<p class="panel-lead">
						Enforce DNS, macOS Santa, and Windows immediately. Add Apple MDM later anytime.
					</p>
				</div>

				<div class="quick-actions">
					<a
						href={DEPLOY_URL}
						target="_blank"
						rel="noopener noreferrer"
						class="btn-primary"
					>
						Deploy to Cloudflare ↗
					</a>
					<span class="or-text">or run locally</span>
				</div>

				<CopyCommand
					command="./scripts/setup.sh --quick"
					variant="inset"
					ariaLabel="Copy quick start setup command"
				/>

				<p class="panel-footnote">
					For <span class="tabular">3+</span> devices, connect Cloudflare Gateway Free in Settings for unlimited daily DoH queries.
				</p>
			{:else}
				<div class="panel-header">
					<h4 class="panel-title">Full Apple MDM with native mTLS APNs</h4>
					<p class="panel-lead">
						Automates D1, R2, MDM CA, and the free Apple Push Certificate via
						<a href="https://mdmcert.download" target="_blank" rel="noopener noreferrer">mdmcert.download ↗</a>
						and
						<a href="https://identity.apple.com/pushcert/" target="_blank" rel="noopener noreferrer">identity.apple.com/pushcert ↗</a>.
					</p>
				</div>

				<div class="cmd-group">
					<div class="cmd-item">
						<span class="cmd-caption">Fresh install</span>
						<CopyCommand
							command="./scripts/setup.sh"
							variant="inset"
							ariaLabel="Copy full MDM setup command"
						/>
					</div>
					<div class="cmd-item">
						<span class="cmd-caption">Upgrade an existing Quick Start</span>
						<CopyCommand
							command="./scripts/setup.sh --add-mdm"
							variant="inset"
							ariaLabel="Copy add MDM upgrade command"
						/>
					</div>
				</div>

				<p class="panel-footnote">
					Back up <code>apns.pem</code>, <code>apns.key</code>, <code>ca.crt</code>, and <code>ca.key</code> offline — Worker secrets are write-only.
				</p>
			{/if}
		</div>
	</div>

	<!-- Platform Enrollment Tabs -->
	<div class="setup-block">
		<div class="block-head">
			<h3 class="block-title">2. Enroll your devices</h3>
			<p class="block-desc">Open your dashboard, pick a Blocklist, and add each device.</p>
		</div>

		<div class="device-tabs" role="tablist" aria-label="Platform enrollment guide">
			<button
				type="button"
				role="tab"
				aria-selected={activeDevice === 'mac'}
				class={['tab-btn', { active: activeDevice === 'mac' }]}
				onclick={() => selectDevice('mac')}
			>
				<img src="/icons/santa.png" alt="" class="tab-img santa" />
				<span>Mac</span>
				<span class="tab-time tabular">~10m</span>
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={activeDevice === 'ios'}
				class={['tab-btn', { active: activeDevice === 'ios' }]}
				onclick={() => selectDevice('ios')}
			>
				<img src="/icons/apple.svg" alt="" class="tab-img" />
				<span>iPhone &amp; iPad</span>
				<span class="tab-time tabular">~45m</span>
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={activeDevice === 'android'}
				class={['tab-btn', { active: activeDevice === 'android' }]}
				onclick={() => selectDevice('android')}
			>
				<img src="/icons/android.svg" alt="" class="tab-img" />
				<span>Android</span>
				<span class="tab-time tabular">~5m</span>
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={activeDevice === 'windows'}
				class={['tab-btn', { active: activeDevice === 'windows' }]}
				onclick={() => selectDevice('windows')}
			>
				<img src="/icons/windows.svg" alt="" class="tab-img" />
				<span>Windows</span>
				<span class="tab-time tabular">~5m</span>
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={activeDevice === 'stage2'}
				class={['tab-btn', { active: activeDevice === 'stage2' }]}
				onclick={() => selectDevice('stage2')}
			>
				<img src="/icons/drand.svg" alt="" class="tab-img" />
				<span>Stage 2</span>
				<span class="tab-time">Optional</span>
			</button>
		</div>

		<div class="surface-card" role="tabpanel">
			{#if activeDevice === 'mac'}
				<div class="panel-header">
					<h4 class="panel-title">macOS — Zero Wipe (<span class="tabular">~10 min</span>)</h4>
					<p class="panel-lead">
						SIP-locked DoH DNS, browser policies, and North Pole Security Santa.
					</p>
				</div>

				<ol class="step-list">
					<li class="step-row">
						<span class="step-num tabular">1</span>
						<div class="step-body">
							<p class="step-text">
								Install
								<a href="https://github.com/northpolesec/santa/releases" target="_blank" rel="noopener noreferrer">North Pole Security Santa (.pkg) ↗</a>
								and optionally inspect desktop app IDs:
							</p>
							<CopyCommand
								command="./scripts/mac-inspect-apps.sh /Applications/Discord.app /Applications/Telegram.app"
								variant="inset"
								ariaLabel="Copy macOS app inspection command"
							/>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">2</span>
						<div class="step-body">
							<p class="step-text">
								In your dashboard, add a macOS device and download <code>00-mdm-enroll-&lt;name&gt;.mobileconfig</code>.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">3</span>
						<div class="step-body">
							<p class="step-text">
								Approve it in <strong>System Settings → General → Device Management</strong>. Base profile and policies sync within <span class="tabular">60s</span>.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">4</span>
						<div class="step-body">
							<p class="step-text">
								Verify SIP lock (removal must fail) and check <code>santactl status</code>:
							</p>
							<CopyCommand
								command="sudo profiles remove -identifier dev.noescape.macos.base"
								variant="inset"
								ariaLabel="Copy macOS SIP verification command"
							/>
						</div>
					</li>
				</ol>
			{:else if activeDevice === 'ios'}
				<div class="panel-header">
					<h4 class="panel-title">iPhone &amp; iPad — Supervised Mode (<span class="tabular">~45 min</span> one-time)</h4>
					<p class="panel-lead">
						Removes DNS, VPN, clock, and erase off-switches and hides blocked apps natively.
					</p>
				</div>

				<div class="inset-note">
					<span class="note-icon info"><Icon name="info" size={16} /></span>
					<p class="note-text">
						<strong>One-time USB setup:</strong> Apple requires free Apple Configurator to enable Supervised Mode. Your backup restores all apps and data.
					</p>
				</div>

				<ol class="step-list">
					<li class="step-row">
						<span class="step-num tabular">1</span>
						<div class="step-body">
							<p class="step-text">
								Back up via <strong>Finder</strong> (encrypted) or <strong>iCloud</strong>.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">2</span>
						<div class="step-body">
							<p class="step-text">
								Add an iOS device in your dashboard and download <code>00-mdm-enroll-&lt;name&gt;.mobileconfig</code>.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">3</span>
						<div class="step-body">
							<p class="step-text">
								In <strong>Apple Configurator</strong>, click <strong>Prepare → Manual</strong>, check <strong>Supervise devices</strong>, and uncheck pairing with other computers.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">4</span>
						<div class="step-body">
							<p class="step-text">
								Install the <code>.mobileconfig</code> profile, then restore your backup.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">5</span>
						<div class="step-body">
							<p class="step-text">
								Confirm <code>Cannot Be Removed</code> under <strong>Settings → VPN &amp; Device Management</strong>.
							</p>
						</div>
					</li>
				</ol>
			{:else if activeDevice === 'android'}
				<div class="panel-header">
					<h4 class="panel-title">Android — Device Owner DPC (<span class="tabular">~5 min</span>)</h4>
					<p class="panel-lead">
						Native OS app hiding, non-removable DPC, and locked Private DNS, VPN, clock, safe boot &amp; factory reset.
					</p>
				</div>

				<div class="inset-note">
					<span class="note-icon info"><Icon name="info" size={16} /></span>
					<p class="note-text">
						<strong>Zero Apple certs needed:</strong> Works right after Quick Start via Zero-Wipe ADB or Factory 6-Tap QR provisioning.
					</p>
				</div>

				<ol class="step-list">
					<li class="step-row">
						<span class="step-num tabular">1</span>
						<div class="step-body">
							<p class="step-text">
								In your dashboard, open <strong>Devices → Add Device → Android (Device Owner)</strong> to register your phone and download your pre-filled setup script.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">2</span>
						<div class="step-body">
							<p class="step-text">
								<strong>Path A (Zero Wipe via ADB):</strong> Temporarily remove Google/work accounts in <strong>Settings → Accounts</strong>, plug in USB, and run the script (then sign right back in):
							</p>
							<CopyCommand
								command="adb shell dpm set-device-owner com.noescape.dpc/.NoEscapeDeviceAdminReceiver"
								variant="inset"
								ariaLabel="Copy Android Device Owner ADB command"
							/>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">3</span>
						<div class="step-body">
							<p class="step-text">
								<strong>Path B (Factory Reset 6-Tap QR):</strong> Tap the Android welcome screen 6 times and scan the QR generated from <code>/api/android/provisioning-qr/:deviceId</code>.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">4</span>
						<div class="step-body">
							<p class="step-text">
								<strong>Fallback (Private DNS / DoH):</strong> Point <strong>Settings → Network → Private DNS</strong> to your Cloudflare Gateway hostname if you only need encrypted DNS blocking.
							</p>
						</div>
					</li>
				</ol>
			{:else if activeDevice === 'windows'}
				<div class="panel-header">
					<h4 class="panel-title">Windows — Zero Wipe (<span class="tabular">~5 min</span>)</h4>
					<p class="panel-lead">
						Machine-wide <code>HKLM</code> browser policies and Windows Firewall rules.
					</p>
				</div>

				<ol class="step-list">
					<li class="step-row">
						<span class="step-num tabular">1</span>
						<div class="step-body">
							<p class="step-text">
								Run <code>scripts/windows-lockdown.ps1</code> as Administrator:
							</p>
							<CopyCommand
								command={'.\\scripts\\windows-lockdown.ps1 -FocusHost "no-escape.<your-subdomain>.workers.dev"'}
								variant="inset"
								ariaLabel="Copy Windows lockdown PowerShell command"
							/>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">2</span>
						<div class="step-body">
							<p class="step-text">
								Point Windows Encrypted DNS (DoH) to Cloudflare Gateway or <code>https://no-escape.&lt;your-subdomain&gt;.workers.dev/dns-query/windows</code>.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">3</span>
						<div class="step-body">
							<p class="step-text">
								Optional: work from a Standard (non-Admin) account to lock <code>HKLM</code> policies.
							</p>
						</div>
					</li>
				</ol>
			{:else}
				<div class="panel-header">
					<h4 class="panel-title">Stage 2: <code>drand</code> Quicknet Timelock (Optional)</h4>
					<p class="panel-lead">
						Wait one full week in Stage 1 first. Sealed keys cannot be decrypted early by anyone.
					</p>
				</div>

				<div class="inset-note">
					<span class="note-icon locked"><Icon name="alert" size={16} /></span>
					<p class="note-text">
						<strong>Use a dedicated free Cloudflare account</strong> — never timelock your personal developer account.
					</p>
				</div>

				<ol class="step-list">
					<li class="step-row">
						<span class="step-num tabular">1</span>
						<div class="step-body">
							<p class="step-text">
								Enable <code>append_only_mode</code> in No Escape <strong>Settings</strong>.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">2</span>
						<div class="step-body">
							<p class="step-text">
								Seal recovery codes, Mac Admin password, and supervision <code>.p12</code> to a future <code>drand</code> round:
							</p>
							<CopyCommand
								command="./scripts/lock-root-key.sh 30d ./timelock-bundle"
								variant="inset"
								ariaLabel="Copy drand timelock encryption command"
							/>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">3</span>
						<div class="step-body">
							<p class="step-text">
								Back up the <code>.tlock.age</code> ciphertext and shred plaintext files.
							</p>
						</div>
					</li>
				</ol>
			{/if}
		</div>
	</div>
</div>

<style>
	.setup-stack {
		display: flex;
		flex-direction: column;
		gap: 36px;
	}

	.setup-block {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.block-head {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.block-title {
		font-size: 18.5px;
		font-weight: 600;
		letter-spacing: -0.02em;
	}

	.block-desc {
		color: var(--fg-secondary);
		font-size: 14.5px;
	}

	.segmented {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 4px;
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 12px;
		padding: 4px;
	}

	.seg-btn {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 2px;
		padding: 11px 16px;
		border: none;
		border-radius: 8px;
		background: transparent;
		color: var(--fg-secondary);
		text-align: left;
		cursor: pointer;
		transition: background 140ms ease, color 140ms ease;
	}

	.seg-btn:hover {
		color: var(--fg);
		background: rgba(255, 255, 255, 0.03);
	}

	.seg-btn.active {
		background: var(--surface-3);
		color: var(--fg);
	}

	.seg-label {
		font-size: 14.5px;
		font-weight: 600;
		color: inherit;
	}

	.seg-meta {
		font-size: 12.5px;
		color: var(--fg-muted);
	}

	.seg-btn.active .seg-meta {
		color: var(--fg-secondary);
	}

	.device-tabs {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 4px;
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 12px;
		padding: 4px;
	}

	.tab-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 10px 12px;
		border: none;
		border-radius: 8px;
		background: transparent;
		color: var(--fg-secondary);
		font-size: 14px;
		font-weight: 500;
		cursor: pointer;
		transition: background 140ms ease, color 140ms ease;
		white-space: nowrap;
	}

	.tab-btn:hover {
		color: var(--fg);
		background: rgba(255, 255, 255, 0.03);
	}

	.tab-btn.active {
		background: var(--surface-3);
		color: var(--fg);
	}

	.tab-img {
		width: 16px;
		height: 16px;
		display: block;
		object-fit: contain;
	}

	.tab-img.santa {
		width: 18px;
		height: 18px;
		border-radius: 4px;
	}

	.tab-time {
		font-size: 12px;
		color: var(--fg-muted);
	}

	.tab-btn.active .tab-time {
		color: var(--accent);
	}

	.surface-card {
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 16px;
		padding: 24px;
		display: flex;
		flex-direction: column;
		gap: 18px;
	}

	.panel-header {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.panel-title {
		font-size: 16.5px;
		font-weight: 600;
		color: var(--fg);
	}

	.panel-lead {
		font-size: 14px;
		color: var(--fg-secondary);
		line-height: 1.5;
	}

	.quick-actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 12px;
	}

	.btn-primary {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		background: var(--fg);
		color: var(--bg);
		font-size: 14px;
		font-weight: 600;
		padding: 10px 20px;
		border: none;
		border-radius: 999px;
		cursor: pointer;
		transition: background 140ms ease;
	}

	.btn-primary:hover {
		background: #ffffff;
		color: var(--bg);
	}

	.or-text {
		font-size: 13px;
		color: var(--fg-muted);
	}

	.cmd-group {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.cmd-item {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.cmd-caption {
		font-size: 13px;
		font-weight: 500;
		color: var(--fg-secondary);
	}

	.panel-footnote {
		font-size: 13px;
		color: var(--fg-muted);
		line-height: 1.5;
	}

	.inset-note {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		background: var(--surface-2);
		border-radius: 10px;
		padding: 12px 14px;
	}

	.note-icon {
		display: inline-flex;
		margin-top: 2px;
		flex-shrink: 0;
	}

	.note-icon.info {
		color: var(--accent);
	}

	.note-icon.locked {
		color: var(--locked);
	}

	.note-text {
		font-size: 13.5px;
		color: var(--fg-secondary);
		line-height: 1.5;
	}

	.note-text strong {
		color: var(--fg);
		font-weight: 600;
	}

	.step-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.step-row {
		display: grid;
		grid-template-columns: 26px minmax(0, 1fr);
		gap: 12px;
		align-items: start;
	}

	.step-num {
		width: 26px;
		height: 26px;
		border-radius: 50%;
		background: var(--surface-2);
		color: var(--fg);
		font-size: 12.5px;
		font-weight: 600;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		margin-top: 1px;
	}

	.step-body {
		display: flex;
		flex-direction: column;
		gap: 8px;
		min-width: 0;
	}

	.step-text {
		font-size: 14px;
		color: var(--fg-secondary);
		line-height: 1.55;
	}

	.step-text strong {
		color: var(--fg);
		font-weight: 600;
	}

	@media (max-width: 820px) {
		.device-tabs {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 600px) {
		.segmented {
			grid-template-columns: 1fr;
		}

		.surface-card {
			padding: 18px;
		}

		.tab-btn {
			padding: 10px 8px;
			font-size: 13px;
			gap: 6px;
		}

		.tab-time {
			display: none;
		}
	}
</style>
